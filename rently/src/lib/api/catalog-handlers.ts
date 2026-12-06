import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLocalities } from "@/lib/location";
import { getSettings } from "@/lib/settings";
import { getPaymentProvider } from "@/lib/payments/provider";
import { getAIProvider } from "@/lib/ai/provider";
import { getProductDetail, getPublicProfile, getReputation, getReviewsFor, searchProducts } from "@/lib/queries";
import { parseCategorySchema } from "@/lib/domain/categories";
import { calculateQuote, CANCELLATION_COPY, rupeesToPaise, type FulfilmentMethod, type PricedProduct } from "@/lib/domain/pricing";
import { haversineKm } from "@/lib/domain/geo";
import { CONDITION_LABEL, type CategoryRow, type ProductRow } from "@/lib/types";
import { trackEvent } from "@/lib/audit";
import { TEMPLATE_IDS, TEMPLATE_META } from "@/remotion/schema";
import { ApiError, type ApiCtx } from "./core";

const db = () => createAdminClient();
const num = (v: string | null) => (v === null || v === "" || Number.isNaN(Number(v)) ? undefined : Number(v));

export async function config() {
  const [localities, { data: cats }, settings] = await Promise.all([getLocalities(), db().from("categories").select("*").order("display_order"), getSettings()]);
  const payment = getPaymentProvider();
  const ai = getAIProvider();
  return {
    api_version: 1,
    localities: localities.map((l) => ({ id: l.id, name: l.name, slug: l.slug, city: l.city, pincodes: l.pincodes, radius_km: Number(l.radius_km), is_enabled: l.is_enabled, lat: l.lat, lng: l.lng })),
    categories: ((cats ?? []) as CategoryRow[]).map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      icon: c.icon,
      is_active: c.is_active,
      requires_admin_enablement: c.requires_admin_enablement,
      regulatory_notes: c.regulatory_notes,
      pricing_units: c.pricing_units,
      cleaning_supported: c.cleaning_supported,
      fields: parseCategorySchema(c.schema_definition).fields,
    })),
    fees: { commission_percent: settings.commissionPercent, service_fee_percent: settings.serviceFeePercent },
    require_listing_review: settings.requireListingReview,
    launch_message: settings.launchMessage,
    payment: { provider: payment.name, sandbox: payment.isSandbox },
    ai: { provider: ai.name, configured: !ai.isMock },
    cancellation_policies: CANCELLATION_COPY,
    conditions: CONDITION_LABEL,
    video_templates: TEMPLATE_IDS.map((id) => ({ id, label: TEMPLATE_META[id].label, description: TEMPLATE_META[id].description })),
  };
}

export async function resolveLocation(ctx: ApiCtx) {
  const d = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).parse(ctx.body);
  const { data } = await db().rpc("locality_for_point", { p_lat: d.lat, p_lng: d.lng });
  const hit = (data as { id: string; name: string; is_enabled: boolean; distance_km: number }[] | null)?.[0];
  if (!hit || !hit.is_enabled) return { in_service_area: false, locality: null, message: (await getSettings()).launchMessage };
  return { in_service_area: true, locality: { id: hit.id, name: hit.name }, message: null };
}

export async function listProducts(ctx: ApiCtx) {
  const q = ctx.query;
  const page = Math.max(1, num(q.get("page")) ?? 1);
  const pageSize = Math.min(40, Math.max(1, num(q.get("page_size")) ?? 20));
  const start = q.get("start");
  const end = q.get("end");
  const validDates = !!start && !!end && /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && end > start;
  const sort = q.get("sort");
  const search = q.get("q")?.slice(0, 80) ?? "";
  const { items, total } = await searchProducts({
    lat: num(q.get("lat")),
    lng: num(q.get("lng")),
    radiusKm: num(q.get("radius_km")) ?? (q.get("lat") ? 5 : undefined),
    q: search,
    category: q.get("category") ?? undefined,
    minPricePaise: rupeesToPaise(q.get("min_price")) ?? undefined,
    maxPricePaise: rupeesToPaise(q.get("max_price")) ?? undefined,
    conditions: q.get("conditions")?.split(",").filter((c) => c in CONDITION_LABEL),
    start: validDates ? `${start}T00:00:00+05:30` : undefined,
    end: validDates ? `${end}T23:59:59+05:30` : undefined,
    minOwnerRating: num(q.get("owner_rating")),
    minProductRating: num(q.get("product_rating")),
    withVideo: q.get("video") === "1",
    delivery: q.get("delivery") === "1",
    pincode: /^[1-9]\d{5}$/.test(q.get("pincode") ?? "") ? q.get("pincode")! : undefined,
    sort: (["recommended", "nearest", "price_asc", "rating", "recent"] as const).find((s) => s === sort) ?? "recommended",
    limit: pageSize,
    offset: (page - 1) * pageSize,
    ownerId: z.string().uuid().safeParse(q.get("owner_id")).data,
  });
  if (search || q.get("category")) void trackEvent("search", { userId: ctx.viewer?.id, metadata: { q: search, category: q.get("category"), results: total, client: "android" } });
  return { items, total: Number(total), page, page_size: pageSize, has_more: page * pageSize < Number(total) };
}

function publicProduct(p: ProductRow, isOwner: boolean, approx: { lat: number; lng: number } | undefined) {
  const { location_id: _loc, moderation_note, ...rest } = p;
  const { search_vector: _sv, approx_location: _al, ...clean } = rest as typeof rest & { search_vector?: unknown; approx_location?: unknown };
  return { ...clean, approx_lat: approx?.lat ?? null, approx_lng: approx?.lng ?? null, moderation_note: isOwner ? moderation_note : null };
}

