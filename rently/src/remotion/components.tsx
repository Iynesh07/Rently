import type React from "react";
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const palette = {
  paper: "#F7F4EE",
  ink: "#1C1B19",
  muted: "#6B675F",
  line: "#E4DED3",
  accent: "#1F6B57",
  accentSoft: "#DCEBE4",
  warn: "#9A5B13",
  warnSoft: "#F6E7D2",
};

export const fontStack = "Outfit, Geist, 'Segoe UI', system-ui, sans-serif";

export const Backdrop: React.FC<{ children: React.ReactNode; tone?: "paper" | "ink" }> = ({ children, tone = "paper" }) => (
  <AbsoluteFill style={{ backgroundColor: tone === "paper" ? palette.paper : palette.ink, fontFamily: fontStack, color: tone === "paper" ? palette.ink : palette.paper }}>
    {children}
  </AbsoluteFill>
);

/** Slow push-in on a real product photo. */
export const KenBurnsPhoto: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ overflow: "hidden", borderRadius: 28, backgroundColor: palette.line, ...style }}>
      <Img
        src={src}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          scale: interpolate(frame, [0, durationInFrames], [1.02, 1.12], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      />
    </div>
  );
};

export const Rise: React.FC<{ delay?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay = 0, children, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 200, stiffness: 120 } });
  return (
    <div
      style={{
        opacity: p,
        translate: `0px ${interpolate(p, [0, 1], [28, 0])}px`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export const Eyebrow: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = palette.accent }) => (
  <div style={{ fontSize: 22, letterSpacing: 4, textTransform: "uppercase", color, fontWeight: 600 }}>{children}</div>
);

export const SpecRow: React.FC<{ label: string; value: string; delay: number }> = ({ label, value, delay }) => (
  <Rise delay={delay}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 24, padding: "18px 0", borderBottom: `2px solid ${palette.line}`, fontSize: 30 }}>
      <span style={{ color: palette.muted }}>{label}</span>
      <span style={{ fontWeight: 600, textAlign: "right" }}>{value}</span>
    </div>
  </Rise>
);

export const Chip: React.FC<{ children: React.ReactNode; tone?: "accent" | "warn" | "plain"; delay?: number }> = ({ children, tone = "plain", delay = 0 }) => {
  const bg = tone === "accent" ? palette.accentSoft : tone === "warn" ? palette.warnSoft : "#FFFFFF";
  const fg = tone === "accent" ? palette.accent : tone === "warn" ? palette.warn : palette.ink;
  return (
    <Rise delay={delay} style={{ display: "inline-block" }}>
      <div style={{ backgroundColor: bg, color: fg, borderRadius: 999, padding: "12px 26px", fontSize: 26, fontWeight: 500, border: `2px solid ${palette.line}` }}>{children}</div>
    </Rise>
  );
};

/** Always on screen: template videos are presentation, not evidence of condition. */
export const PresentationBadge: React.FC = () => (
  <div
    style={{
      position: "absolute",
      left: 36,
      bottom: 28,
      fontSize: 18,
      color: palette.muted,
      backgroundColor: "rgba(255,255,255,0.88)",
      borderRadius: 999,
      padding: "8px 18px",
      fontFamily: fontStack,
    }}
  >
    Presentation video - see original photos for actual condition
  </div>
);

export const Wordmark: React.FC<{ light?: boolean }> = ({ light }) => (
  <div style={{ position: "absolute", right: 40, top: 32, fontSize: 26, fontWeight: 700, letterSpacing: -0.5, color: light ? palette.paper : palette.ink }}>
    rently<span style={{ color: palette.accent }}>.</span>
  </div>
);

export const PriceCard: React.FC<{ price: string; deposit: string | null; locality: string | null }> = ({ price, deposit, locality }) => {
  const frame = useCurrentFrame();
  return (
    <Backdrop tone="ink">
      <AbsoluteFill style={{ justifyContent: "center", padding: "0 120px" }}>
        <Rise>
          <Eyebrow color="#9CCBB8">Rent it nearby</Eyebrow>
        </Rise>
        <Rise delay={6}>
          <div style={{ fontSize: 110, fontWeight: 700, letterSpacing: -3, marginTop: 18 }}>{price}</div>
        </Rise>
        {deposit ? (
          <Rise delay={12}>
            <div style={{ fontSize: 34, color: "#CFC9BE", marginTop: 12 }}>Deposit {deposit}</div>
          </Rise>
        ) : null}
        <Rise delay={20}>
          <div
            style={{
              marginTop: 48,
              fontSize: 32,
              fontWeight: 600,
              color: palette.ink,
              backgroundColor: palette.paper,
              borderRadius: 999,
              padding: "20px 40px",
              display: "inline-block",
              scale: interpolate(frame % 45, [0, 22, 45], [1, 1.03, 1], { easing: Easing.inOut(Easing.quad) }),
            }}
          >
            Request on Rently{locality ? ` - ${locality}` : ""}
          </div>
        </Rise>
      </AbsoluteFill>
      <Wordmark light />
    </Backdrop>
  );
};

export function pickImage(images: string[], i: number): string | null {
  if (images.length === 0) return null;
  return images[i % images.length];
}

export const PhotoPlaceholder: React.FC<{ label: string; style?: React.CSSProperties }> = ({ label, style }) => (
  <div style={{ borderRadius: 28, backgroundColor: palette.line, display: "flex", alignItems: "center", justifyContent: "center", color: palette.muted, fontSize: 26, ...style }}>
    {label}
  </div>
);
