"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { DomainError, runAction, type ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { moderateListing } from "@/lib/services/listings";
import { adminReviewRequest } from "@/lib/services/bookings";
import { adminResolveClaim } from "@/lib/services/claims";
import { CategorySchemaDefinition } from "@/lib/domain/categories";
import { rupeesToPaise } from "@/lib/domain/pricing";
import { notify } from "@/lib/notifications";

const uuid = z.string().uuid();
const db = () => createAdminClient();

export async function moderateListingAction(productId: string, decision: "approve" | "reject" | "changes", note: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    await moderateListing(admin, uuid.parse(productId), z.enum(["approve", "reject", "changes"]).parse(decision), z.string().max(1000).parse(note));
    revalidatePath("/admin/listings");
    return undefined;
  });
}

export async function setAccountStatusAction(userId: string, status: "active" | "suspended", reason: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    if (userId === admin.id) throw new DomainError("You cannot change your own account status.");
    if (status === "suspended" && reason.trim().length < 5) throw new DomainError("Record a reason for the suspension.");
    await db().from("profiles").update({ account_status: status, suspended_reason: status === "suspended" ? reason : null }).eq("id", uuid.parse(userId));
    if (status === "suspended") {
      await db().from("products").update({ status: "paused" }).eq("owner_id", userId).eq("status", "published");
    }
    await notify({ userId, type: `account_${status}`, title: status === "suspended" ? "Your account has been suspended" : "Your account is active again", body: status === "suspended" ? `${reason} You can appeal by contacting support.` : undefined, external: true });
    await audit(admin.id, `user.${status}`, "profile", userId, { reason });
    revalidatePath("/admin/users");
    return undefined;
  });
}

export async function setIdentityStatusAction(userId: string, status: "verified" | "rejected"): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    await db().from("profiles").update({ identity_status: z.enum(["verified", "rejected"]).parse(status) }).eq("id", uuid.parse(userId));
    await notify({ userId, type: "identity_" + status, title: status === "verified" ? "Your identity is verified" : "Identity check unsuccessful", external: true });
    await audit(admin.id, `user.identity_${status}`, "profile", userId);
    revalidatePath("/admin/users");
    return undefined;
  });
}

export async function setBusinessStatusAction(userId: string, status: "verified" | "rejected"): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    await db().from("businesses").update({ verification_status: z.enum(["verified", "rejected"]).parse(status) }).eq("owner_id", uuid.parse(userId));
    await audit(admin.id, `business.${status}`, "business", userId);
    revalidatePath("/admin/users");
    return undefined;
  });
}

export async function reviewRequestAction(bookingId: string, approve: boolean, note: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    await adminReviewRequest(admin, uuid.parse(bookingId), approve, z.string().max(500).parse(note));
    revalidatePath("/admin/bookings");
    return undefined;
  });
}

export async function resolveClaimAction(claimId: string, amountRupees: string, note: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const paise = rupeesToPaise(amountRupees);
    if (paise === null) throw new DomainError("Enter an amount (0 to reject the claim).");
    await adminResolveClaim(admin, uuid.parse(claimId), { amountPaise: paise, note: z.string().max(2000).parse(note) });
    revalidatePath("/admin/disputes");
    return undefined;
  });
}

export async function resolveReportAction(reportId: string, outcome: "actioned" | "dismissed", note: string, hideTarget: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const { data: report } = await db().from("reports").select("*").eq("id", uuid.parse(reportId)).single();
    if (!report) throw new DomainError("Report not found.");
    if (hideTarget && report.target_type === "review") await db().from("reviews").update({ is_hidden: true }).eq("id", report.target_id);
    if (hideTarget && report.target_type === "product") await db().from("products").update({ status: "paused", moderation_note: note }).eq("id", report.target_id);
    await db().from("reports").update({ status: outcome, resolved_by: admin.id, resolution_note: note || null }).eq("id", reportId);
    await audit(admin.id, `report.${outcome}`, "report", reportId, { hideTarget, target: report.target_type });
    revalidatePath("/admin/reports");
    return undefined;
  });
}

export async function decideAppealAction(appealId: string, accept: boolean, note: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const { data: appeal } = await db().from("risk_appeals").select("*").eq("id", uuid.parse(appealId)).single();
    if (!appeal) throw new DomainError("Appeal not found.");
    await db().from("risk_appeals").update({ status: accept ? "accepted" : "declined", admin_note: note || null }).eq("id", appealId);
    await notify({ userId: appeal.user_id, type: "appeal_decided", title: accept ? "Your appeal was accepted" : "Your appeal was reviewed", body: note || (accept ? "You can request the item again." : undefined), external: true });
    await audit(admin.id, `appeal.${accept ? "accepted" : "declined"}`, "risk_appeal", appealId, { note });
    revalidatePath("/admin/bookings");
    return undefined;
  });
}

