import "server-only";

interface Bucket {
  tokens: number;
  updatedAt: number;
}

const buckets = new Map<string, Bucket>();

/**
 * In-memory token bucket. Good enough for a single-instance MVP; replace with a shared store
 * (e.g. Redis/Upstash) before running multiple instances.
 */
export function rateLimit(key: string, opts: { limit: number; windowMs: number }): { ok: boolean; retryAfterMs: number } {
  const now = Date.now();
  const refillPerMs = opts.limit / opts.windowMs;
  const b = buckets.get(key) ?? { tokens: opts.limit, updatedAt: now };
  b.tokens = Math.min(opts.limit, b.tokens + (now - b.updatedAt) * refillPerMs);
  b.updatedAt = now;
  if (b.tokens < 1) {
    buckets.set(key, b);
    return { ok: false, retryAfterMs: Math.ceil((1 - b.tokens) / refillPerMs) };
  }
  b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > 50_000) {
    for (const [k, v] of buckets) if (now - v.updatedAt > opts.windowMs * 4) buckets.delete(k);
  }
  return { ok: true, retryAfterMs: 0 };
}

export const LIMITS = {
  ai: { limit: 10, windowMs: 10 * 60_000 },
  upload: { limit: 60, windowMs: 10 * 60_000 },
  bookingRequest: { limit: 10, windowMs: 60 * 60_000 },
  otp: { limit: 5, windowMs: 30 * 60_000 },
  message: { limit: 40, windowMs: 5 * 60_000 },
  auth: { limit: 10, windowMs: 10 * 60_000 },
  render: { limit: 6, windowMs: 60 * 60_000 },
} as const;

export class RateLimitError extends Error {
  constructor() {
    super("Too many attempts. Please wait a little and try again.");
    this.name = "RateLimitError";
  }
}

export function enforceRateLimit(key: string, opts: { limit: number; windowMs: number }) {
  if (!rateLimit(key, opts).ok) throw new RateLimitError();
}
