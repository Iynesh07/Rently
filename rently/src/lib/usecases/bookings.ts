import "server-only";
import { z } from "zod";
import { AuthorizationError, type Viewer } from "@/lib/auth";
import { DomainError } from "@/lib/action-result";
import { fromLocalInput } from "@/lib/format";
import * as bookings from "@/lib/services/bookings";
import * as payments from "@/lib/services/payments";
import * as claims from "@/lib/services/claims";
import { submitReview } from "@/lib/services/reviews";
import { getPaymentProvider } from "@/lib/payments/provider";
import { MockPaymentProvider } from "@/lib/payments/mock";
import { CLAIM_TYPES } from "@/lib/domain/disputes";
import { rupeesToPaise } from "@/lib/domain/pricing";
import { createAdminClient } from "@/lib/supabase/admin";
import { CONTACT_SHARING_STATUSES, maskContactDetails } from "@/lib/domain/contact-privacy";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { notify } from "@/lib/notifications";

// Booking use-cases shared by web server actions and the mobile REST API.

const uuid = z.string().uuid();
const db = () => createAdminClient();

function ensureActive(viewer: Viewer) {
  if (viewer.accountStatus !== "active") throw new AuthorizationError("Your account is suspended. Contact support to appeal.");
}

const LocalDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

export const RequestSchema = z.object({
  productId: uuid,
  // IST wall-clock "YYYY-MM-DDTHH:mm" (web) or full ISO-8601 instants (mobile).
  start: z.union([LocalDateTime, z.string().datetime({ offset: true })]),
  end: z.union([LocalDateTime, z.string().datetime({ offset: true })]),
  fulfilment: z.enum(["renter_pickup", "owner_delivery", "platform_delivery", "partner_delivery"]),
  note: z.string().max(1000).optional().nullable(),
});

const toDate = (v: string) => (LocalDateTime.safeParse(v).success ? fromLocalInput(v) : new Date(v));

export async function requestBooking(viewer: Viewer, input: z.input<typeof RequestSchema>) {
  ensureActive(viewer);
  const d = RequestSchema.parse(input);
  const { booking, decision } = await bookings.requestBooking(viewer, {
    productId: d.productId,
    startAt: toDate(d.start),
    endAt: toDate(d.end),
    fulfilment: d.fulfilment,
    note: d.note ?? undefined,
  });
  return { bookingId: booking.id, review: decision.outcome === "manual_review", reasons: decision.reasons };
}

export async function accept(viewer: Viewer, bookingId: string) {
  ensureActive(viewer);
  await bookings.acceptBooking(viewer, uuid.parse(bookingId));
}

export async function decline(viewer: Viewer, bookingId: string, reason: string) {
  ensureActive(viewer);
  await bookings.declineBooking(viewer, uuid.parse(bookingId), z.string().max(300).parse(reason ?? ""));
}

export async function cancel(viewer: Viewer, bookingId: string, reason: string) {
  ensureActive(viewer);
  await bookings.cancelBooking(viewer, uuid.parse(bookingId), z.string().max(300).parse(reason ?? ""));
}

export async function startPayment(viewer: Viewer, bookingId: string) {
  ensureActive(viewer);
  return payments.startPayment(viewer, uuid.parse(bookingId));
}

export const GatewayResult = z.object({ orderId: z.string().min(5).max(100), paymentId: z.string().min(5).max(100), signature: z.string().min(1).max(200) });

export async function confirmGatewayPayment(viewer: Viewer, input: z.input<typeof GatewayResult>) {
  ensureActive(viewer);
  await payments.completePayment(GatewayResult.parse(input), viewer);
}

/** Sandbox only: simulates the gateway's browser callback. Refused for real providers. */
export async function sandboxPay(viewer: Viewer, bookingId: string, orderId: string, outcome: "success" | "failure") {
  ensureActive(viewer);
  const provider = getPaymentProvider();
  if (!(provider instanceof MockPaymentProvider)) throw new AuthorizationError("Sandbox checkout is disabled.");
  if (outcome === "failure") {
    await payments.markPaymentFailed(viewer, uuid.parse(bookingId));
    throw new DomainError("The sandbox payment was declined. No booking was confirmed.");
  }
  await payments.completePayment(provider.simulateGatewayResponse(z.string().min(5).max(100).parse(orderId), "success"), viewer);
}

export const ChecklistSchema = z.object({
  visibleDamage: z.string().max(1000).default(""),
  accessoriesPresent: z.array(z.string().max(80)).max(30).default([]),
  identifyingDetails: z.string().max(300).default(""),
  conditionMatchesListing: z.boolean(),
  notes: z.string().max(1000).default(""),
});

export async function recordCondition(viewer: Viewer, bookingId: string, stage: "handover" | "return", evidence: string[], checklist: z.input<typeof ChecklistSchema>) {
  ensureActive(viewer);
  const paths = z.array(z.string().max(300)).max(12).parse(evidence);
  const data = ChecklistSchema.parse(checklist);
  if (stage === "handover") await bookings.submitHandover(viewer, uuid.parse(bookingId), paths, data);
  else await bookings.submitReturn(viewer, uuid.parse(bookingId), paths, data);
}

