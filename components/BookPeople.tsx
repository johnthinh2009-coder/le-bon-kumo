import type { CSSProperties } from "react";
import people from "@/content/book-people.json";

/**
 * One person per guest on the Book page's function and catering scenes (the table has its own painted
 * guests). Each person is a still figure from the round-16 cast, assembled at rest (scripts/build-people.mjs:
 * no joints move), set into a fixed slot of the 2048 x 1365 painting: feet on the floor (or the seat),
 * sized by depth, facing into the room. Whatever stands behind something (the table, a chair back, the
 * café's wall under the window) is cut at that line, so nobody floats or stands through furniture.
 * Slots are filled in order, one per click; past the slots, a smaller, paler back row (to 40 in all).
 */

type Figure = { file: string; widths: number[]; box: number[]; bands: Array<number[] | null> };
const PEOPLE = people as Record<string, Figure>;
const CYCLE = ["G1", "G2", "G3", "G4", "G5", "G6"];

/** a slot: the feet at (x, y), the scale, the way it faces, sitting or standing, and the line it is cut at */
export type Slot = { x: number; y: number; s: number; face: 1 | -1; set: "stand" | "seat"; hold?: "wine-glass" | "plate-cake-slice" | "box-stack" | null; cut?: number; row: string; back?: boolean };

/* ── the party room (round-15 function base): a long dressed table, its chairs, the gift table ── */
const FN_SCALE = (y: number) => 0.43 + (y - 884) * 0.0013;
const TABLE_TOP = 893; // the tablecloth's top edge: anyone behind the table is cut here
const CHAIR_TOP = 952; // the front chairs' backs: anyone sitting in them is cut here
const fnSeat = (x: number, front: boolean, face: 1 | -1): Slot =>
  front
    ? { x, y: 1219, s: FN_SCALE(1219), face, set: "seat", hold: "wine-glass", cut: CHAIR_TOP, row: "front-seats" }
    : { x, y: 965, s: 0.425, face, set: "seat", hold: "wine-glass", cut: TABLE_TOP, row: "behind" };
const fnStand = (x: number, y: number, face: 1 | -1, row: string, hold: Slot["hold"] = "wine-glass"): Slot => ({ x, y, s: FN_SCALE(y), face, set: "stand", hold, row });
/** standing behind the table: the floor there is hidden by the cloth, so only the upper body shows */
const fnBehind = (x: number, face: 1 | -1, hold: Slot["hold"] = "wine-glass"): Slot => ({ x, y: 1000, s: 0.43, face, set: "stand", hold, cut: TABLE_TOP, row: "behind" });
export const FUNCTION_SLOTS: Slot[] = [
  fnSeat(786, true, 1),
  fnSeat(1256, true, -1),
  fnSeat(824, false, 1),
  fnSeat(1204, false, -1),
  fnStand(190, 1310, 1, "front-left"),
  fnStand(1860, 1310, -1, "front-right", "plate-cake-slice"),
  fnSeat(556, true, 1),
  fnSeat(1492, true, -1),
  fnSeat(638, false, 1),
  fnSeat(1386, false, -1),
  fnBehind(1030, 1, "plate-cake-slice"),
  fnStand(1835, 1030, -1, "end-right"),
  fnStand(300, 1030, 1, "end-left", "plate-cake-slice"),
  fnBehind(470, 1),
  fnBehind(1520, -1, "plate-cake-slice"),
  fnStand(1680, 950, -1, "gift-table"),
  fnStand(140, 950, 1, "window"),
  fnStand(250, 1150, 1, "mid-left", "plate-cake-slice"),
  fnStand(1800, 1150, -1, "mid-right"),
];
/** past these: a smaller, paler back row, heads and shoulders above the table, and along the walls */
export const FUNCTION_BACK: Slot[] = [
  ...Array.from({ length: 17 }, (_, k): Slot => ({ x: 400 + k * 77, y: 1000, s: 0.28, face: k % 2 ? -1 : 1, set: "stand", hold: k % 3 ? "wine-glass" : null, cut: TABLE_TOP, row: "back", back: true })),
  ...[170, 270, 1800, 1900].map((x, i): Slot => ({ x, y: 912, s: 0.3, face: i < 2 ? 1 : -1, set: "stand", hold: i % 2 ? "plate-cake-slice" : "wine-glass", row: "back-wall", back: true })),
];

