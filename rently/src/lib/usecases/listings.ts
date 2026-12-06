import "server-only";
import { z } from "zod";
import { AuthorizationError, type Viewer } from "@/lib/auth";
import { DomainError } from "@/lib/action-result";
import * as listings from "@/lib/services/listings";
import { requestRender, retryRender } from "@/lib/services/render";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMapsProvider } from "@/lib/maps/provider";
import { getLocalities } from "@/lib/location";
import { rupeesToPaise } from "@/lib/domain/pricing";
import type { ProductRow } from "@/lib/types";

// Listing use-cases shared by web server actions and the mobile REST API.

const uuid = z.string().uuid();
const money = z.union([z.string(), z.number()]).transform((v) => rupeesToPaise(v));
const db = () => createAdminClient();

function ensureActive(viewer: Viewer) {
  if (viewer.accountStatus !== "active") throw new AuthorizationError("Your account is suspended. Contact support to appeal.");
}

export async function startListing(viewer: Viewer) {
  ensureActive(viewer);
  const { data: biz } = await db().from("businesses").select("id").eq("owner_id", viewer.id).maybeSingle();
  return listings.createDraft(viewer, biz?.id ?? null);
}

export async function deleteMedia(viewer: Viewer, productId: string, mediaId: string) {
  ensureActive(viewer);
  const listing = await listings.loadOwnedListing(viewer, uuid.parse(productId));
  if (listing.product.owner_id !== viewer.id) throw new AuthorizationError();
  const media = listing.media.find((m) => m.id === mediaId);
  if (!media) throw new DomainError("Media not found.");
  await db().from("product_media").delete().eq("id", mediaId);
  if (media.storage_bucket && media.storage_path) await db().storage.from(media.storage_bucket).remove([media.storage_path]);
}

export async function setCategory(viewer: Viewer, productId: string, categoryId: string) {
  ensureActive(viewer);
  const { data: cat } = await db().from("categories").select("id, is_active").eq("id", uuid.parse(categoryId)).maybeSingle();
  if (!cat?.is_active) throw new DomainError("This category is not open for rentals yet.");
  await listings.updateListing(viewer, uuid.parse(productId), { category_id: cat.id } as Partial<ProductRow>, 2);
}

export async function analyzePhotos(viewer: Viewer, productId: string) {
  ensureActive(viewer);
  return listings.analyzeListingPhotos(viewer, uuid.parse(productId));
}

export const DetailsSchema = z.object({
  name: z.string().trim().min(3, "Name is too short").max(140),
  brand: z.string().trim().max(80).optional().nullable().transform((v) => v || null),
  model: z.string().trim().max(80).optional().nullable().transform((v) => v || null),
  attributes: z.record(z.string(), z.unknown()),
  accessories: z.array(z.string().trim().min(1).max(80)).max(20),
  productAgeMonths: z.coerce.number().int().min(0).max(600).nullable(),
  originalValue: money,
  estimatedValue: money,
});

export async function saveDetails(viewer: Viewer, productId: string, input: z.input<typeof DetailsSchema>) {
  ensureActive(viewer);
  const d = DetailsSchema.parse(input);
  await listings.saveAttributes(viewer, uuid.parse(productId), d.attributes, { name: d.name, brand: d.brand, model: d.model });
  await listings.updateListing(
    viewer,
    productId,
    { accessories: d.accessories, product_age_months: d.productAgeMonths, original_value_paise: d.originalValue, estimated_value_paise: d.estimatedValue } as Partial<ProductRow>,
    4,
  );
}

export const ConditionSchema = z.object({
  condition: z.enum(["new", "like_new", "good", "fair", "worn"]),
  existingDamage: z.string().trim().max(1000),
});

export async function saveCondition(viewer: Viewer, productId: string, input: z.input<typeof ConditionSchema>) {
  ensureActive(viewer);
  const d = ConditionSchema.parse(input);
  await listings.updateListing(viewer, uuid.parse(productId), { condition: d.condition, existing_damage: d.existingDamage || null } as Partial<ProductRow>, 6);
}