export async function completeInspection(viewer: Viewer, bookingId: string) {
  ensureActive(viewer);
  await bookings.completeWithoutIssues(viewer, uuid.parse(bookingId));
}

export const ClaimSchema = z.object({
  claimType: z.enum(CLAIM_TYPES),
  description: z.string().trim().min(10).max(3000),
  amountRupees: z.union([z.string(), z.number()]),
  evidence: z.array(z.string().max(300)).max(12),
});

export async function raiseClaim(viewer: Viewer, bookingId: string, input: z.input<typeof ClaimSchema>) {
  ensureActive(viewer);
  const d = ClaimSchema.parse(input);
  const paise = rupeesToPaise(d.amountRupees);
  if (paise === null || paise <= 0) throw new DomainError("Enter the estimated repair or replacement cost.");
  await claims.raiseClaim(viewer, uuid.parse(bookingId), { claimType: d.claimType, description: d.description, evidencePaths: d.evidence, estimatedCostPaise: paise });
}

export async function respondClaim(viewer: Viewer, claimId: string, response: "accept" | "contest", text: string, evidence: string[]) {
  ensureActive(viewer);
  await claims.respondToClaim(viewer, uuid.parse(claimId), {
    response: z.enum(["accept", "contest"]).parse(response),
    text: z.string().max(3000).parse(text ?? ""),
    evidencePaths: z.array(z.string().max(300)).max(12).parse(evidence ?? []),
  });
}

export async function withdrawClaim(viewer: Viewer, claimId: string) {
  ensureActive(viewer);
  await claims.withdrawClaim(viewer, uuid.parse(claimId));
}

export async function review(viewer: Viewer, bookingId: string, type: string, criteria: Record<string, number>, text: string) {
  ensureActive(viewer);
  await submitReview(
    viewer,
    uuid.parse(bookingId),
    z.enum(["renter_to_owner", "owner_to_renter", "product"]).parse(type),
    z.record(z.string(), z.number().int().min(1).max(5)).parse(criteria),
    z.string().max(2000).parse(text ?? ""),
  );
}

export async function sendMessage(viewer: Viewer, bookingId: string, content: string, attachments: string[] = []) {
  ensureActive(viewer);
  enforceRateLimit(`msg:${viewer.id}`, LIMITS.message);
  const { booking, party } = await bookings.loadBookingForViewer(uuid.parse(bookingId), viewer);
  if (!party) throw new AuthorizationError();
  const text = z.string().trim().min(1).max(2000).parse(content);
  const paths = z.array(z.string().max(300)).max(4).parse(attachments);
  if (paths.some((p) => !p.startsWith(`${booking.id}/`) || p.includes(".."))) throw new AuthorizationError();
  // Before confirmation, contact details are masked to keep payments and protection on-platform.
  const finalText = CONTACT_SHARING_STATUSES.has(booking.booking_status) ? text : maskContactDetails(text).text;
  const { data: convo } = await db().from("conversations").select("id").eq("booking_id", booking.id).single();
  const { error } = await db().from("messages").insert({ conversation_id: convo!.id, sender_id: viewer.id, content: finalText, attachment_paths: paths });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  const other = party === "owner" ? booking.renter_id : booking.owner_id;
  await notify({ userId: other, type: "message", title: "New message about a rental", body: finalText.slice(0, 120), link: `/bookings/${booking.id}#chat` });
}

export async function markMessagesRead(viewer: Viewer, bookingId: string) {
  const { booking, party } = await bookings.loadBookingForViewer(uuid.parse(bookingId), viewer);
  if (!party) return;
  const { data: convo } = await db().from("conversations").select("id").eq("booking_id", booking.id).single();
  if (convo) await db().from("messages").update({ read_at: new Date().toISOString() }).eq("conversation_id", convo.id).neq("sender_id", viewer.id).is("read_at", null);
}

export async function appeal(viewer: Viewer, bookingId: string, message: string) {
  ensureActive(viewer);
  const { booking, party } = await bookings.loadBookingForViewer(uuid.parse(bookingId), viewer);
  if (party !== "renter") throw new AuthorizationError();
  const { error } = await db().from("risk_appeals").insert({ booking_id: booking.id, user_id: viewer.id, message: z.string().trim().min(10).max(2000).parse(message) });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}

export const ReportSchema = z.object({
  targetType: z.enum(["review", "user", "product", "message"]),
  targetId: uuid,
  reason: z.enum(["abusive", "fraud", "fake_review", "unsafe", "spam", "privacy", "other"]),
  details: z.string().max(2000).optional().nullable(),
});

export async function report(viewer: Viewer, input: z.input<typeof ReportSchema>) {
  ensureActive(viewer);
  const d = ReportSchema.parse(input);
  const { error } = await db().from("reports").insert({ reporter_id: viewer.id, target_type: d.targetType, target_id: d.targetId, reason: d.reason, details: d.details ?? null });
  if (error && error.code !== "23505") throw Object.assign(new Error(error.message), { code: error.code });
}
