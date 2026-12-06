import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { check, must } from "@/lib/db";
import { DomainError } from "@/lib/action-result";
import { AuthorizationError, type Viewer } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payments/provider";
import { settleDeposit as computeSettlement } from "@/lib/domain/disputes";
import { notify } from "@/lib/notifications";
import type { BookingRow, PaymentRow } from "@/lib/types";
import { loadBooking, loadBookingForViewer, transition } from "./bookings";

const db = () => createAdminClient();

/** Renter starts checkout: one gateway order covering rental charges + refundable deposit. */
export async function startPayment(viewer: Viewer, bookingId: string) {
  const { booking, party } = await loadBookingForViewer(bookingId, viewer);
  if (party !== "renter") throw new AuthorizationError("Only the renter can pay for this booking.");
  const provider = getPaymentProvider();

  let current = booking;
  if (current.booking_status === "OWNER_ACCEPTED") current = await transition(current, "PAYMENT_PENDING", "renter", viewer.id);
  if (current.booking_status !== "PAYMENT_PENDING") throw new DomainError("This booking is not awaiting payment.");

  const { data: existing } = await db()
    .from("payments")
    .select("*")
    .eq("booking_id", booking.id)
    .eq("payment_type", "rental")
    .in("payment_status", ["created", "pending"])
    .maybeSingle();
  if (existing?.provider_order_id) {
    return { orderId: existing.provider_order_id as string, amountPaise: booking.total_amount_paise, provider: provider.name, sandbox: provider.isSandbox, keyId: undefined as string | undefined };
  }

  const order = await provider.createOrder({
    bookingId: booking.id,
    amountPaise: booking.total_amount_paise,
    receipt: `rently_${booking.id.slice(0, 8)}`,
    notes: { booking_id: booking.id },
  });
  const charges = booking.total_amount_paise - booking.deposit_amount_paise;
  const rows = [
    { booking_id: booking.id, provider: provider.name, is_sandbox: provider.isSandbox, provider_order_id: order.orderId, amount_paise: charges, payment_type: "rental", payment_status: "created" },
  ];
  if (booking.deposit_amount_paise > 0) {
    rows.push({ booking_id: booking.id, provider: provider.name, is_sandbox: provider.isSandbox, provider_order_id: order.orderId, amount_paise: booking.deposit_amount_paise, payment_type: "deposit", payment_status: "created" });
  }
  check(await db().from("payments").insert(rows));
  return { orderId: order.orderId, amountPaise: order.amountPaise, provider: provider.name, sandbox: provider.isSandbox, keyId: order.checkout.keyId };
}

/**
 * Verifies the gateway response and confirms the booking. Idempotent: safe to call from both the
 * browser callback and the provider webhook.
 */
export async function completePayment(input: { orderId: string; paymentId: string; signature: string }, viewer: Viewer | null) {
  const provider = getPaymentProvider();
  const { data: rows } = await db().from("payments").select("*").eq("provider_order_id", input.orderId).eq("provider", provider.name);
  const payments = (rows ?? []) as PaymentRow[];
  if (payments.length === 0) throw new DomainError("Payment order not found.");
  const booking = await loadBooking(payments[0].booking_id);
  if (viewer && viewer.id !== booking.renter_id) throw new AuthorizationError();
  if (payments.every((p) => p.payment_status === "captured")) return booking;
  if (booking.booking_status !== "PAYMENT_PENDING") throw new DomainError("This booking is not awaiting payment.");

  const verified = await provider.verifyPayment(input);
  if (!verified.ok) {
    check(await db().from("payments").update({ payment_status: "failed", failure_reason: "Signature verification failed" }).eq("provider_order_id", input.orderId));
    throw new DomainError("Payment could not be verified. No booking was confirmed.");
  }

  check(
    await db()
      .from("payments")
      .update({ payment_status: "captured", provider_transaction_id: verified.transactionId })
      .eq("provider_order_id", input.orderId)
      .in("payment_status", ["created", "pending", "failed"]),
  );
  const rental = payments.find((p) => p.payment_type === "rental");
  const deposit = payments.find((p) => p.payment_type === "deposit");

  const ledger = [
    { booking_id: booking.id, payment_id: rental?.id, entry_type: "rental_charge", party: "renter", amount_paise: booking.rental_amount_paise, description: "Rental charge collected" },
    { booking_id: booking.id, payment_id: rental?.id, entry_type: "platform_commission", party: "platform", amount_paise: booking.platform_fee_paise, is_platform_revenue: true, description: "Commission on rental charge" },
    { booking_id: booking.id, payment_id: rental?.id, entry_type: "owner_earning", party: "owner", amount_paise: booking.owner_payout_paise, description: "Owner gross proceeds (payout tracked separately)" },
  ];
  if (booking.service_fee_paise > 0) ledger.push({ booking_id: booking.id, payment_id: rental?.id, entry_type: "service_fee", party: "platform", amount_paise: booking.service_fee_paise, is_platform_revenue: true, description: "Renter service fee" });
  if (booking.delivery_fee_paise > 0) ledger.push({ booking_id: booking.id, payment_id: rental?.id, entry_type: "delivery_fee", party: booking.fulfilment_method === "platform_delivery" ? "platform" : "owner", amount_paise: booking.delivery_fee_paise, is_platform_revenue: booking.fulfilment_method === "platform_delivery", description: "Delivery fee" });
  if (booking.cleaning_fee_paise > 0) ledger.push({ booking_id: booking.id, payment_id: rental?.id, entry_type: "cleaning_fee", party: booking.cleaning_responsibility === "platform_partner" ? "platform" : "owner", amount_paise: booking.cleaning_fee_paise, description: "Cleaning fee" });
  if (deposit) ledger.push({ booking_id: booking.id, payment_id: deposit.id, entry_type: "deposit_collected", party: "renter", amount_paise: deposit.amount_paise, description: "Refundable deposit (not revenue)" });
  check(await db().from("ledger_entries").insert(ledger.map((l) => ({ is_platform_revenue: false, ...l }))));

  const confirmed = await transition(booking, "CONFIRMED", "system", null, { note: provider.isSandbox ? "Sandbox payment (no real money)" : "Payment captured" });
  await notify([
    { userId: booking.renter_id, type: "payment_confirmed", title: "Booking confirmed", body: provider.isSandbox ? "Sandbox payment recorded - no real money moved." : "Payment received. Pickup details are now visible.", link: `/bookings/${booking.id}`, external: true },
    { userId: booking.owner_id, type: "payment_confirmed", title: "Booking confirmed and paid", body: "Plan the handover with the renter.", link: `/bookings/${booking.id}`, external: true },
  ]);
  return confirmed;
}

