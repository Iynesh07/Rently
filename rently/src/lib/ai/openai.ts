import "server-only";
import type { AIProvider, AnalyzeInput, DescriptionInput } from "./provider";

const SYSTEM_RULES = `You help people list items for RENT on Rently, a peer-to-peer rental marketplace in Chennai.
You look at the owner's real photos and return STRICT JSON only.
Hard rules:
- Never invent attributes. If something is not clearly visible, use null and confidence "low".
- Never infer clothing or gear sizes or measurements from images. Always null.
- Never claim protective equipment is safe or certified. Never infer accident history.
- Brand only if a logo or label is clearly readable; model only if printed and readable.
- condition_suggestion is a visual impression only; the owner confirms it.
- List visible defects (scratches, stains, tears) you can actually see.`;

export class OpenAIProvider implements AIProvider {
  readonly name = "openai";
  readonly isMock = false;

  constructor(
    private readonly apiKey: string,
    private readonly opts: { visionModel: string; textModel: string; baseUrl: string },
  ) {}

  private async chat(model: string, messages: unknown[], json: boolean): Promise<string> {
    const res = await fetch(`${this.opts.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.1,
        ...(json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      throw new Error(`AI provider error (${res.status})`);
    }
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return body.choices?.[0]?.message?.content ?? "";
  }

  async analyzeProduct(input: AnalyzeInput): Promise<unknown> {
    const categoryList = input.categories.map((c) => `${c.slug} (${c.name})`).join(", ");
    const fieldSpec = input.category
      ? input.category.fields
          .filter((f) => f.ai === "visual")
          .map((f) => `- ${f.key}: ${f.label}${f.options ? ` one of [${f.options.join(" | ")}]` : ""} (${f.type})`)
          .join("\n")
      : "(category not chosen yet: leave attributes empty)";

    const instruction = `Allowed categories: ${categoryList}.
${input.category ? `The owner chose category "${input.category.slug}".` : "Predict the best category slug or null."}
Visually-extractable attributes for this category (others MUST be omitted):
${fieldSpec}

Return JSON with exactly these keys:
{"category": string|null, "category_confidence": "low"|"medium"|"high",
 "product_name": string|null, "brand": string|null, "brand_confidence": "low"|"medium"|"high",
 "model": string|null, "model_confidence": "low"|"medium"|"high", "colour": string|null,
 "condition_suggestion": "new"|"like_new"|"good"|"fair"|"worn"|null,
 "visible_features": string[], "visible_defects": string[],
 "attributes": {"<key>": {"value": any|null, "confidence": "low"|"medium"|"high", "evidence": string|null}},
 "notes": string[]}`;

    const content = [
      { type: "text", text: instruction },
      ...input.images.slice(0, 6).map((img) => ({ type: "image_url", image_url: { url: img.dataUrl, detail: "low" } })),
    ];
    const text = await this.chat(this.opts.visionModel, [
      { role: "system", content: SYSTEM_RULES },
      { role: "user", content },
    ], true);
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  async generateDescription(input: DescriptionInput): Promise<string> {
    const facts = Object.entries(input.confirmedFacts)
      .map(([k, v]) => `- ${k}: ${v}`)
      .join("\n");
    const text = await this.chat(this.opts.textModel, [
      {
        role: "system",
        content:
          "Write a friendly, factual rental listing description (90-140 words, plain text, no emojis, no superlatives). Use ONLY the facts given. Do not add specs, claims of safety, or condition details that are not listed. Mention disclosed damage honestly.",
      },
      {
        role: "user",
        content: `Category: ${input.categoryName}\nItem: ${input.productName}\nCondition: ${input.condition ?? "not stated"}\nDisclosed damage: ${input.existingDamage ?? "none stated"}\nConfirmed facts:\n${facts}`,
      },
    ], false);
    return text.trim().slice(0, 4000);
  }
}
