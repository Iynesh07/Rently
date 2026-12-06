import Link from "next/link";
import { CalendarClock, Inbox, Package, Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, EmptyState, PageHeader } from "@/components/ui-kit";
import { BookingStatusBadge } from "@/components/status-badge";
import { requireViewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatINR } from "@/lib/domain/pricing";
import { formatDateTime } from "@/lib/format";
import { TERMINAL_STATUSES, type BookingStatus } from "@/lib/domain/booking-machine";

export const metadata = { title: "Dashboard" };

interface Row {
  id: string;
  booking_status: BookingStatus;
  start_at: string;
  end_at: string;
  total_amount_paise: number;
  owner_payout_paise: number;
  products: { name: string } | null;
}

export default async function DashboardPage() {
  const viewer = await requireViewer("/dashboard");
  const admin = createAdminClient();
  const select = "id, booking_status, start_at, end_at, total_amount_paise, owner_payout_paise, products(name)";
  const [{ data: renting }, { data: owning }, { count: listingCount }, { data: earnings }] = await Promise.all([
    admin.from("bookings").select(select).eq("renter_id", viewer.id).order("start_at", { ascending: false }).limit(30),
    admin.from("bookings").select(select).eq("owner_id", viewer.id).order("start_at", { ascending: false }).limit(30),
    admin.from("products").select("id", { count: "exact", head: true }).eq("owner_id", viewer.id).neq("status", "archived"),
    admin.from("ledger_entries").select("amount_paise, bookings!inner(owner_id, booking_status)").eq("entry_type", "owner_earning").eq("bookings.owner_id", viewer.id).eq("bookings.booking_status", "COMPLETED"),
  ]);
  const r = (renting ?? []) as unknown as Row[];
  const o = (owning ?? []) as unknown as Row[];
  const needsAction = o.filter((b) => ["REQUESTED", "RETURN_REQUESTED", "RETURN_INSPECTION"].includes(b.booking_status)).length + r.filter((b) => ["OWNER_ACCEPTED", "PAYMENT_PENDING"].includes(b.booking_status)).length;
  const earned = (earnings ?? []).reduce((s: number, e: { amount_paise: number }) => s + Number(e.amount_paise), 0);
  const activeRentals = [...r, ...o].filter((b) => ["CONFIRMED", "HANDOVER_PENDING", "ACTIVE"].includes(b.booking_status)).length;

  return (
    <Container className="py-10">
      <PageHeader
        eyebrow="Dashboard"
        title={`Hi ${viewer.fullName.split(" ")[0] || "there"}`}
        description={viewer.emailVerified && viewer.phoneVerified ? undefined : "Verify your mobile number from your profile to rent higher-value items and build trust."}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/dashboard/listings">My listings</Link>
            </Button>
            <Button asChild>
              <Link href="/listings/new">
                <Plus strokeWidth={1.75} /> List an item
              </Link>
            </Button>
          </>
        }
      />

      <div className="mt-8 grid gap-4 md:grid-cols-[1.4fr_1fr_1fr]">
        <Stat icon={Inbox} label="Needs your action" value={String(needsAction)} hint="Requests, payments and inspections" emphasis />
        <Stat icon={CalendarClock} label="Confirmed and active" value={String(activeRentals)} hint="As renter or owner" />
        <Stat icon={Wallet} label="Gross proceeds (completed)" value={formatINR(earned)} hint={`${listingCount ?? 0} listing${listingCount === 1 ? "" : "s"}`} />
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <BookingList title="Bookings on your items" rows={o} empty={{ title: "No bookings yet", body: "When neighbours request your items, they show up here." }} owner />
        <BookingList title="Your rentals" rows={r} empty={{ title: "You haven't rented anything yet", body: "Find something nearby for your next trip, project or event." }} />
      </div>
    </Container>
  );
}

function Stat({ icon: Icon, label, value, hint, emphasis }: { icon: typeof Inbox; label: string; value: string; hint: string; emphasis?: boolean }) {
  return (
    <div className={emphasis ? "rounded-[1.75rem] bg-foreground p-6 text-background" : "rounded-[1.75rem] border border-border bg-card p-6"}>
      <Icon className="size-5 opacity-70" strokeWidth={1.75} />
      <p className="mt-6 font-display text-4xl font-semibold tabular">{value}</p>
      <p className="mt-1 text-sm font-medium">{label}</p>
      <p className={emphasis ? "text-xs text-background/60" : "text-xs text-muted-foreground"}>{hint}</p>
    </div>
  );
}

function BookingList({ title, rows, empty, owner }: { title: string; rows: Row[]; empty: { title: string; body: string }; owner?: boolean }) {
  const open = rows.filter((b) => !TERMINAL_STATUSES.includes(b.booking_status));
  const past = rows.filter((b) => TERMINAL_STATUSES.includes(b.booking_status));
  return (
    <section>
      <h2 className="text-xl font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <EmptyState
          className="mt-4"
          icon={Package}
          title={empty.title}
          body={empty.body}
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={owner ? "/listings/new" : "/explore"}>{owner ? "List an item" : "Explore rentals"}</Link>
            </Button>
          }
        />
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-[1.75rem] border border-border bg-card">
          {[...open, ...past].map((b) => (
            <li key={b.id}>
              <Link href={`/bookings/${b.id}`} className="flex items-center justify-between gap-4 p-4 transition hover:bg-accent/60 md:p-5">
                <div className="min-w-0">
                  <p className="truncate font-medium">{b.products?.name}</p>
                  <p className="text-xs text-muted-foreground tabular">
                    {formatDateTime(b.start_at)} - {formatDateTime(b.end_at)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <BookingStatusBadge status={b.booking_status} />
                  <span className="text-xs text-muted-foreground tabular">{formatINR(owner ? b.owner_payout_paise : b.total_amount_paise)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
