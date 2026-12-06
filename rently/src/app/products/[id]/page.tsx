import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, CalendarDays, ChevronRight, ClipboardCheck, Mail, MapPin, Phone, ShieldAlert, Star, Truck } from "lucide-react";
import { Container, Notice } from "@/components/ui-kit";
import { MediaGallery, type GalleryItem } from "@/components/product/media-gallery";
import { BookingPanel } from "@/components/product/booking-panel";
import { AvailabilityCalendar } from "@/components/product/availability-calendar";
import { ReputationStat, Stars } from "@/components/rating";
import { Pill } from "@/components/status-badge";
import { getViewer } from "@/lib/auth";
import { getProductDetail, getReviewsFor, type ReviewView } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { getLocationPref } from "@/lib/location";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatAttributeValue } from "@/lib/domain/categories";
import { CANCELLATION_COPY, formatHours, formatINR, UNIT_LABEL, type PricedProduct, type RentalUnit } from "@/lib/domain/pricing";
import { formatDistance, haversineKm } from "@/lib/domain/geo";
import { formatDate, formatMonth, initials, isoFromNow } from "@/lib/format";
import { REVIEW_CRITERIA } from "@/lib/domain/reviews";
import { CONDITION_LABEL } from "@/lib/types";
import { trackEvent } from "@/lib/audit";

