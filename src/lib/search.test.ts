import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { cityPicks, randomPicks } from "./fan";
import { fold, searchCities, searchTeams } from "./search";
import { CORE, LEAGUES } from "./types";
import type { Dataset, League, Team } from "./types";

const { teams } = raw as unknown as Dataset;
const names = (q: string, league?: League) => searchTeams(teams, q, league).map((h) => h.team.name);
const top = (q: string, league?: League) => names(q, league)[0];
const metros = new Map<string, Team[]>();
for (const t of teams) metros.set(t.metro, [...(metros.get(t.metro) ?? []), t]);

describe("team search", () => {
  it("finds teams by abbreviation, nickname and earlier name, whichever league is open", () => {
    const wanted: [string, string][] = [
      ["NYY", "New York Yankees"], ["sonics", "Oklahoma City Thunder"], ["expos", "Washington Nationals"], ["niners", "San Francisco 49ers"],
      ["sixers", "Philadelphia 76ers"], ["habs", "Montreal Canadiens"], ["A's", "Athletics"], ["redskins", "Washington Commanders"],
      ["whalers", "Carolina Hurricanes"], ["la raiders", "Las Vegas Raiders"], ["ny yankees", "New York Yankees"], ["redsox", "Boston Red Sox"], ["trailblazers", "Portland Trail Blazers"],
    ];
    for (const [q, name] of wanted) for (const l of [undefined, ...CORE]) expect(top(q, l), `${q} in ${l}`).toBe(name);
  });

  it("says which earlier name matched, and only then", () => {
    expect(searchTeams(teams, "sonics")[0].was).toBe("Seattle SuperSonics");
    expect(searchTeams(teams, "thunder")[0].was).toBeUndefined();
  });

  it("finds every New York team, and none that left", () => {
    const found = searchTeams(teams, "new york").map((h) => h.team);
    expect(found.map((t) => t.key).sort()).toEqual(teams.filter((t) => t.metro === "New York").map((t) => t.key).sort());
    expect(names("new york", "NFL").slice(0, 2)).toEqual(["New York Giants", "New York Jets"]);
  });

  it("puts the open league first among equal matches", () => {
    expect(top("cardinals", "NFL")).toBe("Arizona Cardinals");
    expect(top("cardinals", "MLB")).toBe("St. Louis Cardinals");
    expect(top("bos", "NFL")).toBe("New England Patriots");
    expect(top("car", "NFL")).toBe("Carolina Panthers");
    expect(top("oilers", "NFL")).toBe("Edmonton Oilers");
  });

  it("finds each team by its full name, nickname and abbreviation in its own league", () => {
    for (const t of teams) {
      expect(top(t.name, t.league), t.name).toBe(t.name);
      expect(names(t.nick, t.league), t.nick).toContain(t.name);
      expect(names(t.abbr, t.league), t.abbr).toContain(t.name);
    }
  });

  it("ignores accents and punctuation, and an empty box finds nothing", () => {
    expect(fold("CF Montréal")).toBe("cf montreal");
    expect(top("st louis blues")).toBe("St. Louis Blues");
    expect(names("  ")).toEqual([]);
    expect(names("zzz")).toEqual([]);
  });

  it("finds cities by name, short name and team", () => {
    const first = (q: string) => searchCities([...metros], q)[0]?.[0];
    expect(first("nyc")).toBe("New York");
    expect(first("oakland")).toBe("SF Bay Area");
    expect(first("packers")).toBe("Green Bay");
    expect(searchCities([...metros], "").length).toBe(metros.size);
  });
});

describe("filling several leagues at once", () => {
  it("never settles a league where the city has more than one team", () => {
    for (const [name, own] of metros) {
      const { picks, ask } = cityPicks(own, LEAGUES);
      for (const l of LEAGUES) {
        const n = own.filter((t) => t.league === l && !t.inactive).length;
        expect(!!picks[l], `${name} ${l}`).toBe(n === 1);
        expect(ask.some((a) => a.league === l), `${name} ${l}`).toBe(n > 1);
      }
    }
    expect(cityPicks(metros.get("New York")!, LEAGUES).ask.map((a) => a.league)).toEqual(["NFL", "NBA", "MLB", "NHL", "MLS"]);
  });

  it("makes a random fan with the big four and at most one more", () => {
    const counts = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const p = randomPicks(teams, LEAGUES);
      expect(CORE.every((l) => p[l])).toBe(true);
      counts.add(LEAGUES.filter((l) => p[l]).length);
    }
    expect([...counts].sort()).toEqual([4, 5]);
  });
});
