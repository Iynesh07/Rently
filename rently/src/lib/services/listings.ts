import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { check, must } from "@/lib/db";
import { DomainError } from "@/lib/action-result";
import { AuthorizationError, type Viewer } from "@/lib/auth";
import { parseCategorySchema, validateAttributes, type CategoryDefinition } from "@/lib/domain/categories";
import { listingReadiness, type ReadinessIssue } from "@/lib/domain/listing";
import { getAIProvider } from "@/lib/ai/provider";
import { sanitizeDraft, type ListingDraft } from "@/lib/ai/schema";
import { downloadAsDataUrl } from "@/lib/storage";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { notify } from "@/lib/notifications";
import { audit, trackEvent } from "@/lib/audit";
import type { CategoryRow, MediaRow, ProductRow } from "@/lib/types";

const db = () => createAdminClient();

export interface OwnedListing {
  product: ProductRow;
  category: CategoryRow | null;
  schema: CategoryDefinition | null;
  media: MediaRow[];
  attributes: { attribute_key: string; attribute_value: unknown; source: string; verification_status: string; confidence: string | null; is_private: boolean }[];
}

export async function loadOwnedListing(viewer: Viewer, productId: string): Promise<OwnedListing> {
  const product = must(await db().from("products").select("*").eq("id", productId).maybeSingle()) as ProductRow;
  if (product.owner_id !== viewer.id && viewer.role !== "admin") throw new AuthorizationError();
  const [{ data: category }, { data: media }, { data: attributes }] = await Promise.all([
    product.category_id ? db().from("categories").select("*").eq("id", product.category_id).maybeSingle() : Promise.resolve({ data: null }),
    db().from("product_media").select("*").eq("product_id", productId).order("display_order").order("created_at"),
    db().from("product_attributes").select("attribute_key, attribute_value, source, verification_status, confidence, is_private").eq("product_id", productId),
  ]);
  return {
    product,
    category: (category as CategoryRow) ?? null,
    schema: category ? parseCategorySchema((category as CategoryRow).schema_definition) : null,
    media: (media ?? []) as MediaRow[],
    attributes: (attributes ?? []) as OwnedListing["attributes"],
  };
}

export async function createDraft(viewer: Viewer, businessId: string | null) {
  if (viewer.accountStatus !== "active") throw new AuthorizationError();
  const product = must(
    await db().from("products").insert({ owner_id: viewer.id, business_id: businessId, status: "draft" }).select("id").single(),
  ) as { id: string };
  await trackEvent("listing_created", { userId: viewer.id, productId: product.id });
  return product.id;
}

/** Owner-editable listing fields (status and moderation are never accepted from here). */
export async function updateListing(viewer: Viewer, productId: string, patch: Partial<ProductRow>, step?: number) {
  const { product } = await loadOwnedListing(viewer, productId);
  if (product.owner_id !== viewer.id) throw new AuthorizationError();
  if (["rejected", "archived"].includes(product.status)) throw new DomainError("This listing can no longer be edited.");
  const forbidden = ["id", "owner_id", "status", "moderation_note", "published_at", "view_count", "approx_location", "locality_id", "created_at", "updated_at"];
  const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => !forbidden.includes(k)));
  if (step) (clean as Record<string, unknown>).wizard_step = Math.max(product.wizard_step, step);
  // Published listings go back to review when substantive details change.
  const settings = await getSettings();
  const backToReview = product.status === "published" && settings.requireListingReview && Object.keys(clean).some((k) => !["wizard_step"].includes(k));
  check(await db().from("products").update(backToReview ? { ...clean, status: "pending_review" } : clean).eq("id", productId));
}

