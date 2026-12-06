"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  createCategoryAction,
  decideAppealAction,
  moderateListingAction,
  resolveClaimAction,
  resolveReportAction,
  reviewRequestAction,
  setAccountStatusAction,
  setBusinessStatusAction,
  setIdentityStatusAction,
  updateCategoryAction,
  updateSettingsAction,
  upsertLocalityAction,
} from "@/app/actions/admin";

type Res = { ok: boolean; error?: string };

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Res>, msg = "Saved") =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      toast.success(msg);
      router.refresh();
    });
  return { pending, run };
}

export function ModerateButtons({ productId }: { productId: string }) {
  const { pending, run } = useRun();
  const [note, setNote] = useState("");
  return (
    <div className="grid gap-2">
      <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the owner (required to reject or request changes)" className="min-h-16" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => run(() => moderateListingAction(productId, "approve", note), "Listing approved")}>
          Approve
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => moderateListingAction(productId, "changes", note), "Changes requested")}>
          Request changes
        </Button>
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => run(() => moderateListingAction(productId, "reject", note), "Listing rejected")}>
          Reject
        </Button>
      </div>
    </div>
  );
}

export function AccountButtons({ userId, status, identity, business }: { userId: string; status: string; identity: string; business: string | null }) {
  const { pending, run } = useRun();
  return (
    <div className="flex flex-wrap gap-1.5">
      {status === "active" ? (
        <Button
          size="xs"
          variant="ghost"
          className="text-destructive"
          disabled={pending}
          onClick={() => {
            const reason = prompt("Reason for suspension (shared with the user)");
            if (reason) run(() => setAccountStatusAction(userId, "suspended", reason), "Account suspended");
          }}
        >
          Suspend
        </Button>
      ) : (
        <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => setAccountStatusAction(userId, "active", ""), "Account reactivated")}>
          Reactivate
        </Button>
      )}
      {identity === "pending" ? (
        <>
          <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => setIdentityStatusAction(userId, "verified"), "Identity verified")}>
            Verify ID
          </Button>
          <Button size="xs" variant="ghost" disabled={pending} onClick={() => run(() => setIdentityStatusAction(userId, "rejected"), "Identity rejected")}>
            Reject ID
          </Button>
        </>
      ) : null}
      {business && business !== "verified" ? (
        <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => setBusinessStatusAction(userId, "verified"), "Business verified")}>
          Verify business
        </Button>
      ) : null}
    </div>
  );
}

export function RequestReviewButtons({ bookingId }: { bookingId: string }) {
  const { pending, run } = useRun();
  return (
    <div className="flex gap-1.5">
      <Button size="xs" disabled={pending} onClick={() => run(() => reviewRequestAction(bookingId, true, ""), "Request cleared")}>
        Clear
      </Button>
      <Button
        size="xs"
        variant="ghost"
        disabled={pending}
        onClick={() => {
          const note = prompt("Explain the decision to the renter");
          if (note) run(() => reviewRequestAction(bookingId, false, note), "Request declined");
        }}
      >
        Decline
      </Button>
    </div>
  );
}

export function AppealButtons({ appealId }: { appealId: string }) {
  const { pending, run } = useRun();
  return (
    <div className="flex gap-1.5">
      <Button size="xs" disabled={pending} onClick={() => run(() => decideAppealAction(appealId, true, prompt("Note to the user (optional)") ?? ""), "Appeal accepted")}>
        Accept
      </Button>
      <Button size="xs" variant="ghost" disabled={pending} onClick={() => run(() => decideAppealAction(appealId, false, prompt("Note to the user") ?? ""), "Appeal declined")}>
        Decline
      </Button>
    </div>
  );
}

export function ResolveClaimForm({ claimId, maxRupees, depositRupees }: { claimId: string; maxRupees: number; depositRupees: number }) {
  const { pending, run } = useRun();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  return (
    <div className="grid gap-3">
      <div className="grid max-w-xs gap-2">
        <Label htmlFor="amt">Approved deduction (Rs)</Label>
        <Input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`0 - ${maxRupees}`} />
        <p className="text-xs text-muted-foreground">Up to the claimed amount. Deposit held: Rs {depositRupees}. Anything above the deposit is a shortfall handled by support. Enter 0 to reject.</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="rn">Reasoning (recorded in the audit trail and shared with both parties)</Label>
        <Textarea id="rn" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-24" />
      </div>
      <Button className="w-fit" disabled={pending || amount === "" || note.trim().length < 10} onClick={() => run(() => resolveClaimAction(claimId, amount, note), "Decision recorded and deposit settled")}>
        Record decision
      </Button>
    </div>
  );
}

export function ReportButtons({ reportId, canHide }: { reportId: string; canHide: boolean }) {
  const { pending, run } = useRun();
  return (
    <div className="flex flex-wrap gap-1.5">
      {canHide ? (
        <Button size="xs" disabled={pending} onClick={() => run(() => resolveReportAction(reportId, "actioned", prompt("Resolution note") ?? "", true), "Content hidden")}>
          Hide content
        </Button>
      ) : null}
      <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => resolveReportAction(reportId, "actioned", prompt("What action was taken?") ?? "", false), "Marked actioned")}>
        Mark actioned
      </Button>
      <Button size="xs" variant="ghost" disabled={pending} onClick={() => run(() => resolveReportAction(reportId, "dismissed", prompt("Why dismiss?") ?? "", false), "Dismissed")}>
        Dismiss
      </Button>
    </div>
  );
}

