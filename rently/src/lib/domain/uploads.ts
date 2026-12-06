export type UploadKind = "product_image" | "product_video" | "evidence" | "chat" | "avatar";

interface Rule {
  mimes: string[];
  maxBytes: number;
  bucket: "product-media" | "evidence" | "chat" | "avatars";
}

export const UPLOAD_RULES: Record<UploadKind, Rule> = {
  product_image: { mimes: ["image/jpeg", "image/png", "image/webp"], maxBytes: 10 * 1024 * 1024, bucket: "product-media" },
  product_video: { mimes: ["video/mp4", "video/webm"], maxBytes: 50 * 1024 * 1024, bucket: "product-media" },
  evidence: { mimes: ["image/jpeg", "image/png", "image/webp"], maxBytes: 15 * 1024 * 1024, bucket: "evidence" },
  chat: { mimes: ["image/jpeg", "image/png", "image/webp"], maxBytes: 10 * 1024 * 1024, bucket: "chat" },
  avatar: { mimes: ["image/jpeg", "image/png", "image/webp"], maxBytes: 5 * 1024 * 1024, bucket: "avatars" },
};

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

/** Detects the real file type from magic bytes; the client-declared MIME type is never trusted. */
export function sniffMime(bytes: Uint8Array): string | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return "image/png";
  }
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "image/webp";
  if (b.length >= 12 && ascii(b, 4, 8) === "ftyp") return "video/mp4";
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm";
  return null;
}

function ascii(b: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...b.slice(start, end));
}

export type UploadValidation = { ok: true; mime: string; ext: string } | { ok: false; error: string };

export function validateUpload(kind: UploadKind, size: number, head: Uint8Array): UploadValidation {
  const rule = UPLOAD_RULES[kind];
  if (size <= 0) return { ok: false, error: "The file is empty." };
  if (size > rule.maxBytes) {
    return { ok: false, error: `File is too large. The limit is ${Math.round(rule.maxBytes / 1024 / 1024)} MB.` };
  }
  const mime = sniffMime(head);
  if (!mime || !rule.mimes.includes(mime)) {
    return { ok: false, error: `Unsupported file type. Allowed: ${rule.mimes.map((m) => EXT[m]).join(", ")}.` };
  }
  return { ok: true, mime, ext: EXT[mime] };
}
