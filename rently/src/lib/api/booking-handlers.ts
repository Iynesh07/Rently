import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import * as uc from "@/lib/usecases/bookings";
import { loadBookingForViewer } from "@/lib/services/bookings";
import { existingReviewTypes } from "@/lib/services/reviews";
import { getPublicProfile, getReputation } from "@/lib/queries";
import { signedUrls } from "@/lib/storage";
import { CONTACT_SHARING_STATUSES } from "@/lib/domain/contact-privacy";
import { checkReviewPermission, REVIEW_CRITERIA, type ReviewType } from "@/lib/domain/reviews";
import { bookingActions } from "@/lib/domain/booking-actions";
import { CLAIM_TYPE_LABEL, type ClaimType } from "@/lib/domain/disputes";
import { getPaymentProvider } from "@/lib/payments/provider";
import type { PaymentRow } from "@/lib/types";
import { requireUser, userClient, type ApiCtx } from "./core";

const db = () => createAdminClient();
const id = (ctx: ApiCtx, k = "id") => z.string().uuid().parse(ctx.params[k]);

export async function listBookings(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const role = ctx.query.get("role") === "owner" ? "owner_id" : "renter_id";
  const page = Math.max(1, Number(ctx.query.get("page")) || 1);
  const size = 20;
  const { data, count } = await db()
    .from("bookings")
    .select("id, booking_status, start_at, end_at, total_amount_paise, owner_payout_paise, deposit_amount_paise, created_at, product_id, products(name, product_media(media_url, source_type, display_order))", { count: "exact" })
    .eq(role, v.id)
    .order("start_at", { ascending: false })
    .range((page - 1) * size, page * size - 1);
  const items = ((data ?? []) as unknown as (Record<string, unknown> & { products: { name: string; product_media: { media_url: string; source_type: string; display_order: number }[] } | null })[]).map((b) => {
    const { products, ...rest } = b;
    const cover = products?.product_media.filter((m) => m.source_type === "original_photo").sort((a, c) => a.display_order - c.display_order)[0];
    return { ...rest, product_name: products?.name ?? "", cover_url: cover?.media_url ?? null };
  });
  return { items, total: count ?? 0, page, has_more: page * size < (count ?? 0) };
}

export async function createBooking(ctx: ApiCtx) {
  const r = await uc.requestBooking(requireUser(ctx), ctx.body as never);
  return { booking_id: r.bookingId, manual_review: r.review, reasons: r.reasons };
}