const LocalitySchema = z.object({
  id: z.string().uuid().nullable(),
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/),
  pincodes: z.array(z.string().regex(/^[1-9][0-9]{5}$/)).min(1),
  lat: z.coerce.number().min(8).max(37),
  lng: z.coerce.number().min(68).max(98),
  radiusKm: z.coerce.number().min(0.5).max(50),
  enabled: z.boolean(),
});

export async function upsertLocalityAction(input: z.input<typeof LocalitySchema>): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const d = LocalitySchema.parse(input);
    const { error } = await db().rpc("admin_upsert_locality", { p_id: d.id, p_name: d.name, p_slug: d.slug, p_pincodes: d.pincodes, p_lat: d.lat, p_lng: d.lng, p_radius_km: d.radiusKm, p_is_enabled: d.enabled });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    await audit(admin.id, d.id ? "locality.updated" : "locality.created", "locality", d.id, { name: d.name, enabled: d.enabled });
    revalidatePath("/admin/localities");
    revalidatePath("/", "layout");
    return undefined;
  });
}

const CategoryUpdate = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
  schemaJson: z.string(),
  pricingUnits: z.array(z.enum(["hour", "day", "week", "month"])).min(1),
});

export async function updateCategoryAction(input: z.input<typeof CategoryUpdate>): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const d = CategoryUpdate.parse(input);
    let parsed;
    try {
      parsed = CategorySchemaDefinition.parse(JSON.parse(d.schemaJson));
    } catch (e) {
      throw new DomainError(`Schema is invalid: ${e instanceof Error ? e.message.slice(0, 200) : "parse error"}`);
    }
    const { data: cat } = await db().from("categories").select("requires_admin_enablement, slug").eq("id", d.id).single();
    await db().from("categories").update({ is_active: d.isActive, schema_definition: parsed, pricing_units: d.pricingUnits }).eq("id", d.id);
    await audit(admin.id, "category.updated", "category", d.id, { isActive: d.isActive, gated: cat?.requires_admin_enablement, slug: cat?.slug });
    revalidatePath("/admin/categories");
    return undefined;
  });
}

const CategoryCreate = z.object({ name: z.string().trim().min(2).max(60), slug: z.string().regex(/^[a-z0-9_]+$/), icon: z.string().max(30).optional() });

export async function createCategoryAction(input: z.input<typeof CategoryCreate>): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const d = CategoryCreate.parse(input);
    const { error } = await db().from("categories").insert({ name: d.name, slug: d.slug, icon: d.icon ?? null, is_active: false, schema_definition: { fields: [] } });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    await audit(admin.id, "category.created", "category", d.slug);
    revalidatePath("/admin/categories");
    return undefined;
  });
}

const Settings = z.object({
  commissionPercent: z.coerce.number().min(0).max(50),
  serviceFeePercent: z.coerce.number().min(0).max(30),
  requireListingReview: z.boolean(),
  maxOpenRequests: z.coerce.number().int().min(1).max(50),
  riskPolicyJson: z.string(),
});

export async function updateSettingsAction(input: z.input<typeof Settings>): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const d = Settings.parse(input);
    let risk: unknown;
    try {
      risk = JSON.parse(d.riskPolicyJson);
      z.object({ tiers: z.array(z.object({ id: z.string(), label: z.string(), max_item_value_paise: z.number(), description: z.string() })).min(1) }).passthrough().parse(risk);
    } catch {
      throw new DomainError("Risk policy JSON is invalid.");
    }
    const rows = [
      { key: "commission_percent", value: d.commissionPercent },
      { key: "service_fee_percent", value: d.serviceFeePercent },
      { key: "require_listing_review", value: d.requireListingReview },
      { key: "max_open_requests_per_renter", value: d.maxOpenRequests },
      { key: "risk_policy", value: risk },
    ].map((r) => ({ ...r, updated_by: admin.id, updated_at: new Date().toISOString() }));
    const { error } = await db().from("platform_settings").upsert(rows, { onConflict: "key" });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    await audit(admin.id, "settings.updated", "platform_settings", null, { commission: d.commissionPercent, serviceFee: d.serviceFeePercent, review: d.requireListingReview });
    revalidatePath("/admin/settings");
    return undefined;
  });
}
