"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import data from "@/content/book-cast.json";

/**
 * The Book scenes' cut-out cast (scripts/build-cast.mjs, content/book-cast.json): painted characters split
 * into parts at their joints. An actor is a nest of part elements, each the size of the character's 1024
 * canvas with its image cropped into place, rotating about its rig pivot; a child sits inside its parent,
 * so a forearm follows its upper arm. Draw order comes from the rig (a part painted under its parent gets
 * a negative z-index inside the parent's own stacking context). Only transforms change per frame.
 *
 * Coordinates: actors are placed in the paintings' 2048 x 1365 canvas units; a character's feet are at
 * y = 900 and its middle at x = 512 of its own canvas.
 */

export type CastId = "G1" | "G2" | "G3" | "G4" | "G5" | "G6" | "S1" | "S2";
export type RigSet = "stand" | "seat";
export type PartId =
  | "torso"
  | "head"
  | "upper-arm-front"
  | "forearm-hand-front"
  | "upper-arm-back"
  | "forearm-hand-back"
  | "thigh-front"
  | "shin-foot-front"
  | "thigh-back"
  | "shin-foot-back";
export type PropId = "cup" | "wine-glass" | "plate-cake-slice" | "platter" | "box-stack";
type PartDef = { file: string; widths: number[]; box: number[]; pivot: number[]; parent: string | null; z: number; grip?: number[] };
type SceneProp = { file: string; widths: number[]; box: number[] };

export const CAST = data.cast as unknown as Record<CastId, Record<RigSet, Record<string, PartDef>>>;
export const SCENE_PROPS = data.props as Record<string, SceneProp>;
const PROPS: PropId[] = ["cup", "wine-glass", "plate-cake-slice", "platter", "box-stack"];

/** One frame of an actor: where it stands, how big, which way, and its joint angles (degrees, clockwise). */
export type Pose = {
  x: number;
  y: number;
  s: number;
  /** 1 faces right, -1 faces left; in between squashes for a turn */
  face: number;
  /** 0 standing, 1 seated (cross-fades the two sets) */
  seat?: number;
  angles?: Partial<Record<PartId, number>>;
  /** extra lift of the whole body, canvas px of the character (a bob) */
  lift?: number;
  /** the held prop, or none */
  prop?: PropId | null;
  opacity?: number;
  /** stacking depth among the scene's actors */
  z?: number;
};

const pct = (v: number) => `${((v / 1024) * 100).toFixed(4)}%`;

/** the box (in the 1024 canvas) the character's set occupies, without props */
export function setBox(who: CastId, set: RigSet) {
  let x0 = 1024;
  let y0 = 1024;
  let x1 = 0;
  let y1 = 0;
  for (const [id, p] of Object.entries(CAST[who][set])) {
    if ((PROPS as string[]).includes(id)) continue;
    x0 = Math.min(x0, p.box[0]);
    y0 = Math.min(y0, p.box[1]);
    x1 = Math.max(x1, p.box[0] + p.box[2]);
    y1 = Math.max(y1, p.box[1] + p.box[3]);
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2 };
}

function PartImage({ def, sizes }: { def: PartDef; sizes: string }) {
  const [x, y, w, h] = def.box;
  const srcSet = (ext: string) => def.widths.map((width) => `${def.file}-${width}.${ext} ${width}w`).join(", ");
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
      <img
        className="cast-img"
        src={`${def.file}-${def.widths.at(-1)}.webp`}
        width={def.widths.at(-1)}
        height={Math.round((def.widths.at(-1)! * h) / w)}
        alt=""
        decoding="async"
        loading="lazy"
        draggable={false}
        style={{ left: pct(x), top: pct(y), width: pct(w), height: pct(h) }}
      />
    </picture>
  );
}

