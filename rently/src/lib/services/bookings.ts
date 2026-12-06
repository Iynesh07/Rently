import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { check, must } from "@/lib/db";
import { DomainError } from "@/lib/action-result";
import { AuthorizationError, type Viewer } from "@/lib/auth";
import {
  actorFor,
  assertTransition,
  type BookingActor,
  type BookingStatus,
} from "@/lib/domain/booking-machine";
import { calculateQuote, cancellationRefundPercent, type FulfilmentMethod, type PricedProduct } from "@/lib/domain/pricing";
import { evaluateEligibility } from "@/lib/domain/risk";
import { getSettings } from "@/lib/settings";
import { notify } from "@/lib/notifications";
import { audit, trackEvent } from "@/lib/audit";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { assertEvidencePaths } from "@/lib/storage";
import type { BookingRow, ProductRow } from "@/lib/types";
import { refundRentalCharges, settleDeposit } from "./payments";

const db = () => createAdminClient();

export async function loadBooking(bookingId: string): Promise<BookingRow> {
  return must(await db().from("bookings").select("*").eq("id", bookingId).maybeSingle()) as BookingRow;
}

/** Loads a booking and resolves the caller's role on it. Admins may read any booking. */
export async function loadBookingForViewer(bookingId: string, viewer: Viewer) {
  const booking = await loadBooking(bookingId);
  const party = actorFor(booking, viewer.id);
  if (!party && viewer.role !== "admin") throw new AuthorizationError();
  return { booking, party, actor: (party ?? "admin") as BookingActor };
}

export async function transition(
  booking: BookingRow,
  to: BookingStatus,
  actor: BookingActor,
  actorId: string | null,
  opts: { note?: string; cancellationReason?: string; manualReviewStatus?: string } = {},
): Promise<BookingRow> {
  assertTransition(booking.booking_status, to, actor);
  const { data, error } = await db().rpc("transition_booking", {
    p_booking_id: booking.id,
    p_from: booking.booking_status,
    p_to: to,
    p_actor: actorId,
    p_note: opts.note ?? null,
    p_cancellation_reason: opts.cancellationReason ?? null,
    p_manual_review_status: opts.manualReviewStatus ?? null,
  });
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as BookingRow;
}

function productLink(id: string) {
  return `/bookings/${id}`;
}

// ---------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------
export interface BookingRequestInput {
  productId: string;
  startAt: Date;
  endAt: Date;
  fulfilment: FulfilmentMethod;
  note?: string;
}