/* ── the kitchen (round-15 catering base): the guests gather outside, seen through the window ── */
const WINDOW_BOTTOM = 926; // the window's bottom frame: below it, the café's wall
const catStand = (x: number, y: number, s: number, i: number, row: string, back = false): Slot => ({ x, y, s, face: x < 1572 ? 1 : -1, set: "stand", hold: i % 3 === 2 ? "box-stack" : null, cut: WINDOW_BOTTOM, row, back });
export const CATERING_SLOTS: Slot[] = [
  // on the pavement, close to the window
  ...[1170, 1915, 1290, 1795, 1410, 1675, 1530, 1230, 1855, 1350, 1735, 1470, 1615].map((x, i) => catStand(x, 925, 0.215, i, "pavement")),
  // along the fence across the road
  ...[1615, 1675, 1735, 1795, 1855, 1915, 1500].map((x, i) => catStand(x, 760, 0.13, i, "fence")),
];
/** past 20: a smaller, paler row further along the fence */
export const CATERING_BACK: Slot[] = [
  ...Array.from({ length: 13 }, (_, k) => catStand(1160 + k * 31, 742, 0.11, k, "fence-back", true)),
  ...[1600, 1645, 1705, 1765, 1825, 1885, 1950].map((x, i) => catStand(x, 742, 0.11, i, "fence-back", true)),
];
/** the rows past the van (it parks in front of them) and the ones in front of it */
export const isFar = (slot: Slot) => slot.y < 851;

/** where a slot's figure sits on the canvas, in canvas px (and the box it covers) */
export function placement(slot: Slot, who: string) {
  const fig = PEOPLE[`${who}-${slot.set}${slot.hold ? `-${slot.hold}` : ""}`];
  const [bx, by, bw, bh] = fig.box;
  const w = bw * slot.s;
  const h = bh * slot.s;
  const left = slot.face === 1 ? slot.x + (bx - 512) * slot.s : slot.x - (bx + bw - 512) * slot.s;
  const top = slot.y + (by - 900) * slot.s;
  // what shows: the bands above the line it is cut at, and how wide the figure is there
  const bottom = slot.cut !== undefined ? Math.min(top + h, slot.cut) : top + h;
  let a = Infinity;
  let b = -Infinity;
  fig.bands.forEach((band, k) => {
    if (!band || top + (k * h) / fig.bands.length >= bottom) return;
    const [x0, x1] = slot.face === 1 ? band : [bw - band[1], bw - band[0]];
    a = Math.min(a, left + x0 * slot.s);
    b = Math.max(b, left + x1 * slot.s);
  });
  return { fig, left, top, w, h, shows: { left: a, right: b, top, bottom } };
}

/** the slots for `n` guests: the first ones in order, then the back row, at most 40 */
export function slotsFor(n: number, slots: Slot[], back: Slot[]) {
  return [...slots, ...back].slice(0, Math.max(0, Math.min(40, n)));
}

export function Person({ slot, index, on }: { slot: Slot; index: number; on: boolean }) {
  const who = CYCLE[index % CYCLE.length];
  const { fig, left, top, w, h } = placement(slot, who);
  const srcSet = (ext: string) => fig.widths.map((width) => `${fig.file}-${width}.${ext} ${width}w`).join(", ");
  const sizes = `(max-width: 767px) ${Math.ceil((390 * w) / 2048)}px, ${Math.ceil((780 * w) / 2048)}px`;
  // cut at the line it stands behind (in its own box: % from the bottom)
  const cut = slot.cut !== undefined && slot.cut < top + h ? Math.max(0, ((top + h - slot.cut) / h) * 100) : 0;
  const style: CSSProperties = {
    left: `${(left / 2048) * 100}%`,
    top: `${(top / 1365) * 100}%`,
    width: `${(w / 2048) * 100}%`,
    height: `${(h / 1365) * 100}%`,
    zIndex: Math.round(slot.y),
    ...(cut > 0 ? { clipPath: `inset(-2% -2% ${cut.toFixed(2)}% -2%)` } : {}),
  };
  return (
    <div className="pscene-layer pscene-person" data-on={on || undefined} data-person={on || undefined} data-slot={index} data-row={slot.row} data-back={slot.back || undefined} style={style}>
      <picture style={slot.face === -1 ? { transform: "scaleX(-1)" } : undefined}>
        <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
        <img src={`${fig.file}-${fig.widths.at(-1)}.webp`} width={fig.widths.at(-1)} height={Math.round((fig.widths.at(-1)! * fig.box[3]) / fig.box[2])} alt="" loading="lazy" decoding="async" draggable={false} />
      </picture>
    </div>
  );
}

/** every slot drawn (so a new guest only fades in), the first `n` on */
export function Crowd({ n, slots, back, only }: { n: number; slots: Slot[]; back: Slot[]; only?: (slot: Slot) => boolean }) {
  const all = [...slots, ...back];
  const shown = Math.max(0, Math.min(40, n));
  return (
    <>
      {all.map((slot, i) => (only && !only(slot) ? null : <Person key={i} slot={slot} index={i} on={i < shown} />))}
    </>
  );
}
