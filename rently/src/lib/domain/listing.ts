import type { CategoryDefinition } from "./categories";

export interface ListingReadinessInput {
  name: string;
  description: string;
  categoryActive: boolean;
  condition: string | null;
  photoCount: number;
  hasPrice: boolean;
  hasLocation: boolean;
  localityEnabled: boolean;
  aiAssisted: boolean;
  aiConfirmed: boolean;
  schema: CategoryDefinition | null;
  /** attribute_key -> verification_status */
  attributes: Record<string, { status: string; hasValue: boolean }>;
}

export interface ReadinessIssue {
  step: number;
  message: string;
}

/** Everything that must be true before a listing can be submitted. Steps refer to the wizard. */
export function listingReadiness(i: ListingReadinessInput): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [];
  if (i.photoCount < 1) issues.push({ step: 1, message: "Add at least one real photo of the item." });
  if (!i.schema) issues.push({ step: 2, message: "Choose a category." });
  else if (!i.categoryActive) issues.push({ step: 2, message: "This category is not open for rentals yet." });
  if (i.name.trim().length < 3) issues.push({ step: 4, message: "Give the item a name." });
  if (i.schema) {
    for (const f of i.schema.fields.filter((f) => f.required)) {
      const a = i.attributes[f.key];
      if (!a || !a.hasValue) issues.push({ step: 4, message: `${f.label} is required.` });
    }
  }
  const pendingAi = Object.entries(i.attributes).filter(([, a]) => a.status === "ai_suggested");
  if (pendingAi.length > 0 || (i.aiAssisted && !i.aiConfirmed)) {
    issues.push({ step: 4, message: "Review and confirm every AI-suggested detail." });
  }
  if (!i.condition) issues.push({ step: 6, message: "Describe the item's condition." });
  if (!i.hasPrice) issues.push({ step: 7, message: "Set a rental price." });
  if (!i.hasLocation) issues.push({ step: 10, message: "Choose a pickup location." });
  else if (!i.localityEnabled) issues.push({ step: 10, message: "Rently is not live in this neighbourhood yet." });
  if (i.description.trim().length < 30) issues.push({ step: 11, message: "Write a description (at least 30 characters)." });
  return issues;
}

export const WIZARD_STEPS = [
  { n: 1, key: "photos", label: "Photos" },
  { n: 2, key: "category", label: "Category" },
  { n: 3, key: "ai", label: "AI assist" },
  { n: 4, key: "details", label: "Details" },
  { n: 5, key: "media", label: "Visuals" },
  { n: 6, key: "condition", label: "Condition" },
  { n: 7, key: "pricing", label: "Pricing" },
  { n: 8, key: "availability", label: "Availability" },
  { n: 9, key: "deposit", label: "Deposit" },
  { n: 10, key: "pickup", label: "Pickup" },
  { n: 11, key: "review", label: "Review" },
  { n: 12, key: "publish", label: "Publish" },
] as const;
