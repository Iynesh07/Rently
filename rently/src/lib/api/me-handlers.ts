import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getReputation } from "@/lib/queries";
import { handleUpload } from "@/lib/upload-handler";
import * as profile from "@/lib/usecases/profile";
import * as bookingUc from "@/lib/usecases/bookings";
import { ApiError, requireUser, type ApiCtx } from "./core";

const db = () => createAdminClient();

export async function me(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const [{ data: p }, { count: unread }, rep, { data: biz }] = await Promise.all([
    db().from("profiles").select("bio, deletion_requested_at").eq("id", v.id).single(),
    db().from("notifications").select("id", { count: "exact", head: true }).eq("user_id", v.id).is("read_at", null),
    getReputation(v.id),
    db().from("businesses").select("business_name, description, verification_status").eq("owner_id", v.id).maybeSingle(),
  ]);
  return {
    id: v.id,
    email: v.email,
    full_name: v.fullName,
    avatar_url: v.avatarUrl,
    bio: p?.bio ?? null,
    role: v.role,
    account_type: v.accountType,
    account_status: v.accountStatus,
    email_verified: v.emailVerified,
    phone: v.phone,
    phone_verified: v.phoneVerified,
    identity_status: v.identityStatus,
    home_locality_id: v.homeLocalityId,
    created_at: v.createdAt,
    deletion_requested: Boolean(p?.deletion_requested_at),
    unread_notifications: unread ?? 0,
    owner_reputation: rep.owner,
    renter_reputation: rep.renter,
    business: biz ? { name: biz.business_name, description: biz.description, verification_status: biz.verification_status } : null,
  };
}

export async function updateMe(ctx: ApiCtx) {
  await profile.updateProfile(requireUser(ctx), ctx.body as never);
  return { ok: true };
}

export async function sendPhoneOtp(ctx: ApiCtx) {
  const d = z.object({ phone: z.string() }).parse(ctx.body);
  const r = await profile.sendPhoneOtp(requireUser(ctx), d.phone);
  return { ok: true, sandbox_code: r.sandboxCode ?? null };
}

export async function verifyPhoneOtp(ctx: ApiCtx) {
  const d = z.object({ phone: z.string(), code: z.string() }).parse(ctx.body);
  await profile.verifyPhoneOtp(requireUser(ctx), d.phone, d.code);
  return { ok: true };
}

export async function requestIdentity(ctx: ApiCtx) {
  await profile.requestIdentity(requireUser(ctx));
  return { ok: true };
}

export async function saveBusiness(ctx: ApiCtx) {
  await profile.saveBusiness(requireUser(ctx), ctx.body as never);
  return { ok: true };
}

export async function requestDeletion(ctx: ApiCtx) {
  await profile.requestDeletion(requireUser(ctx));
  return { ok: true };
}

export async function addresses(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const { data } = await db().from("user_addresses").select("id, label, address_line, landmark, pincode, locality_id, is_default").eq("user_id", v.id).order("created_at");
  return { items: data ?? [] };
}

export async function upload(ctx: ApiCtx) {
  const out = await handleUpload(requireUser(ctx), await ctx.req.formData());
  if (out.status !== 200) throw new ApiError(out.status, String(out.body.error ?? "Upload failed."), "upload");
  return out.body;
}

export async function notifications(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const page = Math.max(1, Number(ctx.query.get("page")) || 1);
  const size = 30;
  const { data, count } = await db()
    .from("notifications")
    .select("id, notification_type, title, body, link, read_at, created_at", { count: "exact" })
    .eq("user_id", v.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * size, page * size - 1);
  return { items: data ?? [], total: count ?? 0, page, has_more: page * size < (count ?? 0) };
}

export async function readAllNotifications(ctx: ApiCtx) {
  const v = requireUser(ctx);
  await db().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", v.id).is("read_at", null);
  return { ok: true };
}

export async function readNotification(ctx: ApiCtx) {
  const v = requireUser(ctx);
  await db().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", v.id).eq("id", z.string().uuid().parse(ctx.params.id));
  return { ok: true };
}

export async function dashboard(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const [{ data: owning }, { data: renting }, { data: listings }, { data: earnings }] = await Promise.all([
    db().from("bookings").select("booking_status").eq("owner_id", v.id),
    db().from("bookings").select("booking_status").eq("renter_id", v.id),
    db().from("products").select("status").eq("owner_id", v.id).neq("status", "archived"),
    db().from("ledger_entries").select("amount_paise, bookings!inner(owner_id, booking_status)").eq("entry_type", "owner_earning").eq("bookings.owner_id", v.id).eq("bookings.booking_status", "COMPLETED"),
  ]);
  const count = (rows: { booking_status: string }[] | null, statuses: string[]) => (rows ?? []).filter((r) => statuses.includes(r.booking_status)).length;
  const lc = (s: string) => (listings ?? []).filter((l: { status: string }) => l.status === s).length;
  return {
    owner: {
      pending_requests: count(owning, ["REQUESTED"]),
      confirmed: count(owning, ["OWNER_ACCEPTED", "PAYMENT_PENDING", "CONFIRMED", "HANDOVER_PENDING"]),
      active: count(owning, ["ACTIVE", "RETURN_REQUESTED", "RETURN_INSPECTION", "DISPUTE_OPEN"]),
      completed: count(owning, ["COMPLETED"]),
      gross_proceeds_paise: (earnings ?? []).reduce((s: number, e: { amount_paise: number }) => s + Number(e.amount_paise), 0),
      listings: { published: lc("published"), pending_review: lc("pending_review"), draft: lc("draft") + lc("changes_requested"), paused: lc("paused") },
    },
    renter: {
      pending: count(renting, ["REQUESTED", "OWNER_ACCEPTED", "PAYMENT_PENDING"]),
      upcoming: count(renting, ["CONFIRMED", "HANDOVER_PENDING"]),
      active: count(renting, ["ACTIVE", "RETURN_REQUESTED", "RETURN_INSPECTION", "DISPUTE_OPEN"]),
      past: count(renting, ["COMPLETED", "CANCELLED", "REFUNDED"]),
    },
  };
}

export async function reportContent(ctx: ApiCtx) {
  await bookingUc.report(requireUser(ctx), ctx.body as never);
  return { ok: true };
}
