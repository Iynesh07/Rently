"use client";

import { Player } from "@remotion/player";
import { RentalLoop, RENTAL_LOOP_DURATION } from "@/remotion/RentalLoop";
import { FPS } from "@/remotion/schema";

/** Remotion-rendered explainer used live in the landing hero (rendered in the browser, no video file). */
export function RentalLoopPlayer() {
  return (
    <Player
      component={RentalLoop}
      durationInFrames={RENTAL_LOOP_DURATION}
      fps={FPS}
      compositionWidth={960}
      compositionHeight={720}
      autoPlay
      loop
      controls={false}
      clickToPlay={false}
      acknowledgeRemotionLicense
      initiallyMuted
      style={{ width: "100%", aspectRatio: "4 / 3", borderRadius: "2rem", overflow: "hidden" }}
    />
  );
}
