// assets/orb/LiveOrb.tsx (copy to src/components/orb/LiveOrb.tsx unchanged)
// The orb on the page: give it a state and a size; it animates with requestAnimationFrame and blends to each new
// state over 600 ms with the same ease as the film, so it never cuts. With prefers-reduced-motion it holds still
// (t frozen) and only the state's look changes.
"use client";
import { useEffect, useRef, useState } from "react";
import { Orb } from "./Orb";
import { ease, STATE, type OrbParams, type OrbState } from "./params";

type Props = { state: OrbState; size?: number; label?: string };

const BLEND_MS = 600;

export function LiveOrb({ state, size = 160, label }: Props) {
  const pad = size * 0.5; // room for the glow and the thinking droplets
  const box = size + pad * 2;
  const geometry = { cx: box / 2, cy: box / 2, r: size / 2, pillW: size, pillH: size };
  const [p, setP] = useState<OrbParams>({ ...geometry, ...STATE[state] });
  const [t, setT] = useState(0);
  const from = useRef<OrbParams>(p);
  const current = useRef<OrbParams>(p);
  const changedAt = useRef(0);

  useEffect(() => {
    from.current = current.current;
    changedAt.current = performance.now();
  }, [state]);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const target: OrbParams = { ...geometry, ...STATE[state] };
      const k = ease((now - changedAt.current) / BLEND_MS);
      const next = { ...target };
      (Object.keys(target) as (keyof OrbParams)[]).forEach((key) => {
        next[key] = from.current[key] + (target[key] - from.current[key]) * k;
      });
      current.current = next;
      setP(next);
      if (!still) setT((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // geometry depends only on size
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, size]);

  return (
    <div role="img" aria-label={label ?? `Iva is ${state}`} data-orb-state={state}
      style={{ width: box, height: box, margin: -pad }}>
      <Orb p={p} t={t} width={box} height={box} />
    </div>
  );
}
