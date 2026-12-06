import Link from "next/link";
import { SearchX, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, EmptyState } from "@/components/ui-kit";
import { ProductCard } from "@/components/product-card";
import { FilterSheet } from "@/components/filter-sheet";
import { getLocationPref } from "@/lib/location";
import { getCategories, searchProducts } from "@/lib/queries";
import { rupeesToPaise } from "@/lib/domain/pricing";
import { getViewer } from "@/lib/auth";
import { trackEvent } from "@/lib/audit";
import { CONDITION_LABEL } from "@/lib/types";

export const metadata = { title: "Explore rentals" };

const SORTS = [
  ["recommended", "Recommended"],
  ["nearest", "Nearest"],
  ["price_asc", "Lowest price"],
  ["rating", "Highest rated"],
  ["recent", "Recently listed"],
] as const;
const PAGE_SIZE = 24;

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const sp = (await searchParams) as SP;
  const [{ pref, locality }, categories, viewer] = await Promise.all([getLocationPref(), getCategories(), getViewer()]);

  const q = one(sp.q).slice(0, 80);
  const category = one(sp.category);
  const sort = (SORTS.find(([k]) => k === one(sp.sort))?.[0] ?? "recommended") as (typeof SORTS)[number][0];
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const radius = Math.min(25, Math.max(1, Number(one(sp.radius)) || pref.radiusKm));
  const conditions = many(sp.condition).filter((c) => c in CONDITION_LABEL);
  const start = one(sp.start);
  const end = one(sp.end);
  const validDates = /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && end > start;

  const { items, total } = await searchProducts({
    lat: pref.lat,
    lng: pref.lng,
    radiusKm: radius,
    q,
    category,
    minPricePaise: rupeesToPaise(one(sp.min)) ?? undefined,
    maxPricePaise: rupeesToPaise(one(sp.max)) ?? undefined,
    conditions,
    start: validDates ? `${start}T00:00:00+05:30` : undefined,
    end: validDates ? `${end}T23:59:59+05:30` : undefined,
    minOwnerRating: Number(one(sp.owner_rating)) || undefined,
    minProductRating: Number(one(sp.product_rating)) || undefined,
    withVideo: one(sp.video) === "1",
    delivery: one(sp.delivery) === "1",
    pincode: /^[1-9]\d{5}$/.test(one(sp.pincode)) ? one(sp.pincode) : pref.pincode ?? undefined,
    sort,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });

  if (q || category) {
    void trackEvent("search", { userId: viewer?.id, localityId: pref.localityId, metadata: { q, category, results: total } });
  }

  const activeCategory = categories.find((c) => c.slug === category);
  const pageHref = (n: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const x of many(v)) if (k !== "page") params.append(k, x);
    params.set("page", String(n));
    return `/explore?${params}`;
  };

  const filters = (
    <form action="/explore" className="flex flex-col gap-6">
      {q ? <input type="hidden" name="q" value={q} /> : null}
      <input type="hidden" name="sort" value={sort} />
      <Field label="Category">
        <select name="category" defaultValue={category} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Distance">
        <select name="radius" defaultValue={String(radius)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
          {[1, 2, 3, 5, 8, 10, 15].map((r) => (
            <option key={r} value={r}>
              Within {r} km of {locality?.name ?? "you"}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Available between">
        <div className="grid grid-cols-2 gap-2">
          <input type="date" name="start" defaultValue={start} className="h-11 rounded-xl border border-input bg-card px-3 text-sm" aria-label="From date" />
          <input type="date" name="end" defaultValue={end} className="h-11 rounded-xl border border-input bg-card px-3 text-sm" aria-label="To date" />
        </div>
      </Field>
      <Field label="Price per unit (Rs)">
        <div className="grid grid-cols-2 gap-2">
          <input name="min" inputMode="numeric" placeholder="Min" defaultValue={one(sp.min)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm" />
          <input name="max" inputMode="numeric" placeholder="Max" defaultValue={one(sp.max)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm" />
        </div>
      </Field>
      <Field label="Condition">
        <div className="flex flex-wrap gap-2">
          {Object.entries(CONDITION_LABEL).map(([k, label]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
              <input type="checkbox" name="condition" value={k} defaultChecked={conditions.includes(k)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </Field>
      <Field label="Minimum ratings">
        <div className="grid grid-cols-2 gap-2">
          <select name="owner_rating" defaultValue={one(sp.owner_rating)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm" aria-label="Minimum owner rating">
            <option value="">Owner: any</option>
            <option value="4">Owner 4+</option>
            <option value="4.5">Owner 4.5+</option>
          </select>
          <select name="product_rating" defaultValue={one(sp.product_rating)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm" aria-label="Minimum item rating">
            <option value="">Item: any</option>
            <option value="4">Item 4+</option>
            <option value="4.5">Item 4.5+</option>
          </select>
        </div>
      </Field>
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="video" value="1" defaultChecked={one(sp.video) === "1"} className="size-4 accent-[var(--brand)]" /> Has video or 360 view
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="delivery" value="1" defaultChecked={one(sp.delivery) === "1"} className="size-4 accent-[var(--brand)]" /> Delivery available
        </label>
      </div>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1">
          Apply filters
        </Button>
        <Button asChild variant="ghost">
          <Link href={q ? `/explore?q=${encodeURIComponent(q)}` : "/explore"}>Reset</Link>
        </Button>
      </div>
    </form>
  );

  return (
    <Container className="py-8 md:py-12">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">Near {locality?.name ?? "you"}</p>
          <h1 className="mt-2 text-3xl font-semibold md:text-4xl">{q ? `Results for "${q}"` : activeCategory ? activeCategory.name : "Explore rentals"}</h1>
          <p className="mt-1 text-sm text-muted-foreground tabular">
            {total} item{total === 1 ? "" : "s"} within {radius} km
          </p>
        </div>
        <div className="flex items-center gap-2">
          <FilterSheet>{filters}</FilterSheet>
          <form action="/explore" className="flex items-center gap-2">
            {Object.entries(sp).flatMap(([k, v]) => (k === "sort" || k === "page" ? [] : many(v).map((x, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={x} />)))}
            <label className="sr-only" htmlFor="sort">
              Sort
            </label>
            <select id="sort" name="sort" defaultValue={sort} className="h-10 rounded-full border border-input bg-card px-4 text-sm">
              {SORTS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline" size="sm">
              Sort
            </Button>
          </form>
        </div>
      </div>

      <div className="scrollbar-none -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        <CategoryChip href="/explore" active={!category} label="All" />
        {categories.map((c) => (
          <CategoryChip key={c.id} href={`/explore?category=${c.slug}`} active={category === c.slug} label={c.name} />
        ))}
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[280px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-[1.75rem] border border-border bg-card p-6">
            <h2 className="mb-5 flex items-center gap-2 font-sans text-sm font-semibold tracking-normal">
              <SlidersHorizontal className="size-4" strokeWidth={1.75} /> Filters
            </h2>
            {filters}
          </div>
        </aside>
        <div>
          {items.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No rentals match yet"
              body="Try a wider radius, different dates or fewer filters. Rently is new in your area, so supply grows every week."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline">
                    <Link href="/explore">Clear filters</Link>
                  </Button>
                  <Button asChild>
                    <Link href="/listings/new">List something you own</Link>
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
                {items.map((p, i) => (
                  <ProductCard key={p.id} p={p} index={i} />
                ))}
              </div>
              {total > PAGE_SIZE ? (
                <nav className="mt-12 flex items-center justify-center gap-3" aria-label="Pagination">
                  {page > 1 ? (
                    <Button asChild variant="outline">
                      <Link href={pageHref(page - 1)}>Previous</Link>
                    </Button>
                  ) : null}
                  <span className="text-sm text-muted-foreground tabular">
                    Page {page} of {Math.ceil(total / PAGE_SIZE)}
                  </span>
                  {page * PAGE_SIZE < total ? (
                    <Button asChild variant="outline">
                      <Link href={pageHref(page + 1)}>Next</Link>
                    </Button>
                  ) : null}
                </nav>
              ) : null}
            </>
          )}
        </div>
      </div>
    </Container>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      {children}
    </fieldset>
  );
}

function CategoryChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      className={
        active
          ? "shrink-0 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background"
          : "shrink-0 rounded-full border border-border bg-card px-4 py-2 text-sm transition hover:bg-accent"
      }
    >
      {label}
    </Link>
  );
}