export async function requestBooking(viewer: Viewer, input: BookingRequestInput) {
  enforceRateLimit(`booking:${viewer.id}`, LIMITS.bookingRequest);
  if (viewer.accountStatus !== "active") throw new AuthorizationError("Your account is not active.");
  if (input.startAt.getTime() < Date.now() - 5 * 60_000) throw new DomainError("The start time is in the past.");

  const product = must(
    await db().from("products").select("*, categories(is_active, high_value_threshold_paise)").eq("id", input.productId).maybeSingle(),
  ) as ProductRow & { categories: { is_active: boolean; high_value_threshold_paise: number } | null };
  if (product.status !== "published" || !product.categories?.is_active) throw new DomainError("This item is not available to rent.");
  if (product.owner_id === viewer.id) throw new DomainError("You cannot rent your own item.");

  const settings = await getSettings();
  const quote = calculateQuote(product as PricedProduct, input.startAt, input.endAt, input.fulfilment, {
    commissionPercent: settings.commissionPercent,
    serviceFeePercent: settings.serviceFeePercent,
  });

  const { data: available } = await db().rpc("product_is_available", {
    p_product_id: product.id,
    p_start: input.startAt.toISOString(),
    p_end: input.endAt.toISOString(),
  });
  if (!available) throw new DomainError("Those dates are not available. Please pick different dates.");

  const { count: openCount } = await db()
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("renter_id", viewer.id)
    .eq("booking_status", "REQUESTED");
  if ((openCount ?? 0) >= settings.maxOpenRequestsPerRenter) {
    throw new DomainError(`You already have ${openCount} pending requests. Wait for owners to respond or cancel one.`);
  }

  // Transparent, rule-based eligibility. Never an opaque score.
  const [{ data: rep }, { count: disputes }] = await Promise.all([
    db().from("renter_reputation").select("completed_rentals, avg_rating").eq("user_id", viewer.id).maybeSingle(),
    db().from("bookings").select("id", { count: "exact", head: true }).eq("renter_id", viewer.id).eq("booking_status", "DISPUTE_OPEN"),
  ]);
  const itemValue = product.estimated_value_paise ?? product.original_value_paise ?? product.security_deposit_paise;
  const decision = evaluateEligibility(
    {
      emailVerified: viewer.emailVerified,
      phoneVerified: viewer.phoneVerified,
      identityVerified: viewer.identityStatus === "verified",
      completedRentals: rep?.completed_rentals ?? 0,
      avgRenterRating: rep?.avg_rating ?? null,
      unresolvedDisputes: disputes ?? 0,
      accountStatus: viewer.accountStatus,
    },
    itemValue,
    settings.riskPolicy,
  );
  if (decision.outcome === "blocked") throw new DomainError(decision.reasons.join(" "));
  const needsReview = decision.outcome === "manual_review";

  const booking = must(
    await db()
      .from("bookings")
      .insert({
        product_id: product.id,
        owner_id: product.owner_id,
        renter_id: viewer.id,
        start_at: input.startAt.toISOString(),
        end_at: input.endAt.toISOString(),
        rental_unit: quote.unit,
        rental_units: quote.units,
        rental_amount_paise: quote.rentalPaise,
        deposit_amount_paise: quote.depositPaise,
        delivery_fee_paise: quote.deliveryFeePaise,
        cleaning_fee_paise: quote.cleaningFeePaise,
        service_fee_paise: quote.serviceFeePaise,
        platform_fee_paise: quote.platformCommissionPaise,
        owner_payout_paise: quote.ownerPayoutPaise,
        total_amount_paise: quote.totalPayablePaise,
        fulfilment_method: input.fulfilment,
        cleaning_responsibility: product.cleaning_responsibility,
        booking_status: "REQUESTED",
        price_snapshot: { lines: quote.lines, commissionPercent: settings.commissionPercent, serviceFeePercent: settings.serviceFeePercent, cancellationPolicy: product.cancellation_policy, lateFeePerDayPaise: product.late_fee_per_day_paise },
        renter_note: input.note?.slice(0, 1000) || null,
        risk_assessment: { outcome: decision.outcome, tier: decision.tier.id, reasons: decision.reasons, howToImprove: decision.howToImprove },
        requires_manual_review: needsReview,
        manual_review_status: needsReview ? "pending" : null,
      })
      .select("*")
      .single(),
  ) as BookingRow;

  await notify({
    userId: product.owner_id,
    type: "booking_requested",
    title: `New rental request for ${product.name}`,
    body: needsReview ? "Rently is reviewing this request before you can accept it." : "Review the renter's profile and accept or decline.",
    link: productLink(booking.id),
    external: true,
  });
  await trackEvent("booking_request", { userId: viewer.id, productId: product.id, localityId: product.locality_id });
  return { booking, decision };
}

// ---------------------------------------------------------------------------
// Owner decisions
// ---------------------------------------------------------------------------
export async function acceptBooking(viewer: Viewer, bookingId: string) {
  const { booking, party } = await loadBookingForViewer(bookingId, viewer);
  if (party !== "owner") throw new AuthorizationError("Only the owner can accept this request.");
  if (booking.requires_manual_review && booking.manual_review_status !== "approved") {
    throw new DomainError("Rently is still reviewing this request. You can accept it once the review is complete.");
  }
  const updated = await transition(booking, "OWNER_ACCEPTED", "owner", viewer.id);

  // Other pending requests for overlapping dates can no longer be fulfilled.
  const { data: overlapping } = await db()
    .from("bookings")
    .select("*")
    .eq("product_id", booking.product_id)
    .eq("booking_status", "REQUESTED")
    .lt("start_at", booking.end_at)
    .gt("end_at", booking.start_at);
  for (const other of (overlapping ?? []) as BookingRow[]) {
    await transition(other, "CANCELLED", "system", null, { cancellationReason: "Dates were booked by another renter" });
    await notify({ userId: other.renter_id, type: "booking_cancelled", title: "Your request could not be accepted", body: "The owner accepted another booking for those dates.", link: productLink(other.id) });
  }

  await notify({
    userId: booking.renter_id,
    type: "booking_accepted",
    title: "Your rental request was accepted",
    body: "Complete payment to confirm the booking.",
    link: productLink(booking.id),
    external: true,
  });
  return updated;
}

