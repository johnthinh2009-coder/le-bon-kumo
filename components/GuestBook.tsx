"use client";

import { useLayoutEffect, useRef } from "react";
import { Seal } from "@/components/Seal";

/**
 * "Le Bon Guest Book" on /login and /signup: a big open notebook (built in code: a navy linen cover edge,
 * an elastic band, a ribbon, a stitched spine, cream ruled pages), with S1 standing at its right
 * (public/book/sprite.svg: S1-write-stand / -pause / -turn-page, the round-7 line style). The left page
 * carries the header "LE BON · GUEST BOOK"; the right page is the writing page.
 *  - lines: what is written, in the site's handwriting font. Each glyph reveals with a short stroke-like
 *    clip (90ms) as it appears; the pen (the sprite's hand-pen, nib at its bottom left) moves to the
 *    newest glyph of the line it is writing.
 *  - marks and doodles: an underline, a scribble-out, a padlock in the margin, a tiny cup, a flourish
 *    and the member's Le Bon Seal (lib/seal.ts), each stroke-drawn in ink.
 *  - turn: each new value turns the right page over (a page curl), to a fresh page.
 * `still` (reduced motion, or someone already signed in): everything is simply there, no pen travel.
 * The book is decoration (aria-hidden); the form and its status line carry the meaning.
 */

export type GuestLine = { key: string; text: string; row: number; mark?: "underline" | "scribble"; size?: "small" };
export type GuestDoodles = { padlock?: boolean; cup?: boolean; flourish?: boolean; seal?: string };
export type PenTarget = { line: string } | { doodle: "padlock" | "cup" | "flourish" | "seal" | "underline" | "scribble" } | null;
export type WriterPose = "write" | "pause" | "turn";

const SPRITE = "/book/sprite.svg";
const NIB = { x: 126, y: 956 }; // the hand-pen's nib, in its 1024 tile

/* doodles, in a 100 x 100 box (stroke-drawn: pathLength 1) */
const PADLOCK = "M30 46 V34 a20 20 0 0 1 40 0 V46 M22 46 H78 V86 H22 Z M50 60 v12";
const CUP = "M24 40 H70 V58 a22 22 0 0 1 -46 0 Z M70 44 h6 a8 8 0 0 1 0 16 h-7 M16 84 H84 M40 30 c-6 -8 6 -12 0 -20 M54 30 c-6 -8 6 -12 0 -20";
const FLOURISH = "M4 30 C 30 8, 52 52, 80 26 S 130 10, 150 30 C 160 40, 140 46, 132 36 C 124 26, 170 18, 196 24";
const SCRIBBLE = "M0 22 L14 6 L22 30 L36 4 L44 32 L58 6 L66 30 L80 4 L88 32 L100 10";

function Glyphs({ text, still }: { text: string; still?: boolean }) {
  return (
    <>
      {[...text].map((ch, i) => (
        <span key={i} className="gb-g" data-still={still || undefined}>
          {ch}
        </span>
      ))}
    </>
  );
}

