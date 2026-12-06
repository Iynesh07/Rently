/**
 * Mobile REST API integration tests. Requires the dev server (npm run dev) and seeded data (npm run db:seed).
 * Skipped automatically when the API is not reachable.
 */
import { beforeAll, describe, expect, it } from "vitest";

const BASE = process.env.API_BASE_URL ?? "http://127.0.0.1:3000/api/v1";
const PASSWORD = process.env.SEED_PASSWORD ?? "Rently-dev-2026!";

async function reachable() {
  try {
    const r = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(20_000) });
    return r.ok;
  } catch {
    return false;
  }
}

const up = await reachable();
const d = up ? describe : describe.skip;

async function call<T = Record<string, unknown>>(method: string, path: string, opts: { token?: string; body?: unknown } = {}): Promise<{ status: number; data: T }> {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(opts.body ? { "content-type": "application/json" } : {}), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return { status: r.status, data: (await r.json()) as T };
}

d("mobile API", () => {
  let renter = "";
  let owner = "";

  beforeAll(async () => {
    renter = (await call<{ access_token: string }>("POST", "/auth/login", { body: { email: "divya@rently.local", password: PASSWORD } })).data.access_token;
    owner = (await call<{ access_token: string }>("POST", "/auth/login", { body: { email: "meenakshi@rently.local", password: PASSWORD } })).data.access_token;
  }, 60_000);

  it("rejects bad credentials without revealing which part was wrong", async () => {
    const r = await call<{ error: { message: string } }>("POST", "/auth/login", { body: { email: "divya@rently.local", password: "wrong-password" } });
    expect(r.status).toBe(401);
    expect(r.data.error.message).toBe("Email or password is incorrect.");
  });

  it("returns backend-configured categories with attribute schemas", async () => {
    const r = await call<{ categories: { slug: string; fields: unknown[] }[]; payment: { sandbox: boolean } }>("GET", "/config");
    expect(r.status).toBe(200);
    expect(r.data.categories.find((c) => c.slug === "cameras")?.fields.length).toBeGreaterThan(3);
  });

  it("searches products with pagination and never exposes exact locations", async () => {
    const r = await call<{ items: Record<string, unknown>[]; total: number; has_more: boolean }>("GET", "/products?lat=12.9249&lng=80.1&radius_km=10&page_size=2");
    expect(r.status).toBe(200);
    expect(r.data.items.length).toBeLessThanOrEqual(2);
    expect(r.data.total).toBeGreaterThan(0);
    const detail = await call<{ product: Record<string, unknown> }>("GET", `/products/${r.data.items[0].id}`);
    expect(detail.data.product.location_id).toBeUndefined();
    expect(detail.data.product.search_vector).toBeUndefined();
    expect(typeof detail.data.product.approx_lat).toBe("number");
  });

  it("requires a valid token for private endpoints", async () => {
    expect((await call("GET", "/me")).status).toBe(401);
    expect((await call("GET", "/me", { token: "x".repeat(40) })).status).toBe(401);
    const me = await call<{ email: string; phone_verified: boolean }>("GET", "/me", { token: renter });
    expect(me.data.email).toBe("divya@rently.local");
  });

  it("quotes server-side and runs request -> accept -> sandbox payment with server-controlled actions", async () => {
    const list = await call<{ items: { id: string; owner_id: string }[] }>("GET", "/products?q=bicycle");
    const product = list.data.items[0];
    const start = new Date(Date.now() + (40 + Math.floor(Math.random() * 200)) * 86400_000);
    start.setUTCHours(4, 30, 0, 0);
    const end = new Date(start.getTime() + 2 * 86400_000);
    const q = await call<{ total_payable_paise: number; deposit_paise: number; available: boolean }>("POST", `/products/${product.id}/quote`, {
      body: { start: start.toISOString(), end: end.toISOString(), fulfilment: "renter_pickup" },
    });
    expect(q.status).toBe(200);
    expect(q.data.total_payable_paise).toBeGreaterThan(q.data.deposit_paise);

    const created = await call<{ booking_id: string }>("POST", "/bookings", { token: renter, body: { product_id: product.id, start: start.toISOString(), end: end.toISOString(), fulfilment: "renter_pickup", note: "API test" } });
    expect(created.status).toBe(200);
    const id = created.data.booking_id;

    const asRenter = await call<{ actions: string[]; pickup: unknown }>("GET", `/bookings/${id}`, { token: renter });
    expect(asRenter.data.actions).toEqual(["cancel"]);
    // The renter cannot accept their own request.
    expect((await call("POST", `/bookings/${id}/accept`, { token: renter })).status).toBe(403);

    const asOwner = await call<{ actions: string[] }>("GET", `/bookings/${id}`, { token: owner });
    expect(asOwner.data.actions).toContain("accept");
    expect((await call("POST", `/bookings/${id}/accept`, { token: owner })).status).toBe(200);

    const pay = await call<{ order_id: string; sandbox: boolean }>("POST", `/bookings/${id}/payment`, { token: renter });
    expect(pay.data.sandbox).toBe(true);
    // A forged gateway signature never confirms a booking.
    expect((await call("POST", `/bookings/${id}/payment/confirm`, { token: renter, body: { order_id: pay.data.order_id, payment_id: "pay_forged_123", signature: "forged" } })).status).toBe(409);
    expect((await call("POST", `/bookings/${id}/payment/sandbox`, { token: renter, body: { order_id: pay.data.order_id, outcome: "success" } })).status).toBe(200);

    const confirmed = await call<{ booking: { status: string }; pickup: { address_line: string } | null; actions: string[] }>("GET", `/bookings/${id}`, { token: renter });
    expect(confirmed.data.booking.status).toBe("CONFIRMED");
    expect(confirmed.data.pickup?.address_line).toBeTruthy();
    expect(confirmed.data.actions).toContain("record_handover");

    // Clean up: cancel (full refund flow) so repeated runs don't exhaust availability.
    expect((await call("POST", `/bookings/${id}/cancel`, { token: owner, body: { reason: "API test cleanup" } })).status).toBe(200);
  }, 60_000);

  it("blocks other users from reading a booking", async () => {
    const mine = await call<{ items: { id: string }[] }>("GET", "/bookings?role=renter", { token: renter });
    const karthik = (await call<{ access_token: string }>("POST", "/auth/login", { body: { email: "arjun@rently.local", password: PASSWORD } })).data.access_token;
    if (mine.data.items[0]) expect((await call("GET", `/bookings/${mine.data.items[0].id}`, { token: karthik })).status).toBe(403);
  });
});
