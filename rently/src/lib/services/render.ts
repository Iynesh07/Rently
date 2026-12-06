import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { check, must } from "@/lib/db";
import { DomainError } from "@/lib/action-result";
import { AuthorizationError, type Viewer } from "@/lib/auth";
import { formatAttributeValue, parseCategorySchema } from "@/lib/domain/categories";
import { formatINR, UNIT_LABEL } from "@/lib/domain/pricing";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { CONDITION_LABEL, type CategoryRow, type MediaRow, type ProductRow } from "@/lib/types";
import { ShowcasePropsSchema, TEMPLATE_IDS, type ShowcaseProps, type TemplateId } from "@/remotion/schema";

const db = () => createAdminClient();

/** Builds template props strictly from owner-confirmed, public listing data and real photos. */
export async function buildShowcaseProps(productId: string): Promise<ShowcaseProps> {
  const product = must(await db().from("products").select("*").eq("id", productId).maybeSingle()) as ProductRow;
  const [{ data: category }, { data: media }, { data: attrs }, { data: locality }] = await Promise.all([
    db().from("categories").select("*").eq("id", product.category_id).maybeSingle(),
    db().from("product_media").select("*").eq("product_id", productId).eq("source_type", "original_photo").order("display_order"),
    db().from("product_attributes").select("attribute_key, attribute_value").eq("product_id", productId).eq("verification_status", "owner_confirmed").eq("is_private", false),
    product.locality_id ? db().from("localities").select("name").eq("id", product.locality_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const schema = category ? parseCategorySchema((category as CategoryRow).schema_definition) : null;
  const specs: { label: string; value: string }[] = [];
  const measurements: { label: string; value: string }[] = [];
  let fitInfo: string | null = null;
  for (const a of (attrs ?? []) as { attribute_key: string; attribute_value: unknown }[]) {
    const field = schema?.fields.find((f) => f.key === a.attribute_key);
    if (!field || a.attribute_value === null || field.type === "textarea") continue;
    const row = { label: field.label, value: formatAttributeValue(field, a.attribute_value).slice(0, 120) };
    if (field.key === "fit") fitInfo = `${row.value} fit`;
    else if (field.unit === "cm") measurements.push(row);
    else specs.push(row);
  }
  const unitPrice = product.rental_price_paise ?? product.price_day_paise;
  const defects = (product.existing_damage ?? "")
    .split(/[\n;.]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2 && !/^none$/i.test(s));

  return ShowcasePropsSchema.parse({
    productName: product.name || "Untitled item",
    brand: product.brand,
    model: product.model,
    categoryName: (category as CategoryRow | null)?.name ?? "Rental",
    conditionLabel: product.condition ? CONDITION_LABEL[product.condition] : null,
    priceLabel: unitPrice ? `${formatINR(unitPrice)} / ${UNIT_LABEL[product.rental_unit]}` : "See listing for price",
    depositLabel: product.security_deposit_paise > 0 ? `${formatINR(product.security_deposit_paise)} refundable` : null,
    localityLabel: (locality as { name: string } | null)?.name ?? null,
    images: ((media ?? []) as MediaRow[]).map((m) => m.media_url).filter((u) => /^https?:\/\//.test(u)).slice(0, 8),
    specs: specs.slice(0, 8),
    accessories: product.accessories.slice(0, 8),
    defects: defects.slice(0, 6),
    measurements: measurements.slice(0, 6),
    fitInfo,
    availabilityLabel: null,
  });
}

export async function requestRender(viewer: Viewer, productId: string, templateId: string) {
  enforceRateLimit(`render:${viewer.id}`, LIMITS.render);
  if (!TEMPLATE_IDS.includes(templateId as TemplateId)) throw new DomainError("Unknown template.");
  const product = must(await db().from("products").select("owner_id").eq("id", productId).maybeSingle()) as { owner_id: string };
  if (product.owner_id !== viewer.id) throw new AuthorizationError();
  const { count } = await db().from("render_jobs").select("id", { count: "exact", head: true }).eq("product_id", productId).in("status", ["queued", "rendering"]);
  if ((count ?? 0) > 0) throw new DomainError("A video is already rendering for this listing.");
  const props = await buildShowcaseProps(productId);
  if (props.images.length === 0) throw new DomainError("Upload photos before generating a video.");
  const job = must(
    await db().from("render_jobs").insert({ product_id: productId, requested_by: viewer.id, template_id: templateId, input_props: props }).select("id").single(),
  ) as { id: string };
  return job.id;
}

export async function retryRender(viewer: Viewer, jobId: string) {
  const job = must(await db().from("render_jobs").select("id, product_id, status, requested_by").eq("id", jobId).maybeSingle()) as { id: string; product_id: string; status: string; requested_by: string };
  if (job.requested_by !== viewer.id) throw new AuthorizationError();
  if (job.status !== "failed") throw new DomainError("Only failed renders can be retried.");
  const props = await buildShowcaseProps(job.product_id);
  check(await db().from("render_jobs").update({ status: "queued", progress: 0, error: null, input_props: props, locked_at: null }).eq("id", jobId));
}
