import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { DAY, replay, stripped } from "./__fixtures__/replay.mjs";
import { STAGES } from "./__fixtures__/stages.mjs";
import { build, nhlClub } from "./build-data.mjs";
import { findMetro } from "./extra-leagues.mjs";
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

  it("says which hockey losses came in overtime, in the season being played", () => {
    expect(season(today, "NHL", 2026)).toMatchObject({ rows: { "nhl-nyr": [19, 19] }, ot: { "nhl-nyr": 3 } });
    expect(season(today, "PWHL", 2026)).toMatchObject({ rows: { "pwhl-ott": [3, 3] }, ot: { "pwhl-ott": 1, "pwhl-bos": 0 } });
    for (const [l, y] of [["NHL", 2025], ["PWHL", 2025], ["NFL", 2026]]) expect(season(today, l, y).ot, l).toBeUndefined();
  });

  it("keeps which clubs the leagues have ruled out, only while the season is played", async () => {
    const mark = (e) => e.stats.push({ name: "clincher", displayValue: /Jets|Bills/.test(e.team.displayName) ? (/Jets/.test(e.team.displayName) ? "e" : "z") : undefined });
    const { data, held } = await run(today, { stage: (url, d) => {
      if (/nfl\/standings\?season=202[56]/.test(url)) d.standings.entries.forEach(mark);
      if (/nhle\.com\/v1\/standings\//.test(url)) for (const r of d.standings) if (/Rangers/.test(r.teamName.default)) r.clinchIndicator = "e";
      return d;
    } });
    expect(held).toEqual([]);
    expect(season(data, "NFL", 2026).out).toEqual(["nfl-nyj"]);
    expect(season(data, "NHL", 2026).out).toEqual(["nhl-nyr"]);
    for (const [l, y] of [["NFL", 2025], ["NHL", 2025], ["NBA", 2026]]) expect(season(data, l, y).out, l).toBeUndefined();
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

  it.each([
    ["swappedWin", "NFL", 2025, /^the feed changed the finished 2025 season \((Buffalo Bills|Miami Dolphins) [\d-]+ against [\d-]+, (Buffalo Bills|Miami Dolphins) [\d-]+ against [\d-]+\), and the site kept its own records$/],
    ["extraWin", "MLB", 2026, /^the feed changed the finished 2026 season \(New York Yankees [\d-]+ against [\d-]+\), and the site kept its own records$/],
  ])("%s leaves the finished season alone, says so, and every league still moves", async (name, league, y, text) => {
    const r = await run(behind(), STAGES[name]);
    expect(r.held).toEqual([]);
    expect(moved(r.data)).toEqual([]); // all caught up with today, that league's own new results included
    expect(r.notes).toEqual([{ league, text: expect.stringMatching(text) }]);
    const yes = await run(today, STAGES[name], { accept: [league] });
    expect(yes.notes).toEqual([]);
    expect(moved(yes.data)).toEqual([league]);
    expect(season(yes.data, league, y).rows).not.toEqual(season(today, league, y).rows);
  });

  it("takes a league that breaks a rule when told to", async () => {
    const r = await run(today, STAGES.fewerGames, { accept: ["NBA"] });
    expect(r.held).toEqual([]);
    expect(gamesIn(season(r.data, "NBA", 2026))).toBe(902);
  });

  // One club in each league gets two wins that nobody lost.
  const unbalanced = (url, d) => {
    if (/basketball\/nba\/standings\?season=2027/.test(url)) d.standings.entries.find((e) => e.team.abbreviation === "NY" || /Knicks/.test(e.team.displayName)).stats.find((s) => s.name === "wins").value += 2;
    if (/view=statviewtype/.test(url)) { const r = d.SiteKit.Statviewtype.find((x) => x.team_id); r.wins = Number(r.wins) + 2; }
    return d;
  };
  it("takes wins and losses that do not add up only when told to", async () => {
    const wins = (data, league) => Object.values(season(data, league, 2026).rows).reduce((a, r) => a + r[0], 0);
    const no = await run(today, { stage: unbalanced });
    expect(no.held.map((h) => h.league)).toEqual(["NBA", "PWHL"]);
    const yes = await run(today, { stage: unbalanced }, { accept: ["NBA", "PWHL"] });
    expect(yes.held).toEqual([]);
    for (const l of ["NBA", "PWHL"]) expect(wins(yes.data, l), l).toBe(wins(today, l) + 2);
  });

  it("never takes a record with a number missing", async () => {
    const stage = (url, d) => {
      if (/view=statviewtype/.test(url)) d.SiteKit.Statviewtype.find((x) => x.team_id && Number(x.losses) > 0).ot_losses = "?";
      return d;
    };
    const r = await run(today, { stage }, { accept: ["PWHL"] });
    expect(r.held.map((h) => h.league)).toEqual(["PWHL"]);
  });
});

describe("clubs keep their ids", () => {
  it("keeps the Packers' seasons, titles and links when the feed abbreviates them differently", async () => {
    const stage = (url, d) => {
      if (/nfl\/teams/.test(url)) d.sports[0].leagues[0].teams.find((x) => x.team.abbreviation === "GB").team.abbreviation = "GNB";
      return d;
    };
    const { data, held } = await run(today, { stage });
    expect(held).toEqual([]);
    expect(data.teams.find((t) => t.name === "Green Bay Packers")).toMatchObject({ key: "nfl-gb", abbr: "GNB" });
    const played = data.leagues.NFL.seasons.filter((s) => s.y <= 2025 && s.rows["nfl-gb"]);
    expect(played).toHaveLength(104);
    expect(played.filter((s) => s.champ === "nfl-gb")).toHaveLength(13);
  });

  it("adds the four clubs that joined the PWHL in 2026", async () => {
    const s = season(today, "PWHL", 2026);
    expect(s).toMatchObject({ live: true, n: 12 });
    expect(Object.keys(s.rows)).toHaveLength(12);
    const added = ["pwhl-det", "pwhl-ham", "pwhl-sj", "pwhl-vgs"].map((k) => today.teams.find((t) => t.key === k)).map((t) => [t.name, t.nick, t.metro]);
    expect(added).toEqual([
      ["Detroit Clutch", "Clutch", "Detroit"], ["Hamilton Havoc", "Havoc", "Hamilton"],
      ["San Jose Sea Lions", "Sea Lions", "SF Bay Area"], ["Vegas Vanguards", "Vanguards", "Las Vegas"],
    ]);
  });

  it("ships the season without a club it cannot place, and says so", async () => {
    const stage = (url, d) => {
      if (/view=teamsbyseason/.test(url)) Object.assign(d.SiteKit.Teamsbyseason.find((t) => t.code === "DET"), { city: "Gotham", name: "Gotham Clutch" });
      return d;
    };
    const r = await run(stripped(saved), { stage });
    expect(r.held).toEqual([]);
    expect(r.notes).toEqual([{ league: "PWHL", text: "the 2026 table lists Detroit Clutch, a club we could not place in a city" }]);
    expect(season(r.data, "PWHL", 2026).n).toBe(12);
    expect(Object.keys(season(r.data, "PWHL", 2026).rows)).toHaveLength(11);
    expect(r.data.teams.some((t) => t.name.endsWith("Clutch"))).toBe(false);
  });

  it("ships a club without a logo and says so, and keeps a logo it had", async () => {
    const stage = (url, d) => {
      if (/view=teamsbyseason/.test(url)) for (const t of d.SiteKit.Teamsbyseason) t.team_logo_url = null;
      return d;
    };
    const first = await run(stripped(saved), { stage });
    expect(first.held).toEqual([]);
    expect(first.notes).toContainEqual({ league: "PWHL", text: "Detroit Clutch has no logo" });
    const later = await run(today, { stage });
    expect(later.notes).toEqual([]);
    expect(later.data.teams).toEqual(today.teams);
  });

  it("places a new club by its city, or by how its name starts", () => {
    const metros = { ...JSON.parse(readFileSync(new URL("source/metros.json", import.meta.url), "utf8")) };
    expect(findMetro({ city: "Vegas", name: "Vegas Vanguards" }, metros)).toBe("Las Vegas");
    expect(findMetro({ city: "Montréal", name: "Montréal Victoire" }, metros)).toBe("Montreal");
    expect(findMetro({ city: "New York City FC", name: "New York City FC" }, metros)).toBe("New York");
    expect(findMetro({ city: "Boise", name: "Boise Bears" }, metros)).toBeUndefined();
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
