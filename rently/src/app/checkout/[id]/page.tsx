import { notFound, redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Container, Notice } from "@/components/ui-kit";
import { CheckoutClient } from "@/components/booking/checkout-client";
import { requireViewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPaymentProvider } from "@/lib/payments/provider";
import { formatINR } from "@/lib/domain/pricing";
import type { BookingRow } from "@/lib/types";

export const metadata = { title: "Checkout" };

export default async function CheckoutPage({ params }: PageProps<"/checkout/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const viewer = await requireViewer(`/checkout/${id}`);
  const admin = createAdminClient();
  const { data } = await admin.from("bookings").select("*").eq("id", id).maybeSingle();
  const booking = data as BookingRow | null;
  if (!booking || booking.renter_id !== viewer.id) notFound();
  if (booking.booking_status !== "PAYMENT_PENDING") redirect(`/bookings/${id}`);
  const { data: rental } = await admin.from("payments").select("provider_order_id").eq("booking_id", id).eq("payment_type", "rental").in("payment_status", ["created", "pending", "failed"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: product } = await admin.from("products").select("name").eq("id", booking.product_id).single();
  const provider = getPaymentProvider();
  const charges = booking.total_amount_paise - booking.deposit_amount_paise;

  return (
    <Container className="max-w-xl py-12">
      <h1 className="text-3xl font-semibold">Pay and confirm</h1>
      <p className="mt-2 text-muted-foreground">{product?.name}</p>
      {provider.isSandbox ? (
        <Notice tone="warn" className="mt-6">
          <strong>Sandbox mode.</strong> No payment gateway is configured, so this checkout simulates one. No real money moves and nothing here is a real transaction.
        </Notice>
      ) : null}
      <dl className="mt-8 space-y-3 rounded-[1.75rem] border border-border bg-card p-6 text-sm tabular">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Rental charges, fees</dt>
          <dd>{formatINR(charges)}</dd>
        </div>
        <div className="flex justify-between text-brand">
          <dt className="flex items-center gap-1.5">
            <ShieldCheck className="size-4" /> Refundable deposit
          </dt>
          <dd>{formatINR(booking.deposit_amount_paise)}</dd>
        </div>
        <div className="flex justify-between border-t border-border pt-3 text-base font-semibold">
          <dt>Total today</dt>
          <dd>{formatINR(booking.total_amount_paise)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Payments are processed by {provider.isSandbox ? "a sandbox provider" : "Razorpay"}. The deposit is refunded through the same provider after the rental, minus only amounts you agree to or Rently decides after reviewing evidence.
      </p>
      {rental?.provider_order_id ? (
        <CheckoutClient bookingId={id} orderId={rental.provider_order_id} provider={provider.name} keyId={process.env.RAZORPAY_KEY_ID ?? null} amountPaise={booking.total_amount_paise} name={viewer.fullName} email={viewer.email} />
      ) : (
        <Notice tone="danger" className="mt-6">
          No open payment order. Go back to the booking and start payment again.
        </Notice>
      )}
    </Container>
  );
}
