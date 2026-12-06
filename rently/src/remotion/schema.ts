import { z } from "zod";

export const TEMPLATE_IDS = ["product_showcase", "condition_showcase", "clothing_showcase", "electronics_showcase"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

const Spec = z.object({ label: z.string().max(60), value: z.string().max(120) });

export const ShowcasePropsSchema = z.object({
  productName: z.string().max(140),
  brand: z.string().max(80).nullable(),
  model: z.string().max(80).nullable(),
  categoryName: z.string().max(80),
  conditionLabel: z.string().max(40).nullable(),
  priceLabel: z.string().max(60),
  depositLabel: z.string().max(60).nullable(),
  localityLabel: z.string().max(80).nullable(),
  /** Real owner photos only (public URLs). Videos never replace them on the product page. */
  images: z.array(z.string().url()).max(8),
  specs: z.array(Spec).max(8),
  accessories: z.array(z.string().max(80)).max(8),
  defects: z.array(z.string().max(160)).max(6),
  measurements: z.array(Spec).max(6),
  fitInfo: z.string().max(120).nullable(),
  availabilityLabel: z.string().max(80).nullable(),
});
export type ShowcaseProps = z.infer<typeof ShowcasePropsSchema>;

export const FPS = 30;
export const WIDTH = 1280;
export const HEIGHT = 720;

export const TEMPLATE_META: Record<TemplateId, { label: string; description: string; durationInFrames: number }> = {
  product_showcase: { label: "Product showcase", description: "Intro, photos, key specs and rental price. 13 s.", durationInFrames: 13 * FPS },
  condition_showcase: { label: "Condition walk-through", description: "Every angle, disclosed defects and included accessories. 14 s.", durationInFrames: 14 * FPS },
  clothing_showcase: { label: "Clothing showcase", description: "Front, back, fabric, labelled size and measurements. 14 s.", durationInFrames: 14 * FPS },
  electronics_showcase: { label: "Electronics showcase", description: "Overview, specs, ports and accessories, working condition. 13 s.", durationInFrames: 13 * FPS },
};

export const SAMPLE_PROPS: ShowcaseProps = {
  productName: "Mirrorless camera kit",
  brand: "Sample brand",
  model: null,
  categoryName: "Cameras",
  conditionLabel: "Good",
  priceLabel: "Rs 650 / day",
  depositLabel: "Rs 8,000 refundable",
  localityLabel: "Tambaram",
  images: [
    "https://picsum.photos/seed/rently-cam-a/1200/900",
    "https://picsum.photos/seed/rently-cam-b/1200/900",
    "https://picsum.photos/seed/rently-cam-c/1200/900",
  ],
  specs: [
    { label: "Lens", value: "Kit zoom lens" },
    { label: "Battery", value: "Good" },
    { label: "Working", value: "Fully working" },
  ],
  accessories: ["Charger", "Strap", "64 GB card"],
  defects: ["Light scuff on the bottom plate"],
  measurements: [],
  fitInfo: null,
  availabilityLabel: "Available this weekend",
};
