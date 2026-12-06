import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, ClipboardCheck, MapPin, ShieldCheck } from "lucide-react";
import { Container, Notice, Panel } from "@/components/ui-kit";
import { BookingStatusBadge, Pill } from "@/components/status-badge";
import { ReputationStat } from "@/components/rating";
import { BookingActions } from "@/components/booking/booking-actions";
import { ReviewForms } from "@/components/booking/review-forms";
import { ClaimPanel } from "@/components/booking/claim-panel";
import { Chat } from "@/components/booking/chat";
import { requireViewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { actorFor, LIFECYCLE_STEPS, lifecycleIndex, STATUS_LABEL, type BookingStatus } from "@/lib/domain/booking-machine";
import { CONTACT_SHARING_STATUSES } from "@/lib/domain/contact-privacy";
import { CLAIM_TYPE_LABEL, type ClaimType } from "@/lib/domain/disputes";
import { checkReviewPermission, type ReviewType } from "@/lib/domain/reviews";
import { formatINR, UNIT_LABEL } from "@/lib/domain/pricing";
import { formatDateTime, initials } from "@/lib/format";
import { getPublicProfile, getReputation } from "@/lib/queries";
import { existingReviewTypes } from "@/lib/services/reviews";
import { signedUrls } from "@/lib/storage";
import type { BookingRow, PaymentRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata = { title: "Booking" };

export default async function BookingPage({ params }: PageProps<"/bookings/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const viewer = await requireViewer(`/bookings/${id}`);
  const admin = createAdminClient();
  const { data: b } = await admin.from("bookings").select("*").eq("id", id).maybeSingle();
  if (!b) notFound();
  const booking = b as BookingRow;
  const party = actorFor(booking, viewer.id);
  if (!party && viewer.role !== "admin") notFound();
  const otherId = party === "owner" ? booking.renter_id : booking.owner_id;

  const [{ data: product }, { data: photo }, other, otherRep, { data: payments }, { data: history }, { data: records }, { data: claims }, { data: convo }, myReviews] = await Promise.all([
    admin.from("products").select("id, name, accessories, existing_damage").eq("id", booking.product_id).single(),
    admin.from("product_media").select("media_url").eq("product_id", booking.product_id).eq("source_type", "original_photo").order("display_order").limit(1).maybeSingle(),
    getPublicProfile(otherId),
    getReputation(otherId),
    admin.from("payments").select("*").eq("booking_id", id).order("created_at"),
    admin.from("booking_status_history").select("from_status, to_status, note, created_at").eq("booking_id", id).order("created_at"),
    admin.from("handover_records").select("*").eq("booking_id", id).order("created_at"),
    admin.from("damage_claims").select("*").eq("booking_id", id).order("created_at", { ascending: false }),
    admin.from("conversations").select("id").eq("booking_id", id).maybeSingle(),
    party ? existingReviewTypes(id, viewer.id) : Promise.resolve([] as ReviewType[]),
  ]);

  // Exact pickup details come from a guarded RPC that only answers participants of confirmed bookings.
  type Pickup = { address_line: string; landmark: string | null; pincode: string; locality: string };
  let pickup: Pickup | null = null;
  if (party && CONTACT_SHARING_STATUSES.has(booking.booking_status)) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("get_booking_pickup_details", { p_booking_id: id });
    pickup = (data as Pickup[] | null)?.[0] ?? null;
  }

  const recs = (records ?? []) as { id: string; stage: "handover" | "return"; party: string; evidence_paths: string[]; checklist_data: Record<string, unknown>; confirmation_status: string; created_at: string }[];
  const claimRows = (claims ?? []) as { id: string; claim_type: ClaimType; claim_description: string; evidence_paths: string[]; renter_evidence_paths: string[]; estimated_cost_paise: number; renter_response: string | null; renter_response_text: string | null; resolution_status: string; resolution_amount_paise: number | null; resolution_note: string | null; created_at: string }[];
  const allPaths = [...recs.flatMap((r) => r.evidence_paths), ...claimRows.flatMap((c) => [...c.evidence_paths, ...c.renter_evidence_paths])];
  const urls = await signedUrls("evidence", allPaths);

  const { data: messages } = convo
    ? await admin.from("messages").select("id, sender_id, content, attachment_paths, read_at, created_at").eq("conversation_id", convo.id).order("created_at").limit(200)
    : { data: [] };
  const chatUrls = await signedUrls("chat", (messages ?? []).flatMap((m: { attachment_paths: string[] }) => m.attachment_paths));

  const pays = (payments ?? []) as PaymentRow[];
  const sandbox = pays.some((p) => p.is_sandbox);
  const idx = lifecycleIndex(booking.booking_status);
  const lines = (booking.price_snapshot.lines as { key: string; label: string; amountPaise: number; refundable?: boolean }[] | undefined) ?? [];
  const reviewTypes: ReviewType[] = party === "owner" ? ["owner_to_renter"] : party === "renter" ? ["renter_to_owner", "product"] : [];
  const reviewable = reviewTypes.filter((t) => checkReviewPermission(booking, viewer.id, t, myReviews).ok);
  const risk = booking.risk_assessment as { reasons?: string[]; howToImprove?: string[]; tier?: string };

  return (
    <Container className="py-8 md:py-12">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Dashboard
      </Link>
      <div className="mt-4 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo ? <img src={photo.media_url} alt="" className="size-16 rounded-2xl object-cover" /> : <div className="size-16 rounded-2xl bg-muted" />}
          <div>
            <Link href={`/products/${booking.product_id}`} className="font-display text-2xl font-semibold hover:underline md:text-3xl">
              {product?.name}
            </Link>
            <p className="text-sm text-muted-foreground tabular">
              {formatDateTime(booking.start_at)} - {formatDateTime(booking.end_at)} ({booking.rental_units} {UNIT_LABEL[booking.rental_unit]}
              {booking.rental_units > 1 ? "s" : ""})
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Pill>{party === "owner" ? "You are the owner" : party === "renter" ? "You are renting" : "Admin view"}</Pill>
          <BookingStatusBadge status={booking.booking_status} />
        </div>
      </div>

      {!["CANCELLED", "REFUNDED", "REFUND_PENDING"].includes(booking.booking_status) ? (
        <ol className="mt-8 grid grid-cols-3 gap-2 md:grid-cols-6">
          {LIFECYCLE_STEPS.map((s) => {
            const done = lifecycleIndex(s.status) <= idx;
            return (
              <li key={s.status} className={cn("rounded-2xl border px-3 py-2.5 text-xs", done ? "border-brand/30 bg-brand-soft text-brand" : "border-border bg-card text-muted-foreground")}>
                <span className="block font-semibold">{s.label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {sandbox ? (
        <Notice tone="warn" className="mt-6">
          Sandbox payments: this booking used the development payment provider. No real money was charged, refunded or paid out.
        </Notice>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid gap-6">
          <Panel>
            <h2 className="font-sans text-lg font-semibold tracking-normal">What happens next</h2>
            <BookingActions
              bookingId={id}
              status={booking.booking_status}
              party={party}
              requiresReview={booking.requires_manual_review && booking.manual_review_status !== "approved"}
              reviewDeclined={booking.manual_review_status === "declined"}
              handoverParties={recs.filter((r) => r.stage === "handover").map((r) => r.party)}
              returnParties={recs.filter((r) => r.stage === "return").map((r) => r.party)}
              hasOpenClaim={claimRows.some((c) => ["open", "under_review", "renter_responded"].includes(c.resolution_status))}
            />
            {booking.requires_manual_review && party === "renter" && risk.reasons?.length ? (
              <div className="mt-5 rounded-2xl bg-muted p-4 text-sm">
                <p className="font-medium">Why this request is being reviewed</p>
                <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                  {risk.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                {risk.howToImprove?.length ? (
                  <>
                    <p className="mt-3 font-medium">How to raise your limit</p>
                    <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                      {risk.howToImprove.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>
            ) : null}
          </Panel>

          {claimRows.length ? (
            <Panel>
              <h2 className="font-sans text-lg font-semibold tracking-normal">Damage claim</h2>
              {claimRows.map((c) => (
                <ClaimPanel
                  key={c.id}
                  bookingId={id}
                  party={party}
                  claim={{ ...c, typeLabel: CLAIM_TYPE_LABEL[c.claim_type] }}
                  evidence={c.evidence_paths.map((p) => urls[p]).filter(Boolean)}
                  renterEvidence={c.renter_evidence_paths.map((p) => urls[p]).filter(Boolean)}
                />
              ))}
            </Panel>
          ) : null}

          {recs.length ? (
            <Panel>
              <h2 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal">
                <ClipboardCheck className="size-5" strokeWidth={1.75} /> Condition records
              </h2>
              <div className="mt-4 grid gap-5">
                {recs.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-medium capitalize">
                        {r.stage} - recorded by {r.party}
                      </span>
                      <span className="text-muted-foreground">{formatDateTime(r.created_at)}</span>
                    </div>
                    <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {r.evidence_paths.map((p) =>
                        urls[p] ? (
                          <a key={p} href={urls[p]} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={urls[p]} alt={`${r.stage} evidence`} className="aspect-square rounded-xl object-cover" />
                          </a>
                        ) : null,
                      )}
                    </div>
                    <dl className="mt-3 grid gap-1 text-sm">
                      <div>
                        <dt className="inline text-muted-foreground">Matches listing: </dt>
                        <dd className="inline">{r.checklist_data.conditionMatchesListing ? "Yes" : "No - see notes"}</dd>
                      </div>
                      {r.checklist_data.visibleDamage ? (
                        <div>
                          <dt className="inline text-muted-foreground">Visible damage: </dt>
                          <dd className="inline">{String(r.checklist_data.visibleDamage)}</dd>
                        </div>
                      ) : null}
                      {Array.isArray(r.checklist_data.accessoriesPresent) ? (
                        <div>
                          <dt className="inline text-muted-foreground">Accessories present: </dt>
                          <dd className="inline">{(r.checklist_data.accessoriesPresent as string[]).join(", ") || "None"}</dd>
                        </div>
                      ) : null}
                      {r.checklist_data.notes ? (
                        <div>
                          <dt className="inline text-muted-foreground">Notes: </dt>
                          <dd className="inline">{String(r.checklist_data.notes)}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>
                ))}
              </div>
            </Panel>
          ) : null}

          {reviewable.length ? (
            <Panel>
              <h2 className="font-sans text-lg font-semibold tracking-normal">Leave your reviews</h2>
              <ReviewForms bookingId={id} types={reviewable} />
            </Panel>
          ) : null}

          {party ? (
            <Panel className="scroll-mt-24" >
              <div id="chat" />
              <h2 className="font-sans text-lg font-semibold tracking-normal">Messages</h2>
              {!CONTACT_SHARING_STATUSES.has(booking.booking_status) ? (
                <p className="mt-1 text-xs text-muted-foreground">Phone numbers, emails and payment IDs are hidden until the booking is confirmed. Never pay outside Rently.</p>
              ) : null}
              <Chat
                bookingId={id}
                viewerId={viewer.id}
                messages={((messages ?? []) as { id: string; sender_id: string; content: string; attachment_paths: string[]; read_at: string | null; created_at: string }[]).map((m) => ({
                  ...m,
                  attachments: m.attachment_paths.map((p) => chatUrls[p]).filter(Boolean),
                }))}
                closed={["CANCELLED", "REFUNDED"].includes(booking.booking_status)}
              />
            </Panel>
          ) : null}
        </div>

        <div className="grid gap-6 self-start">
          <Panel>
            <h2 className="font-sans text-lg font-semibold tracking-normal">{party === "owner" ? "Renter" : "Owner"}</h2>
            {other ? (
              <div className="mt-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft font-display font-semibold text-brand">{initials(other.display_name)}</span>
                  <div>
                    <Link href={`/users/${other.id}`} className="font-semibold hover:underline">
                      {other.display_name}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {other.email_verified ? <Pill tone="success">Email</Pill> : null}
                      {other.phone_verified ? <Pill tone="success">Mobile</Pill> : null}
                      {other.identity_verified ? (
                        <Pill tone="success">
                          <BadgeCheck className="size-3" /> ID
                        </Pill>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-4">
                  {party === "owner" ? (
                    <>
                      <ReputationStat label="Renter rating" rating={otherRep.renter.avg_rating} count={otherRep.renter.review_count} />
                      <div>
                        <p className="text-xs text-muted-foreground">On-time returns</p>
                        <p className="font-display text-2xl font-semibold tabular">{otherRep.renter.on_time_return_rate === null ? "-" : `${Math.round(Number(otherRep.renter.on_time_return_rate) * 100)}%`}</p>
                        <p className="text-xs text-muted-foreground tabular">{otherRep.renter.completed_rentals} completed rentals</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <ReputationStat label="Owner rating" rating={otherRep.owner.avg_rating} count={otherRep.owner.review_count} />
                      <div>
                        <p className="text-xs text-muted-foreground">Completed as owner</p>
                        <p className="font-display text-2xl font-semibold tabular">{otherRep.owner.completed_rentals}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : null}
          </Panel>

          <Panel>
            <h2 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal">
              <MapPin className="size-5" strokeWidth={1.75} /> Pickup
            </h2>
            {pickup ? (
              <div className="mt-3 text-sm">
                <p className="font-medium">{pickup.address_line}</p>
                {pickup.landmark ? <p className="text-muted-foreground">Near {pickup.landmark}</p> : null}
                <p className="text-muted-foreground">
                  {pickup.locality}, Chennai {pickup.pincode}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">The exact address is shared here once the booking is paid and confirmed.</p>
            )}
            <p className="mt-3 text-xs text-muted-foreground">Method: {booking.fulfilment_method.replace("_", " ")}</p>
          </Panel>

          <Panel>
            <h2 className="font-sans text-lg font-semibold tracking-normal">Payment summary</h2>
            <dl className="mt-4 space-y-2 text-sm tabular">
              {lines
                .filter((l) => !l.refundable)
                .map((l) => (
                  <div key={l.key} className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{l.label}</dt>
                    <dd>{formatINR(l.amountPaise)}</dd>
                  </div>
                ))}
              {booking.deposit_amount_paise > 0 ? (
                <div className="flex justify-between gap-3 rounded-xl bg-brand-soft px-3 py-2 text-brand">
                  <dt className="flex items-center gap-1.5">
                    <ShieldCheck className="size-4" /> Refundable deposit
                  </dt>
                  <dd>{formatINR(booking.deposit_amount_paise)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
                <dt>Total</dt>
                <dd>{formatINR(booking.total_amount_paise)}</dd>
              </div>
              {party === "owner" ? (
                <div className="flex justify-between gap-3 pt-1 text-muted-foreground">
                  <dt>Your gross proceeds (after {String(booking.price_snapshot.commissionPercent ?? "")}% commission)</dt>
                  <dd>{formatINR(booking.owner_payout_paise)}</dd>
                </div>
              ) : null}
            </dl>
            {pays.length ? (
              <ul className="mt-5 space-y-1.5 border-t border-border pt-4 text-xs">
                {pays.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span className="text-muted-foreground">
                      {p.payment_type.replace("_", " ")} - {p.payment_status}
                      {p.is_sandbox ? " (sandbox)" : ""}
                    </span>
                    <span className="tabular">{formatINR(p.amount_paise)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </Panel>

          <Panel>
            <h2 className="font-sans text-lg font-semibold tracking-normal">History</h2>
            <ol className="mt-4 space-y-3 border-l border-border pl-4 text-sm">
              {((history ?? []) as { from_status: BookingStatus | null; to_status: BookingStatus; note: string | null; created_at: string }[]).map((h, i) => (
                <li key={i}>
                  <p className="font-medium">{STATUS_LABEL[h.to_status]}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(h.created_at)}
                    {h.note ? ` - ${h.note}` : ""}
                  </p>
                </li>
              ))}
            </ol>
            {booking.cancellation_reason ? <p className="mt-3 text-sm text-muted-foreground">Reason: {booking.cancellation_reason}</p> : null}
          </Panel>
        </div>
      </div>
    </Container>
  );
}