export async function declineBooking(viewer: Viewer, bookingId: string, reason: string) {
  const { booking, party } = await loadBookingForViewer(bookingId, viewer);
  if (party !== "owner") throw new AuthorizationError();
  if (booking.booking_status !== "REQUESTED") throw new DomainError("Only pending requests can be declined.");
  const updated = await transition(booking, "CANCELLED", "owner", viewer.id, { cancellationReason: reason || "Declined by owner" });
  await notify({ userId: booking.renter_id, type: "booking_declined", title: "Your rental request was declined", body: reason || undefined, link: productLink(booking.id), external: true });
  return updated;
}

export async function cancelBooking(viewer: Viewer, bookingId: string, reason: string) {
  const { booking, party, actor } = await loadBookingForViewer(bookingId, viewer);
  const other = party === "owner" ? booking.renter_id : booking.owner_id;

  if (["REQUESTED", "OWNER_ACCEPTED", "PAYMENT_PENDING"].includes(booking.booking_status)) {
    const updated = await transition(booking, "CANCELLED", actor, viewer.id, { cancellationReason: reason || `Cancelled by ${actor}` });
    if (booking.booking_status === "PAYMENT_PENDING") {
      check(await db().from("payments").update({ payment_status: "cancelled" }).eq("booking_id", booking.id).eq("payment_status", "created"));
    }
    await notify({ userId: other, type: "booking_cancelled", title: "A booking was cancelled", body: reason || undefined, link: productLink(booking.id) });
    return updated;
  }

  if (booking.booking_status === "CONFIRMED") {
    // Paid booking: refund through the payment provider per the cancellation policy (owner cancellations refund in full).
    const policy = (booking.price_snapshot.cancellationPolicy as "flexible" | "moderate" | "strict") ?? "moderate";
    const hoursBefore = (new Date(booking.start_at).getTime() - Date.now()) / 3_600_000;
    const percent = actor === "renter" ? cancellationRefundPercent(policy, hoursBefore) : 100;
    const pending = await transition(booking, "REFUND_PENDING", actor, viewer.id, { cancellationReason: reason || `Cancelled by ${actor}`, note: `Rental refund ${percent}%` });
    await refundRentalCharges(pending, percent, `Cancellation by ${actor}`);
    await settleDeposit(pending, 0, "Booking cancelled before handover");
    const refunded = await transition(pending, "REFUNDED", "system", null);
    await notify([
      { userId: booking.renter_id, type: "booking_refunded", title: "Booking cancelled and refund initiated", body: `Rental charges refunded: ${percent}%. Deposit refunded in full.`, link: productLink(booking.id), external: true },
      { userId: booking.owner_id, type: "booking_cancelled", title: "A confirmed booking was cancelled", link: productLink(booking.id) },
    ]);
    return refunded;
  }
  throw new DomainError("This booking can no longer be cancelled here. Raise an issue from the booking page instead.");
}

// ---------------------------------------------------------------------------
// Handover and return
// ---------------------------------------------------------------------------
export interface ChecklistInput {
  visibleDamage: string;
  accessoriesPresent: string[];
  identifyingDetails: string;
  conditionMatchesListing: boolean;
  notes: string;
}

export async function submitHandover(viewer: Viewer, bookingId: string, evidencePaths: string[], checklist: ChecklistInput) {
  const { booking, party } = await loadBookingForViewer(bookingId, viewer);
  if (!party) throw new AuthorizationError();
  const paths = assertEvidencePaths(booking.id, evidencePaths);
  if (paths.length === 0) throw new DomainError("Add at least one photo of the item at handover.");

  let current = booking;
  if (current.booking_status === "CONFIRMED") current = await transition(current, "HANDOVER_PENDING", party, viewer.id);
  if (current.booking_status !== "HANDOVER_PENDING") throw new DomainError("Handover is not open for this booking.");

  check(
    await db().from("handover_records").insert({
      booking_id: booking.id,
      stage: "handover",
      submitted_by: viewer.id,
      party,
      evidence_paths: paths,
      checklist_data: checklist,
      confirmation_status: checklist.conditionMatchesListing ? "confirmed" : "disputed",
    }),
  );

  const { data: records } = await db().from("handover_records").select("party").eq("booking_id", booking.id).eq("stage", "handover");
  const parties = new Set((records ?? []).map((r: { party: string }) => r.party));
  const other = party === "owner" ? booking.renter_id : booking.owner_id;
  if (parties.has("owner") && parties.has("renter")) {
    const active = await transition(current, "ACTIVE", "system", null, { note: "Both parties confirmed handover" });
    await notify([
      { userId: booking.owner_id, type: "rental_active", title: "Rental started", body: "Both parties recorded the handover.", link: productLink(booking.id) },
      { userId: booking.renter_id, type: "rental_active", title: "Rental started", body: `Return by ${new Date(booking.end_at).toLocaleString("en-IN")}.`, link: productLink(booking.id), external: true },
    ]);
    return active;
  }
  await notify({ userId: other, type: "handover_pending", title: "Confirm the handover", body: "The other party recorded the item's condition. Add your photos and checklist.", link: `/bookings/${booking.id}/handover` });
  return current;
}

