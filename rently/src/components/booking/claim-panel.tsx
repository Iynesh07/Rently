"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EvidenceUploader, type UploadedEvidence } from "@/components/uploads";
import { Pill } from "@/components/status-badge";
import { respondClaimAction, withdrawClaimAction } from "@/app/actions/bookings";
import { formatINR } from "@/lib/domain/pricing";

interface Claim {
  id: string;
  typeLabel: string;
  claim_description: string;
  estimated_cost_paise: number;
  renter_response: string | null;
  renter_response_text: string | null;
  resolution_status: string;
  resolution_amount_paise: number | null;
  resolution_note: string | null;
}

export function ClaimPanel({ bookingId, party, claim, evidence, renterEvidence }: { bookingId: string; party: "owner" | "renter" | null; claim: Claim; evidence: string[]; renterEvidence: string[] }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<UploadedEvidence[]>([]);
  const [pending, start] = useTransition();
  const open = claim.resolution_status === "open";

  const respond = (response: "accept" | "contest") =>
    start(async () => {
      const res = await respondClaimAction(bookingId, claim.id, response, text, files.map((f) => f.path));
      if (!res.ok) return void toast.error(res.error);
      toast.success(response === "accept" ? "Claim accepted. The deposit is being settled." : "Claim contested. Rently will review both sides.");
      router.refresh();
    });

  return (
    <div className="mt-4 rounded-2xl border border-border p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{claim.typeLabel}</span>
        <Pill tone={["resolved", "rejected", "withdrawn"].includes(claim.resolution_status) ? "success" : "warning"}>{claim.resolution_status.replace("_", " ")}</Pill>
      </div>
      <p className="mt-2 text-sm leading-relaxed">{claim.claim_description}</p>
      <p className="mt-2 text-sm">
        Amount claimed: <span className="font-semibold tabular">{formatINR(claim.estimated_cost_paise)}</span>
      </p>
      {evidence.length ? (
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
          {evidence.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Claim evidence" className="aspect-square rounded-xl object-cover" /></a>
          ))}
        </div>
      ) : null}
      {claim.renter_response ? (
        <div className="mt-4 rounded-xl bg-muted p-3 text-sm">
          <p className="font-medium">Renter {claim.renter_response === "accept" ? "accepted" : "contested"}</p>
          {claim.renter_response_text ? <p className="mt-1 text-muted-foreground">{claim.renter_response_text}</p> : null}
          {renterEvidence.length ? (
            <div className="mt-2 grid grid-cols-4 gap-2">
              {renterEvidence.map((u) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={u} src={u} alt="Renter evidence" className="aspect-square rounded-xl object-cover" />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {claim.resolution_amount_paise !== null ? (
        <p className="mt-3 text-sm">
          Decision: <span className="font-semibold tabular">{formatINR(claim.resolution_amount_paise)}</span> deducted from the deposit.{claim.resolution_note ? ` ${claim.resolution_note}` : ""}
        </p>
      ) : null}

      {party === "renter" && open ? (
        <div className="mt-5 grid gap-3 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">Accepting deducts the claimed amount from your deposit (capped at the deposit). Contesting sends both sides&apos; evidence to a Rently reviewer.</p>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Your side of the story" className="min-h-20" />
          <EvidenceUploader bookingId={bookingId} value={files} onChange={setFiles} max={6} label="Add evidence" />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={pending} onClick={() => respond("contest")}>
              Contest claim
            </Button>
            <Button disabled={pending} onClick={() => respond("accept")}>
              Accept claim
            </Button>
          </div>
        </div>
      ) : null}
      {party === "owner" && ["open", "under_review"].includes(claim.resolution_status) ? (
        <Button
          variant="ghost"
          size="sm"
          className="mt-4"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await withdrawClaimAction(bookingId, claim.id);
              if (!res.ok) return void toast.error(res.error);
              router.refresh();
            })
          }
        >
          Withdraw claim and release deposit
        </Button>
      ) : null}
    </div>
  );
}