/** Everything a participant needs for one booking, including the server-decided next actions. */
export async function bookingDetail(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const { booking, party } = await loadBookingForViewer(id(ctx), v);
  const otherId = party === "owner" ? booking.renter_id : booking.owner_id;
  const [{ data: product }, { data: cover }, other, otherRep, { data: payments }, { data: history }, { data: records }, { data: claims }, mine] = await Promise.all([
    db().from("products").select("id, name, accessories, existing_damage").eq("id", booking.product_id).single(),
    db().from("product_media").select("media_url").eq("product_id", booking.product_id).eq("source_type", "original_photo").order("display_order").limit(1).maybeSingle(),
    getPublicProfile(otherId),
    getReputation(otherId),
    db().from("payments").select("*").eq("booking_id", booking.id).order("created_at"),
    db().from("booking_status_history").select("from_status, to_status, note, created_at").eq("booking_id", booking.id).order("created_at"),
    db().from("handover_records").select("id, stage, party, evidence_paths, checklist_data, confirmation_status, created_at").eq("booking_id", booking.id).order("created_at"),
    db().from("damage_claims").select("*").eq("booking_id", booking.id).order("created_at", { ascending: false }),
    party ? existingReviewTypes(booking.id, v.id) : Promise.resolve([] as ReviewType[]),
  ]);

  let pickup: unknown = null;
  if (party && CONTACT_SHARING_STATUSES.has(booking.booking_status) && ctx.token) {
    const { data } = await userClient(ctx.token).rpc("get_booking_pickup_details", { p_booking_id: booking.id });
    pickup = (data as unknown[] | null)?.[0] ?? null;
  }

  type Rec = { id: string; stage: string; party: string; evidence_paths: string[]; checklist_data: Record<string, unknown>; confirmation_status: string; created_at: string };
  type Claim = { id: string; raised_by: string; claim_type: ClaimType; claim_description: string; evidence_paths: string[]; renter_evidence_paths: string[]; estimated_cost_paise: number; renter_response: string | null; renter_response_text: string | null; resolution_status: string; resolution_amount_paise: number | null; resolution_note: string | null; created_at: string };
  const recs = (records ?? []) as Rec[];
  const claimRows = (claims ?? []) as Claim[];
  const urls = await signedUrls("evidence", [...recs.flatMap((r) => r.evidence_paths), ...claimRows.flatMap((c) => [...c.evidence_paths, ...c.renter_evidence_paths])]);
  const openClaim = claimRows.find((c) => ["open", "under_review", "renter_responded"].includes(c.resolution_status));
  const reviewTypes: ReviewType[] = party === "owner" ? ["owner_to_renter"] : party === "renter" ? ["renter_to_owner", "product"] : [];
  const reviewsAvailable = reviewTypes.filter((t) => checkReviewPermission(booking, v.id, t, mine).ok);
  const risk = booking.risk_assessment as { reasons?: string[]; howToImprove?: string[] };

  return {
    booking: {
      id: booking.id,
      product_id: booking.product_id,
      status: booking.booking_status,
      start_at: booking.start_at,
      end_at: booking.end_at,
      rental_unit: booking.rental_unit,
      rental_units: booking.rental_units,
      rental_amount_paise: booking.rental_amount_paise,
      deposit_amount_paise: booking.deposit_amount_paise,
      service_fee_paise: booking.service_fee_paise,
      delivery_fee_paise: booking.delivery_fee_paise,
      cleaning_fee_paise: booking.cleaning_fee_paise,
      total_amount_paise: booking.total_amount_paise,
      owner_payout_paise: party === "owner" ? booking.owner_payout_paise : null,
      fulfilment_method: booking.fulfilment_method,
      renter_note: booking.renter_note,
      cancellation_reason: booking.cancellation_reason,
      requires_manual_review: booking.requires_manual_review && booking.manual_review_status !== "approved",
      review_reasons: risk.reasons ?? [],
      how_to_improve: risk.howToImprove ?? [],
      lines: (booking.price_snapshot.lines as { key: string; label: string; amountPaise: number; refundable?: boolean }[] | undefined)?.map((l) => ({ key: l.key, label: l.label, amount_paise: l.amountPaise, refundable: Boolean(l.refundable) })) ?? [],
    },
    party,
    product: { id: product?.id, name: product?.name, accessories: product?.accessories ?? [], existing_damage: product?.existing_damage ?? null, cover_url: cover?.media_url ?? null },
    other_party: other,
    other_reputation: party === "owner" ? otherRep.renter : otherRep.owner,
    pickup,
    payments: ((payments ?? []) as PaymentRow[]).map((p) => ({ id: p.id, payment_type: p.payment_type, payment_status: p.payment_status, amount_paise: p.amount_paise, is_sandbox: p.is_sandbox, created_at: p.created_at })),
    history: history ?? [],
    records: recs.map((r) => ({ ...r, evidence_urls: r.evidence_paths.map((p) => urls[p]).filter(Boolean) })),
    claims: claimRows.map((c) => ({
      id: c.id,
      claim_type: c.claim_type,
      type_label: CLAIM_TYPE_LABEL[c.claim_type],
      description: c.claim_description,
      estimated_cost_paise: c.estimated_cost_paise,
      renter_response: c.renter_response,
      renter_response_text: c.renter_response_text,
      resolution_status: c.resolution_status,
      resolution_amount_paise: c.resolution_amount_paise,
      resolution_note: c.resolution_note,
      evidence_urls: c.evidence_paths.map((p) => urls[p]).filter(Boolean),
      renter_evidence_urls: c.renter_evidence_paths.map((p) => urls[p]).filter(Boolean),
      raised_by_me: c.raised_by === v.id,
    })),
    actions: bookingActions({
      status: booking.booking_status,
      party,
      requiresReview: booking.requires_manual_review && booking.manual_review_status !== "approved",
      reviewDeclined: booking.manual_review_status === "declined",
      handoverParties: recs.filter((r) => r.stage === "handover").map((r) => r.party),
      returnParties: recs.filter((r) => r.stage === "return").map((r) => r.party),
      openClaim: openClaim ? { status: openClaim.resolution_status, raisedByViewer: openClaim.raised_by === v.id } : null,
      reviewsAvailable,
    }),
    review_criteria: Object.fromEntries(reviewsAvailable.map((t) => [t, REVIEW_CRITERIA[t]])),
    contact_sharing: CONTACT_SHARING_STATUSES.has(booking.booking_status),
    payment_sandbox: getPaymentProvider().isSandbox,
  };
}

