/**
 * The cut-out cast's motion (components/BookCast.tsx): every cycle is a sum of sines of a phase, so it
 * loops with no jump; the one-off moves (sitting down, a hand-over) ease between two such poses. Angles are
 * clockwise degrees on a character that faces right: negative swings a limb forward / up.
 */

export type Angles = Partial<Record<"torso" | "head" | "upper-arm-front" | "forearm-hand-front" | "upper-arm-back" | "forearm-hand-back" | "thigh-front" | "shin-foot-front" | "thigh-back" | "shin-foot-back", number>>;

const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (t: number) => {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** a smooth pulse: 0 outside [a, b], rising to 1 and back inside it */
export const pulse = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI) ** 2);

/** A walk cycle at `phase` (radians): legs swing at the hips and bend at the knees, the arms counter-swing,
 *  the body bobs 2px twice a stride. */
export function walk(phase: number): { angles: Angles; lift: number } {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  return {
    angles: {
      "thigh-front": -22 * s,
      "thigh-back": 22 * s,
      // the knee bends as the leg swings through
      "shin-foot-front": 14 * Math.max(0, c) + 4,
      "shin-foot-back": 14 * Math.max(0, -c) + 4,
      "upper-arm-front": 16 * s,
      "upper-arm-back": -16 * s,
      "forearm-hand-front": -10 - 6 * Math.max(0, s),
      "forearm-hand-back": -10 - 6 * Math.max(0, -s),
      head: 1.5 * Math.sin(phase * 2),
    },
    lift: 2 * Math.abs(Math.sin(phase)),
  };
}
/** the stride: canvas px of the character per walk cycle */
export const STRIDE = 360;

/** Standing still, breathing. */
export function stand(t: number, seed = 0): Angles {
  return {
    head: 2 * Math.sin(t * 0.7 + seed),
    "upper-arm-front": 2 * Math.sin(t * 0.9 + seed),
    "upper-arm-back": -2 * Math.sin(t * 0.9 + seed),
    "forearm-hand-front": -6,
    "forearm-hand-back": -6,
  };
}

export type Idle = "sip" | "chat" | "laugh";
/** Seated idles, each a seamless loop (offset by `seed`):
 *  sip    the cup comes up to the mouth and back down to the table (every 3-5s)
 *  chat   the head turns to a neighbour and back, a small hand gesture
 *  laugh  a shoulder bob, the head tipping back */
export function seated(idle: Idle, t: number, seed = 0): { angles: Angles; lift: number } {
  // the arms rest forward, on the table
  const base: Angles = { "upper-arm-front": -28, "forearm-hand-front": -52, "upper-arm-back": -20, "forearm-hand-back": -46 };
  if (idle === "sip") {
    const period = 3 + (seed % 2);
    const u = (((t + seed * 1.7) % period) + period) % period / period;
    const up = pulse(u, 0.15, 0.75);
    return {
      angles: { ...base, "upper-arm-front": lerp(-28, -46, up), "forearm-hand-front": lerp(-52, -128, up), head: lerp(0, -6, up) },
      lift: 0,
    };
  }
  if (idle === "chat") {
    const p = (t + seed) * (TAU / 5);
    return {
      angles: { ...base, head: 9 * Math.sin(p), "forearm-hand-back": -46 - 14 * Math.max(0, Math.sin(p * 2)), "upper-arm-back": -20 - 6 * Math.max(0, Math.sin(p * 2)) },
      lift: 0,
    };
  }
  const p = (t + seed) * (TAU / 4.5);
  const burst = Math.max(0, Math.sin(p)) ** 2;
  return {
    angles: { ...base, head: -7 * burst, torso: -2 * burst },
    lift: 3 * burst * Math.abs(Math.sin((t + seed) * 18)),
  };
}

/** Standing with a glass (or a plate), talking: the head turns, the glass hand moves a little. */
export function mingle(t: number, seed = 0): Angles {
  const p = (t + seed) * (TAU / 6);
  return {
    head: 6 * Math.sin(p),
    "upper-arm-front": -18 + 4 * Math.sin(p * 1.5),
    "forearm-hand-front": -62 + 6 * Math.sin(p * 1.5 + 1),
    "upper-arm-back": 4,
    "forearm-hand-back": -8 - 10 * Math.max(0, Math.sin(p * 2)),
  };
}

/** Glasses up: the arm raised in a toast (`high` for the guest who gives it). */
export function toast(amount: number, high = false): Angles {
  return { "upper-arm-front": lerp(-18, high ? -150 : -62, amount), "forearm-hand-front": lerp(-62, high ? -20 : -58, amount), head: lerp(0, -6, amount) };
}

/** Clapping: both forearms meet in front, fast. */
export function clap(t: number): Angles {
  const c = Math.sin(t * TAU * 3.2);
  return { "upper-arm-front": -38, "upper-arm-back": -34, "forearm-hand-front": -72 + 10 * c, "forearm-hand-back": -78 - 10 * c, head: -4 };
}

/** Eating from a plate: the fork hand to the mouth now and then. */
export function eat(t: number, seed = 0): Angles {
  const period = 4;
  const u = (((t + seed) % period) + period) % period / period;
  const up = pulse(u, 0.2, 0.62);
  return { "upper-arm-front": -26, "forearm-hand-front": -70, "upper-arm-back": lerp(-10, -40, up), "forearm-hand-back": lerp(-30, -120, up), head: lerp(2, -4, up) };
}

/** Dancing: a sway, stepping, the arms going up and down; a turn every 8 beats. */
export function dance(t: number, seed = 0): { angles: Angles; lift: number; sway: number; face: number } {
  const beat = (t + seed) * (TAU / 1.1);
  const s = Math.sin(beat);
  const arms = (1 - Math.cos(beat / 2)) / 2;
  // the turn: every 8.8s the facing swings through 0 over 0.6s
  const cycle = (t + seed) % 8.8;
  const face = cycle < 0.6 ? Math.cos((cycle / 0.6) * Math.PI) : 1;
  return {
    angles: {
      "thigh-front": -10 * s,
      "thigh-back": 10 * s,
      "shin-foot-front": 6 * Math.max(0, s),
      "shin-foot-back": 6 * Math.max(0, -s),
      "upper-arm-front": lerp(-20, -130, arms),
      "upper-arm-back": lerp(-10, -110, arms),
      "forearm-hand-front": -30,
      "forearm-hand-back": -30,
      head: 5 * Math.sin(beat / 2),
      torso: 3 * s,
    },
    lift: 3 * Math.abs(s),
    sway: 10 * Math.sin(beat / 2),
    face,
  };
}

/** Working at the counter: the hands reach down to the board and place things, over and over. */
export function assemble(t: number): Angles {
  const p = t * (TAU / 1.8);
  return {
    head: 9,
    "upper-arm-front": -24 + 12 * Math.sin(p),
    "forearm-hand-front": -46 + 20 * Math.sin(p + 1.1),
    "upper-arm-back": -18 - 10 * Math.sin(p + 2),
    "forearm-hand-back": -40 - 16 * Math.sin(p + 3),
  };
}

/** Where a walker is along a path of `length` canvas px at `speed` px/s, started at `t0`. */
export function along(t: number, t0: number, length: number, speed: number) {
  const d = clamp((t - t0) * speed, 0, length);
  return { d, u: length > 0 ? d / length : 1, done: (t - t0) * speed >= length };
}
