"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { confirmGatewayPaymentAction, sandboxPayAction } from "@/app/actions/bookings";

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

export function CheckoutClient({ bookingId, orderId, provider, keyId, amountPaise, name, email }: { bookingId: string; orderId: string; provider: string; keyId: string | null; amountPaise: number; name: string; email: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [ready, setReady] = useState(false);

  const done = (res: { ok: boolean; error?: string }) => {
    if (!res.ok) return void toast.error(res.error ?? "Payment failed.");
    toast.success("Payment confirmed. Your booking is confirmed.");
    router.push(`/bookings/${bookingId}`);
  };

  if (provider === "mock") {
    return (
      <div className="mt-8 grid gap-3">
        <Button size="lg" disabled={pending} onClick={() => start(async () => done(await sandboxPayAction(bookingId, orderId, "success")))}>
          Simulate successful payment
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => start(async () => done(await sandboxPayAction(bookingId, orderId, "failure")))}>
          Simulate a declined payment
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" onLoad={() => setReady(true)} />
      <Button
        size="lg"
        className="w-full"
        disabled={!ready || pending || !keyId}
        onClick={() => {
          if (!window.Razorpay || !keyId) return;
          const rz = new window.Razorpay({
            key: keyId,
            order_id: orderId,
            amount: amountPaise,
            currency: "INR",
            name: "Rently",
            description: "Rental and refundable deposit",
            prefill: { name, email: email ?? undefined },
            handler: (r: RazorpayResponse) =>
              start(async () => done(await confirmGatewayPaymentAction(bookingId, { orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }))),
            theme: { color: "#1f6b57" },
          });
          rz.open();
        }}
      >
        Pay securely
      </Button>
    </div>
  );
}
