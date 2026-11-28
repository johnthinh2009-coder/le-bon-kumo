"use client";

import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Actor, type ActorSpec, type CastId, type Pose, SceneProp, applyPose, setBox, useSceneLoop } from "@/components/Cast";
import scenes from "@/content/book-scenes.json";
import { type Angles, type Idle, STRIDE, along, assemble, clamp, clap, dance, ease, eat, lerp, mingle, pulse, seated, stand, toast, walk } from "@/lib/cast-motion";

/**
 * The living cast over the round-15 paintings (components/Cast.tsx draws and poses the characters):
 *  - TableCast: a seat per guest (1-8). One more guest: the next cast member walks in from the right (a walk
 *    cycle), reaches the seat, turns and sits (the seated set eases in) and the chair's back covers them; one
 *    fewer: they stand and walk out. Seated, each loops an idle (a sip, a chat, a laugh). Every 10s the
 *    barista walks past with a tray and back.
 *  - FunctionCast: guests arrive in small groups through the doors on the left as the count grows; a pair
 *    dances on the floor, others chat with glasses (a toast every 6s: the glasses go up together), two eat
 *    cake. A birthday: the barista carries the cake in, the candles flicker, everyone claps, then the slices
 *    go round. Any other occasion: one guest raises a toast and the room follows.
 *  - CateringCast: the chef assembles platters at the counter, non-stop. Delivery: the van drives in and
 *    parks, the driver loads the boxes, the van drives off and comes back. Pick-up: a guest comes to the
 *    counter, the barista hands over the boxes, they leave, the next one comes.
 * One frame loop per scene, only while it is on screen; at most ~10 figures move (fewer on phones).
 * Reduced motion: everyone at rest.
 */

const CANVAS = { w: 2048, h: 1365 };
type Box = { x: number; y: number; w: number; h: number };
const layerBox = (scene: "table" | "function" | "catering", id: string): Box => {
  const b = (scenes.scenes as Record<string, Record<string, { box: Box }>>)[scene][id].box;
  return { x: (b.x / 100) * CANVAS.w, y: (b.y / 100) * CANVAS.h, w: (b.w / 100) * CANVAS.w, h: (b.h / 100) * CANVAS.h };
};

const phoneQ = {
  subscribe: (fn: () => void) => {
    const m = window.matchMedia("(max-width: 767px)");
    m.addEventListener("change", fn);
    return () => m.removeEventListener("change", fn);
  },
  get: () => window.matchMedia("(max-width: 767px)").matches,
};
const usePhone = () => useSyncExternalStore(phoneQ.subscribe, phoneQ.get, () => false);

type Put = (spec: ActorSpec, pose: Pose) => void;
/** marks an actor's state on its element (arriving, seated, leaving, gone …) */
type Mark = (id: string, state: string) => void;
type Frame = (t: number, still: boolean, put: Put, mark: Mark) => void;

/** The scene's actors and their frame function, wired to one loop. Actors with a `layer` are drawn in that
 *  sub-layer (each with its own clip), the others on top. */
function CastLayer({
  specs,
  frame,
  children,
  layers = {},
  testId,
}: {
  specs: ActorSpec[];
  frame: Frame;
  children?: ReactNode;
  layers?: Record<string, { style?: CSSProperties; children?: ReactNode }>;
  testId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => new Map<string, HTMLElement>(), []);
  useSceneLoop(ref, (t, still) =>
    frame(
      t,
      still,
      (spec, pose) => applyPose(refs, spec, pose),
      (id, state) => {
        const el = refs.get(`${id}:actor`);
        if (el && el.dataset.state !== state) el.dataset.state = state;
      },
    ),
  );
  return (
    <div ref={ref} className="cast-layer" data-testid={testId} aria-hidden="true">
      {Object.entries(layers).map(([name, layer]) => (
        <div key={name} className="cast-sub" data-layer-name={name} style={layer.style}>
          {layer.children}
          {specs
            .filter((spec) => spec.layer === name)
            .map((spec) => (
              <Actor key={spec.id} spec={spec} refs={refs} />
            ))}
        </div>
      ))}
      {specs
        .filter((spec) => !spec.layer)
        .map((spec) => (
          <Actor key={spec.id} spec={spec} refs={refs} />
        ))}
      {children}
    </div>
  );
}

