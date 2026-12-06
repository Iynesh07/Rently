import { PageHeader } from "@/components/ui-kit";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatINR } from "@/lib/domain/pricing";
import { isoFromNow } from "@/lib/format";

export const metadata = { title: "Admin overview" };

type M = Record<string, Record<string, number | null | Record<string, number>>>;

export default async function AdminOverview({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const days = [30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 90;
  const { data } = await createAdminClient().rpc("admin_metrics", { p_since: isoFromNow(-days * 86400_000) });
  const m = (data ?? {}) as M;
  const n = (v: unknown) => (v === null || v === undefined ? "-" : String(v));
  const pct = (v: unknown) => (v === null || v === undefined ? "-" : `${(Number(v) * 100).toFixed(1)}%`);
  const inr = (v: unknown) => formatINR(Number(v ?? 0));

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="Marketplace overview"
        description="Measured on completed transactions, not registrations. Sandbox payments are included in development data."
        actions={
          <div className="flex gap-1 rounded-full border border-border bg-card p-1 text-sm">
            {[30, 90, 365].map((d) => (
              <a key={d} href={`/admin?days=${d}`} className={d === days ? "rounded-full bg-foreground px-3 py-1 text-background" : "rounded-full px-3 py-1"}>
                {d}d
              </a>
            ))}
          </div>
        }
      />

      <div className="mt-8 grid gap-4 md:grid-cols-[1.5fr_1fr_1fr]">
        <Hero label="Gross rental value (completed)" value={inr(m.economics?.gross_rental_value_paise)} sub={`Platform revenue ${inr(m.economics?.platform_revenue_paise)} - commission ${inr(m.economics?.commission_paise)}`} />
        <Tile label="Completed rentals" value={n(m.demand?.completed)} sub={`${n(m.demand?.cancelled)} cancelled`} />
        <Tile label="Open disputes" value={n(m.trust?.open_disputes)} sub={`Claim rate ${pct(m.trust?.claim_rate)}`} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <Group title="Supply">
          <Row k="Active listings" v={n(m.supply?.listings_active)} />
          <Row k="Pending review" v={n(m.supply?.listings_pending)} />
          <Row k="Owners (any listing / live)" v={`${n(m.supply?.owners_total)} / ${n(m.supply?.owners_active)}`} />
          <Row k="Listing approval rate" v={pct(m.supply?.approval_rate)} />
          <Breakdown title="By category" data={m.supply?.by_category as Record<string, number>} />
          <Breakdown title="By locality" data={m.supply?.by_locality as Record<string, number>} />
        </Group>
        <Group title="Demand">
          <Row k="Searches" v={n(m.demand?.searches)} />
          <Row k="Product views" v={n(m.demand?.product_views)} />
          <Row k="Booking requests" v={n(m.demand?.booking_requests)} />
          <Row k="View to request conversion" v={pct(m.demand?.view_to_request)} />
        </Group>
        <Group title="Trust">
          <Row k="Users (total / verified)" v={`${n(m.users?.total)} / ${n(m.users?.verified)}`} />
          <Row k="Identity checks pending" v={n(m.users?.identity_pending)} />
          <Row k="Suspended accounts" v={n(m.users?.suspended)} />
          <Row k="Average owner rating" v={n(m.trust?.avg_owner_rating)} />
          <Row k="Average renter rating" v={n(m.trust?.avg_renter_rating)} />
          <Row k="On-time returns" v={pct(m.trust?.on_time_return_rate)} />
          <Row k="Damage claims" v={n(m.trust?.claims)} />
        </Group>
        <Group title="Economics and retention">
          <Row k="Average rental value" v={inr(m.economics?.avg_rental_value_paise)} />
          <Row k="Deposits currently held (not revenue)" v={inr(m.economics?.deposits_held_paise)} />
          <Row k="Rental refunds" v={inr(m.economics?.refunds_paise)} />
          <Row k="Payment / support costs tracked" v={`${inr(m.economics?.payment_costs_paise)} / ${inr(m.economics?.support_costs_paise)}`} />
          <Row k="Repeat renters / owners" v={`${n(m.retention?.repeat_renters)} / ${n(m.retention?.repeat_owners)}`} />
        </Group>
      </div>
    </div>
  );
}

function Hero({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-[1.75rem] bg-foreground p-6 text-background">
      <p className="text-sm opacity-70">{label}</p>
      <p className="mt-6 font-display text-4xl font-semibold tabular">{value}</p>
      <p className="mt-1 text-xs opacity-60">{sub}</p>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-[1.75rem] border border-border bg-card p-6">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-6 font-display text-4xl font-semibold tabular">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">{title}</h2>
      <dl className="mt-3 divide-y divide-border border-y border-border">{children}</dl>
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-mono tabular">{v}</dd>
    </div>
  );
}

function Breakdown({ title, data }: { title: string; data?: Record<string, number> }) {
  const entries = Object.entries(data ?? {});
  if (!entries.length) return null;
  const max = Math.max(...entries.map(([, v]) => v));
  return (
    <div className="py-3">
      <p className="text-xs text-muted-foreground">{title}</p>
      <div className="mt-2 grid gap-1.5">
        {entries.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[120px_1fr_32px] items-center gap-2 text-xs">
            <span className="truncate">{k}</span>
            <span className="h-2 rounded-full bg-brand/80" style={{ width: `${(v / max) * 100}%` }} />
            <span className="text-right font-mono">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
