// assets/orb/shape.ts (copy to src/components/orb/shape.ts unchanged)
// The orb's outline: a circle that can become a pill, with a liquid surface on top. Points are taken at fixed angles
// so a circle and a pill blend point by point, then joined with a smooth closed curve.

import type { OrbParams } from "./params";
import { voiceLevel } from "./params";

const N = 120;

/** Distance from the centre to a horizontal pill's edge along angle `a` (found by bisection on its distance field). */
function pillRadius(a: number, w: number, h: number): number {
  const R = h / 2;
  const L = Math.max(0, w / 2 - R);
  const dx = Math.cos(a), dy = Math.sin(a);
  let lo = 0, hi = w;
  for (let i = 0; i < 28; i++) {
    const m = (lo + hi) / 2;
    const qx = Math.max(Math.abs(dx * m) - L, 0), qy = dy * m;
    if (Math.hypot(qx, qy) - R < 0) lo = m; else hi = m;
  }
  return lo;
}

/** The surface at angle `a` and time `t`: a few slow waves, and quicker ripples that follow the voice. */
function surface(a: number, t: number, p: OrbParams): number {
  const s = t * p.speed;
  const slow =
    0.55 * Math.sin(2 * a + s * 1.3 + 0.4) +
    0.30 * Math.sin(3 * a - s * 1.7 + 1.9) +
    0.15 * Math.sin(5 * a + s * 2.3 + 3.1);
  const lvl = voiceLevel(t);
  const ripple =
    0.6 * Math.sin(6 * a + t * 7.1) +
    0.4 * Math.sin(9 * a - t * 9.3 + 1.2);
  return p.amp * slow + p.voice * lvl * 0.07 * ripple + p.voice * lvl * 0.06;
}

/** The orb's outline at time `t` (seconds) as an SVG path. */
export function outline(p: OrbParams, t: number): string {
  const breath = 1 + p.breathe * 0.025 * Math.sin(t * 1.6);
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const round = p.r;
    const pill = pillRadius(a, p.pillW, p.pillH);
    const base = round + (pill - round) * p.pill;
    // The surface moves less as the orb becomes a pill, so the chat bar keeps a clean edge.
    const size = Math.min(base, p.r);
    const rr = base * breath + size * surface(a, t, p) * (1 - 0.85 * p.pill);
    pts.push([p.cx + Math.cos(a) * rr, p.cy + Math.sin(a) * rr]);
  }
  // Closed Catmull-Rom curve as cubic Béziers.
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N], p3 = pts[(i + 2) % N];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return `${d} Z`;
}

/** The droplets that split off while thinking: they leave, orbit and come back as `drops` goes 1 to 0. */
export function droplets(p: OrbParams, t: number): { x: number; y: number; r: number }[] {
  if (p.drops < 0.01) return [];
  const out: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const ang = t * 1.9 + (i * Math.PI * 2) / 3;
    const reach = p.r * (0.78 + 0.22 * Math.sin(t * 2.6 + i * 2.1)) * p.drops;
    out.push({
      x: p.cx + Math.cos(ang) * (p.r * 0.35 + reach),
      y: p.cy + Math.sin(ang) * (p.r * 0.35 + reach),
      r: p.r * (0.2 + 0.06 * Math.sin(t * 3.3 + i)) * Math.min(1, p.drops * 1.6),
    });
  }
  return out;
}