export function GuestBook({
  lines,
  doodles = {},
  pen,
  pose = "write",
  turn = 0,
  still,
  shake = 0,
}: {
  lines: GuestLine[];
  doodles?: GuestDoodles;
  pen: PenTarget;
  pose?: WriterPose;
  turn?: number;
  still?: boolean;
  shake?: number;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const penRef = useRef<SVGSVGElement>(null);

  /* the pen's nib goes to the end of the line being written, or to the doodle being drawn */
  const penKey = pen ? ("line" in pen ? `line:${pen.line}` : pen.doodle) : "";
  const penLine = pen && "line" in pen ? (lines.find((l) => l.key === pen.line)?.text ?? "") : "";
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const tool = penRef.current;
    if (!stage || !tool) return;
    const s = stage.getBoundingClientRect();
    let x: number;
    let y: number;
    let target: Element | null = null;
    if (penKey.startsWith("line:")) {
      const line = stage.querySelector(`[data-line="${penKey.slice(5)}"]`);
      target = line?.querySelector(".gb-g:last-child") ?? line ?? null;
    } else if (penKey) target = stage.querySelector(`[data-doodle="${penKey}"]`);
    if (target) {
      const r = target.getBoundingClientRect();
      const empty = penKey.startsWith("line:") && !target.classList.contains("gb-g");
      x = (empty ? r.left : r.right) - s.left;
      y = r.top + r.height * (penKey.startsWith("line:") ? 0.8 : 0.9) - s.top;
    } else {
      // parked on the right page's lower margin
      x = s.width * 0.93;
      y = s.height * 0.86;
    }
    const w = tool.getBoundingClientRect().width || 1;
    tool.style.transform = `translate(${(x - (NIB.x / 1024) * w).toFixed(1)}px, ${(y - (NIB.y / 1024) * w).toFixed(1)}px)`;
    tool.dataset.at = penKey || "rest";
  }, [penKey, penLine, lines, doodles, turn]);

  const writer = pose === "pause" ? "S1-write-pause" : pose === "turn" ? "S1-turn-page" : "S1-write-stand";
  return (
    <div ref={stageRef} className="gb-stage" data-testid="guestbook" data-still={still || undefined} data-shake={shake ? (shake % 2 ? "a" : "b") : undefined} aria-hidden="true">
      <div className="gb-band" data-testid="guestbook-band" />
      <div className="gb-cover" data-testid="guestbook-cover" />
      <div className="gb-pages">
        <div className="gb-page gb-page--left">
          <p className="gb-head">LE BON · GUEST BOOK</p>
        </div>
        <div className="gb-page gb-page--right" data-testid="guestbook-page">
          <div className="gb-writing" key={turn}>
            {lines.map((line) => (
              <p key={line.key} className="gb-line" data-line={line.key} data-size={line.size} style={{ ["--row" as string]: line.row }}>
                <span className="gb-text">
                  <Glyphs text={line.text} still={still} />
                </span>
                {line.mark === "underline" && <span className="gb-underline" data-doodle="underline" data-testid="gb-underline" />}
                {line.mark === "scribble" && (
                  <svg className="gb-mark gb-scribble" viewBox="0 0 100 36" preserveAspectRatio="none" data-doodle="scribble" data-testid="gb-scribble">
                    <path d={SCRIBBLE} pathLength={1} />
                  </svg>
                )}
              </p>
            ))}
            {doodles.padlock && (
              <svg className="gb-doodle gb-padlock" viewBox="0 0 100 100" data-doodle="padlock" data-testid="gb-padlock">
                <path d={PADLOCK} pathLength={1} />
              </svg>
            )}
            {doodles.cup && (
              <svg className="gb-doodle gb-cup" viewBox="0 0 100 100" data-doodle="cup" data-testid="gb-cup">
                <path d={CUP} pathLength={1} />
              </svg>
            )}
            {doodles.flourish && (
              <svg className="gb-doodle gb-flourish" viewBox="0 0 200 50" data-doodle="flourish" data-testid="gb-flourish">
                <path d={FLOURISH} pathLength={1} />
              </svg>
            )}
            {doodles.seal && (
              <div className="gb-seal" data-doodle="seal" data-testid="gb-seal">
                <Seal name={doodles.seal} draw={!still} />
              </div>
            )}
          </div>
          {turn > 0 && !still && <div key={turn} className="gb-leaf" data-testid="gb-leaf" />}
        </div>
        <div className="gb-spine" data-testid="guestbook-spine" />
      </div>
      <div className="gb-ribbon" data-testid="guestbook-ribbon" />
      <svg className="gb-writer" viewBox="170 330 430 650" data-testid="gb-writer" data-pose={pose}>
        <use href={`${SPRITE}#${writer}`} width={1024} height={1024} transform="translate(1024 0) scale(-1 1)" />
      </svg>
      <svg ref={penRef} className="gb-pen" viewBox="0 0 1024 1024" data-testid="gb-pen" data-hidden={still || undefined}>
        <use href={`${SPRITE}#hand-pen`} width={1024} height={1024} />
      </svg>
    </div>
  );
}