/** a part and, inside it, its children (in the rig's draw order) */
function PartNode({ who, set, id, props, sizes, refs, actor }: { who: CastId; set: RigSet; id: string; props: PropId[]; sizes: string; refs: Map<string, HTMLElement>; actor: string }) {
  const parts = CAST[who][set];
  const def = parts[id];
  const parentZ = def.parent ? parts[def.parent].z : 0;
  const isProp = (PROPS as string[]).includes(id);
  const children = Object.entries(parts)
    .filter(([cid, p]) => p.parent === id && (!(PROPS as string[]).includes(cid) || props.includes(cid as PropId)))
    .sort((a, b) => a[1].z - b[1].z);
  // a held prop turns about the grip (it is kept level), a part about its joint
  const origin = isProp && def.grip ? def.grip : def.pivot;
  const style: CSSProperties = { zIndex: def.parent ? def.z - parentZ : undefined, transformOrigin: `${pct(origin[0])} ${pct(origin[1])}` };
  return (
    <div
      className={isProp ? "cast-part cast-prop" : "cast-part"}
      data-part={id}
      style={style}
      ref={(el) => {
        if (el) refs.set(`${actor}:${set}:${id}`, el);
      }}
    >
      <PartImage def={def} sizes={sizes} />
      {children.map(([cid]) => (
        <PartNode key={cid} who={who} set={set} id={cid} props={props} sizes={sizes} refs={refs} actor={actor} />
      ))}
    </div>
  );
}

export type ActorSpec = {
  id: string;
  who: CastId;
  sets: RigSet[];
  props?: PropId[];
  /** the largest scale it is drawn at, for the image sizes */
  scale?: number;
  /** an extra element carried in the front hand (e.g. the birthday cake), placed by the caller */
  carry?: ReactNode;
  /** the sub-layer it is drawn in (a clipped one: behind a counter, through a window) */
  layer?: string;
  className?: string;
  data?: Record<string, string | number | undefined>;
};

/** An actor's markup. Its pose is written by the scene's frame loop (applyPose), never by React. */
export function Actor({ spec, refs }: { spec: ActorSpec; refs: Map<string, HTMLElement> }) {
  const props = spec.props ?? [];
  const scale = spec.scale ?? 1;
  // a part is drawn at about scale × its width × (stage / 2048): 780px stages on desktop, 390px on phones
  const sizes = `(max-width: 767px) ${Math.ceil(390 * 0.5 * scale)}px, ${Math.ceil(780 * 0.5 * scale)}px`;
  const dataAttrs = Object.fromEntries(Object.entries(spec.data ?? {}).map(([k, v]) => [`data-${k}`, v]));
  return (
    <div
      className={`cast-actor ${spec.className ?? ""}`}
      data-actor={spec.id}
      data-who={spec.who}
      {...dataAttrs}
      ref={(el) => {
        if (el) refs.set(`${spec.id}:actor`, el);
      }}
    >
      {spec.sets.map((set) => (
        <div
          key={set}
          className="cast-set"
          data-set={set}
          ref={(el) => {
            if (el) refs.set(`${spec.id}:${set}`, el);
          }}
        >
          <PartNode who={spec.who} set={set} id="torso" props={props} sizes={sizes} refs={refs} actor={spec.id} />
        </div>
      ))}
      {spec.carry}
    </div>
  );
}

const PARTS: PartId[] = ["torso", "head", "upper-arm-front", "forearm-hand-front", "upper-arm-back", "forearm-hand-back", "thigh-front", "shin-foot-front", "thigh-back", "shin-foot-back"];

