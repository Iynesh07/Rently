import type React from "react";
import { ClothingShowcase, ConditionShowcase, ElectronicsShowcase, ProductShowcase } from "./templates";
import type { ShowcaseProps, TemplateId } from "./schema";

export const TEMPLATE_COMPONENTS: Record<TemplateId, React.FC<ShowcaseProps>> = {
  product_showcase: ProductShowcase,
  condition_showcase: ConditionShowcase,
  clothing_showcase: ClothingShowcase,
  electronics_showcase: ElectronicsShowcase,
};

/** Composition ids used by Studio and the render worker. */
export const COMPOSITION_ID: Record<TemplateId, string> = {
  product_showcase: "ProductShowcase",
  condition_showcase: "ConditionShowcase",
  clothing_showcase: "ClothingShowcase",
  electronics_showcase: "ElectronicsShowcase",
};

export function suggestTemplate(categorySlug: string | null): TemplateId {
  if (categorySlug === "clothing" || categorySlug === "motorcycle_riding_gear") return "clothing_showcase";
  if (categorySlug === "cameras" || categorySlug === "laptops") return "electronics_showcase";
  return "product_showcase";
}
