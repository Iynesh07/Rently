import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Container, Notice } from "@/components/ui-kit";
import { HandoverForm } from "@/components/booking/handover-form";
import { InspectionPanel } from "@/components/booking/inspection-panel";
import { requireViewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { actorFor } from "@/lib/domain/booking-machine";
import { signedUrls } from "@/lib/storage";
import { formatINR } from "@/lib/domain/pricing";
import type { BookingRow } from "@/lib/types";

/** Shared page for /bookings/[id]/handover and /bookings/[id]/return. */
export async function ConditionCapturePage({ id, stage }: { id: string; stage: "handover" | "return" }) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const viewer = await requireViewer(`/bookings/${id}/${stage}`);
  const admin = createAdminClient();
  const { data } = await admin.from("bookings").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const booking = data as BookingRow;
  const party = actorFor(booking, viewer.id);
  if (!party) notFound();

  const allowed = stage === "handover" ? ["CONFIRMED", "HANDOVER_PENDING"] : ["ACTIVE", "RETURN_REQUESTED", "RETURN_INSPECTION"];
  if (!allowed.includes(booking.booking_status)) redirect(`/bookings/${id}`);

  const [{ data: product }, { data: records }] = await Promise.all([
    admin.from("products").select("name, accessories, existing_damage").eq("id", booking.product_id).single(),
    admin.from("handover_records").select("stage, party, evidence_paths, checklist_data").eq("booking_id", id),
  ]);
  const recs = (records ?? []) as { stage: string; party: string; evidence_paths: string[]; checklist_data: Record<string, unknown> }[];
  const mine = recs.find((r) => r.stage === stage && r.party === party);
  const handoverPaths = recs.filter((r) => r.stage === "handover").flatMap((r) => r.evidence_paths);
  const returnPaths = recs.filter((r) => r.stage === "return").flatMap((r) => r.evidence_paths);
  const urls = await signedUrls("evidence", [...handoverPaths, ...returnPaths]);

  return (
    <Container className="max-w-4xl py-8 md:py-12">
      <Link href={`/bookings/${id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Back to booking
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">{stage === "handover" ? "Record the handover" : party === "owner" ? "Inspect the return" : "Return the item"}</h1>
      <p className="mt-2 text-muted-foreground">{product?.name}</p>

      {stage === "return" && handoverPaths.length ? (
        <section className="mt-8">
          <h2 className="font-sans text-base font-semibold tracking-normal">Handover photos for comparison</h2>
          <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {handoverPaths.map((p) =>
              urls[p] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p} src={urls[p]} alt="Handover evidence" className="aspect-square rounded-xl object-cover" />
              ) : null,
            )}
          </div>
        </section>
      ) : null}

      {product?.existing_damage ? (
        <Notice tone="warn" className="mt-6">
          Pre-existing damage disclosed by the owner: {product.existing_damage}
        </Notice>
      ) : null}

      <div className="mt-8">
        {mine ? (
          <Notice tone="success">You have already recorded your {stage} evidence.</Notice>
        ) : (
          <HandoverForm bookingId={id} stage={stage} party={party} accessories={product?.accessories ?? []} />
        )}
      </div>

      {stage === "return" && party === "owner" && mine ? (
        <div className="mt-10">
          <InspectionPanel bookingId={id} depositLabel={formatINR(booking.deposit_amount_paise)} status={booking.booking_status} />
        </div>
      ) : null}
      {stage === "return" && party === "owner" && !mine ? (
        <p className="mt-4 text-sm text-muted-foreground">After recording your return photos you can release the deposit or raise a claim.</p>
      ) : null}
    </Container>
  );
}
