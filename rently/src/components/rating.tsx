import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function Stars({ value, size = "sm" }: { value: number | null; size?: "sm" | "md" }) {
  const v = value ?? 0;
  const cls = size === "sm" ? "size-3.5" : "size-4.5";
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={value === null ? "No ratings yet" : `${v.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(cls, i <= Math.round(v) ? "fill-foreground text-foreground" : "fill-muted text-muted")} strokeWidth={0} />
      ))}
    </span>
  );
}

/** A labelled reputation metric. Each score keeps its own name so ratings are never blended. */
export function ReputationStat({ label, rating, count, hint }: { label: string; rating: number | null; count: number; hint?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="flex items-baseline gap-2">
        <span className="font-display text-2xl font-semibold tabular">{rating === null ? "New" : Number(rating).toFixed(1)}</span>
        <Stars value={rating} />
      </span>
      <span className="text-xs text-muted-foreground tabular">
        {count} verified review{count === 1 ? "" : "s"}
        {hint ? ` - ${hint}` : ""}
      </span>
    </div>
  );
}
