"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EvidenceUploader, type UploadedEvidence } from "@/components/uploads";
import { submitHandoverAction } from "@/app/actions/bookings";

const ANGLES = ["Front", "Back", "Left side", "Right side", "Labels / serial", "Close-up of any marks"];

export function HandoverForm({ bookingId, stage, party, accessories }: { bookingId: string; stage: "handover" | "return"; party: "owner" | "renter"; accessories: string[] }) {
  const router = useRouter();
  const [files, setFiles] = useState<UploadedEvidence[]>([]);
  const [present, setPresent] = useState<string[]>(accessories);
  const [damage, setDamage] = useState("");
  const [ident, setIdent] = useState("");
  const [matches, setMatches] = useState<boolean | null>(null);
  const [notes, setNotes] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="grid gap-8">
      <section>
        <h2 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal">
          <Camera className="size-5" strokeWidth={1.75} /> Photos
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Cover these views: {ANGLES.join(", ")}. Photos are private to you, the other party and Rently reviewers.</p>
        <div className="mt-4">
          <EvidenceUploader bookingId={bookingId} value={files} onChange={setFiles} max={12} />
        </div>
      </section>

      {accessories.length ? (
        <section>
          <h2 className="font-sans text-lg font-semibold tracking-normal">Accessories present</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {accessories.map((a) => (
              <label key={a} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
                <input type="checkbox" checked={present.includes(a)} onChange={(e) => setPresent((s) => (e.target.checked ? [...s, a] : s.filter((x) => x !== a)))} className="size-4 accent-[var(--brand)]" />
                {a}
              </label>
            ))}
          </div>
        </section>
      ) : null}

      <section className="grid gap-5 sm:grid-cols-2">
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="dmg">{stage === "handover" ? "Visible damage right now" : "Any new damage since handover?"}</Label>
          <Textarea id="dmg" value={damage} onChange={(e) => setDamage(e.target.value)} placeholder="Describe scratches, stains, dents. Write None if there are none." />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="idn">Identifying details (optional)</Label>
          <Input id="idn" value={ident} onChange={(e) => setIdent(e.target.value)} placeholder="Serial number, tag, distinctive mark" />
        </div>
        <div className="grid gap-2">
          <Label>{stage === "handover" ? "Does the item match the listing?" : "Is the condition the same as at handover?"}</Label>
          <div className="flex gap-2">
            {[
              ["Yes", true],
              ["No", false],
            ].map(([l, v]) => (
              <button key={String(l)} type="button" onClick={() => setMatches(v as boolean)} className={`rounded-full border px-5 py-2 text-sm ${matches === v ? "border-foreground bg-foreground text-background" : "border-border bg-card"}`}>
                {String(l)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="nt">Notes</Label>
          <Textarea id="nt" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-20" />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="lg"
          disabled={pending || files.length === 0 || matches === null}
          onClick={() =>
            start(async () => {
              const res = await submitHandoverAction(bookingId, stage, files.map((f) => f.path), {
                visibleDamage: damage,
                accessoriesPresent: present,
                identifyingDetails: ident,
                conditionMatchesListing: Boolean(matches),
                notes,
              });
              if (!res.ok) return void toast.error(res.error);
              toast.success(stage === "handover" ? "Handover recorded" : party === "renter" ? "Return recorded. The owner will inspect it." : "Return recorded");
              router.refresh();
              if (!(stage === "return" && party === "owner")) router.push(`/bookings/${bookingId}`);
            })
          }
        >
          {pending ? "Saving..." : `Confirm ${stage}`}
        </Button>
        <span className="text-xs text-muted-foreground">By confirming you agree this record reflects the item&apos;s condition at this moment.</span>
      </div>
    </div>
  );
}
