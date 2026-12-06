import "server-only";
import { z } from "zod";
import type { Viewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { signedUrls, storeUpload } from "@/lib/storage";
import { rateLimit, LIMITS } from "@/lib/rate-limit";
import type { UploadKind } from "@/lib/domain/uploads";

const Meta = z.object({
  kind: z.enum(["product_image", "product_video", "evidence", "chat", "avatar"]),
  productId: z.string().uuid().optional(),
  bookingId: z.string().uuid().optional(),
  spin: z.enum(["0", "1"]).optional(),
});

export type UploadOutcome = { status: number; body: Record<string, unknown> };

const fail = (status: number, error: string): UploadOutcome => ({ status, body: { ok: false, error } });

/** Shared by the web (cookie) and mobile (bearer) upload endpoints. */
export async function handleUpload(viewer: Viewer, form: FormData): Promise<UploadOutcome> {
  if (viewer.accountStatus !== "active") return fail(403, "Your account is suspended.");
  if (!rateLimit(`upload:${viewer.id}`, LIMITS.upload).ok) return fail(429, "Too many uploads. Wait a few minutes.");

  const field = (k: string) => form.get(k) ?? form.get(k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)) ?? undefined;
  const meta = Meta.safeParse({ kind: field("kind"), productId: field("productId") || undefined, bookingId: field("bookingId") || undefined, spin: field("spin") || undefined });
  const file = form.get("file");
  if (!meta.success || !(file instanceof File)) return fail(400, "Invalid upload request.");
  const { kind, productId, bookingId } = meta.data;
  const admin = createAdminClient();

  try {
    if (kind === "product_image" || kind === "product_video") {
      if (!productId) return fail(400, "Missing listing.");
      const { data: product } = await admin.from("products").select("owner_id").eq("id", productId).maybeSingle();
      if (!product || product.owner_id !== viewer.id) return fail(403, "Not your listing.");
      const { count } = await admin.from("product_media").select("id", { count: "exact", head: true }).eq("product_id", productId);
      if ((count ?? 0) >= 60) return fail(400, "This listing already has the maximum number of media files.");
      const stored = await storeUpload(kind as UploadKind, `${viewer.id}/${productId}`, file);
      const isSpin = meta.data.spin === "1";
      const { data: media, error } = await admin
        .from("product_media")
        .insert({
          product_id: productId,
          media_type: kind === "product_video" ? "video" : isSpin ? "spin360_frame" : "image",
          source_type: kind === "product_video" ? "owner_video" : isSpin ? "spin360_capture" : "original_photo",
          storage_bucket: stored.bucket,
          storage_path: stored.path,
          media_url: stored.publicUrl!,
          display_order: count ?? 0,
        })
        .select("*")
        .single();
      if (error) return fail(500, "Could not save the file.");
      return { status: 200, body: { ok: true, media } };
    }

    if (kind === "evidence" || kind === "chat") {
      if (!bookingId) return fail(400, "Missing booking.");
      const { data: b } = await admin.from("bookings").select("owner_id, renter_id").eq("id", bookingId).maybeSingle();
      if (!b || (viewer.id !== b.owner_id && viewer.id !== b.renter_id)) return fail(403, "Not your booking.");
      const stored = await storeUpload(kind, bookingId, file);
      const urls = await signedUrls(kind, [stored.path]);
      return { status: 200, body: { ok: true, path: stored.path, previewUrl: urls[stored.path] ?? null, preview_url: urls[stored.path] ?? null } };
    }

    const stored = await storeUpload("avatar", viewer.id, file);
    await admin.from("profiles").update({ avatar_url: stored.publicUrl }).eq("id", viewer.id);
    return { status: 200, body: { ok: true, url: stored.publicUrl } };
  } catch (e) {
    return fail(400, e instanceof Error && e.name === "DomainError" ? e.message : "Upload failed.");
  }
}
