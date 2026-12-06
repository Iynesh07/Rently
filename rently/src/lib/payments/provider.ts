import "server-only";
import { MockPaymentProvider } from "./mock";
import { RazorpayProvider } from "./razorpay";

export interface CreateOrderInput {
  bookingId: string;
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}

export interface CreatedOrder {
  orderId: string;
  amountPaise: number;
  currency: "INR";
  /** Public data the browser needs to open the provider's checkout. Never contains secrets. */
  checkout: { provider: string; keyId?: string; sandbox: boolean };
}

export interface VerifyInput {
  orderId: string;
  paymentId: string;
  signature: string;
}

export interface RefundResult {
  refundId: string;
  status: "pending" | "processed" | "failed";
}

export interface PaymentProvider {
  readonly name: string;
  /** True for any non-production integration. Sandbox money is never presented as real. */
  readonly isSandbox: boolean;
  createOrder(input: CreateOrderInput): Promise<CreatedOrder>;
  verifyPayment(input: VerifyInput): Promise<{ ok: boolean; transactionId: string }>;
  refund(input: { transactionId: string; amountPaise: number; reason: string }): Promise<RefundResult>;
  verifyWebhook?(rawBody: string, signature: string): boolean;
}

let cached: PaymentProvider | null = null;

export function getPaymentProvider(): PaymentProvider {
  if (cached) return cached;
  const name = process.env.PAYMENT_PROVIDER ?? "mock";
  if (name === "razorpay") {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) throw new Error("PAYMENT_PROVIDER=razorpay requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.");
    cached = new RazorpayProvider(keyId, keySecret, process.env.RAZORPAY_WEBHOOK_SECRET ?? null);
  } else {
    cached = new MockPaymentProvider();
  }
  return cached;
}
