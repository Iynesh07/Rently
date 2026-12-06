import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseCategorySchema } from "@/lib/domain/categories";
import type { CategoryRow, MediaRow, ProductRow, PublicProfile, SearchResult } from "@/lib/types";

export interface SearchParamsInput {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  q?: string;
  category?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
  conditions?: string[];
  start?: string;
  end?: string;
  minOwnerRating?: number;
  minProductRating?: number;
  withVideo?: boolean;
  delivery?: boolean;
  pincode?: string;
  sort?: "recommended" | "nearest" | "price_asc" | "rating" | "recent";
  limit?: number;
  offset?: number;
  ownerId?: string;
}

export async function searchProducts(p: SearchParamsInput): Promise<{ items: SearchResult[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_products", {
    p_lat: p.lat ?? null,
    p_lng: p.lng ?? null,
    p_radius_km: p.radiusKm ?? 5,
    p_query: p.q?.trim() || null,
    p_category_slug: p.category || null,
    p_min_price: p.minPricePaise ?? null,
    p_max_price: p.maxPricePaise ?? null,
    p_conditions: p.conditions?.length ? p.conditions : null,
    p_start: p.start ?? null,
    p_end: p.end ?? null,
    p_min_owner_rating: p.minOwnerRating ?? null,
    p_min_product_rating: p.minProductRating ?? null,
    p_with_video: p.withVideo ?? false,
    p_delivery: p.delivery ?? false,
    p_locality_id: null,
    p_pincode: p.pincode || null,
    p_sort: p.sort ?? "recommended",
    p_limit: p.limit ?? 24,
    p_offset: p.offset ?? 0,
    p_owner_id: p.ownerId ?? null,
  });
  if (error) {
    console.error("[search] failed", error.message);
    return { items: [], total: 0 };
  }
  const items = (data ?? []) as SearchResult[];
  return { items, total: items[0]?.total_count ?? 0 };
}

export const getCategories = cache(async (activeOnly = true): Promise<CategoryRow[]> => {
  const supabase = await createClient();
  let q = supabase.from("categories").select("*").order("display_order");
  if (activeOnly) q = q.eq("is_active", true);
  const { data } = await q;
  return (data ?? []) as CategoryRow[];
});

export interface ReviewView {
  id: string;
  rating: number;
  criteria: Record<string, number>;
  review_text: string | null;
  review_type: "renter_to_owner" | "owner_to_renter" | "product";
  created_at: string;
  reviewer_id: string;
  reviewer_name: string | null;
}

async function withReviewerNames(rows: Omit<ReviewView, "reviewer_name">[]): Promise<ReviewView[]> {
  const ids = [...new Set(rows.map((r) => r.reviewer_id))];
  if (ids.length === 0) return [];
  const { data } = await createAdminClient().from("public_profiles").select("id, display_name").in("id", ids);
  const names = new Map((data ?? []).map((p: { id: string; display_name: string }) => [p.id, p.display_name]));
  return rows.map((r) => ({ ...r, reviewer_name: names.get(r.reviewer_id) ?? "Rently member" }));
}

export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  const { data } = await createAdminClient().from("public_profiles").select("*").eq("id", userId).maybeSingle();
  return (data as PublicProfile) ?? null;
}

