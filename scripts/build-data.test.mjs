import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { DAY, replay, stripped } from "./__fixtures__/replay.mjs";
import { STAGES } from "./__fixtures__/stages.mjs";
import { build, nhlClub } from "./build-data.mjs";
import { gamesIn } from "./rules.mjs";

const saved = JSON.parse(readFileSync(new URL("../src/data/data.json", import.meta.url), "utf8"));
const run = (prev, { now = DAY, stage } = {}, more = {}) => build({ prev, now, getJson: replay(stage), wait: async () => {}, log: () => {}, ...more });
const season = (data, league, y) => data.leagues[league].seasons.find((s) => s.y === y);

let today;
beforeAll(async () => {
  const r = await run(stripped(saved));
  expect(r.held).toEqual([]);
  today = r.data;
});

/** The leagues whose seasons differ from yesterday's. */
const moved = (data) => Object.keys(data.leagues).filter((l) => JSON.stringify(data.leagues[l]) !== JSON.stringify(today.leagues[l]));

describe("each league stands alone", () => {
  it("fills every league from the feeds", () => {
    expect(gamesIn(season(today, "NHL", 2026))).toBe(1200);
    expect(season(today, "NHL", 2026).live).toBe(true);
    expect(season(today, "NHL", 2025).rows["nhl-car"]).toEqual([53, 29]);
    expect(season(today, "NFL", 2025).champ).toBe("nfl-sea");
  });

  it("changes nothing when the feeds have nothing new", async () => {
    const r = await run(today);
    expect(r.held).toEqual([]);
    expect(moved(r.data)).toEqual([]);
  });

  it("ships a Bills title", async () => {
    const r = await run(today, STAGES.billsTitle);
    expect(r.held).toEqual([]);
    expect(season(r.data, "NFL", 2026)).toMatchObject({ champ: "nfl-buf", runnerUp: "nfl-gb", decided: true });
  });

  it("ships an opening day when two clubs have played", async () => {
    const r = await run(today, STAGES.openingDay);
    expect(r.held).toEqual([]);
    expect(season(r.data, "MLB", 2027)).toMatchObject({ live: true, rows: { "mlb-nyy": [1, 0], "mlb-sf": [0, 1] } });
  });

  // On a bad day the rest must still move, so each starts from a copy that is behind in two leagues.
  const behind = () => {
    const d = structuredClone(today);
    for (const [l, club] of [["NFL", "nfl-buf"], ["NBA", "nba-ny"], ["NHL", "nhl-edm"]]) season(d, l, 2026).rows[club][0] -= 1;
    return d;
  };
  it.each([
    ["deadNhl", "NHL", "the feed at api-web.nhle.com answers HTTP 400"],
    ["nfl31", "NFL", "the feed lists 31 clubs, expected 32"],
    ["fewerGames", "NBA", "2026 has fewer games than the last copy (451 against 452)"],
  ])("%s holds back only the %s", async (name, league, reason) => {
    const prev = name === "fewerGames" ? today : behind();
    const r = await run(prev, STAGES[name]);
    expect(r.held).toEqual([{ league, reason }]);
    expect(r.data.leagues[league]).toEqual(prev.leagues[league]);
    expect(r.data.teams.filter((t) => t.league === league)).toEqual(prev.teams.filter((t) => t.league === league));
    if (prev !== today) expect(moved(r.data)).toEqual([league]); // the others caught up with today
  });

  it("takes a league that breaks a rule when told to", async () => {
    const r = await run(today, STAGES.fewerGames, { accept: ["NBA"] });
    expect(r.held).toEqual([]);
    expect(gamesIn(season(r.data, "NBA", 2026))).toBe(902);
  });
});

describe("NHL lineage", () => {
  it("reads the league's old club names as today's franchises", () => {
    const teams = saved.teams.filter((t) => t.league === "NHL");
    const club = (name, y) => nhlClub(name, y, teams)?.name;
    expect(club("Winnipeg Jets (1979)", 1985)).toBe("Arizona Coyotes");
    expect(club("Winnipeg Jets", 2015)).toBe("Winnipeg Jets");
    expect(club("Atlanta Thrashers", 2005)).toBe("Winnipeg Jets");
    expect(club("Montréal Canadiens", 1950)).toBe("Montreal Canadiens");
    expect(club("Quebec Nordiques", 1990)).toBe("Colorado Avalanche");
    expect(club("Ottawa Senators", 1920)).toBeUndefined();
    expect(club("Ottawa Senators", 1995)).toBe("Ottawa Senators");
    expect(club("Montreal Maroons", 1930)).toBeUndefined();
  });
});
