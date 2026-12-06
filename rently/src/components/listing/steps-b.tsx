"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Film, Loader2, RefreshCw, Rotate3d, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Notice } from "@/components/ui-kit";
import { uploadFile } from "@/components/uploads";
import { TemplatePreview } from "@/components/remotion/template-preview";
import { addBlockAction, deleteMediaAction, removeBlockAction, requestRenderAction, retryRenderAction, saveConditionAction, saveDepositAction, savePricingAction } from "@/app/actions/listings";
import { formatINR, paiseToRupees, rupeesToPaise, UNIT_LABEL, type RentalUnit } from "@/lib/domain/pricing";
import { formatDate, relativeTime } from "@/lib/format";
import { CONDITION_LABEL, type ProductCondition } from "@/lib/types";
import { TEMPLATE_IDS, TEMPLATE_META, type TemplateId } from "@/remotion/schema";
import { suggestTemplate } from "@/remotion/registry";
import { cn } from "@/lib/utils";
import { useAiDraft } from "./use-ai-draft";
import { FieldError, StepFooter, type StepProps } from "./wizard";

export function VisualsStep({ listing, renderJobs, showcase, next }: StepProps) {
  const router = useRouter();
  const videoInput = useRef<HTMLInputElement>(null);
  const spinInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [template, setTemplate] = useState<TemplateId>(suggestTemplate(listing.categorySlug));
  const [pending, start] = useTransition();
  const videos = listing.media.filter((m) => m.source_type === "owner_video");
  const rendered = listing.media.filter((m) => m.source_type === "template_video");
  const spin = listing.media.filter((m) => m.media_type === "spin360_frame");
  const active = renderJobs.some((j) => j.status === "queued" || j.status === "rendering");

  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [active, router]);

  async function upload(kind: "product_video" | "product_image", files: FileList | null, spinFrames = false) {
    if (!files?.length) return;
    setBusy(spinFrames ? "spin" : "video");
    for (const f of Array.from(files).slice(0, spinFrames ? 36 : 3)) {
      const res = await uploadFile({ kind, productId: listing.product.id, ...(spinFrames ? { spin: "1" } : {}) }, f);
      if (!res.ok) toast.error(`${f.name}: ${res.error}`);
    }
    setBusy(null);
    router.refresh();
  }

  function remove(id: string) {
    start(async () => {
      const res = await deleteMediaAction(listing.product.id, id);
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-10">
      <p className="max-w-[62ch] text-muted-foreground">Optional, but listings with video get more confidence from renters. Your original photos always stay first and are never replaced.</p>

      <section className="rounded-[1.75rem] border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal">
              <Clapperboard className="size-5" strokeWidth={1.75} /> Template video (Remotion)
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">A short presentation built from your confirmed details and real photos. Labelled as a template video on your listing.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {TEMPLATE_IDS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTemplate(t)}
              className={cn("rounded-full border px-4 py-2 text-sm transition active:scale-[0.98]", t === template ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-accent")}
            >
              {TEMPLATE_META[t].label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{TEMPLATE_META[template].description}</p>
        <div className="mt-5">
          {showcase && showcase.images.length > 0 ? (
            <TemplatePreview templateId={template} props={showcase} />
          ) : (
            <Notice tone="warn">Upload photos and confirm details first; the preview uses your real data.</Notice>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            variant="brand"
            disabled={pending || active || !showcase?.images.length}
            onClick={() =>
              start(async () => {
                const res = await requestRenderAction(listing.product.id, template);
                if (!res.ok) return void toast.error(res.error);
                toast.success("Render queued. It runs in the background; you can keep editing.");
                router.refresh();
              })
            }
          >
            <Film strokeWidth={1.75} /> {rendered.length ? "Regenerate video" : "Render this video"}
          </Button>
          <span className="text-xs text-muted-foreground">Rendering happens on a separate worker and does not block your listing.</span>
        </div>
        {renderJobs.length ? (
          <ul className="mt-6 divide-y divide-border border-y border-border text-sm">
            {renderJobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-40 font-medium">{TEMPLATE_META[j.template_id as TemplateId]?.label ?? j.template_id}</span>
                <span className="text-muted-foreground">{relativeTime(j.created_at)}</span>
                {j.status === "rendering" || j.status === "queued" ? (
                  <span className="flex flex-1 items-center gap-3">
                    <Progress value={Math.round(Number(j.progress) * 100)} className="h-2 max-w-48" />
                    <span className="text-xs text-muted-foreground tabular">{j.status === "queued" ? "Queued" : `${Math.round(Number(j.progress) * 100)}%`}</span>
                  </span>
                ) : j.status === "failed" ? (
                  <span className="flex flex-1 items-center gap-2 text-destructive">
                    Failed{j.error ? `: ${j.error.slice(0, 80)}` : ""}
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        start(async () => {
                          const res = await retryRenderAction(listing.product.id, j.id);
                          if (!res.ok) toast.error(res.error);
                          router.refresh();
                        })
                      }
                    >
                      <RefreshCw /> Retry
                    </Button>
                  </span>
                ) : (
                  <span className="text-brand">Ready</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {rendered.length ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {rendered.map((m) => (
              <div key={m.id} className="relative">
                <video src={m.media_url} controls playsInline className="aspect-video w-full rounded-2xl bg-foreground" />
                <p className="mt-1 text-xs text-muted-foreground">{m.caption} - template video</p>
                <button onClick={() => remove(m.id)} className="absolute top-2 right-2 rounded-full bg-card/90 p-1.5" aria-label="Delete video">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-[1.75rem] border border-border bg-card p-6">
          <h2 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal">
            <Film className="size-5" strokeWidth={1.75} /> Your own video
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">A short clip showing the item working. MP4 or WebM, up to 50 MB.</p>
          <div className="mt-4 grid gap-3">
            {videos.map((m) => (
              <div key={m.id} className="relative">
                <video src={m.media_url} controls playsInline className="aspect-video w-full rounded-2xl bg-foreground" />
                <button onClick={() => remove(m.id)} className="absolute top-2 right-2 rounded-full bg-card/90 p-1.5" aria-label="Delete video">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
          <Button variant="outline" className="mt-4" onClick={() => videoInput.current?.click()} disabled={busy !== null}>
            {busy === "video" ? <Loader2 className="animate-spin" /> : <Upload strokeWidth={1.75} />} Upload video
          </Button>
          <input ref={videoInput} type="file" accept="video/mp4,video/webm" hidden onChange={(e) => upload("product_video", e.target.files)} />
        </div>
        <div className="rounded-[1.75rem] border border-border bg-card p-6">
          <h2 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal">
            <Rotate3d className="size-5" strokeWidth={1.75} /> 360 view
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Walk around the item and take 12 to 36 photos at even steps, in order. Renters drag to rotate.</p>
          <p className="mt-3 text-sm tabular">{spin.length} frame{spin.length === 1 ? "" : "s"} uploaded{spin.length > 0 && spin.length < 8 ? " (need at least 8 to show)" : ""}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => spinInput.current?.click()} disabled={busy !== null}>
              {busy === "spin" ? <Loader2 className="animate-spin" /> : <Upload strokeWidth={1.75} />} Upload frames
            </Button>
            {spin.length ? (
              <Button variant="ghost" onClick={() => spin.forEach((m) => remove(m.id))} disabled={pending}>
                Clear frames
              </Button>
            ) : null}
          </div>
          <input ref={spinInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload("product_image", e.target.files, true)} />
        </div>
      </section>
      <StepFooter onSave={next} saving={false} label="Continue" />
    </div>
  );
}

export function ConditionStep({ listing, next }: StepProps) {
  const router = useRouter();
  const [condition, setCondition] = useState<ProductCondition | "">(listing.product.condition ?? "");
  const [damage, setDamage] = useState(listing.product.existing_damage ?? "");
  const aiDefects = useAiDraft(listing.product.id)?.visible_defects ?? [];
  const [pending, start] = useTransition();

  return (
    <div>
      <p className="max-w-[62ch] text-muted-foreground">Honest condition descriptions prevent disputes. Anything you disclose here counts as pre-existing damage and can never be charged to a renter.</p>
      <div className="mt-8 grid gap-2">
        <Label>Overall condition</Label>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(CONDITION_LABEL) as ProductCondition[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCondition(c)}
              className={cn("rounded-full border px-4 py-2 text-sm transition active:scale-[0.98]", condition === c ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-accent")}
            >
              {CONDITION_LABEL[c]}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-8 grid gap-2">
        <Label htmlFor="damage">Existing damage, wear or defects</Label>
        <Textarea id="damage" value={damage} onChange={(e) => setDamage(e.target.value)} maxLength={1000} placeholder="e.g. Small scuff on left sleeve; zipper pull replaced. Write None if there is nothing." className="min-h-32" />
        {aiDefects.length ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">AI noticed in your photos:</span>
            {aiDefects.map((d) => (
              <button key={d} type="button" onClick={() => setDamage((s) => (s ? `${s}; ${d}` : d))} className="rounded-full bg-warn-soft px-2.5 py-1 text-warn">
                + {d}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <StepFooter
        saving={pending}
        onSave={() =>
          start(async () => {
            if (!condition) return void toast.error("Choose the overall condition.");
            const res = await saveConditionAction(listing.product.id, { condition, existingDamage: damage });
            if (!res.ok) return void toast.error(res.error);
            router.refresh();
            next();
          })
        }
      />
    </div>
  );
}

export function PricingStep({ listing, fees, next }: StepProps) {
  const router = useRouter();
  const p = listing.product;
  const units = (["hour", "day", "week", "month"] as RentalUnit[]).filter((u) => listing.pricingUnits.includes(u));
  const [prices, setPrices] = useState<Record<RentalUnit, string>>({
    hour: paiseToRupees(p.price_hour_paise),
    day: paiseToRupees(p.price_day_paise),
    week: paiseToRupees(p.price_week_paise),
    month: paiseToRupees(p.price_month_paise),
  });
  const [primary, setPrimary] = useState<RentalUnit>(units.includes(p.rental_unit) ? p.rental_unit : units[0]);
  const [minH, setMinH] = useState(String(p.min_duration_hours));
  const [maxH, setMaxH] = useState(String(p.max_duration_hours));
  const [late, setLate] = useState(paiseToRupees(p.late_fee_per_day_paise));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const sample = rupeesToPaise(prices[primary]) ?? 0;
  const commission = Math.round((sample * fees.commissionPercent) / 100);

  return (
    <div>
      <p className="max-w-[62ch] text-muted-foreground">Set prices for the units this category supports. Renters are charged the cheapest valid combination for their dates.</p>
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {units.map((u) => (
          <div key={u} className="grid gap-2">
            <Label htmlFor={`p-${u}`}>Price per {UNIT_LABEL[u]} (Rs)</Label>
            <Input id={`p-${u}`} inputMode="decimal" value={prices[u]} onChange={(e) => setPrices((s) => ({ ...s, [u]: e.target.value }))} placeholder="Leave blank to not offer" />
          </div>
        ))}
        <div className="grid gap-2">
          <Label htmlFor="primary">Main price shown on cards</Label>
          <select id="primary" value={primary} onChange={(e) => setPrimary(e.target.value as RentalUnit)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
            {units.map((u) => (
              <option key={u} value={u}>
                Per {UNIT_LABEL[u]}
              </option>
            ))}
          </select>
          <FieldError msg={errors.primaryUnit} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="late">Late return fee per day (Rs)</Label>
          <Input id="late" inputMode="decimal" value={late} onChange={(e) => setLate(e.target.value)} placeholder="0" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="minh">Minimum rental (hours)</Label>
          <Input id="minh" inputMode="numeric" value={minH} onChange={(e) => setMinH(e.target.value.replace(/\D/g, ""))} />
          <p className="text-xs text-muted-foreground">24 = one day.</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="maxh">Maximum rental (hours)</Label>
          <Input id="maxh" inputMode="numeric" value={maxH} onChange={(e) => setMaxH(e.target.value.replace(/\D/g, ""))} />
          <FieldError msg={errors.maxHours} />
        </div>
      </div>
      {sample > 0 ? (
        <div className="mt-8 rounded-[1.5rem] border border-border bg-card p-5 text-sm">
          <p className="font-medium">For one {UNIT_LABEL[primary]} at {formatINR(sample)}</p>
          <dl className="mt-3 space-y-1.5 tabular">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Platform commission ({fees.commissionPercent}%)</dt>
              <dd>-{formatINR(commission)}</dd>
            </div>
            <div className="flex justify-between font-semibold">
              <dt>Your gross rental proceeds</dt>
              <dd>{formatINR(sample - commission)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">Renters also pay a {fees.serviceFeePercent}% service fee to Rently. Payment processing costs and taxes may apply; payouts are tracked in your dashboard.</p>
        </div>
      ) : null}
      <StepFooter
        saving={pending}
        onSave={() =>
          start(async () => {
            const res = await savePricingAction(p.id, { ...prices, primaryUnit: primary, minHours: minH, maxHours: maxH, lateFee: late || "0" });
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

export function AvailabilityStep({ listing, blocks, next }: StepProps) {
  const router = useRouter();
  const [startD, setStart] = useState("");
  const [endD, setEnd] = useState("");
  const [status, setStatus] = useState<"blocked" | "maintenance">("blocked");
  const [pending, start] = useTransition();
  return (
    <div>
      <p className="max-w-[62ch] text-muted-foreground">Your item is available by default. Block dates when you need it or it is being serviced. Confirmed bookings block dates automatically.</p>
      <div className="mt-8 grid gap-3 rounded-[1.5rem] border border-border bg-card p-5 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <div className="grid gap-2">
          <Label htmlFor="bs">From</Label>
          <Input id="bs" type="date" value={startD} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="be">To</Label>
          <Input id="be" type="date" value={endD} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="bk">Reason</Label>
          <select id="bk" value={status} onChange={(e) => setStatus(e.target.value as "blocked" | "maintenance")} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
            <option value="blocked">I need it</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>
        <Button
          disabled={pending || !startD || !endD}
          onClick={() =>
            start(async () => {
              const res = await addBlockAction(listing.product.id, { start: startD, end: endD, status });
              if (!res.ok) return void toast.error(res.error);
              setStart("");
              setEnd("");
              router.refresh();
            })
          }
        >
          Block dates
        </Button>
      </div>
      {blocks.length ? (
        <ul className="mt-6 divide-y divide-border border-y border-border text-sm">
          {blocks.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 py-3">
              <span>
                {formatDate(b.start_at)} - {formatDate(b.end_at)} <span className="text-muted-foreground">({b.availability_status})</span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  start(async () => {
                    await removeBlockAction(listing.product.id, b.id);
                    router.refresh();
                  })
                }
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">No blocked dates.</p>
      )}
      <StepFooter onSave={next} saving={pending} label="Continue" />
    </div>
  );
}

export function DepositStep({ listing, next }: StepProps) {
  const router = useRouter();
  const p = listing.product;
  const [deposit, setDeposit] = useState(paiseToRupees(p.security_deposit_paise));
  const [cleaningFee, setCleaningFee] = useState(paiseToRupees(p.cleaning_fee_paise));
  const [resp, setResp] = useState(p.cleaning_responsibility);
  const [pending, start] = useTransition();
  const value = p.estimated_value_paise ?? p.original_value_paise;
  return (
    <div>
      <p className="max-w-[62ch] text-muted-foreground">
        The deposit is collected through the payment provider and returned after the rental. It is never your income: deductions only happen if the renter agrees to a claim or Rently decides one after reviewing evidence.
      </p>
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="dep">Refundable security deposit (Rs)</Label>
          <Input id="dep" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} placeholder="0" />
          {value ? (
            <p className="text-xs text-muted-foreground">
              Many owners choose 20-40% of the item&apos;s value ({formatINR(Math.round(value * 0.2))} - {formatINR(Math.round(value * 0.4))}). Very high deposits reduce bookings.
            </p>
          ) : null}
        </div>
      </div>
      {listing.cleaningSupported ? (
        <div className="mt-10">
          <h2 className="font-sans text-lg font-semibold tracking-normal">Cleaning</h2>
          <p className="mt-1 text-sm text-muted-foreground">Shown to renters before booking.</p>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="cr">Who cleans after each rental?</Label>
              <select id="cr" value={resp} onChange={(e) => setResp(e.target.value as typeof resp)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
                <option value="owner">I clean it (fee charged to renter)</option>
                <option value="renter">Renter returns it cleaned (no fee)</option>
                <option value="platform_partner">Rently service partner (when available)</option>
              </select>
            </div>
            {resp !== "renter" ? (
              <div className="grid gap-2">
                <Label htmlFor="cf">Cleaning fee (Rs)</Label>
                <Input id="cf" inputMode="decimal" value={cleaningFee} onChange={(e) => setCleaningFee(e.target.value)} placeholder="0" />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <StepFooter
        saving={pending}
        onSave={() =>
          start(async () => {
            const res = await saveDepositAction(p.id, { deposit: deposit || "0", cleaningFee: resp === "renter" ? "0" : cleaningFee || "0", cleaningResponsibility: resp });
            if (!res.ok) return void toast.error(res.error);
            router.refresh();
            next();
          })
        }
      />
    </div>
  );
}