export async function analyzeListingPhotos(viewer: Viewer, productId: string): Promise<ListingDraft> {
  enforceRateLimit(`ai:${viewer.id}`, LIMITS.ai);
  const listing = await loadOwnedListing(viewer, productId);
  const photos = listing.media.filter((m) => m.source_type === "original_photo" && m.storage_path).slice(0, 4);
  if (photos.length === 0) throw new DomainError("Upload at least one photo first.");

  const images = (await Promise.all(photos.map((p) => downloadAsDataUrl(p.storage_bucket ?? "product-media", p.storage_path!))))
    .filter((d): d is string => Boolean(d))
    .map((dataUrl) => ({ dataUrl }));
  const { data: cats } = await db().from("categories").select("slug, name").eq("is_active", true);
  const categories = (cats ?? []) as { slug: string; name: string }[];
  const provider = getAIProvider();

  let schema = listing.schema;
  let category = listing.category;
  // Step 1: identify the category if the owner hasn't chosen one.
  if (!category) {
    const first = sanitizeDraft(await provider.analyzeProduct({ images, categories }), {
      allowedCategories: categories.map((c) => c.slug),
      schema: null,
      provider: provider.name,
      isMock: provider.isMock,
    });
    if (first.category) {
      category = must(await db().from("categories").select("*").eq("slug", first.category).maybeSingle()) as CategoryRow;
      schema = parseCategorySchema(category.schema_definition);
    }
  }
  // Step 2: extract visual attributes against the category schema.
  const raw = await provider.analyzeProduct({
    images,
    categories,
    category: category && schema ? { slug: category.slug, name: category.name, fields: schema.fields } : null,
  });
  const draft = sanitizeDraft(raw, { allowedCategories: categories.map((c) => c.slug), schema, provider: provider.name, isMock: provider.isMock });
  if (!draft.category && category) draft.category = category.slug;

  // Persist only non-null suggestions, clearly marked as AI-suggested until the owner confirms.
  const suggestions = Object.entries(draft.attributes)
    .filter(([, a]) => a.value !== null)
    .map(([key, a]) => ({
      product_id: productId,
      attribute_key: key,
      attribute_value: a.value,
      source: "ai",
      verification_status: "ai_suggested",
      confidence: a.confidence,
      is_private: schema?.fields.find((f) => f.key === key)?.visibility === "private",
    }));
  const confirmedKeys = new Set(listing.attributes.filter((a) => a.verification_status === "owner_confirmed").map((a) => a.attribute_key));
  const fresh = suggestions.filter((s) => !confirmedKeys.has(s.attribute_key));
  if (fresh.length) check(await db().from("product_attributes").upsert(fresh, { onConflict: "product_id,attribute_key" }));
  check(
    await db()
      .from("products")
      .update({ ai_assisted: !provider.isMock, ai_fields_confirmed_at: null, ...(category && !listing.product.category_id ? { category_id: category.id } : {}), wizard_step: Math.max(listing.product.wizard_step, 3) })
      .eq("id", productId),
  );
  await audit(viewer.id, "listing.ai_analyzed", "product", productId, { provider: provider.name, suggested: fresh.length });
  return draft;
}

/** Saves owner-entered attributes. Everything saved here is owner-confirmed. */
export async function saveAttributes(viewer: Viewer, productId: string, input: Record<string, unknown>, basics: { name: string; brand: string | null; model: string | null }) {
  const listing = await loadOwnedListing(viewer, productId);
  if (listing.product.owner_id !== viewer.id) throw new AuthorizationError();
  if (!listing.schema) throw new DomainError("Choose a category first.");
  // Brand and model are edited once (top-level fields) and mirrored into the category attributes.
  const merged: Record<string, unknown> = { ...input };
  if (listing.schema.fields.some((f) => f.key === "brand")) merged.brand = basics.brand;
  if (listing.schema.fields.some((f) => f.key === "model")) merged.model = basics.model;
  const result = validateAttributes(listing.schema, merged, { requireAll: false });
  if (Object.keys(result.errors).length) {
    throw Object.assign(new DomainError("Please check the highlighted fields."), { fieldErrors: result.errors });
  }
  const rows = listing.schema.fields.map((f) => ({
    product_id: productId,
    attribute_key: f.key,
    attribute_value: result.values[f.key],
    source: "owner",
    verification_status: "owner_confirmed",
    confidence: null,
    is_private: f.visibility === "private",
  }));
  check(await db().from("product_attributes").upsert(rows, { onConflict: "product_id,attribute_key" }));
  await updateListing(
    viewer,
    productId,
    { name: basics.name, brand: basics.brand, model: basics.model, ai_fields_confirmed_at: new Date().toISOString() } as Partial<ProductRow>,
    4,
  );
}

export async function generateListingDescription(viewer: Viewer, productId: string): Promise<string> {
  enforceRateLimit(`ai:${viewer.id}`, LIMITS.ai);
  const listing = await loadOwnedListing(viewer, productId);
  const facts: Record<string, string> = {};
  for (const a of listing.attributes) {
    if (a.verification_status !== "owner_confirmed" || a.is_private || a.attribute_value === null) continue;
    const field = listing.schema?.fields.find((f) => f.key === a.attribute_key);
    const v = Array.isArray(a.attribute_value) ? a.attribute_value.join(", ") : typeof a.attribute_value === "boolean" ? (a.attribute_value ? "Yes" : "No") : String(a.attribute_value);
    facts[field?.label ?? a.attribute_key] = field?.unit ? `${v} ${field.unit}` : v;
  }
  if (listing.product.brand) facts.Brand = listing.product.brand;
  if (listing.product.model) facts.Model = listing.product.model;
  if (listing.product.accessories.length) facts["Included accessories"] = listing.product.accessories.join(", ");
  return getAIProvider().generateDescription({
    categoryName: listing.category?.name ?? "General",
    productName: listing.product.name || "Item",
    confirmedFacts: facts,
    condition: listing.product.condition,
    existingDamage: listing.product.existing_damage,
  });
}

