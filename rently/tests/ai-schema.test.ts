import { describe, expect, it } from "vitest";
import { sanitizeDraft } from "@/lib/ai/schema";
import { CategorySchemaDefinition } from "@/lib/domain/categories";

const gearSchema = CategorySchemaDefinition.parse({
  fields: [
    { key: "product_type", label: "Gear type", type: "select", options: ["Riding jacket", "Helmet"], required: true, ai: "visual" },
    { key: "brand", label: "Brand", type: "text", required: true, ai: "visual" },
    { key: "colour", label: "Colour", type: "text", ai: "visual" },
    { key: "label_size", label: "Labelled size", type: "text", required: true, ai: "never", question: "What size is printed on the label?" },
    { key: "chest_measurement_cm", label: "Chest", type: "number", unit: "cm", ai: "never" },
    { key: "armour_condition", label: "Armour condition", type: "select", options: ["Good", "Worn"], required: true, ai: "never" },
    { key: "accident_history", label: "Accident history", type: "textarea", required: true, ai: "never" },
  ],
});
const opts = { allowedCategories: ["motorcycle_riding_gear", "clothing"], schema: gearSchema, provider: "test", isMock: false };

describe("AI listing draft sanitisation", () => {
  it("never keeps sizes, measurements or safety claims even if the model returns them", () => {
    const d = sanitizeDraft(
      {
        category: "motorcycle_riding_gear",
        category_confidence: "high",
        product_name: "Motorcycle Riding Jacket",
        brand: null,
        model: null,
        colour: "Black",
        condition_suggestion: "good",
        attributes: {
          product_type: { value: "Riding jacket", confidence: "high" },
          label_size: { value: "L", confidence: "high" },
          chest_measurement_cm: { value: 112, confidence: "medium" },
          armour_condition: { value: "Good", confidence: "high" },
          accident_history: { value: "None", confidence: "high" },
        },
      },
      opts,
    );
    expect(d.attributes.product_type.value).toBe("Riding jacket");
    expect(d.attributes.label_size).toEqual({ value: null, confidence: "low", evidence: null });
    expect(d.attributes.chest_measurement_cm.value).toBeNull();
    expect(d.attributes.armour_condition.value).toBeNull();
    expect(d.attributes.accident_history.value).toBeNull();
    expect(d.missing_fields).toEqual(expect.arrayContaining(["brand", "label_size", "chest_measurement_cm", "armour_condition", "accident_history"]));
    expect(d.owner_confirmation_required).toBe(true);
  });

  it("turns missing fields into targeted owner questions, required first", () => {
    const d = sanitizeDraft({ category: "motorcycle_riding_gear", product_name: null, brand: null, model: null, colour: null, condition_suggestion: null }, opts);
    expect(d.questions[0].required).toBe(true);
    expect(d.questions.find((q) => q.key === "label_size")?.question).toBe("What size is printed on the label?");
  });

  it("drops low-confidence brands and unknown categories", () => {
    const d = sanitizeDraft({ category: "spaceships", product_name: "X", brand: "Acme", brand_confidence: "low", model: "Z1", model_confidence: "medium", colour: null, condition_suggestion: null }, opts);
    expect(d.category).toBeNull();
    expect(d.brand).toBeNull();
    expect(d.model).toBeNull();
  });

  it("rejects values outside a select's options", () => {
    const d = sanitizeDraft({ category: "motorcycle_riding_gear", product_name: null, brand: null, model: null, colour: null, condition_suggestion: null, attributes: { product_type: { value: "Spacesuit", confidence: "high" } } }, opts);
    expect(d.attributes.product_type.value).toBeNull();
  });

  it("survives malformed model output without inventing anything", () => {
    const d = sanitizeDraft("not json at all", opts);
    expect(d.category).toBeNull();
    expect(Object.values(d.attributes).every((a) => a.value === null)).toBe(true);
    expect(d.notes.some((n) => n.includes("could not be validated"))).toBe(true);
  });
});
