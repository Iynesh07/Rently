import Link from "next/link";
import { PageHeader } from "@/components/ui-kit";
import { BookingStatusBadge } from "@/components/status-badge";
import { AppealButtons, RequestReviewButtons } from "@/components/admin/controls";
import { createAdminClient } from "@/lib/supabase/admin";
import { BOOKING_STATUSES, type BookingStatus } from "@/lib/domain/booking-machine";
import { formatINR } from "@/lib/domain/pricing";
import { formatDateTime, relativeTime } from "@/lib/format";

export const metadata = { title: "Bookings" };

export default async function AdminBookings({ searchParams }: PageProps<"/admin/bookings">) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" && (BOOKING_STATUSES as readonly string[]).includes(sp.status) ? (sp.status as BookingStatus) : null;
  const id = typeof sp.id === "string" && /^[0-9a-f-]{36}$/i.test(sp.id) ? sp.id : null;
  const admin = createAdminClient();
  let q = admin.from("bookings").select("id, booking_status, start_at, end_at, total_amount_paise, requires_manual_review, manual_review_status, risk_assessment, created_at, products(name)").order("created_at", { ascending: false }).limit(100);
  if (status) q = q.eq("booking_status", status);
  if (id) q = q.eq("id", id);
  const [{ data }, { data: review }, { data: appeals }] = await Promise.all([
    q,
    admin.from("bookings").select("id, risk_assessment, created_at, products(name)").eq("booking_status", "REQUESTED").eq("manual_review_status", "pending"),
    admin.from("risk_appeals").select("id, booking_id, message, created_at").eq("status", "open"),
  ]);
  type Row = { id: string; booking_status: BookingStatus; start_at: string; end_at: string; total_amount_paise: number; created_at: string; risk_assessment: { reasons?: string[]; tier?: string }; products: { name: string } | null };
  const rows = (data ?? []) as unknown as Row[];

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Bookings" description="Manual review queue for rental requests above published limits, appeals, and booking search." />

      <section className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-[1.75rem] border border-border bg-card p-5">
          <h2 className="font-sans text-base font-semibold tracking-normal">Requests awaiting review ({review?.length ?? 0})</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {((review ?? []) as unknown as Row[]).map((b) => (
              <li key={b.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <Link href={`/bookings/${b.id}`} className="font-medium hover:underline">
                    {b.products?.name}
                  </Link>
                  <RequestReviewButtons bookingId={b.id} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tier: {b.risk_assessment.tier} - {(b.risk_assessment.reasons ?? []).join(" ")}
                </p>
              </li>
            ))}
            {!review?.length ? <li className="py-3 text-muted-foreground">Nothing to review.</li> : null}
          </ul>
        </div>
        <div className="rounded-[1.75rem] border border-border bg-card p-5">
          <h2 className="font-sans text-base font-semibold tracking-normal">Open appeals ({appeals?.length ?? 0})</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {(appeals ?? []).map((a: { id: string; booking_id: string; message: string; created_at: string }) => (
              <li key={a.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <Link href={`/bookings/${a.booking_id}`} className="text-xs text-muted-foreground hover:underline">
                    Booking - {relativeTime(a.created_at)}
                  </Link>
                  <AppealButtons appealId={a.id} />
                </div>
                <p className="mt-1">{a.message}</p>
              </li>
            ))}
            {!appeals?.length ? <li className="py-3 text-muted-foreground">No open appeals.</li> : null}
          </ul>
        </div>
      </section>

      <form className="mt-10 flex flex-wrap gap-2">
        <select name="status" defaultValue={status ?? ""} className="h-10 rounded-full border border-input bg-card px-4 text-sm">
          <option value="">All statuses</option>
          {BOOKING_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input name="id" defaultValue={id ?? ""} placeholder="Booking ID" className="h-10 w-80 rounded-full border border-input bg-card px-4 text-sm" />
        <button className="h-10 rounded-full bg-foreground px-4 text-sm text-background">Search</button>
      </form>
      <ul className="mt-4 divide-y divide-border rounded-[1.5rem] border border-border bg-card">
        {rows.map((b) => (
          <li key={b.id}>
            <Link href={`/bookings/${b.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm hover:bg-accent/60">
              <span className="min-w-0">
                <span className="block font-medium">{b.products?.name}</span>
                <span className="text-xs text-muted-foreground tabular">
                  {formatDateTime(b.start_at)} - {formatDateTime(b.end_at)}
                </span>
              </span>
              <span className="flex items-center gap-3">
                <span className="font-mono text-xs">{formatINR(b.total_amount_paise)}</span>
                <BookingStatusBadge status={b.booking_status} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