export const PricingSchema = z
  .object({
    hour: money,
    day: money,
    week: money,
    month: money,
    primaryUnit: z.enum(["hour", "day", "week", "month"]),
    minHours: z.coerce.number().int().min(1).max(8760),
    maxHours: z.coerce.number().int().min(1).max(8760),
    lateFee: money,
  })
  .refine((d) => d.maxHours >= d.minHours, { message: "Maximum must be at least the minimum", path: ["maxHours"] })
  .refine((d) => d[d.primaryUnit] !== null && (d[d.primaryUnit] ?? 0) > 0, { message: "Set a price for the main unit", path: ["primaryUnit"] });

export async function savePricing(viewer: Viewer, productId: string, input: z.input<typeof PricingSchema>) {
  ensureActive(viewer);
  const d = PricingSchema.parse(input);
  const listing = await listings.loadOwnedListing(viewer, uuid.parse(productId));
  const allowed = new Set(listing.category?.pricing_units ?? ["day"]);
  const price = (u: "hour" | "day" | "week" | "month") => (allowed.has(u) && d[u] && d[u]! > 0 ? d[u] : null);
  if (!allowed.has(d.primaryUnit)) throw new DomainError("That pricing unit is not supported for this category.");
  await listings.updateListing(
    viewer,
    productId,
    {
      price_hour_paise: price("hour"),
      price_day_paise: price("day"),
      price_week_paise: price("week"),
      price_month_paise: price("month"),
      rental_unit: d.primaryUnit,
      rental_price_paise: price(d.primaryUnit),
      min_duration_hours: d.minHours,
      max_duration_hours: d.maxHours,
      late_fee_per_day_paise: d.lateFee ?? 0,
    } as Partial<ProductRow>,
    7,
  );
}

export const BlockSchema = z.object({
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["blocked", "maintenance"]),
  note: z.string().max(200).optional(),
});

export async function addBlock(viewer: Viewer, productId: string, input: z.input<typeof BlockSchema>) {
  ensureActive(viewer);
  const d = BlockSchema.parse(input);
  if (d.end < d.start) throw new DomainError("End date must be after the start date.");
  await listings.loadOwnedListing(viewer, uuid.parse(productId));
  const { error } = await db()
    .from("product_availability")
    .insert({ product_id: productId, start_at: `${d.start}T00:00:00+05:30`, end_at: `${d.end}T23:59:59+05:30`, availability_status: d.status, note: d.note ?? null });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  await listings.updateListing(viewer, productId, {}, 8);
}

export async function removeBlock(viewer: Viewer, productId: string, blockId: string) {
  ensureActive(viewer);
  await listings.loadOwnedListing(viewer, uuid.parse(productId));
  await db().from("product_availability").delete().eq("id", uuid.parse(blockId)).eq("product_id", productId);
}

export const DepositSchema = z.object({
  deposit: money,
  cleaningFee: money,
  cleaningResponsibility: z.enum(["owner", "renter", "platform_partner"]),
});

export async function saveDeposit(viewer: Viewer, productId: string, input: z.input<typeof DepositSchema>) {
  ensureActive(viewer);
  const d = DepositSchema.parse(input);
  await listings.updateListing(
    viewer,
    uuid.parse(productId),
    { security_deposit_paise: d.deposit ?? 0, cleaning_fee_paise: d.cleaningFee ?? 0, cleaning_responsibility: d.cleaningResponsibility } as Partial<ProductRow>,
    9,
  );
}

export const PickupSchema = z.object({
  addressId: z.string().uuid().nullable(),
  newAddress: z
    .object({
      label: z.string().trim().min(1).max(40),
      addressLine: z.string().trim().min(5, "Enter the street address").max(300),
      landmark: z.string().trim().max(120).optional().nullable(),
      localityId: z.string().uuid(),
      pincode: z.string().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit PIN code"),
      lat: z.number().min(-90).max(90).nullable(),
      lng: z.number().min(-180).max(180).nullable(),
    })
    .nullable(),
  fulfilment: z.array(z.enum(["renter_pickup", "owner_delivery", "platform_delivery", "partner_delivery"])).min(1, "Choose at least one option"),
  deliveryFee: money,
  cancellationPolicy: z.enum(["flexible", "moderate", "strict"]),
});

