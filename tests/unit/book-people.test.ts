import { describe, expect, it } from "vitest";
import { CATERING_BACK, CATERING_SLOTS, FUNCTION_BACK, FUNCTION_SLOTS, type Slot, placement } from "@/components/BookPeople";

const CYCLE = ["G1", "G2", "G3", "G4", "G5", "G6"];
/** what shows of a slot's figure, in canvas px (cut at the line it stands behind) */
const visible = (slot: Slot, i: number) => placement(slot, CYCLE[i % CYCLE.length]).shows;
// the stage is 1.6% larger than the frame and drifts ±6px: keep 60 canvas px clear of every edge
const MARGIN = 60;

for (const [name, main, back] of [
  ["function", FUNCTION_SLOTS, FUNCTION_BACK],
  ["catering", CATERING_SLOTS, CATERING_BACK],
] as const) {
  describe(`${name}: one person per guest`, () => {
    const all = [...main, ...back];
    it("about 20 places, then a back row: 40 in all", () => {
      expect(main.length).toBeGreaterThanOrEqual(19);
      expect(main.length).toBeLessThanOrEqual(20);
      expect(all).toHaveLength(40);
    });
    it("no figure is cut by the frame", () => {
      all.forEach((slot, i) => {
        const b = visible(slot, i);
        expect(b.left, `${name} slot ${i}`).toBeGreaterThanOrEqual(MARGIN);
        expect(b.right, `${name} slot ${i}`).toBeLessThanOrEqual(2048 - MARGIN);
        expect(b.top, `${name} slot ${i}`).toBeGreaterThanOrEqual(MARGIN);
        expect(b.bottom, `${name} slot ${i}`).toBeLessThanOrEqual(1365 - 10);
      });
    });
    it("neighbours at the same depth never overlap (no hands or limbs across each other)", () => {
      const clashes: string[] = [];
      const check = (list: Slot[], offset: number) =>
        list.forEach((a, i) =>
          list.forEach((b, j) => {
            if (j <= i || Math.abs(a.y - b.y) >= 100) return;
            const p = visible(a, i + offset);
            const q = visible(b, j + offset);
            const overlap = Math.min(p.right, q.right) - Math.max(p.left, q.left);
            const vertical = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
            if (overlap > 2 && vertical > 2) clashes.push(`${i + offset} × ${j + offset} (${Math.round(overlap)}px)`);
          }),
        );
      check(main, 0);
      check(back, main.length);
      expect(clashes).toEqual([]);
    });
  });
}