/* ───────────────────────── the table ───────────────────────── */

const SEAT_WHO: CastId[] = ["G1", "G2", "G3", "G4", "G5", "G6", "G4", "G2"];
const SEAT_IDLE: Idle[] = ["sip", "chat", "laugh", "sip", "chat", "sip", "laugh", "chat"];
const HORIZON = 551; // where the table's perspective vanishes (the seats' sizes against their depth)
/** where newcomers come in, and the aisle they walk up: the window side for the left-hand seats, the
 *  right-hand side for the others */
const ENTRY = { left: { x: -260, y: 1340, aisle: 330 }, right: { x: 2300, y: 1340, aisle: 1860 } };
const WALK_SPEED = 560; // canvas px per second
const SIT = 0.5;

type SeatState = { state: "arrive" | "seated" | "leave"; t0: number };

function seatGeometry(n: number) {
  const who = SEAT_WHO[n - 1];
  const g = layerBox("table", `guest-${n}`);
  const sb = setBox(who, "seat");
  const s = (g.h / sb.h) * 0.97;
  const face = n % 2 ? 1 : -1;
  const y = g.y + g.h;
  const x = g.x + g.w / 2 - face * (sb.cx - 512) * s;
  return { who, s, face, x, y };
}

export function TableCast({ count, done }: { count: number; done: boolean }) {
  const phone = usePhone();
  const seats = useMemo(() => [1, 2, 3, 4, 5, 6, 7, 8].map(seatGeometry), []);
  const shown = Math.max(1, Math.min(8, count));
  // on arrival at the page the guests are already seated (set at the first render, before any frame)
  const [initial] = useState(() => new Map<number, SeatState>(Array.from({ length: shown }, (_, i) => [i + 1, { state: "seated", t0: -10 }])));
  const state = useRef(initial);
  const clock = useRef(0);
  // newcomers come in one after another, 0.9s apart, however fast the count goes up
  const nextIn = useRef(0);

  // the guests at the table follow the count: newcomers walk in one after another, leavers walk out
  useEffect(() => {
    const map = state.current;
    let k = 0;
    for (let n = 1; n <= 8; n++) {
      const cur = map.get(n);
      if (n <= shown && (!cur || cur.state === "leave")) {
        const t0 = Math.max(clock.current, nextIn.current);
        nextIn.current = t0 + 0.9;
        map.set(n, { state: "arrive", t0 });
      }
    }
    k = 0;
    for (let n = 8; n >= 1; n--) {
      const cur = map.get(n);
      if (n > shown && cur && cur.state !== "leave") map.set(n, { state: "leave", t0: clock.current + k++ * 0.35 });
    }
  }, [shown]);

  const specs: ActorSpec[] = useMemo(
    () => [
      ...seats.map((g, i): ActorSpec => ({ id: `seat-${i + 1}`, who: g.who, sets: ["stand", "seat"], props: ["cup"], scale: g.s * 1.4, className: "cast-guest", data: { seat: i + 1 } })),
      { id: "tray", who: "S1", sets: ["stand"], props: ["platter"], scale: 1.2, className: "cast-staff" },
    ],
    [seats],
  );

  const frame: Frame = (t, still, put, mark) => {
    clock.current = t;
    seats.forEach((g, i) => {
      const n = i + 1;
      const id = `seat-${n}`;
      const spec = specs[i];
      const st = state.current.get(n);
      const idleOn = !still && (!phone || n <= 4);
      const idle = seated(SEAT_IDLE[i], idleOn ? t : 0, n * 1.3);
      const sitPose: Pose = { x: g.x, y: g.y, s: g.s, face: g.face, seat: 1, angles: idle.angles, lift: idle.lift + (done ? 2 : 0), prop: "cup", z: g.y };
      if (!st || (still && st.state === "leave")) {
        put(spec, { ...sitPose, opacity: 0 });
        mark(id, "gone");
        return;
      }
      if (st.state === "seated" || still) {
        put(spec, sitPose);
        mark(id, "seated");
        return;
      }
      // the walk: in from the side, up the aisle to the seat's row, then across to the chair. It narrows
      // into the room, and the nearer chairs and guests stay in front (depth-sorted by the feet)
      const side = g.face === 1 ? ENTRY.left : ENTRY.right;
      const a = { x: side.aisle, y: g.y };
      const l1 = Math.hypot(a.x - side.x, a.y - side.y);
      const l2 = Math.abs(g.x - a.x);
      const length = l1 + l2;
      const scaleAt = (y: number) => Math.max(g.s * 0.6, (g.s * (y - HORIZON)) / (g.y - HORIZON));
      const point = (d: number) => (d <= l1 ? { x: lerp(side.x, a.x, d / l1), y: lerp(side.y, a.y, d / l1), dir: Math.sign(a.x - side.x) || 1 } : { x: lerp(a.x, g.x, (d - l1) / (l2 || 1)), y: g.y, dir: Math.sign(g.x - a.x) || 1 });
      const walking = (d: number, inward: boolean): Pose => {
        const p = point(d);
        const w = walk((d / STRIDE) * Math.PI * 2);
        return { x: p.x, y: p.y, s: scaleAt(p.y), face: inward ? p.dir : -p.dir, seat: 0, angles: w.angles, lift: w.lift, prop: null, z: p.y + 0.5 };
      };
      const atSeatFace = Math.sign(g.x - a.x) || 1;
      if (st.state === "arrive") {
        if (t < st.t0) {
          put(spec, { ...walking(0, true), opacity: 0 });
          mark(id, "arriving");
          return;
        }
        const path = along(t, st.t0, length, WALK_SPEED);
        if (!path.done) {
          put(spec, { ...walking(path.d, true), opacity: clamp((t - st.t0) / 0.25) });
          mark(id, "arriving");
          return;
        }
        // at the chair: turn and sit (the seated set eases in)
        const u = ease((t - st.t0 - length / WALK_SPEED) / SIT);
        put(spec, { ...sitPose, seat: u, face: lerp(atSeatFace, g.face, u), angles: u < 1 ? stand(t) : idle.angles });
        if (u >= 1) state.current.set(n, { state: "seated", t0: st.t0 });
        mark(id, u >= 1 ? "seated" : "sitting");
        return;
      }
      // leaving: stand up, then walk out
      if (t < st.t0) {
        put(spec, sitPose);
        mark(id, "seated");
        return;
      }
      const up = ease((t - st.t0) / SIT);
      if (up < 1) {
        put(spec, { ...sitPose, seat: 1 - up, face: lerp(g.face, -atSeatFace, up), angles: stand(t) });
        mark(id, "leaving");
        return;
      }
      const path = along(t, st.t0 + SIT, length, WALK_SPEED);
      put(spec, { ...walking(length - path.d, false), opacity: 1 - clamp((path.u - 0.85) / 0.15) });
      if (path.done) {
        state.current.delete(n);
        mark(id, "gone");
      } else mark(id, "leaving");
    });
    // the barista with a tray: past the table and back, every 10s (not on phones)
    const tray = specs[8];
    if (still || phone) {
      put(tray, { x: -400, y: 1150, s: 1, face: 1, opacity: 0 });
      mark("tray", "away");
      return;
    }
    const c = t % 10;
    const y = 1150;
    const s = (1.29 * (y - HORIZON)) / (1242 - HORIZON);
    const hold: Angles = { "upper-arm-front": -22, "forearm-hand-front": -78 };
    if (c < 4) {
      const w = walk(((c * 300) / STRIDE) * Math.PI * 2);
      put(tray, { x: lerp(2300, 1100, c / 4), y, s, face: -1, angles: { ...w.angles, ...hold }, lift: w.lift, prop: "platter", z: y });
      mark("tray", "walking");
    } else if (c < 4.8) {
      put(tray, { x: 1100, y, s, face: lerp(-1, 1, ease((c - 4) / 0.8)), angles: { ...stand(t), ...hold }, prop: "platter", z: y });
      mark("tray", "turning");
    } else if (c < 8.8) {
      const w = walk((((c - 4.8) * 300) / STRIDE) * Math.PI * 2);
      put(tray, { x: lerp(1100, 2300, (c - 4.8) / 4), y, s, face: 1, angles: { ...w.angles, ...hold }, lift: w.lift, prop: "platter", z: y });
      mark("tray", "walking");
    } else {
      put(tray, { x: 2400, y, s, face: 1, opacity: 0 });
      mark("tray", "away");
    }
  };

  return (
    <CastLayer specs={specs} frame={frame} testId="table-cast">
      {/* the chairs' backs, over whoever sits in them */}
      {seats.map((g, i) => (
        <SceneProp key={i} id={`table-chair-front-${i + 1}`} className="cast-chair" style={{ zIndex: Math.round(g.y) + 1 }} />
      ))}
    </CastLayer>
  );
}

