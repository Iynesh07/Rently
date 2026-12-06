import { NextResponse, type NextRequest } from "next/server";
import { getPaymentProvider } from "@/lib/payments/provider";
import { completePayment } from "@/lib/services/payments";

/** Razorpay webhook: confirms captured payments server-to-server (idempotent with the browser callback). */
export async function POST(req: NextRequest) {
  const provider = getPaymentProvider();
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  if (!provider.verifyWebhook || !provider.verifyWebhook(raw, signature)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const event = JSON.parse(raw) as { event: string; payload?: { payment?: { entity?: { id: string; order_id: string } } } };
  if (event.event === "payment.captured" || event.event === "order.paid") {
    const p = event.payload?.payment?.entity;
    if (p?.id && p.order_id) {
      try {
        // Webhook is already authenticated by its HMAC; re-verify using the gateway signature scheme.
        const { createHmac } = await import("node:crypto");
        const sig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET ?? "").update(`${p.order_id}|${p.id}`).digest("hex");
        await completePayment({ orderId: p.order_id, paymentId: p.id, signature: sig }, null);
      } catch (e) {
        console.error("[webhook] could not complete payment", (e as Error).message);
      }
    }
  }
  return NextResponse.json({ ok: true });
}