export async function markPaymentFailed(viewer: Viewer, bookingId: string) {
  const { booking, party } = await loadBookingForViewer(bookingId, viewer);
  if (party !== "renter") throw new AuthorizationError();
  check(await db().from("payments").update({ payment_status: "failed", failure_reason: "Checkout failed or was abandoned" }).eq("booking_id", booking.id).in("payment_status", ["created", "pending"]));
}

function capturedOf(payments: PaymentRow[], type: "rental" | "deposit") {
  return payments.find((p) => p.payment_type === type && p.payment_status === "captured");
}

/** Refund a percentage of the rental charges (cancellations). */
export async function refundRentalCharges(booking: BookingRow, percent: number, reason: string) {
  const { data } = await db().from("payments").select("*").eq("booking_id", booking.id);
  const payments = (data ?? []) as PaymentRow[];
  const rental = capturedOf(payments, "rental");
  if (!rental || percent <= 0) return;
  if (payments.some((p) => p.payment_type === "refund")) return;
  const amount = Math.round((rental.amount_paise * percent) / 100);
  const provider = getPaymentProvider();
  const res = await provider.refund({ transactionId: rental.provider_transaction_id!, amountPaise: amount, reason });
  check(
    await db().from("payments").insert({
      booking_id: booking.id,
      provider: rental.provider,
      is_sandbox: rental.is_sandbox,
      provider_refund_id: res.refundId,
      related_payment_id: rental.id,
      amount_paise: amount,
      payment_type: "refund",
      payment_status: res.status === "failed" ? "failed" : res.status === "processed" ? "refunded" : "pending",
    }),
  );
  check(await db().from("ledger_entries").insert({ booking_id: booking.id, payment_id: rental.id, entry_type: "rental_refund", party: "renter", amount_paise: amount, description: `${percent}% rental refund: ${reason}` }));
}

/**
 * Releases the held deposit through the payment provider. `deductionPaise` must come from an agreed
 * or admin-decided claim resolution; it is capped at the deposit.
 */
export async function settleDeposit(booking: BookingRow, deductionPaise: number, reason: string) {
  const { data } = await db().from("payments").select("*").eq("booking_id", booking.id);
  const payments = (data ?? []) as PaymentRow[];
  const deposit = capturedOf(payments, "deposit");
  if (!deposit) return computeSettlement(0, 0);
  if (payments.some((p) => p.payment_type === "deposit_refund" || p.payment_type === "deposit_deduction")) {
    throw new DomainError("The deposit has already been settled.");
  }
  const s = computeSettlement(deposit.amount_paise, deductionPaise);
  const provider = getPaymentProvider();
  const res = await provider.refund({ transactionId: deposit.provider_transaction_id!, amountPaise: s.refundPaise, reason });
  const rows = [
    {
      booking_id: booking.id,
      provider: deposit.provider,
      is_sandbox: deposit.is_sandbox,
      provider_refund_id: res.refundId,
      related_payment_id: deposit.id,
      amount_paise: s.refundPaise,
      payment_type: "deposit_refund",
      payment_status: res.status === "failed" ? "failed" : res.status === "processed" ? "refunded" : "pending",
    },
  ];
  if (s.deductionPaise > 0) {
    rows.push({ booking_id: booking.id, provider: deposit.provider, is_sandbox: deposit.is_sandbox, provider_refund_id: "", related_payment_id: deposit.id, amount_paise: s.deductionPaise, payment_type: "deposit_deduction", payment_status: "captured" });
  }
  check(await db().from("payments").insert(rows));
  const ledger = [{ booking_id: booking.id, payment_id: deposit.id, entry_type: "deposit_refunded", party: "renter", amount_paise: s.refundPaise, description: reason }];
  if (s.deductionPaise > 0) ledger.push({ booking_id: booking.id, payment_id: deposit.id, entry_type: "deposit_deduction", party: "owner", amount_paise: s.deductionPaise, description: `Approved damage deduction: ${reason}` });
  check(await db().from("ledger_entries").insert(ledger));
  return s;
}

export async function getPaymentsForBooking(bookingId: string) {
  return must(await db().from("payments").select("*").eq("booking_id", bookingId).order("created_at")) as PaymentRow[];
}