const ok = { ok: true };

export async function accept(ctx: ApiCtx) {
  await uc.accept(requireUser(ctx), id(ctx));
  return ok;
}
export async function decline(ctx: ApiCtx) {
  await uc.decline(requireUser(ctx), id(ctx), String(ctx.body.reason ?? ""));
  return ok;
}
export async function cancel(ctx: ApiCtx) {
  await uc.cancel(requireUser(ctx), id(ctx), String(ctx.body.reason ?? ""));
  return ok;
}
export async function startPayment(ctx: ApiCtx) {
  const r = await uc.startPayment(requireUser(ctx), id(ctx));
  return { order_id: r.orderId, amount_paise: r.amountPaise, provider: r.provider, sandbox: r.sandbox, key_id: r.keyId ?? null };
}
export async function sandboxPay(ctx: ApiCtx) {
  const d = z.object({ orderId: z.string(), outcome: z.enum(["success", "failure"]) }).parse(ctx.body);
  await uc.sandboxPay(requireUser(ctx), id(ctx), d.orderId, d.outcome);
  return ok;
}
export async function confirmPayment(ctx: ApiCtx) {
  await uc.confirmGatewayPayment(requireUser(ctx), ctx.body as never);
  return ok;
}
export async function recordCondition(ctx: ApiCtx, stage: "handover" | "return") {
  const d = z.object({ evidence: z.array(z.string()), checklist: z.unknown() }).parse(ctx.body);
  await uc.recordCondition(requireUser(ctx), id(ctx), stage, d.evidence, d.checklist as never);
  return ok;
}
export async function complete(ctx: ApiCtx) {
  await uc.completeInspection(requireUser(ctx), id(ctx));
  return ok;
}
export async function raiseClaim(ctx: ApiCtx) {
  await uc.raiseClaim(requireUser(ctx), id(ctx), ctx.body as never);
  return ok;
}
export async function respondClaim(ctx: ApiCtx) {
  const d = z.object({ response: z.enum(["accept", "contest"]), text: z.string().default(""), evidence: z.array(z.string()).default([]) }).parse(ctx.body);
  await uc.respondClaim(requireUser(ctx), id(ctx), d.response, d.text, d.evidence);
  return ok;
}
export async function withdrawClaim(ctx: ApiCtx) {
  await uc.withdrawClaim(requireUser(ctx), id(ctx));
  return ok;
}
export async function review(ctx: ApiCtx) {
  const d = z.object({ type: z.string(), criteria: z.record(z.string(), z.number()), text: z.string().default("") }).parse(ctx.body);
  await uc.review(requireUser(ctx), id(ctx), d.type, d.criteria, d.text);
  return ok;
}
export async function appeal(ctx: ApiCtx) {
  await uc.appeal(requireUser(ctx), id(ctx), String(ctx.body.message ?? ""));
  return ok;
}

export async function messages(ctx: ApiCtx) {
  const v = requireUser(ctx);
  const { booking, party } = await loadBookingForViewer(id(ctx), v);
  const { data: convo } = await db().from("conversations").select("id").eq("booking_id", booking.id).maybeSingle();
  if (!convo) return { items: [], closed: true };
  const { data } = await db().from("messages").select("id, sender_id, content, attachment_paths, read_at, created_at").eq("conversation_id", convo.id).order("created_at").limit(300);
  const rows = (data ?? []) as { id: string; sender_id: string; content: string; attachment_paths: string[]; read_at: string | null; created_at: string }[];
  const urls = await signedUrls("chat", rows.flatMap((m) => m.attachment_paths));
  if (party) await uc.markMessagesRead(v, booking.id);
  return {
    items: rows.map((m) => ({ id: m.id, mine: m.sender_id === v.id, content: m.content, attachment_urls: m.attachment_paths.map((p) => urls[p]).filter(Boolean), read_at: m.read_at, created_at: m.created_at })),
    closed: ["CANCELLED", "REFUNDED"].includes(booking.booking_status),
    contact_sharing: CONTACT_SHARING_STATUSES.has(booking.booking_status),
  };
}

export async function sendMessage(ctx: ApiCtx) {
  const d = z.object({ content: z.string(), attachments: z.array(z.string()).default([]) }).parse(ctx.body);
  await uc.sendMessage(requireUser(ctx), id(ctx), d.content, d.attachments);
  return ok;
}
