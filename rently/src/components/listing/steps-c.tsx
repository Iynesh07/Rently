"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, LocateFixed, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Notice } from "@/components/ui-kit";
import { generateDescriptionAction, saveDescriptionAction, savePickupAction, submitListingAction } from "@/app/actions/listings";
import { CANCELLATION_COPY, formatHours, formatINR, paiseToRupees, UNIT_LABEL } from "@/lib/domain/pricing";
import { CONDITION_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FieldError, StepFooter, type StepProps } from "./wizard";

const FULFILMENT = [
  ["renter_pickup", "Renter picks up from me"],
  ["owner_delivery", "I can deliver"],
  ["platform_delivery", "Rently delivery (when available in your area)"],
] as const;

export function PickupStep({ listing, addresses, localities, next }: StepProps) {
  const router = useRouter();
  const p = listing.product;
  const enabled = localities.filter((l) => l.enabled);
  const [addressId, setAddressId] = useState<string | null>(p.location_id ?? addresses.find((a) => a.is_default)?.id ?? null);
  const [adding, setAdding] = useState(addresses.length === 0);
  const [addr, setAddr] = useState({ label: "Home", addressLine: "", landmark: "", localityId: enabled[0]?.id ?? "", pincode: enabled[0]?.pincodes[0] ?? "" });
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [fulfilment, setFulfilment] = useState<string[]>(p.fulfilment_options);
  const [deliveryFee, setDeliveryFee] = useState(paiseToRupees(p.delivery_fee_paise));
  const [policy, setPolicy] = useState(p.cancellation_policy);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const locality = localities.find((l) => l.id === addr.localityId);

  return (
    <div>
      <Notice tone="success" className="max-w-[70ch]">
        Your exact address is private. Renters see only the neighbourhood and an approximate distance (rounded to about half a kilometre) until a booking is paid and confirmed.
      </Notice>

      <h2 className="mt-8 font-sans text-lg font-semibold tracking-normal">Pickup location</h2>
      {addresses.length ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {addresses.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                setAddressId(a.id);
                setAdding(false);
              }}
              className={cn("rounded-2xl border p-4 text-left text-sm transition active:scale-[0.98]", addressId === a.id && !adding ? "border-foreground bg-card shadow-soft" : "border-border bg-card hover:bg-accent")}
            >
              <span className="font-medium">{a.label}</span>
              <span className="mt-0.5 block text-muted-foreground">
                {a.address_line}, {a.pincode}
              </span>
            </button>
          ))}
          <button type="button" onClick={() => setAdding(true)} className={cn("rounded-2xl border border-dashed p-4 text-left text-sm", adding ? "border-foreground" : "border-border")}>
            + Add a new address
          </button>
        </div>
      ) : null}

      {adding ? (
        <div className="mt-4 grid gap-4 rounded-[1.5rem] border border-border bg-card p-5 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="al">Label</Label>
            <Input id="al" value={addr.label} onChange={(e) => setAddr({ ...addr, label: e.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="loc">Neighbourhood</Label>
            <select id="loc" value={addr.localityId} onChange={(e) => setAddr({ ...addr, localityId: e.target.value, pincode: localities.find((l) => l.id === e.target.value)?.pincodes[0] ?? "" })} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
              {localities.map((l) => (
                <option key={l.id} value={l.id} disabled={!l.enabled}>
                  {l.name}
                  {l.enabled ? "" : " (coming soon)"}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="line">Street address</Label>
            <Input id="line" value={addr.addressLine} onChange={(e) => setAddr({ ...addr, addressLine: e.target.value })} placeholder="Door no, street, area" aria-invalid={Boolean(errors["newAddress.addressLine"])} />
            <FieldError msg={errors["newAddress.addressLine"]} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="lm">Landmark (optional)</Label>
            <Input id="lm" value={addr.landmark} onChange={(e) => setAddr({ ...addr, landmark: e.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pin">PIN code</Label>
            <select id="pin" value={addr.pincode} onChange={(e) => setAddr({ ...addr, pincode: e.target.value })} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
              {locality?.pincodes.map((pc) => (
                <option key={pc} value={pc}>
                  {pc}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                navigator.geolocation?.getCurrentPosition(
                  (pos) => {
                    setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                    toast.success("Location captured");
                  },
                  () => toast.error("Could not get your location."),
                )
              }
            >
              <LocateFixed strokeWidth={1.75} /> {coords ? "Location captured" : "Use my current location"}
            </Button>
            <span className="text-xs text-muted-foreground">Optional. Improves distance accuracy; otherwise the address or neighbourhood centre is used.</span>
          </div>
        </div>
      ) : null}

      <h2 className="mt-10 font-sans text-lg font-semibold tracking-normal">Handover options</h2>
      <div className="mt-3 grid gap-2">
        {FULFILMENT.map(([k, label]) => (
          <label key={k} className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={fulfilment.includes(k)} onChange={(e) => setFulfilment((s) => (e.target.checked ? [...s, k] : s.filter((x) => x !== k)))} className="size-4 accent-[var(--brand)]" />
            {label}
          </label>
        ))}
      </div>
      {fulfilment.some((f) => f !== "renter_pickup") ? (
        <div className="mt-4 grid max-w-xs gap-2">
          <Label htmlFor="df">Delivery fee (Rs)</Label>
          <Input id="df" inputMode="decimal" value={deliveryFee} onChange={(e) => setDeliveryFee(e.target.value)} />
        </div>
      ) : null}

      <h2 className="mt-10 font-sans text-lg font-semibold tracking-normal">Cancellation policy</h2>
      <div className="mt-3 grid gap-2 md:grid-cols-3">
        {(["flexible", "moderate", "strict"] as const).map((c) => (
          <button key={c} type="button" onClick={() => setPolicy(c)} className={cn("rounded-2xl border p-4 text-left text-sm transition", policy === c ? "border-foreground bg-card shadow-soft" : "border-border bg-card hover:bg-accent")}>
            <span className="font-medium capitalize">{c}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{CANCELLATION_COPY[c]}</span>
          </button>
        ))}
      </div>
      <StepFooter
        saving={pending}
        onSave={() =>
          start(async () => {
            const res = await savePickupAction(p.id, {
              addressId: adding ? null : addressId,
              newAddress: adding ? { ...addr, landmark: addr.landmark || undefined, lat: coords?.lat ?? null, lng: coords?.lng ?? null } : null,
              fulfilment: fulfilment as ("renter_pickup" | "owner_delivery" | "platform_delivery")[],
              deliveryFee: deliveryFee || "0",
              cancellationPolicy: policy,
            });
            if (!res.ok) {
              setErrors(res.fieldErrors ?? {});
              return void toast.error(res.error);
            }
            router.refresh();
            next();
          })
        }
      />
    </div>
  );
}

export function ReviewStep({ listing, issues, goto, next }: StepProps) {
  const router = useRouter();
  const p = listing.product;
  const [description, setDescription] = useState(p.description);
  const [pending, start] = useTransition();
  const [generating, startGen] = useTransition();
  const photos = listing.media.filter((m) => m.source_type === "original_photo");
  const otherIssues = issues.filter((i) => i.step !== 11);

  return (
    <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
      <div>
        <div className="grid grid-cols-4 gap-2">
          {photos.slice(0, 4).map((m) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={m.id} src={m.media_url} alt="" className="aspect-square rounded-2xl object-cover" />
          ))}
        </div>
        <h2 className="mt-6 text-2xl font-semibold">{p.name || "Untitled"}</h2>
        <p className="text-sm text-muted-foreground">
          {listing.categoryName ?? "No category"} - {p.condition ? CONDITION_LABEL[p.condition] : "condition not set"}
        </p>
        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
          <Summary label="Price" value={p.rental_price_paise ? `${formatINR(p.rental_price_paise)} / ${UNIT_LABEL[p.rental_unit]}` : "Not set"} onEdit={() => goto(7)} />
          <Summary label="Deposit" value={formatINR(p.security_deposit_paise)} onEdit={() => goto(9)} />
          <Summary label="Duration" value={`${formatHours(p.min_duration_hours)} to ${formatHours(p.max_duration_hours)}`} onEdit={() => goto(7)} />
          <Summary label="Pickup" value={p.location_id ? "Set (private)" : "Not set"} onEdit={() => goto(10)} />
        </dl>
        <div className="mt-8 grid gap-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="desc">Description</Label>
            <Button
              size="sm"
              variant="outline"
              disabled={generating}
              onClick={() =>
                startGen(async () => {
                  const res = await generateDescriptionAction(p.id);
                  if (!res.ok) return void toast.error(res.error);
                  setDescription(res.data ?? "");
                  toast.message("Draft written from your confirmed details only. Edit it before saving.");
                })
              }
            >
              <Sparkles strokeWidth={1.75} /> {generating ? "Writing..." : "Draft with AI"}
            </Button>
          </div>
          <Textarea id="desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} className="min-h-48" placeholder="What is it good for? How have you used it? Anything a renter should know?" />
          <p className="text-xs text-muted-foreground">{description.length}/4000. At least 30 characters.</p>
        </div>
      </div>
      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-[1.75rem] border border-border bg-card p-6">
          <h3 className="font-sans text-base font-semibold tracking-normal">Ready to publish?</h3>
          {otherIssues.length === 0 ? (
            <p className="mt-3 flex items-center gap-2 text-sm text-brand">
              <CheckCircle2 className="size-4" /> All required steps are complete.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {otherIssues.map((i) => (
                <li key={i.message} className="flex items-start gap-2">
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
                  <button className="text-left underline-offset-4 hover:underline" onClick={() => goto(i.step)}>
                    {i.message}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="lg:col-span-2">
        <StepFooter
          saving={pending}
          onSave={() =>
            start(async () => {
              const res = await saveDescriptionAction(p.id, description);
              if (!res.ok) return void toast.error(res.error);
              router.refresh();
              next();
            })
          }
          secondary={
            <Button asChild variant="ghost">
              <Link href={`/products/${p.id}`} target="_blank">
                Preview listing page
              </Link>
            </Button>
          }
        />
      </div>
    </div>
  );
}

function Summary({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
      <button onClick={onEdit} className="mt-1 text-xs text-muted-foreground underline-offset-4 hover:underline">
        Edit
      </button>
    </div>
  );
}

export function PublishStep({ listing, issues, fees, goto }: StepProps) {
  const router = useRouter();
  const p = listing.product;
  const [pending, start] = useTransition();
  const [result, setResult] = useState<string | null>(null);
  const status = result ?? p.status;

  if (status === "pending_review") {
    return (
      <Notice tone="success" className="max-w-2xl">
        <p className="font-medium">Submitted for review.</p>
        <p className="mt-1">A Rently moderator checks photos, details and pricing, usually within a day. You will get a notification when it is live or if changes are needed.</p>
        <Link href="/dashboard/listings" className="mt-3 inline-block underline">
          Go to my listings
        </Link>
      </Notice>
    );
  }
  if (status === "published") {
    return (
      <Notice tone="success" className="max-w-2xl">
        <p className="font-medium">Your listing is live.</p>
        <Link href={`/products/${p.id}`} className="mt-2 inline-block underline">
          View it as renters see it
        </Link>
      </Notice>
    );
  }
  return (
    <div className="max-w-2xl">
      {issues.length ? (
        <Notice tone="warn">
          <p className="font-medium">A few things are still missing:</p>
          <ul className="mt-2 list-disc pl-5">
            {issues.map((i) => (
              <li key={i.message}>
                <button className="underline-offset-4 hover:underline" onClick={() => goto(i.step)}>
                  {i.message}
                </button>
              </li>
            ))}
          </ul>
        </Notice>
      ) : (
        <p className="text-muted-foreground">
          {fees.requireReview ? "Your listing goes to a quick moderation check before it becomes public." : "Your listing goes live immediately."} You can pause it at any time from your dashboard.
        </p>
      )}
      <label className="mt-6 flex items-start gap-3 text-sm text-muted-foreground">
        <input type="checkbox" required id="own" className="mt-0.5 size-4 accent-[var(--brand)]" />
        <span>I own this item (or am authorised to rent it out), the photos are real and current, and I will hand it over in the condition described.</span>
      </label>
      <Button
        size="lg"
        className="mt-6"
        disabled={pending || issues.length > 0}
        onClick={() => {
          if (!(document.getElementById("own") as HTMLInputElement)?.checked) return void toast.error("Please confirm the ownership statement.");
          start(async () => {
            const res = await submitListingAction(p.id);
            if (!res.ok) return void toast.error(res.error);
            setResult(res.data ?? null);
            router.refresh();
          });
        }}
      >
        {pending ? "Submitting..." : fees.requireReview ? "Submit for review" : "Publish now"}
      </Button>
    </div>
  );
}
