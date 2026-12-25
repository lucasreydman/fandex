import { describe, expect, it } from "vitest";
import { side } from "./side";
import type { Side } from "./side";
import { gap, rows } from "./versus";

const fan = (years: string, n: number, more: Partial<Side> = {}) => ({ years, n, titles: 0, finalsLost: 0, dud: 0, seasons: 100, ...more }) as Side;

describe("two fans", () => {
  const a = fan("born in 1985", 34), b = fan("born in 1990", 82);
  it("says who had it better, to whoever is reading", () => {
    expect(gap([a, b], null)).toBe("The fan born in 1990 had it better, by 48 points");
    expect(gap([a, b], 0)).toBe("They had it better, by 48 points");
    expect(gap([a, b], 1)).toBe("You had it better, by 48 points");
    expect(gap([fan("born in 1990", 81), b], null)).toBe("The fan on the right had it better, by 1 point");
    expect(gap([fan("all time", 90), b], null)).toBe("The fan on the left had it better, by 8 points");
    expect(gap([b, b], 0)).toBe("You’ve both had exactly the same luck");
  });
  it("marks more titles and a smaller share of awful seasons, but not lost finals or draws", () => {
    expect(rows([fan("", 1, { titles: 2, finalsLost: 6, dud: 9 }), fan("", 1, { titles: 1, finalsLost: 1, dud: 5, seasons: 20 })]).map((r) => r.better)).toEqual([0, null, 0]);
    expect(rows([a, b]).map((r) => r.better)).toEqual([null, null, null]);
  });
});

describe("a side", () => {
  it("is null for nobody, and for a fan with no finished season", () => {
    expect(side("1990/nfl-zzz")).toBeNull();
    expect(side("1903-1903/nfl-nyj")).toBeNull();
  });
  it("counts a birth year, a span and all time apart", () => {
    const seasons = (p: string) => side(p)!.teams[0].series.map((s) => s.y);
    expect(seasons("1980-1999/nba-lal")).toHaveLength(20);
    expect(seasons("1990/nba-lal")[0]).toBe(1990);
    expect(seasons("all/nba-lal")[0]).toBeLessThan(1960);
  });
});
