import Link from "next/link";
import { Box, Film, MapPin, Rotate3d, Star } from "lucide-react";
import { formatDistance } from "@/lib/domain/geo";
import { formatINR, UNIT_LABEL } from "@/lib/domain/pricing";
import { formatRating } from "@/lib/format";
import { CONDITION_LABEL, type SearchResult } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProductCard({ p, index = 0, className }: { p: SearchResult; index?: number; className?: string }) {
  return (
    <Link
      href={`/products/${p.id}`}
      className={cn("group reveal flex flex-col gap-3 rounded-[1.75rem] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", className)}
      style={{ ["--i" as string]: index % 12 }}
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-muted">
        {p.primary_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={p.primary_image_url}
            alt={p.name}
            loading="lazy"
            className="size-full object-cover transition duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Box className="size-8" strokeWidth={1.5} />
          </div>
        )}
        <div className="absolute top-3 left-3 flex gap-1.5">
          {p.has_video ? (
            <span className="flex items-center gap-1 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-medium backdrop-blur">
              <Film className="size-3" strokeWidth={2} /> Video
            </span>
          ) : null}
          {p.has_spin360 ? (
            <span className="flex items-center gap-1 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-medium backdrop-blur">
              <Rotate3d className="size-3" strokeWidth={2} /> 360
            </span>
          ) : null}
        </div>
        {p.condition ? (
          <span className="absolute right-3 bottom-3 rounded-full bg-foreground/80 px-2.5 py-1 text-[11px] font-medium text-background backdrop-blur">
            {CONDITION_LABEL[p.condition]}
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-1 px-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-1 font-sans text-[15px] font-semibold tracking-normal">{p.name}</h3>
          <span className="flex shrink-0 items-center gap-1 text-sm tabular" title="Item rating from verified rentals">
            <Star className="size-3.5 fill-foreground" strokeWidth={0} />
            {formatRating(p.product_rating)}
            {p.product_review_count > 0 ? <span className="text-muted-foreground">({p.product_review_count})</span> : null}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">{p.category_name}</p>
        <p className="flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="size-3.5" strokeWidth={1.75} />
          {formatDistance(p.distance_km)} - {p.locality_name}
        </p>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <p className="text-[15px] tabular">
            <span className="font-semibold">{formatINR(p.rental_price_paise)}</span>
            <span className="text-muted-foreground"> / {UNIT_LABEL[p.rental_unit]}</span>
          </p>
          <p className="text-xs text-muted-foreground" title="Owner rating from renters">
            Owner {formatRating(p.owner_rating)}
          </p>
        </div>
      </div>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-[4/5] animate-pulse rounded-[1.75rem] bg-muted" />
      <div className="h-4 w-3/4 animate-pulse rounded-full bg-muted" />
      <div className="h-3 w-1/2 animate-pulse rounded-full bg-muted" />
      <div className="h-3 w-1/3 animate-pulse rounded-full bg-muted" />
    </div>
  );
}
