import { describe, expect, it } from "vitest";
import { BOX, figure, locate, middle, seat, shoe } from "./shoe";

describe("the horseshoe", () => {
  it("finds every seat again from its own middle, for one team or nine and a short or a long history", () => {
    for (const tiers of [1, 4, 9]) for (const seats of [1, 2, 37, 124]) {
      const s = shoe(tiers, seats);
      for (let t = 0; t < tiers; t++) for (let i = 0; i < seats; i++) {
        const { x, y } = middle(s, t, i);
        expect(locate(s, +x, +y, 0)).toEqual({ tier: t, i });
      }
    }
  });

  it("reads nothing in the middle, in the opening or outside", () => {
    for (const tiers of [1, 9]) {
      const s = shoe(tiers, 37);
      for (const [x, y] of [[180, 194], [180, 20], [2, 2], [358, 394]]) expect(locate(s, x, y, 6)).toBeNull();
    }
  });

  it("stays inside its box and leaves room for the number", () => {
    for (let tiers = 1; tiers <= 9; tiers++) {
      const s = shoe(tiers, 37);
      const all = Array.from({ length: 37 }, (_, i) => seat(s, 0, i)).join(" ").match(/-?[\d.]+ -?[\d.]+/g)!.map((p) => p.split(" ").map(Number));
      for (const [x, y] of all) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(BOX.w); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(BOX.h); }
      // Two figures and the % sign take about 1.6 times the size of the type.
      expect(figure(s, 82) * 1.6).toBeLessThan(s.inner * 2);
      expect(figure(s, 100) * 2.2).toBeLessThan(s.inner * 2);
    }
  });
});
