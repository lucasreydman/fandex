import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import sheet from "./__fixtures__/sheet-2005.json";
import { compute, curve, DEFAULT_WEIGHTS, summarize, titlesDecided } from "./engine";
import { CORE, LEAGUES } from "./types";
import type { Dataset, Options } from "./types";

const full = raw as unknown as Dataset;
// Freeze the dataset where the sheet stopped, so later seasons never disturb the comparison.
const LAST = { NFL: 2025, MLB: 2026, NBA: 2025, NHL: 2025 } as const;
const data: Dataset = {
  ...full,
  leagues: Object.fromEntries(
    CORE.map((lg) => [lg, { seasons: full.leagues[lg]!.seasons.filter((s) => s.y <= LAST[lg as keyof typeof LAST]) }]),
  ) as Dataset["leagues"],
};

// The original spreadsheet covered the 2005 seasons through autumn 2026:
// NFL to 2025, MLB to 2026, NBA and NHL to 2025-26.
const result = compute(data, { from: 2005, to: 2026, includeLive: true, weights: DEFAULT_WEIGHTS, halfLife: 0, leagues: CORE });
const byName = new Map(result.teams.map((s) => [s.team.name, s]));
const rows = Object.entries(sheet.teams) as [string, (typeof sheet.teams)[keyof typeof sheet.teams]][];

// The NHL API is the source for hockey here; the sheet used ESPN, whose
// 2014-15 and 2020-21 hockey seasons are wrong. Those teams are compared loosely.
const loose = (league: string) => league === "NHL";
// The sheet gave Utah the Coyotes' seasons. Officially Utah is a new club, so its record here is its own.
const skip = (name: string) => name === "Utah Mammoth";

describe("engine against the original spreadsheet", () => {
  it("covers all 124 franchises", () => {
    // The sheet's 124 clubs, plus the Coyotes, who the sheet folded into Utah.
    expect(result.teams).toHaveLength(125);
    for (const [name] of rows) expect(byName.has(name), name).toBe(true);
  });

  it("matches wins, losses and titles", () => {
    const off: string[] = [];
    for (const [name, r] of rows) {
      const s = byName.get(name)!;
      // The 2026 World Series was played after the sheet was pulled.
      const titles = name === "Milwaukee Brewers" ? r.titles + 1 : r.titles;
      if (s.titles !== titles) off.push(`${name} titles ${s.titles} vs ${titles}`);
      if (loose(r.league)) continue;
      if (s.w !== r.w || s.l !== r.l) off.push(`${name} ${s.w}-${s.l} vs ${r.w}-${r.l}`);
      if (s.seasons !== r.seasons) off.push(`${name} seasons ${s.seasons} vs ${r.seasons}`);
    }
    expect(off).toEqual([]);
  });

  it("matches the z-scores and season counts", () => {
    const off: string[] = [];
    for (const [name, r] of rows) {
      if (loose(r.league)) continue;
      const s = byName.get(name)!;
      if (Math.abs(s.z - r.z) > 0.01) off.push(`${name} z ${s.z.toFixed(3)} vs ${r.z.toFixed(3)}`);
      if (Math.abs(s.avgZ - r.avgZ) > 0.01) off.push(`${name} avgZ ${s.avgZ.toFixed(3)} vs ${r.avgZ}`);
      if (s.elite !== r.elite || s.dud !== r.dud) off.push(`${name} elite/dud ${s.elite}/${s.dud} vs ${r.elite}/${r.dud}`);
    }
    expect(off).toEqual([]);
  });

  it("keeps hockey close to the sheet despite the source change", () => {
    for (const [name, r] of rows) {
      if (!loose(r.league) || skip(name)) continue;
      expect(Math.abs(byName.get(name)!.pct - r.pct), name).toBeLessThan(0.012);
    }
  });

  it("puts a fan on the same 0 to 100 scale as the teams", () => {
    const fan = summarize(result, ["nba-phx"])!;
    expect(fan.index).toBeGreaterThan(30);
    expect(fan.index).toBeLessThan(60);
    expect(fan.happier + fan.sadder).toBeLessThanOrEqual(result.metros.length);
  });
});

// Everything through the seasons that started in 2024, so new results never move these.
const past: Dataset = {
  ...full,
  leagues: Object.fromEntries(LEAGUES.map((lg) => [lg, { ...full.leagues[lg]!, seasons: full.leagues[lg]!.seasons.filter((s) => s.y <= 2024) }])),
};
const base: Options = { from: 1903, to: 2024, includeLive: false, weights: DEFAULT_WEIGHTS, halfLife: 0 };

/** The same "random" numbers on every run. */
function seeded(seed: number) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

/** A fan with one team in some of the leagues. */
function randomFan(rnd: () => number): string[] {
  const some = LEAGUES.filter(() => rnd() < 0.4);
  return (some.length ? some : CORE).map((lg) => {
    const pool = past.teams.filter((t) => t.league === lg);
    return pool[Math.floor(rnd() * pool.length)].key;
  });
}

