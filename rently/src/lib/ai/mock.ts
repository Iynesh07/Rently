import "server-only";
import type { AIProvider, AnalyzeInput, DescriptionInput } from "./provider";

/**
 * Development fallback used when no AI key is configured. It does NOT look at the images:
 * it returns an empty draft (everything null / low confidence) so the owner fills every field.
 * The UI labels results from this provider as "AI not configured".
 */
export class MockAIProvider implements AIProvider {
  readonly name = "mock";
  readonly isMock = true;

  async analyzeProduct(input: AnalyzeInput): Promise<unknown> {
    return {
      category: input.category?.slug ?? null,
      category_confidence: input.category ? "high" : "low",
      product_name: null,
      brand: null,
      brand_confidence: "low",
      model: null,
      model_confidence: "low",
      colour: null,
      condition_suggestion: null,
      visible_features: [],
      visible_defects: [],
      attributes: {},
      notes: ["AI image analysis is not configured in this environment. Please fill in the details yourself."],
    };
  }

  async generateDescription(input: DescriptionInput): Promise<string> {
    const facts = Object.entries(input.confirmedFacts)
      .map(([k, v]) => `${k}: ${v}`)
      .join(". ");
    const parts = [
      `${input.productName} available to rent in the ${input.categoryName.toLowerCase()} category.`,
      input.condition ? `Condition: ${input.condition.replace("_", " ")}.` : "",
      facts ? `${facts}.` : "",
      input.existingDamage ? `Disclosed wear or damage: ${input.existingDamage}.` : "",
      "Pickup details are shared after the booking is confirmed.",
    ];
    return parts.filter(Boolean).join(" ");
  }
}
