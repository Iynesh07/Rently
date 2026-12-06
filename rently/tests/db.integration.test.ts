/**
 * Database integration tests (run against the local Supabase Postgres from .env.local).
 * Everything runs inside a transaction that is rolled back, so the database is left untouched.
 * Skipped automatically when DATABASE_URL is not configured.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "dotenv";
import pg from "pg";
import { randomUUID } from "node:crypto";

config({ path: ".env.local" });
const url = process.env.DATABASE_URL;
const d = url ? describe : describe.skip;

d("database guarantees", () => {
  const client = new pg.Client({ connectionString: url });
  const owner = randomUUID();
  const renterA = randomUUID();
  const renterB = randomUUID();
  let productId = "";
  let sp = 0;

  async function expectPgError(sql: string, params: unknown[], code: string) {
    const name = `s${++sp}`;
    await client.query(`savepoint ${name}`);
    try {
      await client.query(sql, params);
      throw new Error(`expected error ${code}`);
    } catch (e) {
      expect((e as { code?: string }).code).toBe(code);
    } finally {
      await client.query(`rollback to savepoint ${name}`);
    }
  }

  async function asUser(uid: string | null, fn: () => Promise<void>) {
    const name = `u${++sp}`;
    await client.query(`savepoint ${name}`);
    await client.query(`set local role ${uid ? "authenticated" : "anon"}`);
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(uid ? { sub: uid, role: "authenticated" } : { role: "anon" })]);
    try {
      await fn();
    } finally {
      await client.query(`rollback to savepoint ${name}`);
    }
  }

  async function newBooking(renter: string, start: string, end: string) {
    const { rows } = await client.query(
      `insert into public.bookings (product_id, owner_id, renter_id, start_at, end_at, rental_unit, rental_units, rental_amount_paise, total_amount_paise, deposit_amount_paise)
       values ($1, $2, $3, $4, $5, 'day', 1, 50000, 100000, 50000) returning id`,
      [productId, owner, renter, start, end],
    );
    return rows[0].id as string;
  }

  const transition = (id: string, from: string, to: string) => client.query(`select public.transition_booking($1, $2, $3, $4)`, [id, from, to, owner]);

  beforeAll(async () => {
    await client.connect();
    await client.query("begin");
    for (const [id, name] of [
      [owner, "Owner Test"],
      [renterA, "Renter Alpha"],
      [renterB, "Renter Beta"],
    ]) {
      await client.query(`insert into auth.users (id, email, aud, role, raw_user_meta_data) values ($1, $2, 'authenticated', 'authenticated', $3)`, [id, `${id}@test.local`, JSON.stringify({ full_name: name })]);
    }
    const { rows: cat } = await client.query(`select id from public.categories where slug = 'cameras'`);
    const { rows: loc } = await client.query(`select id from public.localities where slug = 'tambaram'`);
    const { rows: addr } = await client.query(
      `insert into public.user_addresses (user_id, address_line, locality_id, pincode, location)
       values ($1, '12 Test Street, Tambaram', $2, '600045', extensions.st_setsrid(extensions.st_makepoint(80.10123, 12.92456), 4326)::extensions.geography) returning id`,
      [owner, loc[0].id],
    );
    const { rows: p } = await client.query(
      `insert into public.products (owner_id, category_id, name, status, price_day_paise, rental_price_paise, location_id)
       values ($1, $2, 'Test camera', 'published', 50000, 50000, $3) returning id`,
      [owner, cat[0].id, addr[0].id],
    );
    productId = p[0].id;
    await client.query(`insert into public.product_attributes (product_id, attribute_key, attribute_value, is_private) values ($1, 'serial_secret', '"SN-1"', true), ($1, 'lens', '"Kit lens"', false)`, [productId]);
  });

  afterAll(async () => {
    await client.query("rollback");
    await client.end();
  });

  it("creates a profile for every new auth user", async () => {
    const { rows } = await client.query(`select full_name from public.profiles where id = $1`, [renterA]);
    expect(rows[0].full_name).toBe("Renter Alpha");
  });

  it("stores only an approximate public location", async () => {
    const { rows } = await client.query(
      `select extensions.st_distance(p.approx_location, a.location) as d, p.locality_id is not null as has_locality
       from public.products p join public.user_addresses a on a.id = p.location_id where p.id = $1`,
      [productId],
    );
    expect(Number(rows[0].d)).toBeGreaterThan(1);
    expect(Number(rows[0].d)).toBeLessThan(600);
    expect(rows[0].has_locality).toBe(true);
  });

  it("prevents overlapping committed bookings at the database level", async () => {
    const a = await newBooking(renterA, "2027-01-10T10:00:00+05:30", "2027-01-12T10:00:00+05:30");
    const b = await newBooking(renterB, "2027-01-11T10:00:00+05:30", "2027-01-13T10:00:00+05:30");
    await transition(a, "REQUESTED", "OWNER_ACCEPTED");
    await expectPgError(`select public.transition_booking($1, 'REQUESTED', 'OWNER_ACCEPTED', $2)`, [b, owner], "23P01");
    const { rows } = await client.query(`select public.product_is_available($1, '2027-01-11T00:00:00+05:30', '2027-01-11T23:00:00+05:30') as ok`, [productId]);
    expect(rows[0].ok).toBe(false);
    // Back-to-back bookings (end == next start) are allowed.
    const c = await newBooking(renterB, "2027-01-12T10:00:00+05:30", "2027-01-13T10:00:00+05:30");
    await transition(c, "REQUESTED", "OWNER_ACCEPTED");
  });

  it("rejects invalid state transitions and stale compare-and-set", async () => {
    const id = await newBooking(renterA, "2027-02-01T10:00:00+05:30", "2027-02-02T10:00:00+05:30");
    await expectPgError(`update public.bookings set booking_status = 'ACTIVE' where id = $1`, [id], "23514");
    await expectPgError(`select public.transition_booking($1, 'OWNER_ACCEPTED', 'PAYMENT_PENDING', $2)`, [id, owner], "23514");
    await expectPgError(`update public.bookings set total_amount_paise = 1 where id = $1`, [id], "23514");
    await transition(id, "REQUESTED", "OWNER_ACCEPTED");
    const { rows } = await client.query(`select count(*)::int n from public.booking_status_history where booking_id = $1`, [id]);
    expect(rows[0].n).toBe(2);
  });

  it("only allows reviews from participants of completed bookings, once", async () => {
    const id = await newBooking(renterA, "2027-03-01T10:00:00+05:30", "2027-03-02T10:00:00+05:30");
    const review = `insert into public.reviews (booking_id, reviewer_id, reviewee_id, product_id, review_type, rating) values ($1, $2, $3, $4, $5, 5)`;
    await expectPgError(review, [id, renterA, owner, productId, "renter_to_owner"], "42501");
    for (const [from, to] of [
      ["REQUESTED", "OWNER_ACCEPTED"],
      ["OWNER_ACCEPTED", "PAYMENT_PENDING"],
      ["PAYMENT_PENDING", "CONFIRMED"],
      ["CONFIRMED", "HANDOVER_PENDING"],
      ["HANDOVER_PENDING", "ACTIVE"],
      ["ACTIVE", "RETURN_REQUESTED"],
      ["RETURN_REQUESTED", "RETURN_INSPECTION"],
      ["RETURN_INSPECTION", "COMPLETED"],
    ]) {
      await transition(id, from, to);
    }
    await expectPgError(review, [id, renterB, owner, productId, "renter_to_owner"], "42501");
    await expectPgError(review, [id, owner, renterA, productId, "renter_to_owner"], "42501");
    await client.query(review, [id, renterA, owner, productId, "renter_to_owner"]);
    await expectPgError(review, [id, renterA, owner, productId, "renter_to_owner"], "23505");
  });

  it("keeps the ledger append-only and payment amounts immutable", async () => {
    const id = await newBooking(renterA, "2027-04-01T10:00:00+05:30", "2027-04-02T10:00:00+05:30");
    const { rows } = await client.query(`insert into public.payments (booking_id, provider, is_sandbox, amount_paise, payment_type) values ($1, 'mock', true, 100, 'rental') returning id`, [id]);
    await expectPgError(`update public.payments set amount_paise = 1 where id = $1`, [rows[0].id], "23514");
    const { rows: l } = await client.query(`insert into public.ledger_entries (booking_id, entry_type, party, amount_paise) values ($1, 'rental_charge', 'renter', 100) returning id`, [id]);
    await expectPgError(`delete from public.ledger_entries where id = $1`, [l[0].id], "42501");
  });

  it("enforces row level security for bookings, private attributes and profiles", async () => {
    const id = await newBooking(renterA, "2027-05-01T10:00:00+05:30", "2027-05-02T10:00:00+05:30");
    await asUser(renterB, async () => {
      const { rows } = await client.query(`select id from public.bookings where id = $1`, [id]);
      expect(rows).toHaveLength(0);
      const { rows: attrs } = await client.query(`select attribute_key from public.product_attributes where product_id = $1`, [productId]);
      expect(attrs.map((a) => a.attribute_key)).toEqual(["lens"]);
      const { rows: profiles } = await client.query(`select id from public.profiles where id = $1`, [owner]);
      expect(profiles).toHaveLength(0);
      const { rows: addresses } = await client.query(`select id from public.user_addresses where user_id = $1`, [owner]);
      expect(addresses).toHaveLength(0);
    });
    await asUser(renterA, async () => {
      const { rows } = await client.query(`select id from public.bookings where id = $1`, [id]);
      expect(rows).toHaveLength(1);
    });
    await asUser(null, async () => {
      const { rows } = await client.query(`select id from public.bookings`);
      expect(rows).toHaveLength(0);
      const { rows: pub } = await client.query(`select display_name from public.public_profiles where id = $1`, [owner]);
      expect(pub[0].display_name).toBe("Owner T.");
    });
  });

  it("does not let users escalate their own role or verification", async () => {
    await asUser(renterA, async () => {
      await expectPgError(`update public.profiles set role = 'admin' where id = $1`, [renterA], "42501");
      await expectPgError(`update public.profiles set identity_status = 'verified' where id = $1`, [renterA], "42501");
    });
  });

  it("does not let clients write bookings or payments directly", async () => {
    await asUser(renterA, async () => {
      await expectPgError(
        `insert into public.bookings (product_id, owner_id, renter_id, start_at, end_at, rental_unit, rental_units, rental_amount_paise, total_amount_paise) values ($1, $2, $3, now(), now() + interval '1 day', 'day', 1, 1, 1)`,
        [productId, owner, renterA],
        "42501",
      );
    });
  });

  it("hides exact pickup details until a booking is confirmed", async () => {
    const id = await newBooking(renterA, "2027-06-01T10:00:00+05:30", "2027-06-02T10:00:00+05:30");
    await asUser(renterA, async () => {
      const { rows } = await client.query(`select * from public.get_booking_pickup_details($1)`, [id]);
      expect(rows).toHaveLength(0);
    });
    await asUser(renterB, async () => {
      await expectPgError(`select * from public.get_booking_pickup_details($1)`, [id], "42501");
    });
    await transition(id, "REQUESTED", "OWNER_ACCEPTED");
    await transition(id, "OWNER_ACCEPTED", "PAYMENT_PENDING");
    await transition(id, "PAYMENT_PENDING", "CONFIRMED");
    await asUser(renterA, async () => {
      const { rows } = await client.query(`select address_line from public.get_booking_pickup_details($1)`, [id]);
      expect(rows[0].address_line).toContain("Test Street");
    });
  });

  it("finds published products by distance without exposing exact location", async () => {
    const { rows } = await client.query(`select id, distance_km from public.search_products(p_lat => 12.9249, p_lng => 80.1, p_radius_km => 5, p_query => 'camera')`);
    const hit = rows.find((r) => r.id === productId);
    expect(hit).toBeDefined();
    expect(Number(hit.distance_km)).toBeLessThan(5);
  });
});
