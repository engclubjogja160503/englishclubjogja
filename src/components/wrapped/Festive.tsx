/**
 * New Year party pieces for 2026 Wrapped: balloons, a pennant garland and confetti.
 * Pure SVG + CSS, no images. Motion is transform-only (nothing is ever hidden if a
 * browser skips it) and stops for people who prefer reduced motion.
 */

export const FESTIVE_CSS = `
@keyframes fxBob { 0%,100% { transform: translateY(0) rotate(var(--tilt,0deg)); } 50% { transform: translateY(-14px) rotate(calc(var(--tilt,0deg) * -1)); } }
.fx-balloon { transform-origin: 50% 100%; animation: fxBob var(--dur,6s) ease-in-out var(--delay,0s) infinite; transform: rotate(var(--tilt,0deg)); }
@keyframes fxRise { from { transform: translateY(60px); } to { transform: none; } }
.fx-rise { animation: fxRise 1.2s cubic-bezier(0.2,0.7,0.2,1) var(--rise,0s) backwards; }
@keyframes fxSwing { 0%,100% { transform: rotate(-2deg); } 50% { transform: rotate(2deg); } }
.fx-garland { transform-origin: 50% 0; animation: fxSwing 5s ease-in-out infinite; }
@keyframes fxTwinkle { 0%,100% { transform: scale(1) rotate(var(--r,0deg)); } 50% { transform: scale(0.6) rotate(calc(var(--r,0deg) + 40deg)); } }
.fx-twinkle { transform-origin: center; transform: rotate(var(--r,0deg)); animation: fxTwinkle var(--dur,3s) ease-in-out var(--delay,0s) infinite; }
@media (prefers-reduced-motion: reduce) { .fx-balloon, .fx-rise, .fx-garland, .fx-twinkle { animation: none !important; } }
`;

/** One balloon on a wavy string. Size it with className (width); height follows. */
export function Balloon({
  color,
  shine = "rgba(255,255,255,0.55)",
  className = "",
  style,
}: {
  color: string;
  shine?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg viewBox="0 0 60 150" className={`fx-balloon overflow-visible ${className}`} style={style} aria-hidden="true">
      <path d="M30 4 C48 4 56 20 56 36 C56 56 42 72 30 76 C18 72 4 56 4 36 C4 20 12 4 30 4 Z" fill={color} stroke="#1A1A1A" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M17 20 C20 14 25 12 29 12" fill="none" stroke={shine} strokeWidth="4" strokeLinecap="round" />
      <path d="M25 80 L30 75 L35 80 Z" fill={color} stroke="#1A1A1A" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M30 80 C24 92 36 102 30 114 C24 126 36 136 30 148" fill="none" stroke="#1A1A1A" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

const PENNANTS = ["#F47B20", "#F5F0E8", "#3B7DD8", "#FFD166", "#F47B20", "#F5F0E8", "#3B7DD8", "#FFD166", "#F47B20", "#F5F0E8", "#3B7DD8", "#FFD166"];

/** A string of triangle flags, drawn edge to edge. */
export function Garland({ className = "" }: { className?: string }) {
  const n = PENNANTS.length;
  const w = 1200 / n;
  return (
    <svg viewBox="0 0 1200 90" preserveAspectRatio="none" className={`fx-garland w-full ${className}`} aria-hidden="true">
      <path d="M0 8 Q600 58 1200 8" fill="none" stroke="#1A1A1A" strokeWidth="2.5" />
      {PENNANTS.map((c, i) => {
        const x = i * w + w * 0.12;
        const t = (i + 0.5) / n;
        const y = 8 + 50 * 4 * t * (1 - t) * 0.5; // follows the curve of the string
        return <path key={i} d={`M${x} ${y} L${x + w * 0.76} ${y} L${x + w * 0.38} ${y + 46} Z`} fill={c} stroke="#1A1A1A" strokeWidth="2.5" strokeLinejoin="round" />;
      })}
    </svg>
  );
}

const CONFETTI: { x: number; y: number; c: string; r: number; k: "dot" | "bar" | "star"; d: number }[] = [
  { x: 4, y: 18, c: "#FFD166", r: 20, k: "bar", d: 0 },
  { x: 6, y: 92, c: "#F47B20", r: 0, k: "star", d: 0.6 },
  { x: 22, y: 7, c: "#F5F0E8", r: -30, k: "dot", d: 1.2 },
  { x: 33, y: 86, c: "#FFD166", r: 45, k: "bar", d: 0.3 },
  { x: 46, y: 12, c: "#F47B20", r: 15, k: "dot", d: 0.9 },
  { x: 55, y: 62, c: "#F5F0E8", r: 0, k: "star", d: 1.5 },
  { x: 64, y: 24, c: "#FFD166", r: -20, k: "bar", d: 0.2 },
  { x: 73, y: 80, c: "#F47B20", r: 60, k: "bar", d: 1.1 },
  { x: 82, y: 40, c: "#F5F0E8", r: 0, k: "dot", d: 0.5 },
  { x: 91, y: 14, c: "#FFD166", r: 0, k: "star", d: 1.8 },
  { x: 96, y: 66, c: "#F47B20", r: -45, k: "dot", d: 0.8 },
  { x: 40, y: 94, c: "#FFD166", r: 30, k: "dot", d: 1.4 },
];

/** Scattered confetti that twinkles. Place it inside a relative, overflow-hidden section. */
export function Confetti({ className = "" }: { className?: string }) {
  return (
    <div className={`pointer-events-none absolute inset-0 ${className}`} aria-hidden="true">
      {CONFETTI.map((p, i) => {
        const style = {
          left: `${p.x}%`,
          top: `${p.y}%`,
          "--r": `${p.r}deg`,
          "--delay": `${p.d}s`,
          "--dur": `${2.6 + (i % 4) * 0.5}s`,
        } as React.CSSProperties;
        if (p.k === "star") {
          return (
            <svg key={i} viewBox="-10 -10 20 20" className="fx-twinkle absolute w-4 h-4" style={style}>
              <path d="M0 -9 L2.4 -2.4 L9 0 L2.4 2.4 L0 9 L-2.4 2.4 L-9 0 L-2.4 -2.4 Z" fill={p.c} />
            </svg>
          );
        }
        return (
          <span
            key={i}
            className={`fx-twinkle absolute block ${p.k === "dot" ? "w-2 h-2 rounded-full" : "w-4 h-1.5 rounded-sm"}`}
            style={{ ...style, background: p.c }}
          />
        );
      })}
    </div>
  );
}