/* ───────────────────────── the function ───────────────────────── */

const FN_SCALE = (y: number) => 0.43 + (y - 884) * 0.0013;
type Slot = { x: number; y: number; face: number; who: CastId; role: "dance" | "chat" | "eat" | "toaster" };
const FN_SLOTS: Slot[] = [
  { x: 920, y: 1300, face: 1, who: "G3", role: "dance" },
  { x: 1120, y: 1300, face: -1, who: "G4", role: "dance" },
  { x: 240, y: 1290, face: 1, who: "G1", role: "chat" },
  { x: 1820, y: 1290, face: -1, who: "G2", role: "toaster" },
  { x: 560, y: 1235, face: 1, who: "G5", role: "eat" },
  { x: 1500, y: 1235, face: -1, who: "G6", role: "eat" },
  { x: 410, y: 1335, face: 1, who: "G2", role: "chat" },
  { x: 1660, y: 1335, face: -1, who: "G1", role: "chat" },
  { x: 90, y: 1340, face: 1, who: "G6", role: "chat" },
  { x: 1960, y: 1340, face: -1, who: "G5", role: "chat" },
];
/** how many of the slots a party of `groups` fills (never more than ten moving figures; six on phones) */
export const figuresFor = (groups: number, phone: boolean) => Math.min(phone ? 6 : 10, [0, 0, 4, 6, 7, 8, 10][Math.min(6, groups)]);

