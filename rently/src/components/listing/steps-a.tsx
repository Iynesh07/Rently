"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ImagePlus, Loader2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CategoryIcon } from "@/components/category-icon";
import { Notice } from "@/components/ui-kit";
import { uploadFile } from "@/components/uploads";
import { analyzePhotosAction, deleteMediaAction, saveDetailsAction, setCategoryAction } from "@/app/actions/listings";
import { groupFields, type CategoryField } from "@/lib/domain/categories";
import { paiseToRupees } from "@/lib/domain/pricing";
import { cn } from "@/lib/utils";
import { FieldError, StepFooter, type StepProps } from "./wizard";
import { saveAiDraft, useAiDraft } from "./use-ai-draft";

export function PhotosStep({ listing, next }: StepProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const photos = listing.media.filter((m) => m.source_type === "original_photo");

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    for (const f of Array.from(files).slice(0, 12)) {
      const res = await uploadFile({ kind: "product_image", productId: listing.product.id }, f);
      if (!res.ok) toast.error(`${f.name}: ${res.error}`);
    }
    setBusy(false);
    router.refresh();
  }

  return (
    <div>
      <p className="max-w-[62ch] text-muted-foreground">
        Photograph the actual item: front, back, sides, the label, and any scratches or stains. Natural light works best. Stock photos or AI-generated images are not allowed, because renters rely on these as condition evidence.
      </p>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {photos.map((m, i) => (
          <div key={m.id} className="group relative aspect-square overflow-hidden rounded-[1.5rem] bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.media_url} alt={`Photo ${i + 1}`} className="size-full object-cover" />
            {i === 0 ? <span className="absolute top-2 left-2 rounded-full bg-card/90 px-2 py-0.5 text-[11px] font-medium">Cover</span> : null}
            <button
              type="button"
              onClick={() =>
                start(async () => {
                  const res = await deleteMediaAction(listing.product.id, m.id);
                  if (!res.ok) toast.error(res.error);
                  router.refresh();
                })
              }
              className="absolute top-2 right-2 rounded-full bg-card/90 p-1.5 opacity-100 transition md:opacity-0 md:group-hover:opacity-100"
              aria-label="Delete photo"
              disabled={pending}
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          className="flex aspect-square flex-col items-center justify-center gap-2 rounded-[1.5rem] border-2 border-dashed border-border text-sm text-muted-foreground transition hover:bg-accent active:scale-[0.98]"
        >
          {busy ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" strokeWidth={1.5} />}
          {busy ? "Uploading..." : "Add photos"}
          <span className="text-xs">JPG, PNG, WebP up to 10 MB</span>
        </button>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      <StepFooter onSave={() => (photos.length ? next() : toast.error("Add at least one photo."))} saving={busy} label="Continue" />
    </div>
  );
}

export function CategoryStep({ listing, categories, next }: StepProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState(listing.product.category_id);
  return (
    <div>
      <p className="text-muted-foreground">Choosing the category loads the right questions. Not sure? Skip ahead and let AI suggest one from your photos.</p>
      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={!c.isActive || pending}
            onClick={() => setSelected(c.id)}
            className={cn(
              "flex flex-col items-start gap-6 rounded-[1.5rem] border p-5 text-left transition active:scale-[0.98]",
              selected === c.id ? "border-foreground bg-card shadow-soft" : "border-border bg-card hover:bg-accent",
              !c.isActive && "cursor-not-allowed opacity-55",
            )}
          >
            <span className="flex size-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <CategoryIcon name={c.icon} className="size-5" />
            </span>
            <span>
              <span className="block font-semibold">{c.name}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{c.isActive ? c.description : `Not open yet. ${c.regulatoryNotes ?? ""}`}</span>
            </span>
          </button>
        ))}
      </div>
      <StepFooter
        saving={pending}
        onSave={() =>
          start(async () => {
            if (!selected) return next();
            const res = await setCategoryAction(listing.product.id, selected);
            if (!res.ok) return void toast.error(res.error);
            router.refresh();
            next();
          })
        }
        secondary={
          <Button variant="ghost" onClick={next}>
            Skip - let AI suggest
          </Button>
        }
      />
    </div>
  );
}

const CONF_TONE: Record<string, string> = { high: "bg-brand-soft text-brand", medium: "bg-secondary text-foreground", low: "bg-warn-soft text-warn" };