export async function generateMetadata({ params }: PageProps<"/products/[id]">) {
  const { id } = await params;
  const { data } = await createAdminClient().from("products").select("name, status").eq("id", id).maybeSingle();
  return { title: data?.status === "published" ? data.name : "Listing" };
}

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const viewer = await getViewer();
  const detail = await getProductDetail(id, viewer);
  if (!detail) notFound();
  const { product: p, category, media, attributes, owner, ownerRep, productRep } = detail;

  const admin = createAdminClient();
  const horizon = isoFromNow(70 * 86400_000);
  const [settings, { pref }, productReviews, ownerReviews, { data: busy }, { data: point }] = await Promise.all([
    getSettings(),
    getLocationPref(),
    getReviewsFor({ productId: id, type: "product" }, 6),
    getReviewsFor({ revieweeId: p.owner_id, type: "renter_to_owner" }, 4),
    admin.rpc("product_busy_ranges", { p_product_id: id, p_from: isoFromNow(0), p_to: horizon }),
    admin.rpc("product_approx_point", { p_product_id: id }),
  ]);
  const approx = (point as { lat: number; lng: number }[] | null)?.[0];
  const distance = approx ? Math.round(haversineKm(pref, approx) * 10) / 10 : null;
  const isOwner = viewer?.id === p.owner_id;

  if (p.status === "published" && !isOwner) {
    await admin.rpc("increment_product_view", { p_product_id: id });
    void trackEvent("product_view", { userId: viewer?.id, productId: id, localityId: p.locality_id });
  }

  const photos = media.filter((m) => m.source_type === "original_photo" && m.media_type === "image");
  const gallery: GalleryItem[] = [
    ...photos.map((m) => ({ id: m.id, kind: "photo" as const, url: m.media_url, caption: m.caption })),
    ...media.filter((m) => m.source_type === "owner_video").map((m) => ({ id: m.id, kind: "owner_video" as const, url: m.media_url, poster: m.thumbnail_url ?? photos[0]?.media_url })),
    ...media.filter((m) => m.source_type === "template_video").map((m) => ({ id: m.id, kind: "template_video" as const, url: m.media_url, poster: m.thumbnail_url ?? photos[0]?.media_url, caption: m.caption })),
  ];
  const spin = media.filter((m) => m.media_type === "spin360_frame").map((m) => m.media_url);
  if (spin.length >= 8) gallery.push({ id: "spin", kind: "spin360", url: spin[0], frames: spin });

  const priceRows = (["hour", "day", "week", "month"] as RentalUnit[])
    .map((u) => ({ unit: u, paise: p[`price_${u}_paise` as const] }))
    .filter((r): r is { unit: RentalUnit; paise: number } => Boolean(r.paise));
  const display = priceRows.find((r) => r.unit === p.rental_unit) ?? priceRows[0];
  const groups = new Map<string, typeof attributes>();
  for (const a of attributes.filter((a) => a.type !== "textarea")) groups.set(a.group, [...(groups.get(a.group) ?? []), a]);
  const disclosures = attributes.filter((a) => a.type === "textarea");

  return (
    <Container className="py-6 md:py-10">
      <nav className="flex items-center gap-1 text-sm text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/explore" className="hover:text-foreground">
          Explore
        </Link>
        <ChevronRight className="size-3.5" />
        {category ? (
          <Link href={`/explore?category=${category.slug}`} className="hover:text-foreground">
            {category.name}
          </Link>
        ) : null}
      </nav>

      {p.status !== "published" ? (
        <Notice tone="warn" className="mt-4">
          Preview: this listing is <strong>{p.status.replace("_", " ")}</strong> and not visible to renters.
          {isOwner ? (
            <>
              {" "}
              <Link href={`/listings/${p.id}/edit`} className="underline">
                Continue editing
              </Link>
            </>
          ) : null}
        </Notice>
      ) : null}

      <header className="mt-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold md:text-5xl">{p.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1 text-foreground">
              <Star className="size-4 fill-foreground" strokeWidth={0} />
              {productRep.avg_rating === null ? "No item reviews yet" : `${Number(productRep.avg_rating).toFixed(1)} item rating (${productRep.review_count})`}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="size-4" strokeWidth={1.75} />
              {detail.locality ?? "Chennai"} - {formatDistance(distance)}
            </span>
            {[p.brand, p.model].filter(Boolean).length ? <span>{[p.brand, p.model].filter(Boolean).join(" ")}</span> : null}
          </div>
        </div>
      </header>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_400px] lg:gap-14">
        <div className="min-w-0">
          <MediaGallery items={gallery} name={p.name} />
          {media.some((m) => m.source_type === "template_video") ? (
            <p className="mt-2 text-xs text-muted-foreground">Template videos are generated from the owner&apos;s photos and listing details for presentation. The original photos show the actual condition.</p>
          ) : null}

          <section className="mt-12">
            <h2 className="text-2xl font-semibold">About this item</h2>
            <p className="mt-4 max-w-[70ch] leading-relaxed whitespace-pre-line text-foreground/85">{p.description || "The owner hasn't added a description yet."}</p>
          </section>

          <section className="mt-12 grid gap-8 md:grid-cols-2">
            <div>
              <h2 className="text-xl font-semibold">Specifications</h2>
              <dl className="mt-4 divide-y divide-border border-y border-border">
                <Row label="Category" value={category?.name ?? "-"} />
                {p.brand ? <Row label="Brand" value={p.brand} /> : null}
                {p.model ? <Row label="Model" value={p.model} /> : null}
                {[...groups.values()].flat().map((a) => (
                  <Row key={a.key} label={a.label} value={formatAttributeValue({ unit: a.unit } as never, a.value)} />
                ))}
              </dl>
              <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                <BadgeCheck className="size-3.5" strokeWidth={1.75} /> All details are confirmed by the owner{p.ai_assisted ? " (AI-assisted draft, owner-approved)" : ""}.
              </p>
            </div>
            <div>
              <h2 className="text-xl font-semibold">Condition and disclosures</h2>
              <dl className="mt-4 divide-y divide-border border-y border-border">
                <Row label="Condition" value={p.condition ? CONDITION_LABEL[p.condition] : "Not stated"} />
                {p.product_age_months !== null ? <Row label="Age" value={p.product_age_months >= 12 ? `${Math.floor(p.product_age_months / 12)} yr ${p.product_age_months % 12} mo` : `${p.product_age_months} months`} /> : null}
                {p.original_value_paise ? <Row label="Original purchase value" value={formatINR(p.original_value_paise)} /> : null}
                {p.estimated_value_paise ? <Row label="Current estimated value" value={formatINR(p.estimated_value_paise)} /> : null}
                <Row label="Included" value={p.accessories.length ? p.accessories.join(", ") : "Item only"} />
              </dl>
              <div className="mt-4 rounded-2xl bg-warn-soft p-4 text-sm text-warn">
                <p className="flex items-center gap-1.5 font-medium">
                  <ShieldAlert className="size-4" strokeWidth={1.75} /> Existing damage
                </p>
                <p className="mt-1 leading-relaxed">{p.existing_damage || "None disclosed by the owner."}</p>
              </div>
              {disclosures.map((d) => (
                <div key={d.key} className="mt-3 rounded-2xl border border-border p-4 text-sm">
                  <p className="font-medium">{d.label}</p>
                  <p className="mt-1 leading-relaxed text-muted-foreground">{String(d.value)}</p>
                </div>
              ))}
              {category?.regulatory_notes ? <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{category.regulatory_notes}</p> : null}
            </div>
          </section>

          <section className="mt-12">
            <h2 className="text-xl font-semibold">Rental terms</h2>
            <div className="mt-4 grid gap-6 md:grid-cols-[1fr_1fr]">
              <dl className="divide-y divide-border border-y border-border">
                {priceRows.map((r) => (
                  <Row key={r.unit} label={`Per ${UNIT_LABEL[r.unit]}`} value={formatINR(r.paise)} />
                ))}
                <Row label="Minimum rental" value={formatHours(p.min_duration_hours)} />
                <Row label="Maximum rental" value={formatHours(p.max_duration_hours)} />
              </dl>
              <dl className="divide-y divide-border border-y border-border">
                <Row label="Refundable deposit" value={p.security_deposit_paise ? formatINR(p.security_deposit_paise) : "None"} />
                <Row label="Late return fee" value={p.late_fee_per_day_paise ? `${formatINR(p.late_fee_per_day_paise)} / day` : "None"} />
                {p.cleaning_fee_paise ? <Row label="Cleaning" value={`${formatINR(p.cleaning_fee_paise)} (${p.cleaning_responsibility === "renter" ? "renter cleans" : p.cleaning_responsibility === "owner" ? "owner cleans" : "service partner"})`} /> : null}
                <Row label="Pickup" value={`${detail.locality ?? "Chennai"} (exact address after confirmation)`} />
                <Row label="Delivery" value={p.fulfilment_options.some((f) => f !== "renter_pickup") ? `Available${p.delivery_fee_paise ? `, ${formatINR(p.delivery_fee_paise)}` : ""}` : "Pickup only"} />
              </dl>
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-sm text-muted-foreground">
              <Truck className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} /> Cancellation ({p.cancellation_policy}): {CANCELLATION_COPY[p.cancellation_policy]}
            </p>
          </section>

          <section className="mt-12">
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <CalendarDays className="size-5" strokeWidth={1.75} /> Availability
            </h2>
            <div className="mt-4 max-w-md">
              <AvailabilityCalendar busy={(busy ?? []) as { start_at: string; end_at: string; kind: string }[]} />
            </div>
          </section>

          <section className="mt-12 rounded-[2rem] border border-border bg-card p-6 md:p-8">
            <h2 className="text-xl font-semibold">Who you&apos;re renting from</h2>
            {owner ? (
              <div className="mt-5 grid gap-8 md:grid-cols-[1.2fr_1fr]">
                <div className="flex gap-4">
                  <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand-soft font-display text-lg font-semibold text-brand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {owner.avatar_url ? <img src={owner.avatar_url} alt="" className="size-full object-cover" /> : initials(owner.display_name)}
                  </span>
                  <div>
                    <Link href={`/users/${owner.id}`} className="text-lg font-semibold hover:underline">
                      {owner.business_name ?? owner.display_name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      Member since {formatMonth(owner.member_since)}
                      {owner.home_locality ? ` - ${owner.home_locality}` : ""}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Pill tone={owner.email_verified ? "success" : "neutral"}>
                        <Mail className="size-3" /> Email {owner.email_verified ? "verified" : "unverified"}
                      </Pill>
                      <Pill tone={owner.phone_verified ? "success" : "neutral"}>
                        <Phone className="size-3" /> Mobile {owner.phone_verified ? "verified" : "unverified"}
                      </Pill>
                      <Pill tone={owner.identity_verified ? "success" : "neutral"}>
                        <BadgeCheck className="size-3" /> ID {owner.identity_verified ? "verified" : "not verified"}
                      </Pill>
                      {owner.business_name ? <Pill tone={owner.business_verified ? "success" : "neutral"}>Business{owner.business_verified ? " verified" : ""}</Pill> : null}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-6">
                  <ReputationStat label="Owner rating (from renters)" rating={ownerRep.avg_rating} count={ownerRep.review_count} />
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">Completed rentals</span>
                    <span className="font-display text-2xl font-semibold tabular">{ownerRep.completed_rentals}</span>
                    <span className="text-xs text-muted-foreground">as an owner</span>
                  </div>
                </div>
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-6 border-t border-border pt-5 text-sm">
              <span className="flex items-center gap-1.5">
                <ClipboardCheck className="size-4 text-brand" strokeWidth={1.75} /> {productRep.completed_rentals} completed rental{productRep.completed_rentals === 1 ? "" : "s"} of this item
              </span>
              <span className="flex items-center gap-1.5 text-muted-foreground">{detail.documentedHandovers} documented handover/return record{detail.documentedHandovers === 1 ? "" : "s"}</span>
            </div>
          </section>

          <ReviewsBlock title="Item reviews" subtitle="From renters who completed a rental of this item." reviews={productReviews} type="product" />
          <ReviewsBlock title="Owner reviews" subtitle="How renters rated this owner across all their items." reviews={ownerReviews} type="renter_to_owner" />
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          {display ? (
            <BookingPanel
              productId={p.id}
              product={p as PricedProduct}
              displayPrice={{ paise: display.paise, unit: display.unit }}
              fees={{ commissionPercent: settings.commissionPercent, serviceFeePercent: settings.serviceFeePercent }}
              signedIn={Boolean(viewer)}
              isOwner={isOwner}
              bookable={p.status === "published"}
              cancellationCopy={CANCELLATION_COPY[p.cancellation_policy]}
            />
          ) : (
            <Notice>Pricing not set yet.</Notice>
          )}
        </aside>
      </div>
    </Container>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

function ReviewsBlock({ title, subtitle, reviews, type }: { title: string; subtitle: string; reviews: ReviewView[]; type: "product" | "renter_to_owner" }) {
  const labels = Object.fromEntries(REVIEW_CRITERIA[type].map((c) => [c.key, c.label]));
  return (
    <section className="mt-12">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle} Only verified, completed bookings can leave reviews.</p>
      {reviews.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">No reviews yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {reviews.map((r) => (
            <li key={r.id} className="py-5">
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium">{r.reviewer_name}</span>
                <span className="text-xs text-muted-foreground">{formatDate(r.created_at)}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <Stars value={r.rating} />
                {Object.entries(r.criteria).map(([k, v]) => (
                  <span key={k} className="tabular">
                    {labels[k] ?? k}: {v}/5
                  </span>
                ))}
              </div>
              {r.review_text ? <p className="mt-2 max-w-[70ch] leading-relaxed">{r.review_text}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
