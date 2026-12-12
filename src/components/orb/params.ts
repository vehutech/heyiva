// assets/orb/params.ts (copy to src/components/orb/params.ts unchanged)
// The Hey Iva orb is one liquid shape whose behaviour is a handful of numbers. Each state is a preset of those
// numbers; LiveOrb blends between presets with an eased curve, so the orb never cuts, it flows.

export type OrbParams = {
  /** Centre, in composition pixels. */
  cx: number;
  cy: number;
  /** Radius of the round orb, in pixels. */
  r: number;
  /** Slow surface wobble (fraction of r). */
  amp: number;
  /** How fast the surface moves. */
  speed: number;
  /** Ripple that follows a voice level (listening, responding). */
  voice: number;
  /** Droplets that split off and orbit (thinking), 0 to 1. */
  drops: number;
  /** How fast the colours inside swirl. */
  swirl: number;
  /** Outer glow, 0 to 1. */
  glow: number;
  /** 0 = round orb, 1 = a pill (the chat bar). */
  pill: number;
  /** The pill's size when pill = 1. */
  pillW: number;
  pillH: number;
  /** 0 = full colour, 1 = calm and dim (a refusal, or asleep). */
  dim: number;
  /** Breathing scale, 0 to 1. */
  breathe: number;
  /** 0 = solid liquid, 1 = a dark inside with a glowing liquid border (the chat bar). */
  hollow: number;
};

export type OrbState = "idle" | "listening" | "thinking" | "responding" | "chat" | "done" | "refusing" | "asleep";

/** What each state looks like. Position, size and the pill's size are not part of a state. */
export const STATE: Record<OrbState, Omit<OrbParams, "cx" | "cy" | "r" | "pillW" | "pillH">> = {
  asleep:     { amp: 0.01,  speed: 0.3, voice: 0,    drops: 0, swirl: 0.15, glow: 0.15, pill: 0, dim: 0.7, breathe: 0.6, hollow: 0 },
  idle:       { amp: 0.035, speed: 0.6, voice: 0,    drops: 0, swirl: 0.35, glow: 0.55, pill: 0, dim: 0,   breathe: 1, hollow: 0 },
  listening:  { amp: 0.03,  speed: 1.2, voice: 1,    drops: 0, swirl: 0.7,  glow: 0.8,  pill: 0, dim: 0,   breathe: 0.2, hollow: 0 },
  thinking:   { amp: 0.05,  speed: 1.0, voice: 0,    drops: 1, swirl: 1.6,  glow: 0.7,  pill: 0, dim: 0,   breathe: 0, hollow: 0 },
  responding: { amp: 0.04,  speed: 1.4, voice: 0.7,  drops: 0, swirl: 0.9,  glow: 0.95, pill: 0, dim: 0,   breathe: 0, hollow: 0 },
  chat:       { amp: 0.012, speed: 0.8, voice: 0,    drops: 0, swirl: 0.9,  glow: 0.5,  pill: 1, dim: 0,   breathe: 0, hollow: 1 },
  done:       { amp: 0.02,  speed: 0.4, voice: 0,    drops: 0, swirl: 0.25, glow: 0.5,  pill: 0, dim: 0,   breathe: 0.8, hollow: 0 },
  refusing:   { amp: 0.015, speed: 0.4, voice: 0,    drops: 0, swirl: 0.2,  glow: 0.3,  pill: 0, dim: 0.45, breathe: 0.4, hollow: 0 },
};

/** Smooth start and end (LiveOrb blends between states with it). */
export const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

/** A believable voice level, 0 to 1, made from fixed waves (the same every render). */
export function voiceLevel(t: number): number {
  const syllables = 0.5 + 0.5 * Math.sin(t * 11.3) * Math.sin(t * 3.1 + 0.7);
  const phrase = 0.55 + 0.45 * Math.sin(t * 1.7 + 1.3);
  const grit = 0.15 * Math.sin(t * 23.7 + 2.1);
  return Math.min(1, Math.max(0, syllables * phrase + grit));
}