export function FunctionCast({ groups, birthday }: { groups: number; birthday: boolean }) {
  const phone = usePhone();
  const count = figuresFor(groups, phone);
  // the guests already there on arrival at the page (set at the first render, before any frame)
  const [initial] = useState(() => new Map<number, number>(Array.from({ length: count }, (_, i) => [i, -100])));
  const arrived = useRef(initial);
  const clock = useRef(0);
  useEffect(() => {
    const map = arrived.current;
    let k = 0;
    for (let i = 0; i < FN_SLOTS.length; i++) {
      if (i < count && !map.has(i)) map.set(i, clock.current + Math.floor(k++ / 2) * 0.8);
      if (i >= count) map.delete(i);
    }
  }, [count]);

  const cake = useRef<HTMLDivElement>(null);
  const carried = useRef<HTMLDivElement>(null);
  const specs: ActorSpec[] = useMemo(
    () => [
      ...FN_SLOTS.map((slot, i): ActorSpec => ({ id: `fn-${i}`, who: slot.who, sets: ["stand"], props: ["wine-glass", "plate-cake-slice"], scale: FN_SCALE(slot.y) * 1.3, className: "cast-guest", data: { slot: i, role: slot.role } })),
      {
        id: "cake-carrier",
        who: "S1",
        sets: ["stand"],
        scale: 0.7,
        className: "cast-staff",
        layer: "behind-table",
        // the cake, held in front of the chest (in the character's own canvas)
        carry: (
          <div ref={carried} className="cast-carry" data-on="false">
            <SceneProp id="function-cake-candles" style={{ left: "61%", top: "29%", width: "31%", height: "33%" }} />
          </div>
        ),
      },
    ],
    [],
  );

  const frame: Frame = (t, still, put, mark) => {
    clock.current = t;
    const lt = still ? 0 : t;
    // a birthday, every 20s: the cake comes in (0-4s), everyone claps (4.4-6.8s), then the slices go round
    const b = lt % 20;
    const clapping = birthday && !still && b > 4.4 && b < 6.8;
    const slices = birthday && (still || b >= 7);
    const cakeOn = birthday && (still || (b >= 4 && b < 19.4));
    if (cake.current) cake.current.dataset.on = cakeOn ? "true" : "false";
    // any other occasion, every 6s: the toaster raises a glass, then the room
    const tc = lt % 6;
    const toaster = !birthday && !still ? pulse(tc, 0.2, 2.2) : 0;
    const room = !birthday && !still ? pulse(tc, 0.9, 2.4) : 0;
    FN_SLOTS.forEach((slot, i) => {
      const id = `fn-${i}`;
      const spec = specs[i];
      const s = FN_SCALE(slot.y);
      const at = arrived.current.get(i);
      if (at === undefined) {
        put(spec, { x: slot.x, y: slot.y, s, face: slot.face, opacity: 0 });
        mark(id, "gone");
        return;
      }
      // arriving: in through the doors on the left
      const path = along(t, at, slot.x + 260, 600);
      if (!still && !path.done) {
        const w = walk((path.d / STRIDE) * Math.PI * 2);
        put(spec, { x: lerp(-260, slot.x, path.u), y: slot.y, s, face: 1, angles: w.angles, lift: w.lift, prop: null, z: slot.y, opacity: t < at ? 0 : clamp((t - at) / 0.3) });
        mark(id, "arriving");
        return;
      }
      mark(id, "here");
      const seed = i * 1.7;
      if (slot.role === "dance") {
        const d = dance(lt, i * 0.55);
        put(spec, { x: slot.x + d.sway, y: slot.y, s, face: slot.face * d.face, angles: d.angles, lift: d.lift, prop: null, z: slot.y });
        return;
      }
      if (clapping) {
        put(spec, { x: slot.x, y: slot.y, s, face: slot.face, angles: clap(t + i * 0.05), prop: null, z: slot.y });
        return;
      }
      if (slot.role === "eat" || slices) {
        put(spec, { x: slot.x, y: slot.y, s, face: slot.face, angles: eat(lt, seed), prop: "plate-cake-slice", z: slot.y });
        return;
      }
      const raise = slot.role === "toaster" ? toaster : room;
      const base = mingle(lt, seed);
      put(spec, { x: slot.x, y: slot.y, s, face: slot.face, angles: raise > 0 ? { ...base, ...toast(raise, slot.role === "toaster") } : base, prop: "wine-glass", z: slot.y });
    });
    // the barista with the cake: in from the right to the table (behind it), then away again
    const carrier = specs[FN_SLOTS.length];
    const cy = 930;
    const cs = FN_SCALE(cy);
    const hold: Angles = { "upper-arm-front": -24, "forearm-hand-front": -80 };
    if (!birthday || still || b > 8.4) {
      put(carrier, { x: 2400, y: cy, s: cs, face: -1, opacity: 0 });
      mark("cake-carrier", "away");
      if (carried.current) carried.current.dataset.on = "false";
      return;
    }
    if (b < 4) {
      const w = walk(((b * 260) / STRIDE) * Math.PI * 2);
      put(carrier, { x: lerp(2250, 1270, b / 4), y: cy, s: cs, face: -1, angles: { ...w.angles, ...hold }, lift: w.lift, z: cy });
      mark("cake-carrier", "carrying");
      if (carried.current) carried.current.dataset.on = "true";
      return;
    }
    if (carried.current) carried.current.dataset.on = "false";
    if (b < 4.4) {
      put(carrier, { x: 1270, y: cy, s: cs, face: lerp(-1, 1, (b - 4) / 0.4), angles: stand(t), z: cy });
    } else {
      const w = walk((((b - 4.4) * 260) / STRIDE) * Math.PI * 2);
      put(carrier, { x: lerp(1270, 2250, clamp((b - 4.4) / 4)), y: cy, s: cs, face: 1, angles: w.angles, lift: w.lift, z: cy });
    }
    mark("cake-carrier", "leaving");
  };

  return (
    <CastLayer
      specs={specs}
      frame={frame}
      testId="function-cast"
      // behind the table the cloth hides the carrier's legs (the table: x 350-1690, its top edge at y 900)
      layers={{ "behind-table": { style: { clipPath: "polygon(0 0, 100% 0, 100% 100%, 82.5% 100%, 82.5% 65.9%, 17.1% 65.9%, 17.1% 100%, 0 100%)" } } }}
    >
      <SceneProp id="function-dance-floor-spot" className="cast-floor" style={{ zIndex: 1 }} />
      <div ref={cake} className="cast-cake" data-on="false" data-testid="function-cake" style={{ zIndex: 900 }}>
        <SceneProp id="function-cake-candles" />
        {/* the candles flicker */}
        <div className="cast-flames">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} style={{ left: `${((997 + i * 16) / 2048) * 100}%`, top: `${((758 + (i % 2) * 3) / 1365) * 100}%`, animationDelay: `${-i * 0.13}s` }} />
          ))}
        </div>
      </div>
    </CastLayer>
  );
}