/** Write one frame of an actor to its elements (transforms and opacity only). */
export function applyPose(refs: Map<string, HTMLElement>, spec: ActorSpec, pose: Pose) {
  const actor = refs.get(`${spec.id}:actor`);
  if (!actor) return;
  const fx = pose.face;
  const tx = pose.x - fx * 512 * pose.s;
  const ty = pose.y - 900 * pose.s - (pose.lift ?? 0) * pose.s;
  actor.style.transform = `translate(${pct(tx)}, ${pct(ty)}) scale(${(fx * pose.s).toFixed(4)}, ${pose.s.toFixed(4)})`;
  actor.style.opacity = String(pose.opacity ?? 1);
  if (pose.z !== undefined) actor.style.zIndex = String(Math.round(pose.z));
  const seat = pose.seat ?? 0;
  for (const set of spec.sets) {
    const el = refs.get(`${spec.id}:${set}`);
    if (el) el.style.opacity = String(spec.sets.length === 1 ? 1 : set === "seat" ? seat : 1 - seat);
    for (const id of PARTS) {
      const part = refs.get(`${spec.id}:${set}:${id}`);
      if (part) part.style.transform = `rotate(${(pose.angles?.[id] ?? 0).toFixed(2)}deg)`;
    }
    // what the hand holds stays level: it turns back by the arm's (and the body's) own angles
    const a = pose.angles ?? {};
    const level = -((a.torso ?? 0) + (a["upper-arm-front"] ?? 0) + (a["forearm-hand-front"] ?? 0));
    for (const prop of spec.props ?? []) {
      const el2 = refs.get(`${spec.id}:${set}:${prop}`);
      if (!el2) continue;
      el2.style.opacity = pose.prop === prop ? "1" : "0";
      el2.style.transform = `rotate(${level.toFixed(2)}deg)`;
    }
  }
}

/** A scene prop from the round-16 set, on the 2048 x 1365 canvas. */
export function SceneProp({ id, className = "", style, on = true, children }: { id: string; className?: string; style?: CSSProperties; on?: boolean; children?: ReactNode }) {
  const prop = SCENE_PROPS[id];
  const [x, y, w, h] = prop.box;
  const srcSet = (ext: string) => prop.widths.map((width) => `${prop.file}-${width}.${ext} ${width}w`).join(", ");
  const sizes = `(max-width: 767px) ${Math.ceil((390 * w) / 2048)}px, ${Math.ceil((780 * w) / 2048)}px`;
  return (
    <div
      className={`pscene-layer cast-sceneprop ${className}`}
      data-prop={id}
      data-on={on || undefined}
      style={{ left: `${(x / 2048) * 100}%`, top: `${(y / 1365) * 100}%`, width: `${(w / 2048) * 100}%`, height: `${(h / 1365) * 100}%`, ...style }}
    >
      <picture>
        <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
        <img src={`${prop.file}-${prop.widths.at(-1)}.webp`} width={prop.widths.at(-1)} height={Math.round((prop.widths.at(-1)! * h) / w)} alt="" loading="lazy" decoding="async" draggable={false} />
      </picture>
      {children}
    </div>
  );
}

/**
 * The scene's clock: one requestAnimationFrame loop, running only while the scene is on screen (and the tab
 * visible). `frame(t)` gets seconds since the scene started and writes every actor. Reduced motion: one
 * frame, at rest.
 */
export function useSceneLoop(target: React.RefObject<HTMLElement | null>, frame: (t: number, still: boolean) => void) {
  const frameRef = useRef(frame);
  useEffect(() => {
    frameRef.current = frame;
  });
  useEffect(() => {
    const el = target.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    if (still) {
      frameRef.current(0, true);
      el.setAttribute("data-loop", "still");
      return;
    }
    let raf = 0;
    let visible = false;
    let paused = 0;
    let pausedAt = 0;
    const tick = (now: number) => {
      frameRef.current((now - start - paused) / 1000, false);
      raf = requestAnimationFrame(tick);
    };
    const run = (on: boolean) => {
      if (on && !raf) {
        if (pausedAt) paused += performance.now() - pausedAt;
        pausedAt = 0;
        raf = requestAnimationFrame(tick);
        el.setAttribute("data-loop", "on");
      } else if (!on && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        pausedAt = performance.now();
        el.setAttribute("data-loop", "paused");
      }
    };
    frameRef.current(0, false);
    const io = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      run(visible && !document.hidden);
    });
    io.observe(el);
    const onVis = () => run(visible && !document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      cancelAnimationFrame(raf);
    };
  }, [target]);
}