export function LocalityForm({ initial }: { initial?: { id: string; name: string; slug: string; pincodes: string[]; lat: number; lng: number; radius_km: number; is_enabled: boolean } }) {
  const { pending, run } = useRun();
  const [f, setF] = useState({
    name: initial?.name ?? "",
    slug: initial?.slug ?? "",
    pincodes: initial?.pincodes.join(", ") ?? "",
    lat: String(initial?.lat ?? ""),
    lng: String(initial?.lng ?? ""),
    radius: String(initial?.radius_km ?? 4),
    enabled: initial?.is_enabled ?? false,
  });
  return (
    <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1.4fr_0.8fr_0.8fr_0.6fr_auto_auto] sm:items-end">
      <Input aria-label="Name" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <Input aria-label="Slug" placeholder="slug" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} />
      <Input aria-label="PIN codes" placeholder="600045, 600059" value={f.pincodes} onChange={(e) => setF({ ...f, pincodes: e.target.value })} />
      <Input aria-label="Latitude" placeholder="lat" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} />
      <Input aria-label="Longitude" placeholder="lng" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} />
      <Input aria-label="Radius km" placeholder="km" value={f.radius} onChange={(e) => setF({ ...f, radius: e.target.value })} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} className="size-4 accent-[var(--brand)]" /> Live
      </label>
      <Button
        size="sm"
        disabled={pending}
        onClick={() =>
          run(() =>
            upsertLocalityAction({
              id: initial?.id ?? null,
              name: f.name,
              slug: f.slug,
              pincodes: f.pincodes.split(",").map((s) => s.trim()).filter(Boolean),
              lat: f.lat,
              lng: f.lng,
              radiusKm: f.radius,
              enabled: f.enabled,
            }),
          )
        }
      >
        {initial ? "Save" : "Add"}
      </Button>
    </div>
  );
}

export function CategoryEditor({ c }: { c: { id: string; name: string; is_active: boolean; requires_admin_enablement: boolean; regulatory_notes: string | null; pricing_units: string[]; schema_definition: unknown } }) {
  const { pending, run } = useRun();
  const [active, setActive] = useState(c.is_active);
  const [units, setUnits] = useState<string[]>(c.pricing_units);
  const [json, setJson] = useState(JSON.stringify(c.schema_definition, null, 2));
  return (
    <div className="grid gap-4">
      {c.requires_admin_enablement ? (
        <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">Regulated category. {c.regulatory_notes} Enable only after the required licensing, insurance and safety checks are configured.</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 accent-[var(--brand)]" /> Open for listings
        </label>
        {["hour", "day", "week", "month"].map((u) => (
          <label key={u} className="flex items-center gap-1.5">
            <input type="checkbox" checked={units.includes(u)} onChange={(e) => setUnits((s) => (e.target.checked ? [...s, u] : s.filter((x) => x !== u)))} className="size-4 accent-[var(--brand)]" /> {u}
          </label>
        ))}
      </div>
      <Textarea value={json} onChange={(e) => setJson(e.target.value)} className="min-h-64 font-mono text-xs" spellCheck={false} aria-label="Attribute schema JSON" />
      <p className="text-xs text-muted-foreground">Fields: key, label, type (text, textarea, number, select, multiselect, boolean, date), unit, options, required, ai (visual | never), visibility (public | private), group, question.</p>
      <Button
        className="w-fit"
        size="sm"
        disabled={pending}
        onClick={() => {
          if (active && c.requires_admin_enablement && !c.is_active && !confirm("This category is regulated. Confirm the regulatory, licensing, insurance and safety requirements are in place?")) return;
          run(() => updateCategoryAction({ id: c.id, isActive: active, schemaJson: json, pricingUnits: units as ("hour" | "day" | "week" | "month")[] }));
        }}
      >
        Save category
      </Button>
    </div>
  );
}

export function NewCategoryForm() {
  const { pending, run } = useRun();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Input className="max-w-56" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
      <Input className="max-w-56" placeholder="slug_like_this" value={slug} onChange={(e) => setSlug(e.target.value)} />
      <Button size="sm" disabled={pending} onClick={() => run(() => createCategoryAction({ name, slug }), "Category created (inactive)")}>
        Add category
      </Button>
    </div>
  );
}

export function SettingsForm({ s }: { s: { commissionPercent: number; serviceFeePercent: number; requireListingReview: boolean; maxOpenRequestsPerRenter: number; riskPolicy: unknown } }) {
  const { pending, run } = useRun();
  const [commission, setCommission] = useState(String(s.commissionPercent));
  const [service, setService] = useState(String(s.serviceFeePercent));
  const [review, setReview] = useState(s.requireListingReview);
  const [maxOpen, setMaxOpen] = useState(String(s.maxOpenRequestsPerRenter));
  const [risk, setRisk] = useState(JSON.stringify(s.riskPolicy, null, 2));
  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="cm">Platform commission (%)</Label>
          <Input id="cm" value={commission} onChange={(e) => setCommission(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="sf">Renter service fee (%)</Label>
          <Input id="sf" value={service} onChange={(e) => setService(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="mo">Max open requests per renter</Label>
          <Input id="mo" value={maxOpen} onChange={(e) => setMaxOpen(e.target.value)} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} className="size-4 accent-[var(--brand)]" /> Require admin review before listings go live
      </label>
      <div className="grid gap-2">
        <Label htmlFor="rp">Rental eligibility policy (JSON)</Label>
        <Textarea id="rp" value={risk} onChange={(e) => setRisk(e.target.value)} className="min-h-72 font-mono text-xs" spellCheck={false} />
        <p className="text-xs text-muted-foreground">Tiers are explained to renters verbatim. Requests over a tier limit go to manual review; nobody is labelled fraudulent automatically.</p>
      </div>
      <Button className="w-fit" disabled={pending} onClick={() => run(() => updateSettingsAction({ commissionPercent: commission, serviceFeePercent: service, requireListingReview: review, maxOpenRequests: maxOpen, riskPolicyJson: risk }))}>
        Save settings
      </Button>
    </div>
  );
}