describe("the birth-year curve", () => {
  it("matches the full calculation at every year for 200 random fans", () => {
    const rnd = seeded(7);
    const variants: Options[] = [
      base,
      { ...base, halfLife: 6 },
      { ...base, halfLife: 15, leagues: ["NBA", "MLB", "NHL", "NWSL"], excludeInactive: true },
      { ...base, weights: { record: 10, consistency: 0, titles: 90 }, leagues: ["NFL", "MLS", "CFL", "PWHL"] },
    ];
    let checked = 0;
    for (const opts of variants) {
      const full = new Map<number, ReturnType<typeof compute>>();
      for (let y = 1903; y <= 2024; y++) full.set(y, compute(past, { ...opts, from: y }));
      for (let i = 0; i < 50; i++) {
        const picks = randomFan(rnd);
        const points = new Map(curve(past, opts, picks, 1903, 2024).map((p) => [p.y, p.index]));
        for (const [y, result] of full) {
          const index = summarize(result, picks)?.index;
          const point = points.get(y);
          if (index === undefined ? point !== undefined : point === undefined || Math.abs(point - index) > 1e-6) {
            throw new Error(`${picks.join(".")} from ${y}: curve ${point}, card ${index}`);
          }
          checked++;
        }
      }
    }
    expect(checked).toBe(200 * 122);
  }, 60_000);

  it("starts from the years it is asked for", () => {
    const some = curve(past, base, ["nba-ny"], 1990, 2000);
    expect(some.map((p) => p.y)).toEqual([1990, 1991, 1992, 1993, 1994, 1995, 1996, 1997, 1998, 1999, 2000]);
    expect(some[0].index).toBeCloseTo(summarize(compute(past, { ...base, from: 1990 }), ["nba-ny"])!.index, 6);
  });

  it("settles a year only when most of the teams have ten finished seasons behind it", () => {
    const last = (picks: string[], opts = base) => curve(past, opts, picks, 1903, 2024).filter((p) => p.settled).at(-1)?.y;
    const seasons = (key: string, from: number) => compute(past, { ...base, from }).byKey.get(key)?.seasons ?? 0;
    const newYork = ["nfl-nyj", "nba-ny", "mlb-nyy", "nhl-nyr"];
    const y = last(newYork)!;
    expect(newYork.filter((k) => seasons(k, y) >= 10).length).toBeGreaterThan(2);
    expect(newYork.filter((k) => seasons(k, y + 1) >= 10).length).toBeLessThanOrEqual(2);
    // A club too young to have ten seasons decides nothing, for others or alone.
    expect(last(["nhl-sea"])).toBeUndefined();
    expect(last(["mlb-nyy", "nhl-sea"])).toBe(last(["mlb-nyy"]));
    // A season still being played is not a finished one.
    expect(last(newYork, { ...base, includeLive: true })).toBe(y);
  });
});

describe("the fan's totals", () => {
  const since1990 = compute(past, { ...base, from: 1990 });

  it("counts a soccer draw as half a win for a fan and a city, as for a team", () => {
    const timbers = since1990.byKey.get("mls-por")!;
    expect(timbers.t).toBeGreaterThan(100);
    expect(summarize(since1990, ["mls-por"])!.pct).toBeCloseTo(timbers.pct, 10);
    // Austin FC is the only team Austin has ever had.
    const austin = since1990.metros.find((m) => m.name === "Austin")!;
    expect(austin.teams).toHaveLength(1);
    expect(austin.pct).toBeCloseTo(austin.teams[0].pct, 10);
    // A tie in football is left out, so mixing leagues only halves the soccer draws.
    const bears = since1990.byKey.get("nfl-chi")!;
    const both = summarize(since1990, ["mls-por", "nfl-chi"])!;
    expect(both.pct).toBeCloseTo((timbers.w + timbers.t / 2 + bears.w) / (timbers.w + timbers.l + timbers.t + bears.w + bears.l), 10);
  });

  it("shares out exactly the titles that were decided", () => {
    const off: string[] = [];
    let full = 0;
    for (const lg of LEAGUES) for (const s of past.leagues[lg]!.seasons) {
      const { teams } = compute(past, { ...base, from: s.y, to: s.y, leagues: [lg] });
      const decided = titlesDecided(lg, s);
      // Clubs that are not tracked hold the rest of the shares.
      const due = teams.reduce((a, t) => a + t.due, 0) + ((s.n - teams.length) * decided) / s.n;
      if (Math.abs(due - decided) > 1e-9) off.push(`${lg} ${s.y}: ${due} of ${decided}`);
      if (teams.length !== s.n) continue;
      full++;
      const won = teams.reduce((a, t) => a + t.titles, 0);
      if (won !== decided) off.push(`${lg} ${s.y}: ${won} won of ${decided}`);
    }
    expect(off).toEqual([]);
    expect(full).toBeGreaterThan(350);
  });

  it("sets titles won against titles due", () => {
    const share = (from: number, picks: string[]) => {
      const fan = summarize(compute(past, { ...base, from }), picks)!;
      return [fan.titles, Math.round(fan.due * 10) / 10];
    };
    const [won, due] = share(1985, ["nfl-buf", "nhl-buf"]);
    expect(won).toBe(0);
    expect(Math.round(due)).toBe(3);
    // Through 2024-25: four Red Sox, six Patriots, two Celtics and one Bruins title.
    expect(share(1987, ["nfl-ne", "nba-bos", "mlb-bos", "nhl-bos"])[0]).toBe(13);
  });

  it("keeps the best and worst year when one pick is a young club", () => {
    const chicago = ["nfl-chi", "nba-chi", "mlb-chc"];
    const before = summarize(since1990, chicago)!;
    const after = summarize(since1990, [...chicago, "nhl-utah"])!;
    // The Bulls' 72-10 season is 1995-96, filed under 1996.
    expect(summarize(since1990, ["nba-chi"])!.bestYear!.y).toBe(1996);
    // Utah's one season is 2024-25, so it can only have a say in 2025.
    expect(after.bestYear!.y).toBe(before.bestYear!.y);
    expect(after.worstYear!.y).toBe(before.worstYear!.y);
    expect(before.bestYear!.y).toBeLessThan(2024);
  });
});
