// assets/orb/Orb.tsx (copy to src/components/orb/Orb.tsx unchanged)
// The Hey Iva orb, drawn as one SVG for given numbers `p` at time `t` (seconds). Pure: no timers, no state.
//   1. a body mask: the liquid outline plus any droplets, melted together by a "goo" filter (blur, then a hard alpha
//      threshold), so droplets pull off and merge back like liquid;
//   2. inside the mask, blue and indigo as soft moving lights, with an amber glint, swirling;
//   3. a glass rim and a highlight on top, and a glow behind.
import { useId } from "react";
import type { OrbParams } from "./params";
import { palette as c } from "./palette";
import { droplets, outline } from "./shape";

type Props = { p: OrbParams; t: number; width: number; height: number };

export function Orb({ p, t, width, height }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const path = outline(p, t);
  const drops = droplets(p, t);

  const spanX = p.r + (p.pillW / 2 - p.r) * p.pill;
  const spanY = p.r + (p.pillH / 2 - p.r) * p.pill;
  const s = t * p.swirl;
  const lights = [
    { col: c.indigo700, x: 0.35 + Math.cos(s * 0.7) * 0.25, y: 0.45 + Math.sin(s * 0.7) * 0.2, k: 0.95, o: 0.95 },
    { col: c.indigo500, x: Math.cos(s * 0.9) * 0.5, y: Math.sin(s * 0.9) * 0.5, k: 0.7, o: 0.9 },
    { col: c.blue400, x: Math.cos(s * 1.3 + 2.1) * 0.5, y: Math.sin(s * 1.1 + 2.1) * 0.5, k: 0.55, o: 0.95 },
    { col: c.blue300, x: Math.cos(-s * 1.7 + 4.0) * 0.45, y: Math.sin(-s * 1.5 + 4.0) * 0.45, k: 0.34, o: 0.9 },
    { col: c.amber500, x: Math.cos(s * 2.1 + 1.0) * 0.55, y: Math.sin(s * 1.9 + 1.0) * 0.55, k: 0.18, o: 0.4 },
  ];
  const minSpan = Math.min(spanX, spanY);
  const blur = Math.max(5, minSpan * 0.26);
  const goo = Math.max(4, p.r * 0.11);
  const saturate = 1 - p.dim * 0.75;
  const bodyOpacity = 1 - p.dim * 0.35;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true"
      style={{ overflow: "visible", display: "block" }}>
      <defs>
        <filter id={`goo${id}`} x={0} y={0} width={width} height={height} filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation={goo} />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11" />
        </filter>
        <filter id={`soft${id}`} x={0} y={0} width={width} height={height} filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation={blur} />
          <feColorMatrix type="saturate" values={String(saturate)} />
        </filter>
        <filter id={`glow${id}`} x={-width} y={-height} width={width * 3} height={height * 3} filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation={Math.max(20, p.r * 0.7)} />
          <feColorMatrix type="saturate" values={String(saturate)} />
        </filter>
        <mask id={`body${id}`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
          <g filter={`url(#goo${id})`}>
            <path d={path} fill={c.white} />
            {drops.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={c.white} />)}
          </g>
        </mask>
        <filter id={`rimblur${id}`} x={0} y={0} width={width} height={height} filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation={Math.max(2, minSpan * 0.07)} />
        </filter>
        <radialGradient id={`hi${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={c.white} stopOpacity={0.55} />
          <stop offset="100%" stopColor={c.white} stopOpacity={0} />
        </radialGradient>
      </defs>

      <g opacity={p.glow * 0.75 * bodyOpacity}>
        <g filter={`url(#glow${id})`}>
          <path d={path} fill={c.blue500} />
          {lights.slice(0, 2).map((l, i) => (
            <ellipse key={i} cx={p.cx + l.x * spanX * 1.2} cy={p.cy + l.y * spanY * 1.2}
              rx={spanX * 0.9} ry={spanY * 0.9} fill={l.col} />
          ))}
        </g>
      </g>

      <g mask={`url(#body${id})`} opacity={bodyOpacity}>
        <g filter={`url(#soft${id})`}>
          <rect x={0} y={0} width={width} height={height} fill={c.blue500} />
          {lights.map((l, i) => (
            <ellipse key={i} cx={p.cx + l.x * spanX} cy={p.cy + l.y * spanY}
              rx={spanX * l.k} ry={spanY * l.k} fill={l.col} opacity={l.o} />
          ))}
        </g>
        <g filter={`url(#rimblur${id})`} opacity={0.55 - p.dim * 0.25}>
          <path d={path} fill="none" stroke={c.blue300} strokeWidth={minSpan * 0.16} />
          {drops.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="none" stroke={c.blue300} strokeWidth={d.r * 0.5} />)}
        </g>
        {p.hollow > 0.01 && (
          <path d={path} fill={c.canvas} opacity={p.hollow * 0.94}
            transform={`translate(${p.cx} ${p.cy}) scale(${(spanX - minSpan * 0.09) / spanX} ${(spanY - minSpan * 0.09) / spanY}) translate(${-p.cx} ${-p.cy})`} />
        )}
        <ellipse cx={p.cx - spanX * (0.3 + 0.15 * p.pill)} cy={p.cy - spanY * 0.45} rx={spanX * (0.36 - 0.12 * p.pill)} ry={spanY * 0.22}
          fill={`url(#hi${id})`} opacity={(0.75 - p.dim * 0.4) * (1 - p.hollow)} />
      </g>
    </svg>
  );
}