export async function getReputation(userId: string) {
  const admin = createAdminClient();
  const [{ data: owner }, { data: renter }] = await Promise.all([
    admin.from("owner_reputation").select("*").eq("user_id", userId).maybeSingle(),
    admin.from("renter_reputation").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  return {
    owner: (owner ?? { completed_rentals: 0, avg_rating: null, review_count: 0 }) as { completed_rentals: number; avg_rating: number | null; review_count: number },
    renter: (renter ?? { completed_rentals: 0, avg_rating: null, review_count: 0, on_time_return_rate: null }) as {
      completed_rentals: number;
      avg_rating: number | null;
      review_count: number;
      on_time_return_rate: number | null;
    },
  };
}

export async function getReviewsFor(target: { revieweeId?: string; productId?: string; type: ReviewView["review_type"] }, limit = 10) {
  let q = createAdminClient()
    .from("reviews")
    .select("id, rating, criteria, review_text, review_type, created_at, reviewer_id")
    .eq("review_type", target.type)
    .eq("is_hidden", false)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (target.revieweeId) q = q.eq("reviewee_id", target.revieweeId);
  if (target.productId) q = q.eq("product_id", target.productId);
  const { data } = await q;
  return withReviewerNames((data ?? []) as Omit<ReviewView, "reviewer_name">[]);
}

/** Real reviews with substance, for the landing page. Returns [] until genuine reviews exist. */
export async function getFeaturedReviews(limit = 3) {
  const { data } = await createAdminClient()
    .from("reviews")
    .select("id, rating, criteria, review_text, review_type, created_at, reviewer_id")
    .in("review_type", ["renter_to_owner", "product"])
    .eq("is_hidden", false)
    .gte("rating", 4)
    .not("review_text", "is", null)
    .order("created_at", { ascending: false })
    .limit(20);
  const rows = ((data ?? []) as Omit<ReviewView, "reviewer_name">[]).filter((r) => (r.review_text ?? "").length >= 40).slice(0, limit);
  return withReviewerNames(rows);
}

export interface ProductDetail {
  product: ProductRow;
  category: CategoryRow | null;
  media: MediaRow[];
  attributes: { key: string; label: string; value: unknown; unit?: string; type: string; group: string; source: string; verification: string }[];
  owner: PublicProfile | null;
  ownerRep: Awaited<ReturnType<typeof getReputation>>["owner"];
  productRep: { completed_rentals: number; avg_rating: number | null; review_count: number };
  locality: string | null;
  documentedHandovers: number;
}

export async function getProductDetail(id: string, viewer: { id: string; role: string } | null): Promise<ProductDetail | null> {
  const admin = createAdminClient();
  const { data: product } = await admin.from("products").select("*").eq("id", id).maybeSingle();
  if (!product) return null;
  const p = product as ProductRow;
  const isOwner = viewer?.id === p.owner_id;
  if (p.status !== "published" && !isOwner && viewer?.role !== "admin") return null;

  const [{ data: category }, { data: media }, { data: attrs }, owner, rep, { data: prodRep }, { data: loc }, { count: handovers }] = await Promise.all([
    p.category_id ? admin.from("categories").select("*").eq("id", p.category_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("product_media").select("*").eq("product_id", id).order("display_order").order("created_at"),
    admin.from("product_attributes").select("attribute_key, attribute_value, source, verification_status, is_private").eq("product_id", id),
    getPublicProfile(p.owner_id),
    getReputation(p.owner_id),
    admin.from("product_reputation").select("*").eq("product_id", id).maybeSingle(),
    p.locality_id ? admin.from("localities").select("name").eq("id", p.locality_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("handover_records").select("id, bookings!inner(product_id)", { count: "exact", head: true }).eq("bookings.product_id", id),
  ]);

  const schema = category ? parseCategorySchema((category as CategoryRow).schema_definition) : null;
  const attributes = ((attrs ?? []) as { attribute_key: string; attribute_value: unknown; source: string; verification_status: string; is_private: boolean }[])
    // Private attributes (e.g. registration numbers) and unconfirmed AI suggestions are never public.
    .filter((a) => (isOwner || !a.is_private) && (isOwner || a.verification_status !== "ai_suggested") && a.attribute_value !== null)
    .map((a) => {
      const f = schema?.fields.find((x) => x.key === a.attribute_key);
      return { key: a.attribute_key, label: f?.label ?? a.attribute_key, value: a.attribute_value, unit: f?.unit, type: f?.type ?? "text", group: f?.group ?? "Details", source: a.source, verification: a.verification_status };
    })
    .sort((a, b) => (schema?.fields.findIndex((f) => f.key === a.key) ?? 0) - (schema?.fields.findIndex((f) => f.key === b.key) ?? 0));

  return {
    product: p,
    category: (category as CategoryRow) ?? null,
    media: (media ?? []) as MediaRow[],
    attributes,
    owner,
    ownerRep: rep.owner,
    productRep: (prodRep ?? { completed_rentals: 0, avg_rating: null, review_count: 0 }) as ProductDetail["productRep"],
    locality: (loc as { name: string } | null)?.name ?? null,
    documentedHandovers: handovers ?? 0,
  };
}