export async function savePickup(viewer: Viewer, productId: string, input: z.input<typeof PickupSchema>) {
  ensureActive(viewer);
  const d = PickupSchema.parse(input);
  await listings.loadOwnedListing(viewer, uuid.parse(productId));
  let addressId = d.addressId;
  if (!addressId && d.newAddress) {
    const a = d.newAddress;
    const locality = (await getLocalities()).find((l) => l.id === a.localityId);
    if (!locality) throw new DomainError("Choose a neighbourhood.");
    if (!locality.is_enabled) throw new DomainError(`Rently is not live in ${locality.name} yet.`);
    if (!locality.pincodes.includes(a.pincode)) throw new DomainError(`PIN ${a.pincode} is not part of ${locality.name}.`);
    let lat = a.lat;
    let lng = a.lng;
    if (lat === null || lng === null) {
      const geo = await getMapsProvider().geocode(`${a.addressLine}, ${locality.name}, Chennai ${a.pincode}`);
      lat = geo?.lat ?? locality.lat;
      lng = geo?.lng ?? locality.lng;
    }
    const { data, error } = await db().rpc("upsert_user_address", {
      p_user_id: viewer.id,
      p_address_id: null,
      p_label: a.label,
      p_address_line: a.addressLine,
      p_landmark: a.landmark ?? null,
      p_locality_id: a.localityId,
      p_pincode: a.pincode,
      p_lat: lat,
      p_lng: lng,
      p_is_default: true,
    });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    addressId = data as string;
  }
  if (!addressId) throw new DomainError("Choose or add a pickup location.");
  const { data: own } = await db().from("user_addresses").select("id").eq("id", addressId).eq("user_id", viewer.id).maybeSingle();
  if (!own) throw new AuthorizationError();
  await listings.updateListing(
    viewer,
    productId,
    {
      location_id: addressId,
      fulfilment_options: d.fulfilment,
      delivery_fee_paise: d.fulfilment.some((f) => f !== "renter_pickup") ? (d.deliveryFee ?? 0) : 0,
      cancellation_policy: d.cancellationPolicy,
    } as Partial<ProductRow>,
    10,
  );
}

export async function generateDescription(viewer: Viewer, productId: string) {
  ensureActive(viewer);
  return listings.generateListingDescription(viewer, uuid.parse(productId));
}

export async function saveDescription(viewer: Viewer, productId: string, description: string) {
  ensureActive(viewer);
  await listings.updateListing(viewer, uuid.parse(productId), { description: z.string().trim().max(4000).parse(description) } as Partial<ProductRow>, 11);
}

export async function submitListing(viewer: Viewer, productId: string) {
  ensureActive(viewer);
  return listings.submitListing(viewer, uuid.parse(productId));
}

export async function pauseListing(viewer: Viewer, productId: string, paused: boolean) {
  ensureActive(viewer);
  await listings.setListingPaused(viewer, uuid.parse(productId), paused);
}

export async function deleteDraft(viewer: Viewer, productId: string) {
  ensureActive(viewer);
  const listing = await listings.loadOwnedListing(viewer, uuid.parse(productId));
  if (listing.product.owner_id !== viewer.id || listing.product.status !== "draft") throw new DomainError("Only drafts can be deleted.");
  const paths = listing.media.filter((m) => m.storage_bucket === "product-media" && m.storage_path).map((m) => m.storage_path!);
  if (paths.length) await db().storage.from("product-media").remove(paths);
  await db().from("products").delete().eq("id", productId);
}

export async function startRender(viewer: Viewer, productId: string, templateId: string) {
  ensureActive(viewer);
  return requestRender(viewer, uuid.parse(productId), templateId);
}

export async function retryRenderJob(viewer: Viewer, jobId: string) {
  ensureActive(viewer);
  await retryRender(viewer, uuid.parse(jobId));
}
