"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EvidenceUploader, type UploadedEvidence } from "@/components/uploads";
import { completeInspectionAction, raiseClaimAction } from "@/app/actions/bookings";
import { CLAIM_TYPE_LABEL, CLAIM_TYPES, isChargeable, type ClaimType } from "@/lib/domain/disputes";

export function InspectionPanel({ bookingId, depositLabel, status }: { bookingId: string; depositLabel: string; status: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"choose" | "claim">("choose");
  const [type, setType] = useState<ClaimType>("accidental_damage");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [files, setFiles] = useState<UploadedEvidence[]>([]);
  const [pending, start] = useTransition();
  if (!["RETURN_REQUESTED", "RETURN_INSPECTION"].includes(status)) return null;

  return (
    <div className="rounded-[1.75rem] border border-border bg-card p-6">
      <h2 className="font-sans text-lg font-semibold tracking-normal">Inspection outcome</h2>
      {mode === "choose" ? (
        <>
          <p className="mt-2 text-sm text-muted-foreground">If the item came back as it left, release the {depositLabel} deposit. If something is wrong, raise a claim with evidence; you can&apos;t deduct money yourself.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              size="lg"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await completeInspectionAction(bookingId);
                  if (!res.ok) return void toast.error(res.error);
                  toast.success("Rental completed. Deposit refund initiated.");
                  router.push(`/bookings/${bookingId}`);
                })
              }
            >
              No issues - complete and release deposit
            </Button>
            <Button size="lg" variant="outline" onClick={() => setMode("claim")}>
              Raise a damage claim
            </Button>
          </div>
        </>
      ) : (
        <div className="mt-4 grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="ct">What happened?</Label>
            <select id="ct" value={type} onChange={(e) => setType(e.target.value as ClaimType)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
              {CLAIM_TYPES.map((t) => (
                <option key={t} value={t} disabled={!isChargeable(t)}>
                  {CLAIM_TYPE_LABEL[t]}
                  {!isChargeable(t) ? " (not chargeable)" : ""}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">Normal wear and tear and damage that existed before the rental cannot be charged.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="cd">Description</Label>
            <Textarea id="cd" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What is damaged or missing, and how does it compare to the handover photos?" />
          </div>
          <div className="grid max-w-xs gap-2">
            <Label htmlFor="ca">Estimated repair or replacement cost (Rs)</Label>
            <Input id="ca" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <EvidenceUploader bookingId={bookingId} value={files} onChange={setFiles} max={8} label="Add evidence" />
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={pending || desc.trim().length < 10 || !amount || files.length === 0}
              onClick={() =>
                start(async () => {
                  const res = await raiseClaimAction(bookingId, { claimType: type, description: desc, amountRupees: amount, evidence: files.map((f) => f.path) });
                  if (!res.ok) return void toast.error(res.error);
                  toast.success("Claim raised. The renter can accept or contest it.");
                  router.push(`/bookings/${bookingId}`);
                })
              }
            >
              Submit claim
            </Button>
            <Button variant="ghost" onClick={() => setMode("choose")}>
              Back
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
