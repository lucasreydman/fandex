import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { compute, DEFAULT_WEIGHTS, ifChampion, summarize } from "./engine";
import { headline, nth, recordNow, seasonRow, thisSeason } from "./season";
import { LEAGUES } from "./types";
import type { Dataset, League, Options, Season } from "./types";

const full = raw as unknown as Dataset;
const DAY = 864e5;
const TODAY = "2026-01-04";
type Dated = Season & { asOf?: string };

/** Everything up to the seasons of 2025, so that later results never move these. */
const upTo = (y: number, last: (l: League, s: Season) => Dated = (_, s) => s): Dataset => ({
  ...full,
  leagues: Object.fromEntries(LEAGUES.map((l) => [l, { ...full.leagues[l]!, seasons: full.leagues[l]!.seasons.filter((s) => s.y <= y).map((s) => (s.y === y ? last(l, s) : s)) }])),
});
const real = upTo(2025);
/** The same day with one league's last season still going: nobody crowned, and its records as given. */
const during = (league: League, rows = (r: Season["rows"]) => r, asOf: string | undefined = TODAY) =>
  upTo(2025, (l, s) => (l === league ? { ...s, live: true, decided: undefined, champ: undefined, runnerUp: undefined, asOf, rows: rows(s.rows) } : s));

const base: Options = { from: 1970, to: 2025, includeLive: false, weights: DEFAULT_WEIGHTS, halfLife: 0 };
const champ = (l: League) => real.leagues[l]!.seasons.at(-1)!.champ!;
const rowsFor = (data: Dataset, picks: string[], o: Partial<Options> = {}, now = Date.parse(TODAY) + DAY, born = true) => {
  const opts = { ...base, ...o };
  const result = compute(data, opts);
  return thisSeason(data, opts, result, summarize(result, picks)!, picks, born, now);
};
/** One team's record swapped for another. */
const withRecord = (key: string, rec: Season["rows"][string]) => (rows: Season["rows"]) => ({ ...rows, [key]: rec });

describe("what a title would do", () => {
  it("promises exactly what the 2025 NFL season went on to give", () => {
    const sea = real.teams.find((t) => t.key === "nfl-sea")!;
    expect(champ("NFL")).toBe("nfl-sea");
    const before = during("NFL");
    let moved = 0;
    for (const picks of [["nfl-sea"], ["nfl-sea", "mlb-sea"], ["nfl-sea", "nba-ny", "mlb-nyy", "nhl-nyr"], ["nfl-sea", "nhl-sea", "mls-sea", "wnba-sea"]]) {
      for (const from of [1950, 1976, 1990, 2005, 2015, 2025]) {
        for (const o of [{}, { halfLife: 6 }, { includeLive: true }, { excludeInactive: true, weights: { record: 10, consistency: 20, titles: 70 } }]) {
          const opts = { ...base, from, ...o };
          const now = compute(before, opts);
          const promised = ifChampion(before, opts, now, picks, sea);
          expect(promised, `${picks} from ${from}`).toBe(summarize(compute(real, opts), picks)!.index);
          if (promised !== summarize(now, picks)?.index) moved++;
        }
      }
    }
    expect(moved).toBeGreaterThan(60);
  });

  it("does the same in every other league", () => {
    for (const league of LEAGUES) {
      const key = champ(league);
      const before = during(league);
      const promised = ifChampion(before, base, compute(before, base), [key], real.teams.find((t) => t.key === key)!);
      expect(promised, league).toBe(summarize(compute(real, base), [key])!.index);
    }
  });

  it("is offered until the league rules the team out", () => {
    const row = (...rec: [number, number] | [number, number, number]) => rowsFor(during("NFL", withRecord("nfl-nyj", rec)), ["nfl-nyj"])[0];
    // However poor the record: only the league knows who is still in the race.
    expect(row(2, 12).title).not.toBeNull();
    expect(row(2, 12).out).toBeNull();
    const data = during("NFL", withRecord("nfl-nyj", [5, 9]));
    data.leagues.NFL!.seasons.at(-1)!.out = ["nfl-nyj"];
    expect(rowsFor(data, ["nfl-nyj"])[0]).toMatchObject({ title: null, out: "Out of the playoff race" });
    expect(rowsFor(data, ["nfl-ne"])[0].out).not.toBe("Out of the playoff race");
    // Every game played, a tie among them or not, and the playoffs may have started without them.
    expect(row(12, 5)).toMatchObject({ title: null, out: "Regular season over" });
    expect(row(12, 4, 1)).toMatchObject({ title: null, out: "Regular season over" });
  });
});

