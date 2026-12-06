import "server-only";
import type { CategoryField } from "@/lib/domain/categories";
import { OpenAIProvider } from "./openai";
import { MockAIProvider } from "./mock";

export interface ImageInput {
  /** data: URL (base64). Remote URLs are avoided so private/local storage works too. */
  dataUrl: string;
}

export interface CategoryOption {
  slug: string;
  name: string;
}

export interface AnalyzeInput {
  images: ImageInput[];
  categories: CategoryOption[];
  /** When set, the provider extracts attributes for this category's schema. */
  category?: { slug: string; name: string; fields: CategoryField[] } | null;
}

export interface DescriptionInput {
  categoryName: string;
  productName: string;
  /** Only owner-confirmed facts. The model must not add anything else. */
  confirmedFacts: Record<string, string>;
  condition: string | null;
  existingDamage: string | null;
}

export interface AIProvider {
  readonly name: string;
  readonly isMock: boolean;
  /** Returns raw JSON; callers must run it through sanitizeDraft(). */
  analyzeProduct(input: AnalyzeInput): Promise<unknown>;
  generateDescription(input: DescriptionInput): Promise<string>;
}

let cached: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (cached) return cached;
  const provider = process.env.AI_PROVIDER ?? (process.env.OPENAI_API_KEY ? "openai" : "mock");
  if (provider === "openai" && process.env.OPENAI_API_KEY) {
    cached = new OpenAIProvider(process.env.OPENAI_API_KEY, {
      visionModel: process.env.OPENAI_VISION_MODEL ?? "gpt-4.1-mini",
      textModel: process.env.OPENAI_TEXT_MODEL ?? "gpt-4.1-mini",
      baseUrl: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
    });
  } else {
    cached = new MockAIProvider();
  }
  return cached;
}
