"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { ListingDraft } from "@/lib/ai/schema";

export const aiKey = (id: string) => `rently-ai-draft-${id}`;

const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function saveAiDraft(productId: string, draft: ListingDraft) {
  sessionStorage.setItem(aiKey(productId), JSON.stringify(draft));
  listeners.forEach((l) => l());
}

/** Last AI draft for this listing (kept in the browser session only, never treated as confirmed data). */
export function useAiDraft(productId: string): ListingDraft | null {
  const raw = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(aiKey(productId)),
    () => null,
  );
  return useMemo(() => (raw ? (JSON.parse(raw) as ListingDraft) : null), [raw]);
}