/* ───────────────────────── catering ───────────────────────── */

const COUNTER_TOP = 955; // the prep counter's top edge, behind which the staff stand
const WINDOW_PANES = "polygon(54.2% 24.5%, 76.4% 24.5%, 76.4% 67.9%, 77.3% 67.9%, 77.3% 24.5%, 97% 24.5%, 97% 67.9%, 54.2% 67.9%)";

export function CateringCast({ delivery }: { delivery: boolean }) {
  const van = useRef<HTMLDivElement>(null);
  const parked = useRef<HTMLDivElement>(null);
  const specs: ActorSpec[] = useMemo(
    () => [
      { id: "chef", who: "S2", sets: ["stand"], scale: 1.2, className: "cast-staff", layer: "counter", data: { role: "chef" } },
      { id: "barista", who: "S1", sets: ["stand"], props: ["box-stack"], scale: 1.2, className: "cast-staff", layer: "counter", data: { role: "barista" } },
      { id: "driver", who: "S2", sets: ["stand"], props: ["box-stack"], scale: 0.3, className: "cast-staff", layer: "window", data: { role: "driver" } },
      { id: "guest-a", who: "G5", sets: ["stand"], props: ["box-stack"], scale: 1.4, className: "cast-guest", data: { role: "customer" } },
      { id: "guest-b", who: "G2", sets: ["stand"], props: ["box-stack"], scale: 1.4, className: "cast-guest", data: { role: "customer" } },
    ],
    [],
  );

  const frame: Frame = (t, still, put, mark) => {
    const lt = still ? 0 : t;
    const [chef, barista, driver, guestA, guestB] = specs;
    // the chef assembles platters, non-stop
    put(chef, { x: 690, y: 1300, s: 1.09, face: 1, angles: assemble(lt), z: 1 });
    mark("chef", "working");
    const away = (spec: ActorSpec, y = 1330) => {
      put(spec, { x: 2400, y, s: 1.25, face: -1, opacity: 0 });
      mark(spec.id, "away");
    };
    if (delivery) {
      // the van drives in and parks (0-2.4s), the driver loads the boxes, it drives off (9.2-11.6s), back at 14s
      const c = lt % 14;
      const inX = still ? 0 : c < 2.4 ? 620 * (1 - ease(c / 2.4)) : c < 9.2 ? 0 : c < 11.6 ? 700 * ease((c - 9.2) / 2.4) : 900;
      const isParked = still || (c >= 2.4 && c < 9.2);
      if (van.current) {
        van.current.style.transform = `translateX(${((inX / 2048) * 100).toFixed(3)}%)`;
        van.current.dataset.on = !isParked && inX < 900 ? "true" : "false";
      }
      if (parked.current) parked.current.dataset.on = isParked ? "true" : "false";
      const ds = 0.21;
      const dy = 851;
      if (still || c < 3 || c > 7.6) {
        put(driver, { x: 1760, y: dy, s: ds, face: -1, opacity: 0 });
        mark("driver", "away");
      } else {
        mark("driver", "loading");
        if (c < 5) {
          const w = walk((((c - 3) * 120) / STRIDE) * Math.PI * 2);
          put(driver, { x: lerp(1800, 1560, (c - 3) / 2), y: dy, s: ds, face: -1, angles: { ...w.angles, "upper-arm-front": -30, "forearm-hand-front": -70 }, lift: w.lift, prop: "box-stack", opacity: clamp((c - 3) / 0.3) });
        } else if (c < 5.6) put(driver, { x: 1560, y: dy, s: ds, face: lerp(-1, 1, ease((c - 5.2) / 0.4)), angles: stand(t), prop: c < 5.2 ? "box-stack" : null });
        else {
          const w = walk((((c - 5.6) * 120) / STRIDE) * Math.PI * 2);
          put(driver, { x: lerp(1560, 1820, (c - 5.6) / 2), y: dy, s: ds, face: 1, angles: w.angles, lift: w.lift, prop: null, opacity: 1 - clamp((c - 7.2) / 0.4) });
        }
      }
      put(barista, { x: 1640, y: 1300, s: 1.09, face: -1, angles: assemble(lt + 0.7), z: 2 });
      mark("barista", "working");
      away(guestA);
      away(guestB);
      return;
    }
    put(driver, { x: 1760, y: 851, s: 0.21, face: -1, opacity: 0 });
    mark("driver", "away");
    if (van.current) van.current.dataset.on = "false";
    if (parked.current) parked.current.dataset.on = "false";
    // pick-up, every 12s: a guest comes to the end of the counter, the barista hands over the boxes, they leave
    const c = lt % 12;
    const [guest, other] = Math.floor(lt / 12) % 2 ? [guestB, guestA] : [guestA, guestB];
    away(other);
    const offer = still ? 0 : c > 2.2 && c < 3.6 ? ease((c - 2.2) / 0.6) : 0;
    const handed = !still && c >= 3.6;
    put(barista, {
      x: 1640,
      y: 1300,
      s: 1.09,
      face: 1,
      angles: offer > 0 ? { ...stand(t), "upper-arm-front": lerp(-10, -48, offer), "forearm-hand-front": lerp(-30, -40, offer) } : assemble(lt + 0.7),
      prop: !still && !handed && c > 0.6 ? "box-stack" : null,
      z: 2,
    });
    mark("barista", offer > 0 ? "handing" : "working");
    const gs = 1.25;
    const gy = 1330;
    if (still) {
      put(guest, { x: 1960, y: gy, s: gs, face: -1, angles: stand(0), prop: null, z: 3000 });
      mark(guest.id, "waiting");
    } else if (c < 2.2) {
      const w = walk(((c * 250) / STRIDE) * Math.PI * 2);
      put(guest, { x: lerp(2350, 1960, c / 2.2), y: gy, s: gs, face: -1, angles: w.angles, lift: w.lift, prop: null, z: 3000, opacity: clamp(c / 0.3) });
      mark(guest.id, "arriving");
    } else if (c < 4.6) {
      const reach = pulse(c, 2.6, 4.6);
      put(guest, { x: 1960, y: gy, s: gs, face: -1, angles: { ...stand(t), "upper-arm-front": -40 * reach, "forearm-hand-front": -50 * reach }, prop: handed ? "box-stack" : null, z: 3000 });
      mark(guest.id, handed ? "handed" : "waiting");
    } else if (c < 7.2) {
      const w = walk((((c - 4.6) * 250) / STRIDE) * Math.PI * 2);
      put(guest, { x: lerp(1960, 2380, (c - 4.6) / 2.6), y: gy, s: gs, face: c < 4.9 ? lerp(-1, 1, (c - 4.6) / 0.3) : 1, angles: { ...w.angles, "upper-arm-front": -30, "forearm-hand-front": -60 }, lift: w.lift, prop: "box-stack", z: 3000 });
      mark(guest.id, "leaving");
    } else away(guest);
  };

  return (
    <CastLayer
      specs={specs}
      frame={frame}
      testId="catering-cast"
      layers={{
        // outside, seen through the window panes: the van and the driver
        window: {
          style: { clipPath: WINDOW_PANES },
          children: (
            <>
              <div ref={van} className="cast-van" data-on="false" data-testid="van-driving">
                <SceneProp id="catering-van-body-only">
                  {/* the logo circle was painted blank: Le Bon's own emblem goes in it (public/brand) */}
                  <span className="cast-van-logo mark mark-emblem" style={{ left: "63.4%", top: "20.9%", width: "8.3%", height: "25.9%" }} />
                </SceneProp>
              </div>
              <div ref={parked} className="cast-van-parked" data-on="false" data-testid="van-parked">
                <SceneProp id="catering-van-parked">
                  <span className="cast-van-logo mark mark-emblem" data-testid="van-logo" style={{ left: "63.2%", top: "19%", width: "8.3%", height: "23.6%" }} />
                </SceneProp>
              </div>
            </>
          ),
        },
        // the staff stand behind the counter: cut at its top edge
        counter: { style: { clipPath: `inset(0 0 ${(((CANVAS.h - COUNTER_TOP) / CANVAS.h) * 100).toFixed(2)}% 0)` } },
      }}
    />
  );
}
