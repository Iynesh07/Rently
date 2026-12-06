import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Panel } from "@/components/ui-kit";
import { Pill } from "@/components/status-badge";
import { ResolveClaimForm } from "@/components/admin/controls";
import { createAdminClient } from "@/lib/supabase/admin";
import { signedUrls } from "@/lib/storage";
import { CLAIM_TYPE_LABEL, type ClaimType } from "@/lib/domain/disputes";
import { formatINR } from "@/lib/domain/pricing";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Dispute" };

function Gallery({ paths, urls }: { paths: string[]; urls: Record<string, string> }) {
  return (
    <div className="mt-2 grid grid-cols-4 gap-2 md:grid-cols-6">
      {paths.map((p) =>
        urls[p] ? (
          <a key={p} href={urls[p]} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urls[p]} alt="" className="aspect-square rounded-xl object-cover" />
          </a>
        ) : null,
      )}
    </div>
  );
}

export default async function DisputeDetail({ params }: PageProps<"/admin/disputes/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = createAdminClient();
  const { data: claim } = await admin.from("damage_claims").select("*").eq("id", id).maybeSingle();
  if (!claim) notFound();
  const [{ data: booking }, { data: records }, { data: events }] = await Promise.all([
    admin.from("bookings").select("id, deposit_amount_paise, start_at, end_at, return_requested_at, products(name, existing_damage)").eq("id", claim.booking_id).single(),
    admin.from("handover_records").select("stage, party, evidence_paths, checklist_data, created_at").eq("booking_id", claim.booking_id).order("created_at"),
    admin.from("dispute_events").select("action, note, metadata, created_at, actor_id").eq("claim_id", id).order("created_at"),
  ]);
  const recs = (records ?? []) as { stage: string; party: string; evidence_paths: string[]; checklist_data: Record<string, unknown>; created_at: string }[];
  const urls = await signedUrls("evidence", [...claim.evidence_paths, ...claim.renter_evidence_paths, ...recs.flatMap((r) => r.evidence_paths)], 1800);
  const b = booking as unknown as { id: string; deposit_amount_paise: number; start_at: string; end_at: string; return_requested_at: string | null; products: { name: string; existing_damage: string | null } | null };
  const open = ["open", "under_review", "renter_responded"].includes(claim.resolution_status);

  return (
    <div>
      <PageHeader
        eyebrow="Dispute"
        title={b.products?.name ?? "Claim"}
        description={`${CLAIM_TYPE_LABEL[claim.claim_type as ClaimType]} - claimed ${formatINR(claim.estimated_cost_paise)} - deposit held ${formatINR(b.deposit_amount_paise)}`}
        actions={
          <Link href={`/bookings/${b.id}`} className="text-sm underline-offset-4 hover:underline">
            Open booking
          </Link>
        }
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Panel>
          <h2 className="font-sans text-base font-semibold tracking-normal">Owner&apos;s claim</h2>
          <p className="mt-2 text-sm leading-relaxed">{claim.claim_description}</p>
          <Gallery paths={claim.evidence_paths} urls={urls} />
          {b.products?.existing_damage ? <p className="mt-3 text-xs text-warn">Pre-existing damage disclosed on listing: {b.products.existing_damage}</p> : null}
        </Panel>
        <Panel>
          <h2 className="font-sans text-base font-semibold tracking-normal">Renter&apos;s response</h2>
          {claim.renter_response ? (
            <>
              <Pill tone={claim.renter_response === "accept" ? "success" : "warning"}>{claim.renter_response}</Pill>
              <p className="mt-2 text-sm leading-relaxed">{claim.renter_response_text}</p>
              <Gallery paths={claim.renter_evidence_paths} urls={urls} />
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No response yet.</p>
          )}
        </Panel>
      </div>

      <Panel className="mt-6">
        <h2 className="font-sans text-base font-semibold tracking-normal">Handover vs return evidence</h2>
        <p className="text-xs text-muted-foreground">
          Rental {formatDateTime(b.start_at)} - {formatDateTime(b.end_at)}; returned {b.return_requested_at ? formatDateTime(b.return_requested_at) : "not recorded"}
        </p>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          {["handover", "return"].map((stage) => (
            <div key={stage}>
              <p className="text-sm font-medium capitalize">{stage}</p>
              {recs
                .filter((r) => r.stage === stage)
                .map((r) => (
                  <div key={r.party + r.created_at} className="mt-3">
                    <p className="text-xs text-muted-foreground">
                      By {r.party} - {formatDateTime(r.created_at)} - matches: {r.checklist_data.conditionMatchesListing ? "yes" : "no"}
                      {r.checklist_data.visibleDamage ? ` - damage: ${String(r.checklist_data.visibleDamage)}` : ""}
                    </p>
                    <Gallery paths={r.evidence_paths} urls={urls} />
                  </div>
                ))}
            </div>
          ))}
        </div>
      </Panel>

      {open ? (
        <Panel className="mt-6">
          <h2 className="font-sans text-base font-semibold tracking-normal">Decision</h2>
          <p className="mt-1 text-xs text-muted-foreground">Wear and tear and pre-existing damage are not chargeable. Decisions are final for the deposit; both parties can contact support with new evidence.</p>
          <div className="mt-4">
            <ResolveClaimForm claimId={id} maxRupees={claim.estimated_cost_paise / 100} depositRupees={b.deposit_amount_paise / 100} />
          </div>
        </Panel>
      ) : (
        <Panel className="mt-6">
          <p className="text-sm">
            Resolved: <strong>{claim.resolution_status}</strong>, deduction {formatINR(claim.resolution_amount_paise ?? 0)}. {claim.resolution_note}
          </p>
        </Panel>
      )}

      <Panel className="mt-6">
        <h2 className="font-sans text-base font-semibold tracking-normal">Audit trail</h2>
        <ol className="mt-3 space-y-2 border-l border-border pl-4 text-sm">
          {(events ?? []).map((e: { action: string; note: string | null; created_at: string; metadata: Record<string, unknown> }, i: number) => (
            <li key={i}>
              <span className="font-medium">{e.action.replace(/_/g, " ")}</span> <span className="text-xs text-muted-foreground">{formatDateTime(e.created_at)}</span>
              {e.note ? <p className="text-muted-foreground">{e.note}</p> : null}
              {Object.keys(e.metadata ?? {}).length ? <p className="font-mono text-[11px] text-muted-foreground">{JSON.stringify(e.metadata)}</p> : null}
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