export function AiStep({ listing, next }: StepProps) {
  const draft = useAiDraft(listing.product.id);
  const [pending, start] = useTransition();
  const router = useRouter();

  function analyze() {
    start(async () => {
      const res = await analyzePhotosAction(listing.product.id);
      if (!res.ok) return void toast.error(res.error);
      saveAiDraft(listing.product.id, res.data!);
      router.refresh();
    });
  }

  const suggested = draft ? Object.entries(draft.attributes).filter(([, a]) => a.value !== null) : [];
  const labelOf = (k: string) => listing.schema?.fields.find((f) => f.key === k)?.label ?? k;

  return (
    <div>
      <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="max-w-[60ch] text-muted-foreground">
            AI looks at your photos and suggests a category and visible details. It never guesses sizes, measurements, accident history or safety, and every suggestion stays marked until you confirm it on the next step.
          </p>
          <Button className="mt-6" size="lg" variant="brand" onClick={analyze} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Sparkles strokeWidth={1.75} />}
            {pending ? "Analysing photos..." : draft ? "Analyse again" : "Analyse my photos"}
          </Button>
        </div>
        <Notice tone="info" className="self-start">
          AI suggestions are a starting point, not a description of the item&apos;s real condition. Generated images are never used as evidence.
        </Notice>
      </div>

      {draft ? (
        <div className="mt-10 grid gap-6">
          {draft.is_mock ? (
            <Notice tone="warn">
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="size-4" /> AI not configured in this environment
              </span>
              No AI provider key is set, so nothing was detected from your photos. Fill in the details yourself on the next step.
            </Notice>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-[1.5rem] border border-border bg-card p-5">
              <h3 className="font-sans text-sm font-semibold tracking-normal">Suggested basics</h3>
              <dl className="mt-3 space-y-2 text-sm">
                <SuggestRow label="Category" value={draft.category} conf={draft.category_confidence} />
                <SuggestRow label="Name" value={draft.product_name} conf={draft.product_name ? "medium" : "low"} />
                <SuggestRow label="Brand" value={draft.brand} conf={draft.brand_confidence} />
                <SuggestRow label="Model" value={draft.model} conf={draft.model_confidence} />
                <SuggestRow label="Colour" value={draft.colour} conf={draft.colour ? "medium" : "low"} />
                <SuggestRow label="Visual condition" value={draft.condition_suggestion?.replace("_", " ") ?? null} conf={draft.condition_suggestion ? "medium" : "low"} />
              </dl>
            </div>
            <div className="rounded-[1.5rem] border border-border bg-card p-5">
              <h3 className="font-sans text-sm font-semibold tracking-normal">Visible details</h3>
              {suggested.length === 0 && draft.visible_features.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">Nothing could be read reliably from the photos.</p>
              ) : (
                <dl className="mt-3 space-y-2 text-sm">
                  {suggested.map(([k, a]) => (
                    <SuggestRow key={k} label={labelOf(k)} value={Array.isArray(a.value) ? a.value.join(", ") : String(a.value)} conf={a.confidence} />
                  ))}
                  {draft.visible_features.map((f) => (
                    <p key={f} className="text-muted-foreground">
                      - {f}
                    </p>
                  ))}
                </dl>
              )}
              {draft.visible_defects.length ? (
                <div className="mt-4 rounded-xl bg-warn-soft p-3 text-sm text-warn">
                  <p className="font-medium">Visible defects to disclose</p>
                  <ul className="mt-1 list-disc pl-5">
                    {draft.visible_defects.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
          {draft.questions.length ? (
            <div className="rounded-[1.5rem] border border-border bg-card p-5">
              <h3 className="font-sans text-sm font-semibold tracking-normal">You&apos;ll be asked to confirm</h3>
              <ul className="mt-3 grid gap-2 text-sm md:grid-cols-2">
                {draft.questions.map((q) => (
                  <li key={q.key} className="flex gap-2">
                    <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", q.required ? "bg-warn" : "bg-muted-foreground")} />
                    <span>
                      <span className="font-medium">{q.label}:</span> <span className="text-muted-foreground">{q.question}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {draft.notes.map((n) => (
            <p key={n} className="text-xs text-muted-foreground">
              {n}
            </p>
          ))}
        </div>
      ) : null}
      <StepFooter onSave={next} saving={pending} label={draft ? "Review and confirm" : "Skip AI and fill in myself"} />
    </div>
  );
}

function SuggestRow({ label, value, conf }: { label: string; value: string | null; conf: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-2 text-right">
        <span className={value ? "font-medium" : "text-muted-foreground"}>{value ?? "Needs your input"}</span>
        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium uppercase", CONF_TONE[value ? conf : "low"])}>{value ? conf : "unknown"}</span>
      </dd>
    </div>
  );
}

export function DetailsStep({ listing, next }: StepProps) {
  const router = useRouter();
  const p = listing.product;
  const attrMap = new Map(listing.attributes.map((a) => [a.attribute_key, a]));
  const [name, setName] = useState(p.name);
  const [brand, setBrand] = useState(p.brand ?? (attrMap.get("brand")?.attribute_value as string | undefined) ?? "");
  const [model, setModel] = useState(p.model ?? (attrMap.get("model")?.attribute_value as string | undefined) ?? "");
  const [values, setValues] = useState<Record<string, unknown>>(() => Object.fromEntries(listing.attributes.map((a) => [a.attribute_key, a.attribute_value])));
  const [accessories, setAccessories] = useState(p.accessories.join(", "));
  const [age, setAge] = useState(p.product_age_months?.toString() ?? "");
  const [orig, setOrig] = useState(paiseToRupees(p.original_value_paise));
  const [est, setEst] = useState(paiseToRupees(p.estimated_value_paise));
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const aiPending = listing.attributes.filter((a) => a.verification_status === "ai_suggested");
  const draft = useAiDraft(p.id);

  if (!listing.schema) {
    return <Notice tone="warn">Choose a category first (step 2), or let AI suggest one (step 3).</Notice>;
  }

  function save() {
    if ((aiPending.length > 0 || p.ai_assisted) && !confirmed) {
      toast.error("Please confirm you have checked every detail, including AI suggestions.");
      return;
    }
    start(async () => {
      const res = await saveDetailsAction(p.id, {
        name,
        brand,
        model,
        attributes: values,
        accessories: accessories.split(",").map((s) => s.trim()).filter(Boolean),
        productAgeMonths: age === "" ? null : Number(age),
        originalValue: orig,
        estimatedValue: est,
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      setErrors({});
      router.refresh();
      next();
    });
  }

  return (
    <div>
      <p className="text-muted-foreground">
        Fields marked <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">AI suggested</span> came from your photos. Correct anything that is wrong; leave unknown fields blank rather than guessing.
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <div className="grid gap-2 md:col-span-2">
          <Label htmlFor="name">Listing name</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={140} placeholder="e.g. Textile touring jacket with armour" aria-invalid={Boolean(errors.name)} />
          <Suggestion value={draft?.product_name} current={name} onUse={setName} />
          <FieldError msg={errors.name} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="brand">Brand</Label>
          <Input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={80} placeholder="As printed on the item" />
          <Suggestion value={draft?.brand} current={brand} onUse={setBrand} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="model">Model</Label>
          <Input id="model" value={model} onChange={(e) => setModel(e.target.value)} maxLength={80} placeholder="Leave blank if unknown" />
          <Suggestion value={draft?.model} current={model} onUse={setModel} />
        </div>
      </div>

      {groupFields({ fields: listing.schema.fields.filter((f) => f.key !== "brand" && f.key !== "model") }).map(([group, fields]) => (
        <fieldset key={group} className="mt-10">
          <legend className="font-display text-lg font-semibold">{group}</legend>
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            {fields.map((f) => (
              <AttributeInput
                key={f.key}
                field={f}
                value={values[f.key]}
                onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))}
                ai={attrMap.get(f.key)?.verification_status === "ai_suggested" ? (attrMap.get(f.key)?.confidence ?? "low") : null}
                error={errors[f.key]}
              />
            ))}
          </div>
        </fieldset>
      ))}

      <fieldset className="mt-10">
        <legend className="font-display text-lg font-semibold">Value and extras</legend>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div className="grid gap-2 md:col-span-2">
            <Label htmlFor="acc">Included accessories</Label>
            <Input id="acc" value={accessories} onChange={(e) => setAccessories(e.target.value)} placeholder="Charger, strap, carry case" />
            <p className="text-xs text-muted-foreground">Separate with commas. These are checked at handover and return.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="age">Age of item (months)</Label>
            <Input id="age" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ""))} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="orig">Original purchase value (Rs, optional)</Label>
            <Input id="orig" inputMode="decimal" value={orig} onChange={(e) => setOrig(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="est">Current estimated value (Rs)</Label>
            <Input id="est" inputMode="decimal" value={est} onChange={(e) => setEst(e.target.value)} />
            <p className="text-xs text-muted-foreground">Used for rental eligibility limits and to help you set a fair deposit.</p>
          </div>
        </div>
      </fieldset>

      {aiPending.length > 0 || p.ai_assisted ? (
        <label className="mt-8 flex items-start gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand)]" />
          <span>I have checked every detail above, including the AI suggestions, and they accurately describe my item.</span>
        </label>
      ) : null}
      <StepFooter onSave={save} saving={pending} />
    </div>
  );
}

function Suggestion({ value, current, onUse }: { value: string | null | undefined; current: string; onUse: (v: string) => void }) {
  if (!value || value === current) return null;
  return (
    <button type="button" onClick={() => onUse(value)} className="w-fit rounded-full bg-warn-soft px-2.5 py-1 text-xs text-warn">
      AI suggests &ldquo;{value}&rdquo; - use it
    </button>
  );
}

function AttributeInput({ field, value, onChange, ai, error }: { field: CategoryField; value: unknown; onChange: (v: unknown) => void; ai: string | null; error?: string }) {
  const id = `attr-${field.key}`;
  const label = (
    <Label htmlFor={id} className="flex flex-wrap items-center gap-2">
      {field.label}
      {field.unit ? <span className="text-muted-foreground">({field.unit})</span> : null}
      {field.required ? <span className="text-xs text-muted-foreground">Required</span> : null}
      {field.visibility === "private" ? <span className="rounded-full bg-muted px-2 py-0.5 text-[10px]">Private</span> : null}
      {ai ? <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[10px] font-medium text-warn">AI suggested - {ai} confidence</span> : null}
    </Label>
  );
  const str = value === null || value === undefined ? "" : String(value);
  let control: React.ReactNode;
  switch (field.type) {
    case "textarea":
      control = <Textarea id={id} value={str} onChange={(e) => onChange(e.target.value)} maxLength={2000} placeholder={field.question} aria-invalid={Boolean(error)} />;
      break;
    case "number":
      control = <Input id={id} inputMode="decimal" value={str} onChange={(e) => onChange(e.target.value)} placeholder={field.question ? "Measure or leave blank" : ""} aria-invalid={Boolean(error)} />;
      break;
    case "date":
      control = <Input id={id} type="date" value={str} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} />;
      break;
    case "select":
      control = (
        <select id={id} value={str} onChange={(e) => onChange(e.target.value || null)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm" aria-invalid={Boolean(error)}>
          <option value="">Not sure / choose</option>
          {field.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
      break;
    case "boolean":
      control = (
        <div className="flex gap-2" role="radiogroup" aria-labelledby={id}>
          {[
            ["Yes", true],
            ["No", false],
            ["Not sure", null],
          ].map(([l, v]) => (
            <button
              key={String(l)}
              type="button"
              onClick={() => onChange(v)}
              className={cn("rounded-full border px-4 py-2 text-sm transition active:scale-[0.98]", value === v || (v === null && (value === undefined || value === null)) ? "border-foreground bg-foreground text-background" : "border-border bg-card")}
            >
              {String(l)}
            </button>
          ))}
        </div>
      );
      break;
    case "multiselect": {
      const arr = Array.isArray(value) ? (value as string[]) : [];
      control = (
        <div className="flex flex-wrap gap-2">
          {field.options?.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => onChange(arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])}
              className={cn("rounded-full border px-3 py-1.5 text-sm transition active:scale-[0.98]", arr.includes(o) ? "border-brand bg-brand-soft" : "border-border bg-card")}
            >
              {o}
            </button>
          ))}
        </div>
      );
      break;
    }
    default:
      control = <Input id={id} value={str} onChange={(e) => onChange(e.target.value)} maxLength={300} placeholder={field.question} aria-invalid={Boolean(error)} />;
  }
  return (
    <div className={cn("grid gap-2", field.type === "textarea" && "md:col-span-2")}>
      {label}
      {control}
      {field.question && field.type !== "textarea" && field.type !== "text" ? <p className="text-xs text-muted-foreground">{field.question}</p> : null}
      <FieldError msg={error} />
    </div>
  );
}
