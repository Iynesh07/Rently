import type React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { fontStack, palette } from "./components";

const STEPS = [
  { title: "Listed", body: "Owner adds photos. AI drafts the details, owner confirms each one." },
  { title: "Requested", body: "A neighbour picks dates. Deposit shown separately from the rent." },
  { title: "Accepted", body: "Owner checks the renter's verified history and accepts." },
  { title: "Handed over", body: "Both sides photograph the item and tick the checklist." },
  { title: "Returned", body: "Same photos again. Condition compared side by side." },
  { title: "Reviewed", body: "Deposit released. Owner, renter and item each get rated." },
];

export const STEP_FRAMES = 45;
export const RENTAL_LOOP_DURATION = STEPS.length * STEP_FRAMES;

const StepNode: React.FC<{ index: number; active: number }> = ({ index, active }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reached = index <= active;
  const p = spring({ frame: frame - index * STEP_FRAMES, fps, config: { damping: 200 } });
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <div
        style={{
          width: 30,
          height: 30,
          borderRadius: 999,
          border: `3px solid ${reached ? palette.accent : palette.line}`,
          backgroundColor: reached ? palette.accent : "#FFFFFF",
          scale: reached ? interpolate(p, [0, 1], [0.6, 1]) : 1,
        }}
      />
      <div style={{ fontSize: 30, fontWeight: index === active ? 700 : 500, color: reached ? palette.ink : palette.muted }}>{STEPS[index].title}</div>
    </div>
  );
};

/** Landing-page explainer: the trust loop of a single rental. Pure shapes and text, no stock imagery. */
export const RentalLoop: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const active = Math.min(STEPS.length - 1, Math.floor(frame / STEP_FRAMES));
  const local = frame - active * STEP_FRAMES;
  const enter = spring({ frame: local, fps, config: { damping: 200, stiffness: 140 } });

  return (
    <AbsoluteFill style={{ backgroundColor: palette.paper, fontFamily: fontStack, color: palette.ink, padding: 56 }}>
      <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 44, height: "100%" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", padding: "10px 0" }}>
          <div style={{ position: "absolute", left: 14, top: 24, bottom: 24, width: 3, backgroundColor: palette.line }} />
          <div
            style={{
              position: "absolute",
              left: 14,
              top: 24,
              width: 3,
              height: `${interpolate(frame, [0, RENTAL_LOOP_DURATION - STEP_FRAMES], [0, 100], { extrapolateRight: "clamp" })}%`,
              backgroundColor: palette.accent,
            }}
          />
          {STEPS.map((_, i) => (
            <StepNode key={i} index={i} active={active} />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: 36,
              border: `2px solid ${palette.line}`,
              padding: 44,
              boxShadow: "0 30px 60px -30px rgba(60,48,30,0.25)",
              opacity: enter,
              translate: `0px ${interpolate(enter, [0, 1], [24, 0])}px`,
            }}
          >
            <div style={{ fontSize: 22, letterSpacing: 4, textTransform: "uppercase", color: palette.accent, fontWeight: 600 }}>
              Step {active + 1} of {STEPS.length}
            </div>
            <div style={{ fontSize: 60, fontWeight: 700, letterSpacing: -2, marginTop: 14 }}>{STEPS[active].title}</div>
            <div style={{ fontSize: 30, lineHeight: 1.35, color: palette.muted, marginTop: 16 }}>{STEPS[active].body}</div>
            <div style={{ height: 10, backgroundColor: palette.line, borderRadius: 999, marginTop: 36, overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  borderRadius: 999,
                  backgroundColor: palette.accent,
                  width: `${interpolate(local, [0, STEP_FRAMES], [0, 100], { extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) })}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
