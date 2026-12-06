import { z } from "zod";

export const FieldTypeSchema = z.enum(["text", "textarea", "number", "select", "multiselect", "boolean", "date"]);

export const CategoryFieldSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/),
  label: z.string().min(1),
  type: FieldTypeSchema,
  unit: z.string().optional(),
  options: z.array(z.string()).optional(),
  required: z.boolean().default(false),
  /** "visual": AI may suggest from photos (owner still confirms). "never": AI must leave it null. */
  ai: z.enum(["visual", "never"]).default("never"),
  visibility: z.enum(["public", "private"]).default("public"),
  group: z.string().default("Details"),
  question: z.string().optional(),
});

export const CategorySchemaDefinition = z.object({ fields: z.array(CategoryFieldSchema) });

export type CategoryField = z.infer<typeof CategoryFieldSchema>;
export type CategoryDefinition = z.infer<typeof CategorySchemaDefinition>;

export function parseCategorySchema(raw: unknown): CategoryDefinition {
  return CategorySchemaDefinition.parse(raw ?? { fields: [] });
}

export type AttributeValue = string | number | boolean | string[] | null;

function fieldValidator(field: CategoryField): z.ZodType<AttributeValue> {
  switch (field.type) {
    case "number":
      return z.coerce.number().finite().min(0).max(10_000_000) as unknown as z.ZodType<AttributeValue>;
    case "boolean":
      return z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean()) as z.ZodType<AttributeValue>;
    case "select":
      return (field.options?.length ? z.enum(field.options as [string, ...string[]]) : z.string().min(1).max(200)) as z.ZodType<AttributeValue>;
    case "multiselect":
      return z.array(field.options?.length ? z.enum(field.options as [string, ...string[]]) : z.string()).max(20) as z.ZodType<AttributeValue>;
    case "date":
      return z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD") as z.ZodType<AttributeValue>;
    case "textarea":
      return z.string().trim().min(1).max(2000) as z.ZodType<AttributeValue>;
    default:
      return z.string().trim().min(1).max(300) as z.ZodType<AttributeValue>;
  }
}

export interface AttributeValidationResult {
  values: Record<string, AttributeValue>;
  errors: Record<string, string>;
  missingRequired: string[];
}

/** Validates owner-entered attributes against the category schema. Unknown keys are dropped. */
export function validateAttributes(def: CategoryDefinition, input: Record<string, unknown>, opts: { requireAll: boolean }): AttributeValidationResult {
  const values: Record<string, AttributeValue> = {};
  const errors: Record<string, string> = {};
  const missingRequired: string[] = [];

  for (const field of def.fields) {
    const raw = input[field.key];
    const empty = raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && raw.length === 0);
    if (empty) {
      values[field.key] = null;
      if (field.required) missingRequired.push(field.key);
      continue;
    }
    const parsed = fieldValidator(field).safeParse(raw);
    if (parsed.success) values[field.key] = parsed.data;
    else errors[field.key] = parsed.error.issues[0]?.message ?? "Invalid value";
  }
  if (opts.requireAll) {
    for (const key of missingRequired) errors[key] ??= "Required";
  }
  return { values, errors, missingRequired };
}

export function formatAttributeValue(field: CategoryField | undefined, value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ");
  if (field?.unit) return `${value} ${field.unit}`;
  return String(value);
}

export function groupFields(def: CategoryDefinition): [string, CategoryField[]][] {
  const groups = new Map<string, CategoryField[]>();
  for (const f of def.fields) {
    const list = groups.get(f.group) ?? [];
    list.push(f);
    groups.set(f.group, list);
  }
  return [...groups.entries()];
}
