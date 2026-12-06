import { notFound } from "next/navigation";
import { BadgeCheck, Mail, Phone } from "lucide-react";
import { Container } from "@/components/ui-kit";
import { ProductCard } from "@/components/product-card";
import { ReputationStat, Stars } from "@/components/rating";
import { Pill } from "@/components/status-badge";
import { getPublicProfile, getReputation, getReviewsFor, searchProducts } from "@/lib/queries";
import { formatDate, formatMonth, initials } from "@/lib/format";

export const metadata = { title: "Member profile" };

export default async function UserPage({ params }: PageProps<"/users/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const profile = await getPublicProfile(id);
  if (!profile) notFound();
  const [rep, asOwner, asRenter, { items: listings }] = await Promise.all([
    getReputation(id),
    getReviewsFor({ revieweeId: id, type: "renter_to_owner" }, 6),
    getReviewsFor({ revieweeId: id, type: "owner_to_renter" }, 6),
    searchProducts({ ownerId: id, sort: "recent", limit: 12 }),
  ]);

  return (
    <Container className="py-10">
      <div className="grid gap-10 lg:grid-cols-[340px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[2rem] border border-border bg-card p-7">
            <span className="flex size-20 items-center justify-center overflow-hidden rounded-3xl bg-brand-soft font-display text-2xl font-semibold text-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="size-full object-cover" /> : initials(profile.display_name)}
            </span>
            <h1 className="mt-5 text-3xl font-semibold">{profile.business_name ?? profile.display_name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Member since {formatMonth(profile.member_since)}
              {profile.home_locality ? ` - ${profile.home_locality}` : ""}
            </p>
            {profile.bio ? <p className="mt-4 text-sm leading-relaxed">{profile.bio}</p> : null}
            <div className="mt-5 flex flex-wrap gap-1.5">
              <Pill tone={profile.email_verified ? "success" : "neutral"}>
                <Mail className="size-3" /> Email
              </Pill>
              <Pill tone={profile.phone_verified ? "success" : "neutral"}>
                <Phone className="size-3" /> Mobile
              </Pill>
              <Pill tone={profile.identity_verified ? "success" : "neutral"}>
                <BadgeCheck className="size-3" /> ID
              </Pill>
            </div>
          </div>
        </aside>
        <div>
          <section className="grid gap-6 rounded-[2rem] border border-border bg-card p-7 md:grid-cols-2">
            <div className="grid gap-4">
              <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">As an owner</p>
              <ReputationStat label="Owner rating (from renters)" rating={rep.owner.avg_rating} count={rep.owner.review_count} />
              <p className="text-sm text-muted-foreground tabular">{rep.owner.completed_rentals} completed rentals as owner</p>
            </div>
            <div className="grid gap-4 border-t border-border pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-6">
              <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">As a renter</p>
              <ReputationStat label="Renter rating (from owners)" rating={rep.renter.avg_rating} count={rep.renter.review_count} />
              <p className="text-sm text-muted-foreground tabular">
                {rep.renter.completed_rentals} completed rentals as renter
                {rep.renter.on_time_return_rate !== null ? ` - ${Math.round(Number(rep.renter.on_time_return_rate) * 100)}% returned on time` : ""}
              </p>
            </div>
          </section>
          <p className="mt-3 text-xs text-muted-foreground">Ratings are kept separate on purpose and come only from completed, verified rentals.</p>

          {listings.length ? (
            <section className="mt-12">
              <h2 className="text-2xl font-semibold">Listings</h2>
              <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
                {listings.map((p, i) => (
                  <ProductCard key={p.id} p={p} index={i} />
                ))}
              </div>
            </section>
          ) : null}

          <div className="mt-12 grid gap-10 md:grid-cols-2">
            <ReviewList title="What renters say" reviews={asOwner} />
            <ReviewList title="What owners say" reviews={asRenter} />
          </div>
        </div>
      </div>
    </Container>
  );
}

function ReviewList({ title, reviews }: { title: string; reviews: Awaited<ReturnType<typeof getReviewsFor>> }) {
  return (
    <section>
      <h2 className="text-xl font-semibold">{title}</h2>
      {reviews.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No reviews yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {reviews.map((r) => (
            <li key={r.id} className="py-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{r.reviewer_name}</span>
                <span className="text-xs text-muted-foreground">{formatDate(r.created_at)}</span>
              </div>
              <Stars value={r.rating} />
              {r.review_text ? <p className="mt-1 text-sm leading-relaxed">{r.review_text}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
