import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { UPLOAD_RULES, validateUpload, type UploadKind } from "@/lib/domain/uploads";
import { DomainError } from "@/lib/action-result";

export interface StoredFile {
  bucket: string;
  path: string;
  publicUrl: string | null;
  mime: string;
}

/** Validates (size + magic bytes) and stores a file. `prefix` must already be authorised by the caller. */
export async function storeUpload(kind: UploadKind, prefix: string, file: File): Promise<StoredFile> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const v = validateUpload(kind, buf.byteLength, buf.subarray(0, 32));
  if (!v.ok) throw new DomainError(v.error);
  const bucket = UPLOAD_RULES[kind].bucket;
  const path = `${prefix}/${randomUUID()}.${v.ext}`;
  const admin = createAdminClient();
  const { error } = await admin.storage.from(bucket).upload(path, buf, { contentType: v.mime, upsert: false });
  if (error) throw new DomainError(`Upload failed: ${error.message}`);
  const isPublic = bucket === "product-media" || bucket === "avatars";
  return {
    bucket,
    path,
    mime: v.mime,
    publicUrl: isPublic ? admin.storage.from(bucket).getPublicUrl(path).data.publicUrl : null,
  };
}

/** Short-lived URLs for private evidence/chat files. Call only after checking the viewer may see them. */
export async function signedUrls(bucket: "evidence" | "chat", paths: string[], expiresIn = 600): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data } = await createAdminClient().storage.from(bucket).createSignedUrls(paths, expiresIn);
  const out: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  return out;
}

export async function downloadAsDataUrl(bucket: string, path: string): Promise<string | null> {
  const { data } = await createAdminClient().storage.from(bucket).download(path);
  if (!data) return null;
  const buf = Buffer.from(await data.arrayBuffer());
  return `data:${data.type || "image/jpeg"};base64,${buf.toString("base64")}`;
}

/** Only evidence paths under the booking's own prefix are accepted (prevents referencing others' files). */
export function assertEvidencePaths(bookingId: string, paths: string[]): string[] {
  const clean = [...new Set(paths)].slice(0, 12);
  for (const p of clean) {
    if (!p.startsWith(`${bookingId}/`) || p.includes("..")) throw new DomainError("Invalid evidence file reference.");
  }
  return clean;
}
