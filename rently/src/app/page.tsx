import Link from "next/link";
import { ArrowRight, Camera, ClipboardCheck, Handshake, IdCard, MapPin, MessageSquareQuote, PackageCheck, Receipt, Search, ShieldCheck, Sparkles, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, EmptyState } from "@/components/ui-kit";
import { ProductCard } from "@/components/product-card";
import { CategoryIcon } from "@/components/category-icon";
import { RentalLoopPlayer } from "@/components/remotion/rental-loop-player";
import { Stars } from "@/components/rating";
import { getLocalities, getLocationPref } from "@/lib/location";
import { getCategories, getFeaturedReviews, searchProducts } from "@/lib/queries";
import { formatDate } from "@/lib/format";

export default async function HomePage() {
  const [{ pref, locality }, categories, localities, reviews] = await Promise.all([getLocationPref(), getCategories(), getLocalities(), getFeaturedReviews()]);
  const near = { lat: pref.lat, lng: pref.lng, radiusKm: pref.radiusKm };
  const [trending, recent] = await Promise.all([
    searchProducts({ ...near, sort: "recommended", limit: 8 }),
    searchProducts({ ...near, sort: "recent", limit: 8 }),
  ]);
  const area = locality?.name ?? "your neighbourhood";

  return (
    <>
      {/* Hero: asymmetric split, copy left, live Remotion explainer right */}
      <section className="relative overflow-hidden">
        <Container className="grid min-h-[calc(100dvh-4rem)] items-center gap-12 py-12 md:grid-cols-[1.05fr_1fr] md:py-16">
          <div className="reveal max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-brand" /> Live in {localities.filter((l) => l.is_enabled).map((l) => l.name).join(", ") || "Chennai"}
            </p>
            <h1 className="mt-6 text-4xl leading-[1.02] font-semibold md:text-6xl">Why buy it when you can rent it?</h1>
            <p className="mt-5 max-w-[48ch] text-lg leading-relaxed text-muted-foreground">
              Discover useful things around your neighbourhood. Rent what you need. Earn from what you own.
            </p>
            <form action="/explore" className="mt-8 flex flex-col gap-2 rounded-[1.5rem] border border-border bg-card p-2 shadow-soft sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 px-3 text-sm text-muted-foreground sm:border-r sm:border-border sm:pr-4">
                <MapPin className="size-4 text-brand" strokeWidth={1.75} />
                <span className="whitespace-nowrap font-medium text-foreground">{area}</span>
              </div>
              <label className="flex flex-1 items-center gap-2 px-3">
                <Search className="size-4 text-muted-foreground" strokeWidth={1.75} />
                <input name="q" placeholder="What do you need this week?" className="h-11 w-full bg-transparent text-[15px] outline-none" aria-label="Search rentals" />
              </label>
              <Button type="submit" size="lg">
                Search
              </Button>
            </form>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="lg" variant="brand">
                <Link href="/explore">
                  Explore rentals <ArrowRight strokeWidth={1.75} />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/listings/new">List your product</Link>
              </Button>
            </div>
          </div>
          <div className="reveal relative" style={{ ["--i" as string]: 2 }}>
            <div className="rounded-[2.5rem] border border-border bg-card p-3 shadow-lift">
              <RentalLoopPlayer />
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">How one rental moves from listing to review on Rently</p>
          </div>
        </Container>
      </section>

      {/* Categories: horizontal scroller */}
      <section aria-labelledby="cat-h" className="py-10">
        <Container>
          <div className="flex items-end justify-between">
            <h2 id="cat-h" className="text-2xl font-semibold md:text-3xl">Popular categories</h2>
            <Link href="/explore" className="text-sm text-muted-foreground hover:text-foreground">
              See all
            </Link>
          </div>
          <div className="scrollbar-none -mx-4 mt-6 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
            {categories.map((c, i) => (
              <Link
                key={c.id}
                href={`/explore?category=${c.slug}`}
                className="reveal group flex min-w-[180px] snap-start flex-col justify-between gap-10 rounded-[1.5rem] border border-border bg-card p-5 transition hover:-translate-y-0.5 hover:shadow-soft active:scale-[0.98]"
                style={{ ["--i" as string]: i }}
              >
                <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                  <CategoryIcon name={c.icon} className="size-5" />
                </span>
                <span>
                  <span className="block font-semibold">{c.name}</span>
                  <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground">{c.description}</span>
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <ProductRail title={`Trending near ${area}`} items={trending.items} href="/explore?sort=recommended" empty="No listings in this area yet. Be the first to list something your neighbours might need." />
      <ProductRail title="Recently listed" items={recent.items} href="/explore?sort=recent" empty="Fresh listings will show up here as owners publish them." />

      {/* How renting works: zig-zag */}
      <section id="how-renting-works" className="scroll-mt-20 py-20">
        <Container className="grid gap-12 md:grid-cols-[1fr_1.2fr] md:gap-20">
          <div className="md:sticky md:top-28 md:self-start">
            <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">For renters</p>
            <h2 className="mt-3 text-3xl font-semibold md:text-4xl">How renting works</h2>
            <p className="mt-4 max-w-[46ch] text-muted-foreground">
              Every rental has photos at handover and return, a refundable deposit shown separately from the rent, and reviews only from people who actually rented.
            </p>
          </div>
          <ol className="grid gap-4">
            <Step n={1} icon={Search} title="Find it nearby" body="Search by distance, dates, condition and ratings. Distances are approximate; exact addresses are shared only after a confirmed booking." />
            <Step n={2} icon={Receipt} title="See the full cost first" body="Rent, service fee, delivery and cleaning are itemised. The refundable deposit is shown on its own line." />
            <Step n={3} icon={Handshake} title="Request, then pay" body="The owner checks your verified profile and accepts. Payment goes through the payment provider, never in cash to strangers." />
            <Step n={4} icon={ClipboardCheck} title="Hand over with evidence" body="You and the owner photograph the item and tick a checklist. The same views are recorded at return." />
            <Step n={5} icon={Star} title="Review each other" body="Rate the owner and the item separately. The owner rates you as a renter. Ratings never blend into one opaque score." />
          </ol>
        </Container>
      </section>

      {/* How listing works */}
      <section id="how-listing-works" className="scroll-mt-20 border-y border-border bg-paper py-20">
        <Container className="grid gap-12 md:grid-cols-[1.2fr_1fr] md:gap-20">
          <ol className="order-2 grid gap-4 md:order-1">
            <Step n={1} icon={Camera} title="Photograph what you own" body="Upload real photos. They always stay the primary evidence of condition." />
            <Step n={2} icon={Sparkles} title="Let AI draft the listing" body="AI suggests the category and visible details. It never guesses sizes, measurements, accident history or safety. You confirm every field." />
            <Step n={3} icon={PackageCheck} title="Set price, deposit and availability" body="Hourly, daily, weekly or monthly pricing, depending on the category. Block dates when you need the item." />
            <Step n={4} icon={ShieldCheck} title="Approve renters you trust" body="See each renter's verification and their separate renter rating before you accept." />
          </ol>
          <div className="order-1 md:sticky md:top-28 md:order-2 md:self-start">
            <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">For owners</p>
            <h2 className="mt-3 text-3xl font-semibold md:text-4xl">How listing works</h2>
            <p className="mt-4 max-w-[46ch] text-muted-foreground">Earn from the camera in your cupboard without selling it. Platform commission is shown before you publish; deposits are never counted as anyone&apos;s income.</p>
            <Button asChild className="mt-6" size="lg">
              <Link href="/listings/new">Start a listing</Link>
            </Button>
          </div>
        </Container>
      </section>

      {/* Trust and safety: asymmetric bento */}
      <section className="py-20">
        <Container>
          <h2 className="text-3xl font-semibold md:text-4xl">Trust is the product</h2>
          <p className="mt-3 max-w-[60ch] text-muted-foreground">What Rently does to make lending your belongings to a neighbour feel ordinary.</p>
          <div className="mt-10 grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
            <TrustTile className="md:row-span-2" icon={ClipboardCheck} title="Documented handover and return" body="Both people photograph the same views and complete the same checklist at the start and end. Disputes are decided on that evidence, with an audit trail, and owners can never deduct from a deposit on their own." />
            <TrustTile icon={IdCard} title="Verified people" body="Email and mobile verification for everyone, with identity checks for high-value items." />
            <TrustTile icon={MapPin} title="Location privacy" body="Listings show approximate distance only. Exact pickup addresses unlock after payment." />
            <TrustTile icon={Star} title="Separate reputations" body="Owner rating, renter rating and item rating are tracked and shown separately." />
            <TrustTile icon={ShieldCheck} title="Explained decisions" body="Rental limits follow published rules, with human review and appeals. No opaque fraud scores." />
          </div>
          <Link href="/trust" className="mt-6 inline-flex items-center gap-1 text-sm font-medium hover:underline">
            Read the full trust and safety policy <ArrowRight className="size-4" strokeWidth={1.75} />
          </Link>
        </Container>
      </section>

      {/* Testimonials only from real, verified reviews */}
      <section className="py-10">
        <Container>
          <h2 className="text-2xl font-semibold md:text-3xl">From verified rentals</h2>
          {reviews.length === 0 ? (
            <EmptyState
              className="mt-6"
              icon={MessageSquareQuote}
              title="No reviews to show yet"
              body="We only show reviews written after completed rentals. As neighbours start renting, their words will appear here, unedited."
            />
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-[1.3fr_1fr_1fr]">
              {reviews.map((r) => (
                <figure key={r.id} className="rounded-[1.75rem] border border-border bg-card p-6">
                  <Stars value={r.rating} />
                  <blockquote className="mt-3 leading-relaxed">&ldquo;{r.review_text}&rdquo;</blockquote>
                  <figcaption className="mt-4 text-sm text-muted-foreground">
                    {r.reviewer_name} - verified rental, {formatDate(r.created_at)}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </Container>
      </section>

      {/* Communities */}
      <section className="py-16">
        <Container>
          <h2 className="text-2xl font-semibold md:text-3xl">Neighbourhoods</h2>
          <p className="mt-2 text-muted-foreground">Rently opens one neighbourhood at a time so there is real supply close to you.</p>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {localities.map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded-[1.5rem] border border-border bg-card px-5 py-4">
                <div>
                  <p className="font-semibold">{l.name}</p>
                  <p className="text-xs text-muted-foreground">{l.pincodes.join(", ")}</p>
                </div>
                <span className={l.is_enabled ? "rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand" : "rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"}>
                  {l.is_enabled ? "Live" : "Coming soon"}
                </span>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 py-16">
        <Container className="grid gap-10 md:grid-cols-[1fr_2fr]">
          <h2 className="text-3xl font-semibold">Questions</h2>
          <div className="divide-y divide-border border-y border-border">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {q}
                  <span className="text-xl text-muted-foreground transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-[65ch] leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}

const FAQ: [string, string][] = [
  ["What happens to my deposit?", "It is collected through the payment provider together with the rent but shown and tracked separately. After return, it is refunded in full unless the renter agrees to a damage claim or Rently decides one after reviewing both sides' evidence."],
  ["Can the owner deduct money from my deposit?", "No. Owners can raise a claim with evidence. Nothing is deducted unless you accept it or a Rently reviewer decides it. Normal wear and tear and pre-existing damage are never chargeable."],
  ["When do I see the pickup address?", "Only after the booking is paid and confirmed. Before that, listings show the neighbourhood and an approximate distance."],
  ["Does the AI decide what my item is?", "It only suggests. Every AI suggestion is marked until you confirm or correct it, and it never guesses sizes, measurements, accident history or safety."],
  ["Are the product videos real footage?", "Template videos are generated from your listing details and real photos for presentation. They are labelled as such and never replace the original photographs."],
  ["Is Rently available in my area?", "Rently is currently available in selected Chennai neighbourhoods. Choose your area from the location button at the top to check."],
];

function ProductRail({ title, items, href, empty }: { title: string; items: Awaited<ReturnType<typeof searchProducts>>["items"]; href: string; empty: string }) {
  return (
    <section className="py-10">
      <Container>
        <div className="flex items-end justify-between">
          <h2 className="text-2xl font-semibold md:text-3xl">{title}</h2>
          <Link href={href} className="text-sm text-muted-foreground hover:text-foreground">
            View all
          </Link>
        </div>
        {items.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={PackageCheck}
            title="Nothing listed here yet"
            body={empty}
            action={
              <Button asChild variant="outline">
                <Link href="/listings/new">List an item</Link>
              </Button>
            }
          />
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
            {items.map((p, i) => (
              <ProductCard key={p.id} p={p} index={i} />
            ))}
          </div>
        )}
      </Container>
    </section>
  );
}

function Step({ n, icon: Icon, title, body }: { n: number; icon: typeof Search; title: string; body: string }) {
  return (
    <li className="reveal grid grid-cols-[auto_1fr] gap-5 rounded-[1.75rem] border border-border bg-card p-6" style={{ ["--i" as string]: n }}>
      <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <div>
        <p className="text-xs text-muted-foreground tabular">Step {n}</p>
        <h3 className="mt-0.5 font-sans text-lg font-semibold tracking-normal">{title}</h3>
        <p className="mt-1.5 leading-relaxed text-muted-foreground">{body}</p>
      </div>
    </li>
  );
}

function TrustTile({ icon: Icon, title, body, className }: { icon: typeof Search; title: string; body: string; className?: string }) {
  return (
    <div className={`flex flex-col justify-between gap-8 rounded-[2rem] border border-border bg-card p-7 ${className ?? ""}`}>
      <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <div>
        <h3 className="font-sans text-lg font-semibold tracking-normal">{title}</h3>
        <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}
