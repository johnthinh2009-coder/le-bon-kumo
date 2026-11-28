import type { CSSProperties, ReactNode } from "react";
import data from "@/content/book-scenes.json";

/**
 * The Book page's scenes: one painting per tab, in the footer illustration's style (Codex, round 15;
 * scripts/build-book-scenes.mjs), delivered as aligned layers and stacked here on one aspect-locked stage
 * (2048 x 1365). Each layer is placed from its own box, in % of the canvas, so they sit exactly in place.
 *  - table (1-8 guests): the café corner; guest-1 … guest-n are seated in order, new ones fade and rise
 *    8px in (400ms), removed ones fade out; the steam over the cups.
 *  - function (9-40): the party room; groups appear as the count grows (9-12: 2, 13-20: 3, 21-28: 4,
 *    29-34: 5, 35-40: 6); a birthday brings the cake, any other occasion a raised glass.
 *  - catering: the prep counter; the boards follow the platters (1-4), the box stacks the people (1-3);
 *    delivery shows the van outside (Le Bon's emblem in its blank logo circle), pick-up the hand-over at
 *    the counter; the barista is always there.
 * Always gently alive (CSS loops, seamless): the pendants sway ±1.2°, the steam drifts up and fades, a
 * cream light breathes (0 → 6%), each guest or group breathes (±1px, 1.003), the whole stage drifts ±6px.
 * On submit: the table's guests lift 2px together; the cake or the glass pulses once; the van drives off
 * (or the hand-over completes). Phones: the same scene, about 260px tall. Reduced motion: still.
 */

export type SceneKind = "table" | "function" | "catering";
type Layer = { file: string; widths: number[]; width: number; height: number; box: { x: number; y: number; w: number; h: number } };
const SCENES = data.scenes as Record<SceneKind, Record<string, Layer>>;

/** how many function groups a party of `count` fills */
export const groupsFor = (count: number) => (count <= 12 ? 2 : count <= 20 ? 3 : count <= 28 ? 4 : count <= 34 ? 5 : 6);
/** catering: box stacks for `people` */
export const boxesFor = (people: number) => (people >= 50 ? 3 : people >= 30 ? 2 : 1);

function Paint({
  scene,
  id,
  on = true,
  className = "",
  style,
  eager,
  children,
}: {
  scene: SceneKind;
  id: string;
  on?: boolean;
  className?: string;
  style?: CSSProperties;
  eager?: boolean;
  children?: ReactNode;
}) {
  const layer = SCENES[scene][id];
  const { x, y, w, h } = layer.box;
  const srcSet = (ext: string) => layer.widths.map((width) => `${layer.file}-${width}.${ext} ${width}w`).join(", ");
  // the layer's share of the stage: about 780px wide on desktop, 390px on phones
  const sizes = `(max-width: 767px) ${Math.ceil(3.9 * w)}px, ${Math.ceil(7.8 * w)}px`;
  return (
    <div
      className={`pscene-layer ${className}`}
      data-layer={id}
      data-on={on || undefined}
      style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, ...style }}
    >
      <picture>
        <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
        <img src={`${layer.file}-${layer.width}.webp`} width={layer.width} height={layer.height} alt="" loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} />
      </picture>
      {children}
    </div>
  );
}

/** a small, steady phase offset per layer for the breathing loops */
const breathe = (i: number): CSSProperties => ({ ["--breath" as string]: `${5 + ((i * 7) % 5) * 0.5}s`, ["--phase" as string]: `${-((i * 1.3) % 5).toFixed(1)}s` });

export function BookScene({
  kind,
  count,
  done = false,
  occasion = "",
  boards = 1,
  method = "pick-up",
  caption,
  label,
  testId,
}: {
  kind: SceneKind;
  /** guests (table / function) or people (catering) */
  count: number;
  /** the request was sent */
  done?: boolean;
  /** function: a birthday brings the cake; anything else, a raised glass */
  occasion?: string;
  /** catering: how many platters are on the order, and how they travel */
  boards?: number;
  method?: "pick-up" | "delivery";
  caption?: string;
  label: string;
  testId?: string;
}) {
  let layers: ReactNode;
  let shown = 0;
  if (kind === "table") {
    shown = Math.max(1, Math.min(8, count));
    // the nearest guests (1, 2) are drawn last, over the ones further down the table
    layers = (
      <>
        <Paint scene="table" id="pendant-1" className="pscene-sway" />
        <Paint scene="table" id="pendant-2" className="pscene-sway pscene-sway--b" />
        {[8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
          <Paint key={n} scene="table" id={`guest-${n}`} on={n <= shown} className="pscene-guest pscene-breathe" style={breathe(n)} />
        ))}
        <Paint scene="table" id="steam" on={shown >= 2} className="pscene-steam" />
      </>
    );
  } else if (kind === "function") {
    shown = groupsFor(count);
    const birthday = /birthday/i.test(occasion);
    const group = (n: number) => <Paint key={n} scene="function" id={`group-${n}`} on={n <= shown} className="pscene-guest pscene-breathe" style={breathe(n)} />;
    layers = (
      <>
        {[1, 2, 3, 4].map(group)}
        <Paint scene="function" id="toast" on={!birthday} className="pscene-moment" />
        <Paint scene="function" id="cake" on={birthday} className="pscene-moment" />
        {[5, 6].map(group)}
      </>
    );
  } else {
    shown = Math.max(1, Math.min(4, boards));
    const delivery = method === "delivery";
    const stacks = boxesFor(count);
    layers = (
      <>
        <Paint scene="catering" id="van" on={delivery} className="pscene-van">
          {/* the van's logo circle was painted blank: Le Bon's own emblem goes in it (public/brand) */}
          <span className="pscene-van-logo mark mark-emblem" data-testid="van-logo" />
        </Paint>
        <Paint scene="catering" id="staff" className="pscene-breathe" style={breathe(1)} />
        {[1, 2, 3, 4].map((n) => (
          <Paint key={n} scene="catering" id={`board-${n}`} on={n <= shown} />
        ))}
        {[1, 2, 3].map((n) => (
          <Paint key={n} scene="catering" id={`boxes-${n}`} on={n <= stacks} />
        ))}
        <Paint scene="catering" id="handover" on={!delivery} className="pscene-handover pscene-breathe" style={breathe(2)} />
      </>
    );
  }
  return (
    <figure className="pscene" role="img" aria-label={label} data-testid={testId} data-kind={kind} data-shown={shown} data-done={done || undefined}>
      <div className="pscene-stage">
        <Paint scene={kind} id="base" className="pscene-base" eager />
        {layers}
        <div className="pscene-light" />
      </div>
      {caption && (
        <figcaption className="pscene-caption" aria-hidden="true" data-testid="scene-caption">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
