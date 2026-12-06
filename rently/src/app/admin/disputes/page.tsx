import Link from "next/link";
import { Scale } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui-kit";
import { Pill } from "@/components/status-badge";
import { createAdminClient } from "@/lib/supabase/admin";
import { CLAIM_TYPE_LABEL, type ClaimType } from "@/lib/domain/disputes";
import { formatINR } from "@/lib/domain/pricing";
import { relativeTime } from "@/lib/format";

export const metadata = { title: "Disputes" };

export default async function AdminDisputes() {
  const { data } = await createAdminClient()
    .from("damage_claims")
    .select("id, booking_id, claim_type, estimated_cost_paise, renter_response, resolution_status, created_at, bookings(products(name))")
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as unknown as { id: string; booking_id: string; claim_type: ClaimType; estimated_cost_paise: number; renter_response: string | null; resolution_status: string; created_at: string; bookings: { products: { name: string } | null } | null }[];
  const open = rows.filter((r) => ["open", "under_review", "renter_responded"].includes(r.resolution_status));
  const closed = rows.filter((r) => !open.includes(r));
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Disputes" description="Compare handover and return evidence, hear both sides, and record a reasoned decision. Deposits are settled through the payment provider." />
      {rows.length === 0 ? (
        <EmptyState className="mt-8" icon={Scale} title="No claims" body="Damage claims raised by owners appear here." />
      ) : (
        <>
          <h2 className="mt-8 text-lg font-semibold">Open ({open.length})</h2>
          <ClaimList rows={open} />
          <h2 className="mt-10 text-lg font-semibold">Closed</h2>
          <ClaimList rows={closed} />
        </>
      )}
    </div>
  );
}

function ClaimList({ rows }: { rows: { id: string; claim_type: ClaimType; estimated_cost_paise: number; renter_response: string | null; resolution_status: string; created_at: string; bookings: { products: { name: string } | null } | null }[] }) {
  if (!rows.length) return <p className="mt-3 text-sm text-muted-foreground">None.</p>;
  return (
    <ul className="mt-3 divide-y divide-border rounded-[1.5rem] border border-border bg-card">
      {rows.map((c) => (
        <li key={c.id}>
          <Link href={`/admin/disputes/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm hover:bg-accent/60">
            <span>
              <span className="block font-medium">{c.bookings?.products?.name}</span>
              <span className="text-xs text-muted-foreground">
                {CLAIM_TYPE_LABEL[c.claim_type]} - {relativeTime(c.created_at)} - renter {c.renter_response ?? "has not responded"}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span className="font-mono text-xs">{formatINR(c.estimated_cost_paise)}</span>
              <Pill tone={c.resolution_status === "under_review" ? "warning" : "neutral"}>{c.resolution_status.replace("_", " ")}</Pill>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
