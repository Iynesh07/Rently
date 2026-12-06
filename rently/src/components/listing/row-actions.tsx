"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteDraftAction, pauseListingAction } from "@/app/actions/listings";

export function ListingRowActions({ id, status, step }: { id: string; status: string; step: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  return (
    <div className="flex flex-wrap gap-2 md:justify-end">
      <Button asChild size="sm" variant="outline">
        <Link href={`/listings/${id}/edit?step=${["draft", "changes_requested"].includes(status) ? step : 1}`}>Edit</Link>
      </Button>
      <Button asChild size="sm" variant="ghost">
        <Link href={`/products/${id}`}>View</Link>
      </Button>
      {status === "published" ? (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => pauseListingAction(id, true))}>
          Pause
        </Button>
      ) : null}
      {status === "paused" ? (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => pauseListingAction(id, false))}>
          Resume
        </Button>
      ) : null}
      {status === "draft" ? (
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          disabled={pending}
          onClick={() => {
            if (confirm("Delete this draft and its photos? This cannot be undone.")) run(() => deleteDraftAction(id));
          }}
        >
          Delete
        </Button>
      ) : null}
    </div>
  );
}