export async function submitReturn(viewer: Viewer, bookingId: string, evidencePaths: string[], checklist: ChecklistInput) {
  const { booking, party } = await loadBookingForViewer(bookingId, viewer);
  if (!party) throw new AuthorizationError();
  const paths = assertEvidencePaths(booking.id, evidencePaths);
  if (paths.length === 0) throw new DomainError("Add at least one photo of the item at return.");

  let current = booking;
  if (party === "renter" && current.booking_status === "ACTIVE") {
    current = await transition(current, "RETURN_REQUESTED", "renter", viewer.id);
  }
  if (party === "owner" && current.booking_status === "ACTIVE") {
    current = await transition(current, "RETURN_REQUESTED", "owner", viewer.id, { note: "Owner recorded the return" });
  }
  if (party === "owner" && current.booking_status === "RETURN_REQUESTED") {
    current = await transition(current, "RETURN_INSPECTION", "owner", viewer.id);
  }
  if (!["RETURN_REQUESTED", "RETURN_INSPECTION"].includes(current.booking_status)) {
    throw new DomainError("Return is not open for this booking.");
  }

  check(
    await db().from("handover_records").insert({
      booking_id: booking.id,
      stage: "return",
      submitted_by: viewer.id,
      party,
      evidence_paths: paths,
      checklist_data: checklist,
      confirmation_status: checklist.conditionMatchesListing ? "confirmed" : "disputed",
    }),
  );

  if (party === "renter") {
    await notify({ userId: booking.owner_id, type: "return_requested", title: "Item returned - please inspect", body: "Compare the item with the handover photos, then release the deposit or raise a claim.", link: `/bookings/${booking.id}/return`, external: true });
  } else {
    await notify({ userId: booking.renter_id, type: "return_inspection", title: "Owner is inspecting the return", link: productLink(booking.id) });
  }
  return current;
}

/** Owner confirms the return has no issues: full deposit refund and completion. */
export async function completeWithoutIssues(viewer: Viewer, bookingId: string) {
  const { booking, party } = await loadBookingForViewer(bookingId, viewer);
  if (party !== "owner") throw new AuthorizationError("Only the owner can complete the inspection.");
  let current = booking;
  if (current.booking_status === "RETURN_REQUESTED") current = await transition(current, "RETURN_INSPECTION", "owner", viewer.id);
  if (current.booking_status !== "RETURN_INSPECTION") throw new DomainError("This booking is not awaiting inspection.");
  await settleDeposit(current, 0, "Returned without issues");
  const done = await transition(current, "COMPLETED", "owner", viewer.id, { note: "Inspection passed; deposit refunded" });
  await notify([
    { userId: booking.renter_id, type: "rental_completed", title: "Rental completed - deposit refund initiated", body: "Leave a review for the owner and the item.", link: productLink(booking.id), external: true },
    { userId: booking.owner_id, type: "review_reminder", title: "Rate your renter", link: productLink(booking.id) },
  ]);
  await audit(viewer.id, "booking.completed", "booking", booking.id);
  return done;
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
export async function adminReviewRequest(admin: Viewer, bookingId: string, approve: boolean, note: string) {
  if (admin.role !== "admin") throw new AuthorizationError();
  const booking = await loadBooking(bookingId);
  if (!booking.requires_manual_review || booking.booking_status !== "REQUESTED") throw new DomainError("Nothing to review.");
  if (approve) {
    check(await db().from("bookings").update({ manual_review_status: "approved" }).eq("id", bookingId));
    await notify({ userId: booking.owner_id, type: "booking_review_approved", title: "Rental request cleared by Rently", body: "You can now accept or decline it.", link: productLink(bookingId) });
  } else {
    await transition(booking, "CANCELLED", "admin", admin.id, { cancellationReason: note || "Declined after review", manualReviewStatus: "declined" });
    await notify({ userId: booking.renter_id, type: "booking_review_declined", title: "Your request could not be approved", body: `${note} You can appeal from the booking page.`, link: productLink(bookingId), external: true });
  }
  await audit(admin.id, approve ? "booking.review_approved" : "booking.review_declined", "booking", bookingId, { note });
}
