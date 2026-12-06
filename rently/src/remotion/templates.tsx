import type React from "react";
import { Series, useVideoConfig } from "remotion";
import { PresentationBadge, PriceCard, pickImage } from "./components";
import { AngleScene, ChipsScene, SpecsScene, TitleScene } from "./scenes";
import type { ShowcaseProps } from "./schema";

const subtitleOf = (p: ShowcaseProps) => [p.brand, p.model].filter(Boolean).join(" ") || p.conditionLabel;

/** Template A: introduction, photos, key specs, price and call to action. */
export const ProductShowcase: React.FC<ShowcaseProps> = (p) => {
  const { fps } = useVideoConfig();
  return (
    <>
      <Series>
        <Series.Sequence durationInFrames={3 * fps}>
          <TitleScene eyebrow={p.categoryName} title={p.productName} subtitle={subtitleOf(p)} image={pickImage(p.images, 0)} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <AngleScene label="Real photos" caption="Taken by the owner" image={pickImage(p.images, 1)} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <AngleScene label={p.conditionLabel ? `Condition: ${p.conditionLabel}` : "Condition"} image={pickImage(p.images, 2)} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={3 * fps}>
          <SpecsScene eyebrow="Key details" rows={p.specs} image={pickImage(p.images, 0)} empty="Details on the listing page" />
        </Series.Sequence>
        <Series.Sequence durationInFrames={3 * fps}>
          <PriceCard price={p.priceLabel} deposit={p.depositLabel} locality={p.localityLabel} />
        </Series.Sequence>
      </Series>
      <PresentationBadge />
    </>
  );
};

/** Template B: every angle, disclosed defects, condition and accessories. */
export const ConditionShowcase: React.FC<ShowcaseProps> = (p) => {
  const { fps } = useVideoConfig();
  return (
    <>
      <Series>
        <Series.Sequence durationInFrames={2 * fps}>
          <TitleScene eyebrow="Condition walk-through" title={p.productName} subtitle={p.conditionLabel ? `Owner-rated: ${p.conditionLabel}` : null} image={pickImage(p.images, 0)} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <AngleScene label="Front" image={pickImage(p.images, 0)} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <AngleScene label="Back" image={p.images[1] ?? null} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <AngleScene label="Side" image={p.images[2] ?? null} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={3 * fps}>
          <ChipsScene eyebrow="Disclosed by the owner" title="Existing marks and defects" items={p.defects} tone="warn" empty="No defects disclosed" />
        </Series.Sequence>
        <Series.Sequence durationInFrames={3 * fps}>
          <ChipsScene eyebrow="In the box" title="Included accessories" items={p.accessories} tone="accent" empty="Item only" />
        </Series.Sequence>
      </Series>
      <PresentationBadge />
    </>
  );
};

/** Template C: clothing front/back, fabric close-up, labelled size, measurements, fit. */
export const ClothingShowcase: React.FC<ShowcaseProps> = (p) => {
  const { fps } = useVideoConfig();
  const sizeRows = [...p.specs.filter((s) => /size|brand/i.test(s.label)), ...p.measurements];
  return (
    <>
      <Series>
        <Series.Sequence durationInFrames={2 * fps}>
          <TitleScene eyebrow={p.categoryName} title={p.productName} subtitle={p.brand} image={pickImage(p.images, 0)} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <AngleScene label="Front" image={pickImage(p.images, 0)} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <AngleScene label="Back" image={p.images[1] ?? null} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <AngleScene label="Fabric detail" image={p.images[2] ?? pickImage(p.images, 0)} zoom />
        </Series.Sequence>
        <Series.Sequence durationInFrames={3 * fps}>
          <SpecsScene eyebrow="Size and measurements" rows={sizeRows} image={pickImage(p.images, 1)} empty="Measurements on the listing page" />
        </Series.Sequence>
        <Series.Sequence durationInFrames={3 * fps}>
          <PriceCard price={p.priceLabel} deposit={p.fitInfo ? `${p.depositLabel ?? "-"} - ${p.fitInfo}` : p.depositLabel} locality={p.availabilityLabel ?? p.localityLabel} />
        </Series.Sequence>
      </Series>
      <PresentationBadge />
    </>
  );
};

/** Template D: overview, specs, ports/accessories, working condition, price. */
export const ElectronicsShowcase: React.FC<ShowcaseProps> = (p) => {
  const { fps } = useVideoConfig();
  const working = p.specs.filter((s) => /working|battery|screen|condition/i.test(s.label));
  const tech = p.specs.filter((s) => !working.includes(s));
  return (
    <>
      <Series>
        <Series.Sequence durationInFrames={Math.round(2.5 * fps)}>
          <TitleScene eyebrow={p.categoryName} title={p.productName} subtitle={subtitleOf(p)} image={pickImage(p.images, 0)} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={Math.round(3.5 * fps)}>
          <SpecsScene eyebrow="Technical specifications" rows={tech} image={pickImage(p.images, 1)} empty="Specs on the listing page" />
        </Series.Sequence>
        <Series.Sequence durationInFrames={Math.round(2.5 * fps)}>
          <ChipsScene eyebrow="Ports and accessories" title="What you get" items={p.accessories} tone="accent" empty="Device only" />
        </Series.Sequence>
        <Series.Sequence durationInFrames={2 * fps}>
          <SpecsScene eyebrow="Working condition" rows={working} image={pickImage(p.images, 2)} empty="Owner-confirmed on the listing" />
        </Series.Sequence>
        <Series.Sequence durationInFrames={Math.round(2.5 * fps)}>
          <PriceCard price={p.priceLabel} deposit={p.depositLabel} locality={p.localityLabel} />
        </Series.Sequence>
      </Series>
      <PresentationBadge />
    </>
  );
};