export async function productDetail(ctx: ApiCtx) {
  const id = z.string().uuid().parse(ctx.params.id);
  const viewer = ctx.viewer;
  const detail = await getProductDetail(id, viewer);
  if (!detail) throw new ApiError(404, "This listing is not available.", "not_found");
  const p = detail.product;
  const isOwner = viewer?.id === p.owner_id;
  const horizon = new Date(Date.now() + 90 * 86400_000).toISOString();
  const [productReviews, ownerReviews, { data: busy }, { data: point }] = await Promise.all([
    getReviewsFor({ productId: id, type: "product" }, 10),
    getReviewsFor({ revieweeId: p.owner_id, type: "renter_to_owner" }, 5),
    db().rpc("product_busy_ranges", { p_product_id: id, p_from: new Date().toISOString(), p_to: horizon }),
    db().rpc("product_approx_point", { p_product_id: id }),
  ]);
  const approx = (point as { lat: number; lng: number }[] | null)?.[0];
  const lat = num(ctx.query.get("lat"));
  const lng = num(ctx.query.get("lng"));
  const distance = approx && lat !== undefined && lng !== undefined ? Math.round(haversineKm({ lat, lng }, approx) * 10) / 10 : null;
  if (p.status === "published" && !isOwner) {
    await db().rpc("increment_product_view", { p_product_id: id });
    void trackEvent("product_view", { userId: viewer?.id, productId: id, localityId: p.locality_id, metadata: { client: "android" } });
  }
  return {
    product: publicProduct(p, isOwner, approx),
    category: detail.category ? { id: detail.category.id, name: detail.category.name, slug: detail.category.slug, regulatory_notes: detail.category.regulatory_notes } : null,
    media: detail.media.map((m) => ({ id: m.id, media_type: m.media_type, source_type: m.source_type, media_url: m.media_url, thumbnail_url: m.thumbnail_url, caption: m.caption, display_order: m.display_order })),
    attributes: detail.attributes,
    owner: detail.owner,
    owner_reputation: detail.ownerRep,
    product_reputation: detail.productRep,
    locality: detail.locality,
    distance_km: distance,
    documented_handovers: detail.documentedHandovers,
    busy: busy ?? [],
    product_reviews: productReviews,
    owner_reviews: ownerReviews,
    cancellation_copy: CANCELLATION_COPY[p.cancellation_policy],
    is_owner: isOwner,
  };
}

export async function similarProducts(ctx: ApiCtx) {
  const id = z.string().uuid().parse(ctx.params.id);
  const { data: p } = await db().from("products").select("category_id, categories(slug)").eq("id", id).maybeSingle();
  const slug = (p as { categories?: { slug?: string } } | null)?.categories?.slug;
  if (!slug) return { items: [] };
  const { items } = await searchProducts({ category: slug, sort: "recommended", limit: 9, lat: num(ctx.query.get("lat")), lng: num(ctx.query.get("lng")), radiusKm: 15 });
  return { items: items.filter((i) => i.id !== id).slice(0, 8) };
}

export async function quote(ctx: ApiCtx) {
  const id = z.string().uuid().parse(ctx.params.id);
  const d = z
    .object({ start: z.string().datetime({ offset: true }), end: z.string().datetime({ offset: true }), fulfilment: z.enum(["renter_pickup", "owner_delivery", "platform_delivery", "partner_delivery"]) })
    .parse(ctx.body);
  const { data: p } = await db().from("products").select("*").eq("id", id).eq("status", "published").maybeSingle();
  if (!p) throw new ApiError(404, "This listing is not available.", "not_found");
  const settings = await getSettings();
  const q = calculateQuote(p as PricedProduct, new Date(d.start), new Date(d.end), d.fulfilment as FulfilmentMethod, {
    commissionPercent: settings.commissionPercent,
    serviceFeePercent: settings.serviceFeePercent,
  });
  const { data: available } = await db().rpc("product_is_available", { p_product_id: id, p_start: d.start, p_end: d.end });
  return {
    available: Boolean(available),
    unit: q.unit,
    units: q.units,
    unit_price_paise: q.unitPricePaise,
    rental_paise: q.rentalPaise,
    service_fee_paise: q.serviceFeePaise,
    delivery_fee_paise: q.deliveryFeePaise,
    cleaning_fee_paise: q.cleaningFeePaise,
    deposit_paise: q.depositPaise,
    charges_paise: q.chargesPaise,
    total_payable_paise: q.totalPayablePaise,
    lines: q.lines.map((l) => ({ key: l.key, label: l.label, amount_paise: l.amountPaise, refundable: Boolean(l.refundable) })),
  };
}

export async function publicUser(ctx: ApiCtx) {
  const id = z.string().uuid().parse(ctx.params.id);
  const profile = await getPublicProfile(id);
  if (!profile) throw new ApiError(404, "Member not found.", "not_found");
  const [rep, asOwner, asRenter, listings] = await Promise.all([
    getReputation(id),
    getReviewsFor({ revieweeId: id, type: "renter_to_owner" }, 10),
    getReviewsFor({ revieweeId: id, type: "owner_to_renter" }, 10),
    searchProducts({ ownerId: id, sort: "recent", limit: 20 }),
  ]);
  return { profile, owner_reputation: rep.owner, renter_reputation: rep.renter, reviews_as_owner: asOwner, reviews_as_renter: asRenter, listings: listings.items };
}
