"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { submitReviewAction } from "@/app/actions/bookings";
import { REVIEW_CRITERIA, type ReviewType } from "@/lib/domain/reviews";
import { cn } from "@/lib/utils";

const TITLE: Record<ReviewType, string> = {
  owner_to_renter: "Rate the renter",
  renter_to_owner: "Rate the owner",
  product: "Rate the item",
};

export function ReviewForms({ bookingId, types }: { bookingId: string; types: ReviewType[] }) {
  return (
    <div className="mt-4 grid gap-6">
      {types.map((t) => (
        <ReviewForm key={t} bookingId={bookingId} type={t} />
      ))}
    </div>
  );
}

function ReviewForm({ bookingId, type }: { bookingId: string; type: ReviewType }) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const criteria = REVIEW_CRITERIA[type];
  return (
    <div className="rounded-2xl border border-border p-5">
      <h3 className="font-sans text-base font-semibold tracking-normal">{TITLE[type]}</h3>
      <div className="mt-4 grid gap-3">
        {criteria.map((c) => (
          <div key={c.key} className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm">{c.label}</span>
            <div className="flex gap-1" role="radiogroup" aria-label={c.label}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={scores[c.key] === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setScores((s) => ({ ...s, [c.key]: n }))} className="p-0.5 transition active:scale-90">
                  <Star className={cn("size-6", (scores[c.key] ?? 0) >= n ? "fill-foreground text-foreground" : "fill-muted text-muted")} strokeWidth={0} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Textarea className="mt-4 min-h-20" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Share specifics that would help the next person (optional)" />
      <Button
        className="mt-3"
        size="sm"
        disabled={pending || Object.keys(scores).length < criteria.length}
        onClick={() =>
          start(async () => {
            const res = await submitReviewAction(bookingId, type, scores, text);
            if (!res.ok) return void toast.error(res.error);
            toast.success("Review posted");
            router.refresh();
          })
        }
      >
        Post review
      </Button>
    </div>
  );
}
