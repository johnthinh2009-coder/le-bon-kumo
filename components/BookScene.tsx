import type { CSSProperties, ReactNode } from "react";
import data from "@/content/book-scenes.json";
import { CateringCast, FunctionCast, TableCast } from "@/components/BookCast";

/**
 * The Book page's scenes: one painting per tab (Codex, round 15; scripts/build-book-scenes.mjs), stacked
 * from aligned layers on one aspect-locked stage (2048 x 1365), with a living cut-out cast over it (round 16,
 * components/BookCast.tsx):
 *  - table (1-8 guests): the café corner; the guests walk in and sit, idle, walk out; the steam over the cups.
 *  - function (9-40): the party room; 2-6 groups by the count (9-12: 2, 13-20: 3, 21-28: 4, 29-34: 5,
 *    35-40: 6); dancing, toasts, and for a birthday the cake carried in.
 *  - catering: the prep counter; the boards follow the platters (1-4), the box stacks the people (1-3);
 *    the chef works on; delivery: the van comes and goes; pick-up: guests collect their boxes.
 * The room itself is gently alive (CSS loops): the pendants sway, the steam drifts, a cream light breathes,
 * the stage drifts ±6px. Phones: the same scene, about 260px tall. Reduced motion: still.
 */

export type SceneKind = "table" | "function" | "catering";
type Layer = { file: string; widths: number[]; width: number; height: number; box: { x: number; y: number; w: number; h: number } };
// (the table also lists its seats, as boxes only: components/BookCast.tsx places the cast from them)
const SCENES = data.scenes as unknown as Record<SceneKind, Record<string, Layer>>;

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
        <Paint scene="table" id="steam" on={shown >= 2} className="pscene-steam" />
        <TableCast count={shown} done={done} />
      </>
    );
  } else if (kind === "function") {
    shown = groupsFor(count);
    const birthday = /birthday/i.test(occasion);
    layers = <FunctionCast groups={shown} birthday={birthday} />;
  } else {
    shown = Math.max(1, Math.min(4, boards));
    const delivery = method === "delivery";
    const stacks = boxesFor(count);
    layers = (
      <>
        {[1, 2, 3, 4].map((n) => (
          <Paint key={n} scene="catering" id={`board-${n}`} on={n <= shown} />
        ))}
        {[1, 2, 3].map((n) => (
          <Paint key={n} scene="catering" id={`boxes-${n}`} on={n <= stacks} />
        ))}
        <CateringCast delivery={delivery} />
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
