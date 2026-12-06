"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import type { ReadinessIssue } from "@/lib/domain/listing";
import { WIZARD_STEPS } from "@/lib/domain/listing";
import type { CategoryDefinition } from "@/lib/domain/categories";
import type { MediaRow, ProductRow } from "@/lib/types";
import type { RentalUnit } from "@/lib/domain/pricing";
import type { ShowcaseProps } from "@/remotion/schema";
import { cn } from "@/lib/utils";
import { PhotosStep, CategoryStep, AiStep, DetailsStep } from "./steps-a";
import { VisualsStep, ConditionStep, PricingStep, AvailabilityStep, DepositStep } from "./steps-b";
import { PickupStep, ReviewStep, PublishStep } from "./steps-c";

export interface WizardListing {
  product: ProductRow;
  categorySlug: string | null;
  categoryName: string | null;
  pricingUnits: RentalUnit[];
  cleaningSupported: boolean;
  schema: CategoryDefinition | null;
  media: MediaRow[];
  attributes: { attribute_key: string; attribute_value: unknown; source: string; verification_status: string; confidence: string | null; is_private: boolean }[];
}

export interface WizardProps {
  step: number;
  listing: WizardListing;
  categories: { id: string; name: string; slug: string; icon: string | null; description: string | null; isActive: boolean; regulatoryNotes: string | null }[];
  localities: { id: string; name: string; pincodes: string[]; enabled: boolean }[];
  addresses: { id: string; label: string; address_line: string; pincode: string; locality_id: string; is_default: boolean }[];
  blocks: { id: string; start_at: string; end_at: string; availability_status: string; note: string | null }[];
  renderJobs: { id: string; template_id: string; status: string; progress: number; error: string | null; created_at: string }[];
  showcase: ShowcaseProps | null;
  issues: ReadinessIssue[];
  fees: { commissionPercent: number; serviceFeePercent: number; requireReview: boolean };
}

export interface StepProps extends WizardProps {
  next: () => void;
  goto: (n: number) => void;
}

export function ListingWizard(props: WizardProps) {
  const router = useRouter();
  const id = props.listing.product.id;
  const goto = (n: number) => {
    router.push(`/listings/${id}/edit?step=${n}`);
    router.refresh();
  };
  const next = () => goto(Math.min(WIZARD_STEPS.length, props.step + 1));
  const stepProps: StepProps = { ...props, next, goto };
  const current = WIZARD_STEPS[props.step - 1];
  const reached = props.listing.product.wizard_step;

  return (
    <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">Listing wizard</p>
        <p className="mt-2 line-clamp-2 font-display text-xl font-semibold">{props.listing.product.name || "Untitled draft"}</p>
        <p className="mt-1 text-xs text-muted-foreground">Status: {props.listing.product.status.replace("_", " ")} - saved automatically per step</p>
        {props.listing.product.moderation_note ? (
          <p className="mt-3 rounded-xl bg-warn-soft px-3 py-2 text-xs text-warn">Moderator note: {props.listing.product.moderation_note}</p>
        ) : null}
        <ol className="scrollbar-none -mx-4 mt-6 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
          {WIZARD_STEPS.map((s) => {
            const done = s.n < reached || (s.n < props.step && s.n <= reached);
            const active = s.n === props.step;
            return (
              <li key={s.n} className="shrink-0">
                <Link
                  href={`/listings/${id}/edit?step=${s.n}`}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                    active ? "bg-foreground text-background" : "hover:bg-accent",
                    s.n > reached + 1 && !active && "pointer-events-none opacity-45",
                  )}
                  aria-current={active ? "step" : undefined}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular",
                      active ? "bg-background text-foreground" : done ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {done && !active ? <Check className="size-3.5" strokeWidth={2.5} /> : s.n}
                  </span>
                  <span className="whitespace-nowrap">{s.label}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </aside>
      <section className="min-w-0">
        <p className="text-sm text-muted-foreground tabular">
          Step {props.step} of {WIZARD_STEPS.length}
        </p>
        <h1 className="mt-1 text-3xl font-semibold md:text-4xl">{STEP_TITLES[current.key]}</h1>
        <div className="mt-8">
          {current.key === "photos" && <PhotosStep {...stepProps} />}
          {current.key === "category" && <CategoryStep {...stepProps} />}
          {current.key === "ai" && <AiStep {...stepProps} />}
          {current.key === "details" && <DetailsStep {...stepProps} />}
          {current.key === "media" && <VisualsStep {...stepProps} />}
          {current.key === "condition" && <ConditionStep {...stepProps} />}
          {current.key === "pricing" && <PricingStep {...stepProps} />}
          {current.key === "availability" && <AvailabilityStep {...stepProps} />}
          {current.key === "deposit" && <DepositStep {...stepProps} />}
          {current.key === "pickup" && <PickupStep {...stepProps} />}
          {current.key === "review" && <ReviewStep {...stepProps} />}
          {current.key === "publish" && <PublishStep {...stepProps} />}
        </div>
      </section>
    </div>
  );
}

const STEP_TITLES: Record<(typeof WIZARD_STEPS)[number]["key"], string> = {
  photos: "Upload real photos",
  category: "What kind of item is it?",
  ai: "Let AI draft the details",
  details: "Confirm the details",
  media: "Add visual media",
  condition: "Describe the condition",
  pricing: "Set your rental price",
  availability: "When is it available?",
  deposit: "Deposit and cleaning",
  pickup: "Pickup and delivery",
  review: "Review your listing",
  publish: "Publish",
};

export function StepFooter({ onSave, saving, label = "Save and continue", secondary }: { onSave: () => void; saving: boolean; label?: string; secondary?: React.ReactNode }) {
  return (
    <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-border pt-6">
      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition active:scale-[0.98] disabled:opacity-50"
      >
        {saving ? "Saving..." : label}
      </button>
      {secondary}
    </div>
  );
}

export function FieldError({ msg }: { msg?: string }) {
  return msg ? <p className="text-xs text-destructive">{msg}</p> : null;
}
