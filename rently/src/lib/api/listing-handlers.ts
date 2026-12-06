import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import * as uc from "@/lib/usecases/listings";
import { loadOwnedListing, readinessFor } from "@/lib/services/listings";
import { buildShowcaseProps } from "@/lib/services/render";
import { ApiError, requireUser, type ApiCtx } from "./core";

const db = () => createAdminClient();
const id = (ctx: ApiCtx, k = "id") => z.string().uuid().parse(ctx.params[k]);

export async function myListings(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const { data } = await db()
    .from("products")
    .select("id, name, status, rental_price_paise, rental_unit, view_count, updated_at, wizard_step, moderation_note, product_media(media_url, source_type, display_order)")
    .eq("owner_id", v.id)
    .neq("status", "archived")
    .order("updated_at", { ascending: false });
  return {
    items: (data ?? []).map((p: { product_media: { media_url: string; source_type: string; display_order: number }[] } & Record<string, unknown>) => {
      const { product_media, ...rest } = p;
      const cover = product_media.filter((m) => m.source_type === "original_photo").sort((a, b) => a.display_order - b.display_order)[0];
      return { ...rest, cover_url: cover?.media_url ?? null };
    }),
  };
}

export async function createListing(ctx: ApiCtx) {
  return { id: await uc.startListing(requireUser(ctx)) };
}

export async function getListing(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const listing = await loadOwnedListing(v, id(ctx));
  if (listing.product.owner_id !== v.id) throw new ApiError(403, "Not your listing.", "forbidden");
  const pid = listing.product.id;
  const [issues, { data: addresses }, { data: blocks }, { data: jobs }, showcase] = await Promise.all([
    readinessFor(listing),
    db().from("user_addresses").select("id, label, address_line, landmark, pincode, locality_id, is_default").eq("user_id", v.id).order("created_at"),
    db().from("product_availability").select("id, start_at, end_at, availability_status, note").eq("product_id", pid).order("start_at"),
    db().from("render_jobs").select("id, template_id, status, progress, error, created_at, finished_at").eq("product_id", pid).order("created_at", { ascending: false }).limit(10),
    buildShowcaseProps(pid).catch(() => null),
  ]);
  return {
    product: listing.product,
    category: listing.category ? { id: listing.category.id, name: listing.category.name, slug: listing.category.slug, pricing_units: listing.category.pricing_units, cleaning_supported: listing.category.cleaning_supported } : null,
    fields: listing.schema?.fields ?? [],
    media: listing.media,
    attributes: listing.attributes,
    issues,
    addresses: addresses ?? [],
    blocks: blocks ?? [],
    render_jobs: jobs ?? [],
    showcase_ready: Boolean(showcase && showcase.images.length > 0),
  };
}

const Section = z.enum(["category", "details", "condition", "pricing", "deposit", "pickup", "description"]);

export async function updateListing(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const pid = id(ctx);
  const section = Section.parse(ctx.body.section);
  const data = (ctx.body.data ?? {}) as Record<string, unknown>;
  switch (section) {
    case "category":
      await uc.setCategory(v, pid, String(data.categoryId ?? ""));
      break;
    case "details":
      await uc.saveDetails(v, pid, data as never);
      break;
    case "condition":
      await uc.saveCondition(v, pid, data as never);
      break;
    case "pricing":
      await uc.savePricing(v, pid, data as never);
      break;
    case "deposit":
      await uc.saveDeposit(v, pid, data as never);
      break;
    case "pickup":
      await uc.savePickup(v, pid, data as never);
      break;
    case "description":
      await uc.saveDescription(v, pid, String(data.description ?? ""));
      break;
  }
  return { ok: true };
}

export async function analyze(ctx: ApiCtx) {
  return uc.analyzePhotos(requireUser(ctx), id(ctx));
}

export async function describe(ctx: ApiCtx) {
  return { description: await uc.generateDescription(requireUser(ctx), id(ctx)) };
}

export async function submit(ctx: ApiCtx) {
  return { status: await uc.submitListing(requireUser(ctx), id(ctx)) };
}

export async function pause(ctx: ApiCtx) {
  await uc.pauseListing(requireUser(ctx), id(ctx), z.boolean().parse(ctx.body.paused));
  return { ok: true };
}

export async function remove(ctx: ApiCtx) {
  await uc.deleteDraft(requireUser(ctx), id(ctx));
  return { ok: true };
}

export async function addBlock(ctx: ApiCtx) {
  await uc.addBlock(requireUser(ctx), id(ctx), ctx.body as never);
  return { ok: true };
}

export async function removeBlock(ctx: ApiCtx) {
  await uc.removeBlock(requireUser(ctx), id(ctx), id(ctx, "blockId"));
  return { ok: true };
}

export async function removeMedia(ctx: ApiCtx) {
  await uc.deleteMedia(requireUser(ctx), id(ctx), id(ctx, "mediaId"));
  return { ok: true };
}

export async function render(ctx: ApiCtx) {
  return { job_id: await uc.startRender(requireUser(ctx), id(ctx), String(ctx.body.templateId ?? "")) };
}

export async function retryRender(ctx: ApiCtx) {
  await uc.retryRenderJob(requireUser(ctx), id(ctx));
  return { ok: true };
}