describe("the season against the fan's own", () => {
  const note = (w: number, l: number, o?: Partial<Options>, born = true) => rowsFor(during("NFL", withRecord("nfl-buf", [w, l])), ["nfl-buf"], o, undefined, born)[0].note;

  it("counts from the nearer end, this season included", () => {
    const past = real.leagues.NFL!.seasons.filter((s) => s.y >= 1970 && s.y < 2025).map((s) => s.rows["nfl-buf"]).map(([w, l]) => w / (w + l));
    const better = past.filter((p) => p > 11 / 14).length;
    expect(past).toHaveLength(55);
    expect(better).toBeGreaterThan(2);
    expect(note(11, 3)).toBe(`${better + 1}th best of your 56 seasons`);
    expect(note(14, 0)).toBe("The best of your 56 seasons");
    expect(note(0, 14)).toBe("The worst of your 56 seasons");
    expect(note(14, 0, { from: 2000 }, false)).toBe("The best of 26 seasons");
    expect(note(9, 5, { from: 2025 })).toBe("The first season of your lifetime");
  });

  it("counts a place in the middle from the best", () => {
    const past = real.leagues.NFL!.seasons.filter((s) => s.y >= 1970 && s.y < 2025).map((s) => s.rows["nfl-buf"]).map(([w, l]) => w / (w + l));
    expect(note(7, 7)).toBe(`${nth(past.filter((p) => p > 0.5).length + 1)} best of your 56 seasons`);
  });

  it("leads with the team nearest to a best or a worst", () => {
    const rows = [{ far: null }, { far: 12 }, { far: 0 }, { far: 0 }].map((r, i) => ({ ...r, w: i })) as unknown as Parameters<typeof headline>[0];
    expect(headline(rows)?.w).toBe(2);
    expect(headline(rows.slice(0, 1))?.w).toBe(0);
    expect(headline([])).toBeUndefined();
  });

  it("waits for a quarter of the season", () => {
    expect(note(4, 0)).toBe("4 of 17 games played");
    expect(note(5, 0)).toBe("The best of your 56 seasons");
  });
});

describe("a hockey record", () => {
  it("knows which losses came in overtime, where the feed says", () => {
    const data = during("NHL", withRecord("nhl-nyr", [19, 19]));
    expect(rowsFor(data, ["nhl-nyr"])[0]).toMatchObject({ w: 19, l: 19, ot: null });
    data.leagues.NHL!.seasons.at(-1)!.ot = { "nhl-nyr": 5 };
    const row = rowsFor(data, ["nhl-nyr"])[0];
    expect(row).toMatchObject({ w: 19, l: 19, ot: 5 });
    expect(recordNow(row)).toBe("19-14-5");
    expect(recordNow({ ...row, ot: null, w: 8, l: 5, t: 1 })).toBe("8-5-1");
  });
});

describe("which teams get a row", () => {
  const picks = ["nfl-buf", "nhl-buf"];

  it("shows only leagues that are playing, and nothing when none is", () => {
    expect(rowsFor(real, picks)).toEqual([]);
    expect(rowsFor(during("NFL"), picks).map((r) => r.team.key)).toEqual(["nfl-buf"]);
    expect(rowsFor(during("NFL"), picks, { leagues: ["NHL"] })).toEqual([]);
    expect(rowsFor(during("NFL"), picks, { to: 2024 })).toEqual([]);
  });

  it("leaves out a league that is behind, or whose last results have no date", () => {
    const now = Date.parse(TODAY);
    expect(rowsFor(during("NFL"), picks, {}, now + 9 * DAY)).toHaveLength(1);
    expect(rowsFor(during("NFL"), picks, {}, now + 11 * DAY)).toEqual([]);
    const undated = during("NFL");
    delete (undated.leagues.NFL!.seasons.at(-1) as Dated).asOf;
    expect(rowsFor(undated, picks)).toEqual([]);
    const both = during("NFL");
    both.leagues.NHL!.seasons[both.leagues.NHL!.seasons.length - 1] = { ...both.leagues.NHL!.seasons.at(-1)!, live: true, asOf: "2025-12-26" } as Dated;
    expect(rowsFor(both, picks).map((r) => r.team.key)).toEqual(["nfl-buf"]);
  });

  it("puts the title that would move the number most first", () => {
    const data = upTo(2025, (l, s) => (["NFL", "NBA", "NHL"].includes(l) ? { ...s, live: true, decided: undefined, champ: undefined, asOf: TODAY, rows: Object.fromEntries(Object.entries(s.rows).map(([k, [w, l]]) => [k, [Math.floor(w * 0.8), Math.floor(l * 0.8)]])) } : s));
    const four = ["nfl-den", "nba-den", "mlb-col", "nhl-col"];
    const rows = rowsFor(data, four);
    expect(rows).toHaveLength(3);
    const titles = rows.map((r) => r.title ?? -1);
    expect(titles).toEqual([...titles].sort((a, b) => b - a));
    const alone = seasonRow(data, base, compute(data, base), four, true, rows[0].team, data.leagues[rows[0].team.league]!.seasons.at(-1)!);
    expect(alone).toEqual(rows[0]);
  });
});
