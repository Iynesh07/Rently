import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { CreateOrderInput, CreatedOrder, PaymentProvider, RefundResult, VerifyInput } from "./provider";

/**
 * Razorpay Orders + Payments integration (interface implementation; requires a Razorpay account).
 * Deposits are collected as part of the captured payment and returned with (partial) refunds through
 * Razorpay. Rently never holds funds outside the provider's regulated flows. Before production, confirm
 * the deposit model (refund vs. authorisation hold / Route payouts) with Razorpay and legal counsel.
 */
export class RazorpayProvider implements PaymentProvider {
  readonly name = "razorpay";
  readonly isSandbox: boolean;
  private readonly base = "https://api.razorpay.com/v1";

  constructor(
    private readonly keyId: string,
    private readonly keySecret: string,
    private readonly webhookSecret: string | null,
  ) {
    this.isSandbox = keyId.startsWith("rzp_test_");
  }

  private auth() {
    return `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`;
  }

  async createOrder(input: CreateOrderInput): Promise<CreatedOrder> {
    const res = await fetch(`${this.base}/orders`, {
      method: "POST",
      headers: { Authorization: this.auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ amount: input.amountPaise, currency: "INR", receipt: input.receipt.slice(0, 40), notes: input.notes ?? {} }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Razorpay order creation failed (${res.status})`);
    const order = (await res.json()) as { id: string; amount: number };
    return {
      orderId: order.id,
      amountPaise: order.amount,
      currency: "INR",
      checkout: { provider: this.name, keyId: this.keyId, sandbox: this.isSandbox },
    };
  }

  async verifyPayment(input: VerifyInput) {
    const expected = createHmac("sha256", this.keySecret).update(`${input.orderId}|${input.paymentId}`).digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(input.signature);
    return { ok: a.length === b.length && timingSafeEqual(a, b), transactionId: input.paymentId };
  }

  async refund(input: { transactionId: string; amountPaise: number; reason: string }): Promise<RefundResult> {
    if (input.amountPaise <= 0) return { refundId: "none", status: "processed" };
    const res = await fetch(`${this.base}/payments/${encodeURIComponent(input.transactionId)}/refund`, {
      method: "POST",
      headers: { Authorization: this.auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ amount: input.amountPaise, notes: { reason: input.reason.slice(0, 200) } }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return { refundId: "", status: "failed" };
    const refund = (await res.json()) as { id: string; status: string };
    return { refundId: refund.id, status: refund.status === "processed" ? "processed" : "pending" };
  }

  verifyWebhook(rawBody: string, signature: string): boolean {
    if (!this.webhookSecret) return false;
    const expected = Buffer.from(createHmac("sha256", this.webhookSecret).update(rawBody).digest("hex"));
    const given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }
}
