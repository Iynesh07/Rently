"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface UploadedEvidence {
  path: string;
  previewUrl: string | null;
}

export async function uploadFile(fields: Record<string, string>, file: File): Promise<{ ok: true; [k: string]: unknown } | { ok: false; error: string }> {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  body.set("file", file);
  const res = await fetch("/api/uploads", { method: "POST", body });
  try {
    return await res.json();
  } catch {
    return { ok: false, error: "Upload failed." };
  }
}

/** Photo evidence picker for handover, return and claims (private bucket, signed previews). */
export function EvidenceUploader({ bookingId, value, onChange, max = 8, label = "Add photos" }: { bookingId: string; value: UploadedEvidence[]; onChange: (v: UploadedEvidence[]) => void; max?: number; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFiles(files: FileList | null) {
    if (!files) return;
    setError(null);
    setBusy(true);
    const next = [...value];
    for (const f of Array.from(files).slice(0, max - value.length)) {
      const res = await uploadFile({ kind: "evidence", bookingId }, f);
      if (res.ok) next.push({ path: res.path as string, previewUrl: (res.previewUrl as string) ?? null });
      else setError(res.error);
    }
    onChange(next);
    setBusy(false);
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((e) => (
          <div key={e.path} className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {e.previewUrl ? <img src={e.previewUrl} alt="Evidence photo" className="size-full object-cover" /> : null}
            <button type="button" onClick={() => onChange(value.filter((x) => x.path !== e.path))} className="absolute top-1.5 right-1.5 rounded-full bg-card/90 p-1" aria-label="Remove photo">
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {value.length < max ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className={cn("flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-border text-xs text-muted-foreground transition hover:bg-accent active:scale-[0.98]")}
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" strokeWidth={1.75} />}
            {busy ? "Uploading" : label}
          </button>
        ) : null}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
