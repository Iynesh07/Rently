import type React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Backdrop, Chip, Eyebrow, KenBurnsPhoto, PhotoPlaceholder, Rise, SpecRow, Wordmark, palette } from "./components";

export const TitleScene: React.FC<{ eyebrow: string; title: string; subtitle: string | null; image: string | null }> = ({ eyebrow, title, subtitle, image }) => (
  <Backdrop>
    <AbsoluteFill style={{ display: "grid", gridTemplateColumns: "1.05fr 1fr", gap: 56, padding: "84px 72px 96px 96px", alignItems: "center" }}>
      <div>
        <Rise>
          <Eyebrow>{eyebrow}</Eyebrow>
        </Rise>
        <Rise delay={5}>
          <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.02, marginTop: 20 }}>{title}</div>
        </Rise>
        {subtitle ? (
          <Rise delay={11}>
            <div style={{ fontSize: 32, color: palette.muted, marginTop: 22 }}>{subtitle}</div>
          </Rise>
        ) : null}
      </div>
      {image ? <KenBurnsPhoto src={image} style={{ height: 520 }} /> : <PhotoPlaceholder label="Owner photo" style={{ height: 520 }} />}
    </AbsoluteFill>
    <Wordmark />
  </Backdrop>
);

export const AngleScene: React.FC<{ label: string; caption?: string | null; image: string | null; zoom?: boolean }> = ({ label, caption, image, zoom }) => {
  const frame = useCurrentFrame();
  return (
    <Backdrop>
      <AbsoluteFill style={{ padding: 56 }}>
        {image ? (
          <div style={{ position: "relative", height: "100%", borderRadius: 32, overflow: "hidden" }}>
            <KenBurnsPhoto src={image} style={{ height: "100%", borderRadius: 32, scale: zoom ? "1.6" : "1" }} />
          </div>
        ) : (
          <PhotoPlaceholder label={`${label} photo not provided`} style={{ height: "100%" }} />
        )}
        <div
          style={{
            position: "absolute",
            left: 96,
            top: 96,
            backgroundColor: palette.paper,
            borderRadius: 22,
            padding: "20px 30px",
            opacity: interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" }),
            translate: `${interpolate(frame, [0, 12], [-24, 0], { extrapolateRight: "clamp" })}px 0px`,
          }}
        >
          <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>{label}</div>
          {caption ? <div style={{ fontSize: 24, color: palette.muted, marginTop: 6 }}>{caption}</div> : null}
        </div>
      </AbsoluteFill>
      <Wordmark />
    </Backdrop>
  );
};

export const SpecsScene: React.FC<{ eyebrow: string; rows: { label: string; value: string }[]; image: string | null; empty: string }> = ({ eyebrow, rows, image, empty }) => (
  <Backdrop>
    <AbsoluteFill style={{ display: "grid", gridTemplateColumns: "0.9fr 1.1fr", gap: 64, padding: "84px 96px 96px", alignItems: "center" }}>
      {image ? <KenBurnsPhoto src={image} style={{ height: 520 }} /> : <PhotoPlaceholder label="Owner photo" style={{ height: 520 }} />}
      <div>
        <Rise>
          <Eyebrow>{eyebrow}</Eyebrow>
        </Rise>
        <div style={{ marginTop: 18 }}>
          {rows.length === 0 ? (
            <Rise delay={4}>
              <div style={{ fontSize: 30, color: palette.muted }}>{empty}</div>
            </Rise>
          ) : (
            rows.slice(0, 6).map((r, i) => <SpecRow key={r.label} label={r.label} value={r.value} delay={4 + i * 5} />)
          )}
        </div>
      </div>
    </AbsoluteFill>
    <Wordmark />
  </Backdrop>
);

export const ChipsScene: React.FC<{ eyebrow: string; title: string; items: string[]; tone: "accent" | "warn" | "plain"; empty: string }> = ({ eyebrow, title, items, tone, empty }) => (
  <Backdrop>
    <AbsoluteFill style={{ padding: "110px 110px", justifyContent: "center" }}>
      <Rise>
        <Eyebrow color={tone === "warn" ? palette.warn : palette.accent}>{eyebrow}</Eyebrow>
      </Rise>
      <Rise delay={4}>
        <div style={{ fontSize: 64, fontWeight: 700, letterSpacing: -2, marginTop: 16 }}>{title}</div>
      </Rise>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginTop: 44 }}>
        {items.length === 0 ? (
          <Chip tone="plain" delay={10}>
            {empty}
          </Chip>
        ) : (
          items.slice(0, 8).map((item, i) => (
            <Chip key={item} tone={tone} delay={10 + i * 4}>
              {item}
            </Chip>
          ))
        )}
      </div>
    </AbsoluteFill>
    <Wordmark />
  </Backdrop>
);
