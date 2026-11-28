"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * The About page's four small live scenes, in Le Bon's line style (the round-7 / v3 drawings in
 * public/book/sprite.svg, drawn exactly as they are: no new drawing style). Each is scroll-linked: its
 * progress p (0 → 1) follows the scroll position, so it plays backwards when the page scrolls up. Nothing
 * loops on its own. Reduced motion (and the server render) show the final frame, p = 1.
 *   light   "A name with two meanings": the wicker pendant's pull cord tugs down once and springs back,
 *           the bulb switches on (a flat cream cone, soft-edged, no glow), and a seated guest (P2) at a
 *           small round table fades in with the light
 *   pour    "From first pour to last call": S1 steps in and slides the cup and saucer along the counter
 *           line, steps back, and three steam lines draw up from the cup
 *   brunch  "Brunch you know…": S1 walks in (walk-a / walk-b) carrying the plate and sets it on the
 *           table line; P2 reaches for it (reach-food)
 *   cheers  "Come say hello": P3 and P1 lean in and clink their glasses as the heading comes up
 * Geometry is in the drawings' own units (figures are 1024 square tiles, feet on y = 900).
 */

export type AboutSceneKind = "light" | "pour" | "brunch" | "cheers";

const SPRITE = "/book/sprite.svg";
const BASE = 900;
const TOP = 530; // a tabletop / counter line (the seated poses sit at 620, tables stand 90 above)
const CHAIR_S = (BASE - 620) / (BASE - 615);
const ROUND_S = (BASE - TOP) / (BASE - 623);
const STAND_CX = 491; // a standing figure's middle, in its tile
const CREAM = "#FFF3D6";
const INK_W = 5; // the drawings' own stroke weight, for the few lines drawn in code

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** progress of p through [a, b], eased */
const seg = (p: number, a: number, b: number) => {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type Attrs = Record<string, string | number>;
type Frame = Record<string, Attrs>;

/** A figure tile: facing right at tile x, or mirrored (facing left) with its middle at `mid`. */
const facingLeft = (mid: number) => `translate(${mid + STAND_CX} 0) scale(-1 1)`;
const facingRight = (mid: number) => `translate(${mid - STAND_CX} 0)`;

/* ───────────────────────── the frames ───────────────────────── */

const PEND_X = -480; // the pendant is lifted out of the 1536-wide café drawing (x 527-714)
const GUEST_X = -56; // the seated guest's tile
function lightFrame(p: number): Frame {
  // the cord: down once (0.08 → 0.18), back up with a small spring (0.18 → 0.34)
  const pull = 18 * seg(p, 0.08, 0.18) - 18 * seg(p, 0.18, 0.28) - 5 * seg(p, 0.27, 0.31) + 5 * seg(p, 0.31, 0.36);
  const on = seg(p, 0.27, 0.36); // the bulb switches on as the cord comes back
  const guest = seg(p, 0.34, 0.62);
  return {
    cord: { y2: 300 + pull },
    knob: { cy: 309 + pull },
    cone: { opacity: (0.55 * on).toFixed(3) },
    rim: { opacity: on.toFixed(3) },
    guest: { opacity: guest.toFixed(3), transform: `translate(0 ${(8 * (1 - guest)).toFixed(1)})` },
  };
}

function pourFrame(p: number): Frame {
  // S1 (facing left) steps in from the right with the cup at the hand, then steps back without it
  const inT = seg(p, 0, 0.5);
  const backT = seg(p, 0.55, 0.72);
  const x = lerp(330, 180, inT) + 60 * backT;
  // the cup rides just ahead of the forward hand (tile x 597, mirrored) and stays when S1 steps back
  const cup = lerp(330, 180, inT) + 1024 - 597 - 60;
  const stride = Math.floor((330 - lerp(330, 180, inT)) / 50) + (backT > 0 && backT < 1 ? 1 : 0);
  const steam = (i: number) => seg(p, 0.66 + i * 0.07, 0.92 + i * 0.03);
  return {
    s1: { transform: `translate(${x.toFixed(1)} 0) translate(1024 0) scale(-1 1)`, href: `${SPRITE}#S1-walk-${stride % 2 ? "b" : "a"}` },
    cup: { transform: `translate(${(cup - 510).toFixed(1)} ${TOP - 642}) translate(510 642) scale(1.4) translate(-510 -642)` },
    steam: { transform: `translate(${(cup - 547).toFixed(1)} 0)` },
    st0: { "stroke-dashoffset": (1 - steam(0)).toFixed(3), opacity: steam(0) > 0 ? 1 : 0 },
    st1: { "stroke-dashoffset": (1 - steam(1)).toFixed(3), opacity: steam(1) > 0 ? 1 : 0 },
    st2: { "stroke-dashoffset": (1 - steam(2)).toFixed(3), opacity: steam(2) > 0 ? 1 : 0 },
  };
}

const PLATE_TABLE = 960;
function brunchFrame(p: number): Frame {
  const walk = seg(p, 0, 0.5);
  const x = lerp(-560, 300, walk);
  const stride = Math.floor((x + 560) / 70);
  const set = seg(p, 0.5, 0.64);
  const plateX = lerp(x + 590, PLATE_TABLE, set);
  const reach = seg(p, 0.66, 0.86);
  return {
    s1: { transform: `translate(${x.toFixed(1)} 0)`, href: `${SPRITE}#S1-walk-${walk >= 1 ? "a" : stride % 2 ? "b" : "a"}` },
    plate: { transform: `translate(${(plateX - 511).toFixed(1)} ${TOP - 642})` },
    p2: { transform: `translate(${(-14 * reach).toFixed(1)} 0) ${facingLeft(1150)}`, href: `${SPRITE}#P2-${reach > 0.5 ? "reach-food" : "stand-talk"}` },
  };
}

function cheersFrame(p: number): Frame {
  // they lean in together; the glasses meet (0.78 → 0.84) and part a little after the clink
  const come = seg(p, 0.05, 0.78);
  const clink = 7 * seg(p, 0.78, 0.84) - 7 * seg(p, 0.84, 0.95);
  const a = lerp(230, 343, come) + clink;
  const b = lerp(670, 557, come) - clink;
  const lean = 3 * come;
  return {
    p3: { transform: `rotate(${lean.toFixed(2)} ${a.toFixed(1)} ${BASE}) ${facingRight(a)}` },
    p1: { transform: `rotate(${(-lean).toFixed(2)} ${b.toFixed(1)} ${BASE}) ${facingLeft(b)}` },
  };
}

const FRAMES: Record<AboutSceneKind, (p: number) => Frame> = { light: lightFrame, pour: pourFrame, brunch: brunchFrame, cheers: cheersFrame };
const VIEW: Record<AboutSceneKind, string> = {
  light: "0 -10 900 930",
  pour: "0 230 980 700",
  brunch: "0 230 1350 700",
  cheers: "0 230 900 700",
};

/* ───────────────────────── the drawings ───────────────────────── */

const sym = (id: string, extra: { transform?: string; width?: number; height?: number } = {}) => (
  <use href={`${SPRITE}#${id}`} width={extra.width ?? 1024} height={extra.height ?? 1024} transform={extra.transform} />
);

function drawing(kind: AboutSceneKind, f: Frame): ReactNode {
  const at = (key: string) => {
    const { href, ...rest } = f[key] ?? {};
    // the server render's attributes (React's camelCase names); the scroll updates set the same ones
    const props: Record<string, string | number> = { "data-part": key };
    if (href) props.href = String(href);
    for (const [name, value] of Object.entries(rest)) props[name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = value;
    return props;
  };
  if (kind === "light") {
    const cx = GUEST_X + 679; // the table's middle
    return (
      <>
        <defs>
          {/* a flat cone with feathered sides: no blur, no halo */}
          <linearGradient id="ascene-cone" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor={CREAM} stopOpacity="0" />
            <stop offset="0.16" stopColor={CREAM} stopOpacity="1" />
            <stop offset="0.84" stopColor={CREAM} stopOpacity="1" />
            <stop offset="1" stopColor={CREAM} stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon {...at("cone")} points="52,206 228,206 900,905 250,905" fill="url(#ascene-cone)" />
        <g {...at("guest")}>
          <g transform={`translate(${GUEST_X} 0)`}>{sym("prop-chair", { transform: `translate(485 ${BASE}) scale(${CHAIR_S}) translate(-485 ${-BASE})` })}</g>
          {sym("prop-round-table", { transform: `translate(${cx - 513} 0) translate(513 ${BASE}) scale(${ROUND_S}) translate(-513 ${-BASE})` })}
          <g transform={`translate(${GUEST_X} 0)`}>{sym("P2-sit-cup")}</g>
          {sym("prop-cup-blue", { transform: `translate(${GUEST_X + 729 - 512} ${TOP - 643})` })}
        </g>
        <ellipse {...at("rim")} cx={140} cy={203} rx={84} ry={7} fill={CREAM} />
        <svg x={PEND_X + 527} y={0} width={187} height={214} viewBox="527 0 187 214" overflow="visible">
          {sym("ctx-pendant-a", { width: 1536, height: 1024 })}
        </svg>
        <line {...at("cord")} x1={215} y1={196} x2={215} y2={300} stroke="currentColor" strokeWidth={INK_W * 0.7} strokeLinecap="round" />
        <circle {...at("knob")} cx={215} cy={309} r={9} fill="currentColor" />
      </>
    );
  }
  if (kind === "pour") {
    const steamPath = (x: number) => `M${x} 452 c-14 -20 14 -38 0 -58 s14 -38 0 -58`;
    return (
      <>
        <line x1={40} y1={TOP} x2={760} y2={TOP} stroke="currentColor" strokeWidth={INK_W} strokeLinecap="round" />
        <g {...at("steam")} fill="none" stroke="currentColor" strokeWidth={INK_W} strokeLinecap="round">
          {[520, 547, 574].map((x, i) => (
            <path key={x} d={steamPath(x)} pathLength={1} strokeDasharray="1 1" {...at(`st${i}`)} />
          ))}
        </g>
        <g {...at("cup")}>{sym("prop-cup-blue")}</g>
        <use width={1024} height={1024} {...at("s1")} />
      </>
    );
  }
  if (kind === "brunch") {
    return (
      <>
        <g stroke="currentColor" strokeWidth={INK_W} strokeLinecap="round" fill="none">
          <line x1={860} y1={TOP} x2={1240} y2={TOP} />
          <line x1={1050} y1={TOP} x2={1050} y2={892} />
          <line x1={990} y1={896} x2={1110} y2={896} />
        </g>
        <use width={1024} height={1024} {...at("p2")} />
        <use width={1024} height={1024} {...at("s1")} />
        <g {...at("plate")}>{sym("prop-plate-food")}</g>
      </>
    );
  }
  return (
    <>
      <g {...at("p3")}>{sym("P3-stand-glass")}</g>
      <g {...at("p1")}>{sym("P1-stand-glass")}</g>
    </>
  );
}

/* ───────────────────────── scroll ───────────────────────── */

const live = new Set<() => void>();
let frame = 0;
const tick = () => {
  frame = 0;
  live.forEach((update) => update());
};
const onScroll = () => {
  if (!frame) frame = window.requestAnimationFrame(tick);
};

export function AboutScene({ kind, className = "" }: { kind: AboutSceneKind; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const parts = new Map<string, Element>();
    svg.querySelectorAll("[data-part]").forEach((el) => parts.set(el.getAttribute("data-part")!, el));
    let last = -1;
    const apply = (p: number) => {
      if (Math.abs(p - last) < 0.001) return;
      last = p;
      svg.dataset.progress = p.toFixed(3);
      const f = FRAMES[kind](p);
      for (const [key, attrs] of Object.entries(f)) {
        const el = parts.get(key);
        if (!el) continue;
        for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
      }
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      apply(1);
      return;
    }
    // p runs from the scene's top entering the screen's lower edge to it reaching 42% of the height
    const update = () => {
      const r = svg.getBoundingClientRect();
      const vh = window.innerHeight;
      apply(clamp((vh * 0.96 - r.top) / (vh * 0.54)));
    };
    live.add(update);
    if (live.size === 1) {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
    }
    update();
    return () => {
      live.delete(update);
      if (live.size === 0) {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
      }
    };
  }, [kind]);
  return (
    <svg
      ref={ref}
      className={`ascene ascene--${kind} ${className}`}
      viewBox={VIEW[kind]}
      aria-hidden="true"
      focusable="false"
      data-testid="about-scene"
      data-scene={kind}
      data-progress="1"
    >
      {drawing(kind, FRAMES[kind](1))}
    </svg>
  );
}
