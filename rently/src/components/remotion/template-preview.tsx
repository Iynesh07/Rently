"use client";

import { Player } from "@remotion/player";
import { TEMPLATE_COMPONENTS } from "@/remotion/registry";
import { FPS, HEIGHT, TEMPLATE_META, WIDTH, type ShowcaseProps, type TemplateId } from "@/remotion/schema";

/** Live, in-browser preview of a product video template with the listing's real data. */
export function TemplatePreview({ templateId, props, autoPlay = false }: { templateId: TemplateId; props: ShowcaseProps; autoPlay?: boolean }) {
  return (
    <Player
      component={TEMPLATE_COMPONENTS[templateId]}
      inputProps={props}
      durationInFrames={TEMPLATE_META[templateId].durationInFrames}
      fps={FPS}
      compositionWidth={WIDTH}
      compositionHeight={HEIGHT}
      controls
      autoPlay={autoPlay}
      loop
      acknowledgeRemotionLicense
      style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: "1.25rem", overflow: "hidden" }}
    />
  );
}
