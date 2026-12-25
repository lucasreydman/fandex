import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DAY, pwhl, replay, stripped } from "./__fixtures__/replay.mjs";
import { build } from "./build-data.mjs";
import { pickBracket, pickFinal } from "./finals.mjs";

const json = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const SINCE = 2024;
// The last season of each league whose final is in the recorded replies. Later champions,
// found by the job or written down by hand, are not this test's business.
const LAST = { NFL: 2025, NBA: 2025, MLB: 2026, NHL: 2025, MLS: 2026, WNBA: 2026, NWSL: 2026, PWHL: 2025 };
const SOURCES = { NFL: "champions", NBA: "champions", MLB: "champions", NHL: "champions", MLS: "leagues/MLS", WNBA: "leagues/WNBA", NWSL: "leagues/NWSL", PWHL: "leagues/PWHL" };

describe("finals", () => {
  it("finds every champion since 2024 with none written down", async () => {
    // Our own files, minus what they say about the last three years.
    const read = async (name) => {
      const d = json(`source/${name}`);
      const lists = name === "champions.json" ? d : name.startsWith("leagues/") ? { champions: d.champions } : {};
      for (const k of Object.keys(lists)) d[k] = lists[k].filter((c) => c.season < SINCE);
      return d;
    };
    const { data, held } = await build({ prev: stripped(json("../src/data/data.json")), now: DAY, read, getJson: replay(), wait: async () => {}, log: () => {} });
    expect(held).toEqual([]);
    const name = new Map(data.teams.map((t) => [t.key, t.name]));
    const found = {};
    const wanted = {};
    for (const [league, file] of Object.entries(SOURCES)) {
      const d = json(`source/${file}.json`);
      const known = (file === "champions" ? d[league] : d.champions).filter((c) => c.season >= SINCE && c.season <= LAST[league]);
      // The two finals our files do not have, from Wikipedia: MLS Cup 2026 and the 2026 NWSL Championship.
      if (league === "MLS" && !known.some((c) => c.season === 2026)) known.push({ season: 2026, champion: "Vancouver Whitecaps", runnerUp: "New England Revolution" });
      if (league === "NWSL" && !known.some((c) => c.season === 2026)) known.push({ season: 2026, champion: "Kansas City Current", runnerUp: "Washington Spirit" });
      wanted[league] = known.map((c) => `${c.season} ${c.champion} over ${c.runnerUp}`);
      found[league] = data.leagues[league].seasons.filter((s) => s.y >= SINCE && s.y <= LAST[league] && s.decided).map((s) => `${s.y} ${name.get(s.champ)} over ${name.get(s.runnerUp)}`);
      expect(data.leagues[league].seasons.filter((s) => s.decided && s.live)).toEqual([]);
    }
    expect(found).toEqual(wanted);
    expect(Object.values(found).flat()).toHaveLength(20);
  });

  it("waits until a series is over", () => {
    const game = (date, completed, winner) => ({
      date, season: { year: 2026, slug: "post-season" }, status: { type: { completed: true } },
      competitions: [{ notes: [{ headline: "NBA Finals - Game 4" }], series: { completed }, competitors: [{ winner: winner === "1", team: { id: "1" } }, { winner: winner === "2", team: { id: "2" } }] }],
    });
    expect(pickFinal("NBA", [game("2026-06-10", false, "1")], 2026)).toBeNull();
    expect(pickFinal("NBA", [game("2026-06-13", true, "1"), game("2026-06-10", false, "2")], 2026)).toEqual({ champ: "1", runnerUp: "2" });
    expect(pickFinal("NBA", [game("2026-06-13", true, "1")], 2027)).toBeNull();
  });

  it("reads the PWHL bracket only when the last round is won", async () => {
    const rounds = (await replay()(pwhl("brackets&season_id=9"))).SiteKit.Brackets.rounds;
    expect(pickBracket(rounds)).toEqual({ champ: "3", runnerUp: "5" });
    expect(pickBracket(rounds.slice(0, 1))).toBeNull();
    expect(pickBracket([rounds[0], { ...rounds[1], matchups: [{ ...rounds[1].matchups[0], team1_wins: 2 }] }])).toBeNull();
    expect(pickBracket([])).toBeNull();
  });
});