export async function readinessFor(listing: OwnedListing): Promise<ReadinessIssue[]> {
  let localityEnabled = false;
  if (listing.product.location_id) {
    const { data } = await db().from("user_addresses").select("localities(is_enabled)").eq("id", listing.product.location_id).maybeSingle();
    localityEnabled = Boolean((data as { localities?: { is_enabled?: boolean } } | null)?.localities?.is_enabled);
  }
  const attributes: Record<string, { status: string; hasValue: boolean }> = {};
  for (const a of listing.attributes) {
    const v = a.attribute_value;
    attributes[a.attribute_key] = { status: a.verification_status, hasValue: v !== null && v !== "" && !(Array.isArray(v) && v.length === 0) };
  }
  const p = listing.product;
  return listingReadiness({
    name: p.name,
    description: p.description,
    categoryActive: Boolean(listing.category?.is_active),
    condition: p.condition,
    photoCount: listing.media.filter((m) => m.source_type === "original_photo").length,
    hasPrice: Boolean(p.price_hour_paise || p.price_day_paise || p.price_week_paise || p.price_month_paise),
    hasLocation: Boolean(p.location_id),
    localityEnabled,
    aiAssisted: p.ai_assisted,
    aiConfirmed: Boolean(p.ai_fields_confirmed_at),
    schema: listing.schema,
    attributes,
  });
}

export async function submitListing(viewer: Viewer, productId: string) {
  const listing = await loadOwnedListing(viewer, productId);
  if (listing.product.owner_id !== viewer.id) throw new AuthorizationError();
  if (!["draft", "changes_requested", "paused"].includes(listing.product.status)) throw new DomainError("This listing has already been submitted.");
  const issues = await readinessFor(listing);
  if (issues.length) throw new DomainError(`Not ready yet: ${issues.map((i) => i.message).join(" ")}`);
  const settings = await getSettings();
  const next = settings.requireListingReview && listing.product.status !== "paused" ? "pending_review" : "published";
  check(
    await db()
      .from("products")
      .update({ status: next, published_at: next === "published" ? new Date().toISOString() : listing.product.published_at, wizard_step: 12 })
      .eq("id", productId),
  );
  if (next === "published") await trackEvent("listing_published", { userId: viewer.id, productId });
  await refreshTemplateVideos(productId, viewer.id);
  await audit(viewer.id, "listing.submitted", "product", productId, { status: next });
  return next;
}

/** Template videos can be rendered before pricing exists (step 5); re-render them with the final details. */
async function refreshTemplateVideos(productId: string, userId: string) {
  const { data: jobs } = await db().from("render_jobs").select("template_id, status").eq("product_id", productId).order("created_at", { ascending: false });
  if (!jobs?.length || jobs.some((j: { status: string }) => j.status === "queued" || j.status === "rendering")) return;
  const templates = [...new Set(jobs.filter((j: { status: string }) => j.status === "succeeded").map((j: { template_id: string }) => j.template_id))];
  if (!templates.length) return;
  const { buildShowcaseProps } = await import("./render");
  const props = await buildShowcaseProps(productId);
  await db().from("render_jobs").insert(templates.map((t) => ({ product_id: productId, requested_by: userId, template_id: t, input_props: props })));
}

export async function setListingPaused(viewer: Viewer, productId: string, paused: boolean) {
  const { product } = await loadOwnedListing(viewer, productId);
  if (product.owner_id !== viewer.id) throw new AuthorizationError();
  if (paused && product.status !== "published") throw new DomainError("Only live listings can be paused.");
  if (!paused && product.status !== "paused") throw new DomainError("This listing is not paused.");
  check(await db().from("products").update({ status: paused ? "paused" : "published" }).eq("id", productId));
}

export async function moderateListing(admin: Viewer, productId: string, decision: "approve" | "reject" | "changes", note: string) {
  if (admin.role !== "admin") throw new AuthorizationError();
  const product = must(await db().from("products").select("id, owner_id, name, status, locality_id").eq("id", productId).maybeSingle()) as Pick<ProductRow, "id" | "owner_id" | "name" | "status" | "locality_id">;
  if (decision !== "approve" && note.trim().length < 5) throw new DomainError("Give the owner a reason.");
  const status = decision === "approve" ? "published" : decision === "reject" ? "rejected" : "changes_requested";
  check(
    await db()
      .from("products")
      .update({ status, moderation_note: note || null, ...(decision === "approve" ? { published_at: new Date().toISOString() } : {}) })
      .eq("id", productId),
  );
  await notify({
    userId: product.owner_id,
    type: `listing_${status}`,
    title: decision === "approve" ? `${product.name} is live` : decision === "reject" ? `${product.name} was not approved` : `Changes requested for ${product.name}`,
    body: note || undefined,
    link: decision === "approve" ? `/products/${productId}` : `/listings/${productId}/edit`,
    external: true,
  });
  if (decision === "approve") await trackEvent("listing_published", { userId: product.owner_id, productId, localityId: product.locality_id });
  await audit(admin.id, `listing.${decision}`, "product", productId, { note });
}
