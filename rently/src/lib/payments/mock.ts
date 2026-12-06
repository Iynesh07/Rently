import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { CreateOrderInput, CreatedOrder, PaymentProvider, RefundResult, VerifyInput } from "./provider";

/**
 * SANDBOX ONLY. No money moves. Orders are signed with a local secret so the confirm step still
 * exercises the same verify-signature code path as a real gateway.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";
  readonly isSandbox = true;
  private readonly secret = process.env.MOCK_PAYMENT_SECRET ?? "rently-local-sandbox-secret";

  async createOrder(input: CreateOrderInput): Promise<CreatedOrder> {
    return {
      orderId: `sandbox_order_${randomUUID().replace(/-/g, "").slice(0, 18)}`,
      amountPaise: input.amountPaise,
      currency: "INR",
      checkout: { provider: this.name, sandbox: true },
    };
  }

  /** Used by the sandbox checkout page to produce what a gateway would return to the browser. */
  simulateGatewayResponse(orderId: string, outcome: "success" | "failure") {
    const paymentId = `sandbox_pay_${randomUUID().replace(/-/g, "").slice(0, 18)}`;
    const signature = outcome === "success" ? this.sign(orderId, paymentId) : "invalid";
    return { orderId, paymentId, signature };
  }

  private sign(orderId: string, paymentId: string) {
    return createHmac("sha256", this.secret).update(`${orderId}|${paymentId}`).digest("hex");
  }

  async verifyPayment(input: VerifyInput) {
    const expected = Buffer.from(this.sign(input.orderId, input.paymentId));
    const given = Buffer.from(input.signature);
    const ok = expected.length === given.length && timingSafeEqual(expected, given);
    return { ok, transactionId: input.paymentId };
  }

  async refund(input: { transactionId: string; amountPaise: number }): Promise<RefundResult> {
    if (input.amountPaise <= 0) return { refundId: "sandbox_refund_none", status: "processed" };
    return { refundId: `sandbox_rfnd_${randomUUID().replace(/-/g, "").slice(0, 16)}`, status: "processed" };
  }
}
