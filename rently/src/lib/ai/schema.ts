import { z } from "zod";
import type { AttributeValue, CategoryDefinition, CategoryField } from "@/lib/domain/categories";

export const Confidence = z.enum(["low", "medium", "high"]);
export type Confidence = z.infer<typeof Confidence>;

const AttrValue = z.union([z.string().max(2000), z.number(), z.boolean(), z.array(z.string().max(200)).max(20), z.null()]);

export const AttributeSuggestionSchema = z.object({
  value: AttrValue,
  confidence: Confidence,
  evidence: z.string().max(300).nullable().optional(),
});

export const CONDITIONS = ["new", "like_new", "good", "fair", "worn"] as const;

/** Raw model output. Validated with Zod before anything is stored or shown. */
export const RawListingDraftSchema = z.object({
  category: z.string().nullable(),
  category_confidence: Confidence.default("low"),
  product_name: z.string().max(140).nullable(),
  brand: z.string().max(80).nullable(),
  brand_confidence: Confidence.default("low"),
  model: z.string().max(80).nullable(),
  model_confidence: Confidence.default("low"),
  colour: z.string().max(60).nullable(),
  condition_suggestion: z.enum(CONDITIONS).nullable(),
  visible_features: z.array(z.string().max(200)).max(20).default([]),
  visible_defects: z.array(z.string().max(200)).max(20).default([]),
  attributes: z.record(z.string(), AttributeSuggestionSchema).default({}),
  notes: z.array(z.string().max(300)).max(10).default([]),
});
export type RawListingDraft = z.infer<typeof RawListingDraftSchema>;

export interface FieldQuestion {
  key: string;
  label: string;
  question: string;
  required: boolean;
}

export interface ListingDraft {
  category: string | null;
  category_confidence: Confidence;
  product_name: string | null;
  brand: string | null;
  brand_confidence: Confidence;
  model: string | null;
  model_confidence: Confidence;
  colour: string | null;
  condition_suggestion: (typeof CONDITIONS)[number] | null;
  visible_features: string[];
  visible_defects: string[];
  attributes: Record<string, { value: AttributeValue; confidence: Confidence; evidence: string | null }>;
  missing_fields: string[];
  questions: FieldQuestion[];
  notes: string[];
  owner_confirmation_required: true;
  provider: string;
  is_mock: boolean;
}

export function emptyRawDraft(category: string | null = null): RawListingDraft {
  return RawListingDraftSchema.parse({
    category,
    product_name: null,
    brand: null,
    model: null,
    colour: null,
    condition_suggestion: null,
  });
}

function coerceForField(field: CategoryField, value: unknown): AttributeValue {
  if (value === null || value === undefined || value === "") return null;
  switch (field.type) {
    case "number": {
      const n = typeof value === "number" ? value : Number(value);
      return Number.isFinite(n) && n >= 0 ? n : null;
    }
    case "boolean":
      return typeof value === "boolean" ? value : null;
    case "select":
      return typeof value === "string" && (!field.options || field.options.includes(value)) ? value : null;
    case "multiselect":
      return Array.isArray(value) ? value.filter((v) => typeof v === "string" && (!field.options || field.options.includes(v))) : null;
    default:
      return typeof value === "string" ? value.slice(0, 2000) : null;
  }
}

/**
 * Enforces Rently's AI rules on any provider output:
 *  - fields marked ai:"never" (sizes, measurements, accident history, safety...) are always null + low confidence
 *  - unknown categories / attributes are dropped
 *  - anything uncertain is null with low confidence and turned into an owner question
 *  - owner confirmation is always required
 */
export function sanitizeDraft(
  raw: unknown,
  opts: { allowedCategories: string[]; schema: CategoryDefinition | null; provider: string; isMock: boolean },
): ListingDraft {
  const parsed = RawListingDraftSchema.safeParse(raw);
  const d = parsed.success ? parsed.data : emptyRawDraft();
  const notes = [...d.notes];
  if (!parsed.success) notes.push("The AI response could not be validated, so nothing was pre-filled.");

  const category = d.category && opts.allowedCategories.includes(d.category) ? d.category : null;
  const attributes: ListingDraft["attributes"] = {};
  const fields = opts.schema?.fields ?? [];

  for (const field of fields) {
    const suggestion = d.attributes[field.key];
    let value: AttributeValue = null;
    let confidence: Confidence = "low";
    let evidence: string | null = null;
    if (suggestion && field.ai === "visual") {
      value = coerceForField(field, suggestion.value);
      confidence = value === null ? "low" : suggestion.confidence;
      evidence = suggestion.evidence ?? null;
    }
    attributes[field.key] = { value, confidence, evidence };
  }

  // Brand/model only count when the model was reasonably sure (e.g. a readable logo).
  const brand = d.brand && d.brand_confidence !== "low" ? d.brand : null;
  const model = d.model && d.model_confidence === "high" ? d.model : null;
  if (attributes.brand && attributes.brand.value === null && brand) {
    attributes.brand = { value: brand, confidence: d.brand_confidence, evidence: "Visible logo or label" };
  }
  if (attributes.colour && attributes.colour.value === null && d.colour) {
    attributes.colour = { value: d.colour, confidence: "medium", evidence: "Visible in photos" };
  }

  const missing_fields: string[] = [];
  if (!brand) missing_fields.push("brand");
  for (const field of fields) {
    const entry = attributes[field.key];
    if ((entry.value === null || entry.confidence === "low") && !missing_fields.includes(field.key)) {
      missing_fields.push(field.key);
    }
  }

  const questions: FieldQuestion[] = fields
    .filter((f) => missing_fields.includes(f.key))
    .sort((a, b) => Number(b.required) - Number(a.required))
    .map((f) => ({
      key: f.key,
      label: f.label,
      required: f.required,
      question: f.question ?? `Please confirm the ${f.label.toLowerCase()}${f.unit ? ` (${f.unit})` : ""}.`,
    }));

  return {
    category,
    category_confidence: category ? d.category_confidence : "low",
    product_name: d.product_name,
    brand,
    brand_confidence: brand ? d.brand_confidence : "low",
    model,
    model_confidence: model ? d.model_confidence : "low",
    colour: d.colour,
    condition_suggestion: d.condition_suggestion,
    visible_features: d.visible_features,
    visible_defects: d.visible_defects,
    attributes,
    missing_fields,
    questions,
    notes,
    owner_confirmation_required: true,
    provider: opts.provider,
    is_mock: opts.isMock,
  };
}
