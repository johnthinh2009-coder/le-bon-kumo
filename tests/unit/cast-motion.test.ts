import { describe, expect, it } from "vitest";
import { assemble, dance, mingle, seated, walk } from "@/lib/cast-motion";
import { figuresFor } from "@/components/BookCast";

const close = (a: Record<string, number | undefined>, b: Record<string, number | undefined>) => {
  for (const key of Object.keys(a)) expect(a[key]).toBeCloseTo(b[key] ?? 0, 6);
};

describe("the cast's loops are seamless (a cycle ends where it starts)", () => {
  it("the walk cycle", () => {
    for (const phase of [0, 0.7, 2.1]) {
      const a = walk(phase);
      const b = walk(phase + Math.PI * 2);
      close(a.angles, b.angles);
      expect(a.lift).toBeCloseTo(b.lift, 6);
    }
  });
  it("the seated idles, each over its own period", () => {
    close(seated("chat", 1, 0.5).angles, seated("chat", 6, 0.5).angles);
    close(seated("laugh", 1, 0.5).angles, seated("laugh", 5.5, 0.5).angles);
    // a sip loops every 3 + (seed % 2) seconds: 4.3s for seed 1.3
    const period = 3 + (1.3 % 2);
    close(seated("sip", 0.4, 1.3).angles, seated("sip", 0.4 + period, 1.3).angles);
  });
  it("dancing: the beat (1.1s) and the turn (8.8s = 8 beats) come round together", () => {
    const a = dance(0.3, 0);
    const b = dance(0.3 + 8.8, 0);
    close(a.angles, b.angles);
    expect(a.face).toBeCloseTo(b.face, 6);
    expect(a.sway).toBeCloseTo(b.sway, 6);
  });
  it("mingling and the chef's work", () => {
    close(mingle(2, 1), mingle(14, 1));
    close(assemble(0.5), assemble(0.5 + 1.8));
  });
  it("never more than ten moving figures at a party (six on phones)", () => {
    expect([2, 3, 4, 5, 6].map((g) => figuresFor(g, false))).toEqual([4, 6, 7, 8, 10]);
    expect(figuresFor(6, true)).toBe(6);
  });
});
