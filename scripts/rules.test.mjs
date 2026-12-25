import { describe, expect, it } from "vitest";
import { checkLeague, checkSeason, rewritten } from "./rules.mjs";

const league = (...seasons) => ({ seasons });
const done = { y: 2025, n: 2, sd: 0.1, decided: true, champ: "a", rows: { a: [6, 4], b: [4, 6] } };
const live = { y: 2026, n: 2, sd: 0.1, live: true, rows: { a: [2, 1], b: [1, 2] } };

describe("rules", () => {
  it("passes a league that only moved forward", () => {
    expect(checkLeague(league(done, live), league(done, { ...live, rows: { a: [3, 1], b: [1, 3] } }), { size: 2 })).toEqual([]);
  });

  it("refuses anything that takes history away", () => {
    const check = (...next) => checkLeague(league(done, live), league(...next), { names: new Map([["a", "Aces"], ["b", "Bees"]]) });
    expect(check(live)).toEqual(["the 2025 season is gone"]);
    expect(check(done, { ...live, n: 1, rows: { a: [2, 1] } })).toContain("2026 is missing Bees");
    expect(check(done, { ...live, rows: { a: [1, 1], b: [1, 1] } })).toEqual(["2026 has fewer games than the last copy (2 against 3)"]);
    expect(check({ ...done, champ: "b" }, live)).toEqual(["the 2025 champion changed from Aces to Bees"]);
    expect(check({ ...done, live: true }, live)).toContain("2025 was finished and is now in progress");
  });

  it("lets our own reference files correct a champion", () => {
    expect(checkLeague(league(done), league({ ...done, champ: "b" }), { given: new Set([2025]) })).toEqual([]);
  });

  it("spots a finished season whose records changed, unless our own files changed it", () => {
    const next = league({ ...done, rows: { b: [5, 5], a: [5, 5] } }, { ...live, rows: { a: [3, 1], b: [1, 3] } });
    expect(rewritten(league(done, live), next).map((c) => c.text)).toEqual(["the feed changed the finished 2025 season (a 5-5 against 6-4, b 5-5 against 4-6)"]);
    expect(rewritten(league(done, live), next, { ours: new Set([2025]) })).toEqual([]);
    expect(rewritten(league(done), league({ ...done, rows: { b: [4, 6], a: [6, 4] } }))).toEqual([]);
    expect(rewritten(league(done), league({ ...done, n: 3 }))).toHaveLength(1);
  });

  it("refuses a season that does not add up", () => {
    const opts = { y: 2026, maxGames: 17, recent: true };
    expect(checkSeason([["a", "Aces", 5, 1, 0], ["b", "Bees", 1, 5, 0]], opts)).toEqual([]);
    expect(checkSeason([["a", "Aces", 5, 1, 0], ["b", "Bees", 1, 2, 0]], opts)).toEqual(["2026 has 6 wins but 3 losses"]);
    expect(checkSeason([["a", "Aces", 18, 0, 0], ["b", "Bees", 0, 18, 0]], opts)).toHaveLength(2);
    expect(checkSeason([["a", "Aces", 1, 1, 0], ["a", "Bees", 1, 1, 0]], opts)).toEqual(["2026 lists a club twice"]);
    expect(checkSeason([["a", "Aces", NaN, 1, 0]], opts)).toEqual(["2026 has an impossible record for Aces"]);
  });
});
