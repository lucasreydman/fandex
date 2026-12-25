import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { bounds, compute, summarize } from "./engine";
import { randomPicks } from "./fan";
import { cameFrom, fanPath, oldLink, plain, readPath, savedPath, scoredLike, shareLinks, theirs } from "./share";
import { FAN } from "./shape";
import { defaults, EMPTY_PICKS, open, serialize, toOptions } from "./state";
import type { State } from "./state";
import { fanVerdict, earlyDays, story, teamLine, titleShare } from "./story";
import { LEAGUES } from "./types";
import type { Dataset } from "./types";

const data = raw as unknown as Dataset;
const { min, max } = bounds(data);
const jets: State = { ...defaults(max), year: 1990, picks: { ...EMPTY_PICKS, NFL: "nfl-nyj", NBA: "nba-ny" } };
const read = (p: string) => readPath(p, data, min, max);

describe("the path of a shared result", () => {
  it.each<[string, State]>([
    ["1990/nfl-nyj.nba-ny", jets],
    ["all/nfl-nyj.nba-ny", { ...jets, mode: "all", year: defaults(max).year }],
    ["1980-1999/nfl-nyj.nba-ny", { ...jets, mode: "custom", year: 1980, to: 1999 }],
  ])("writes and reads %s", (path, state) => {
    expect(fanPath(state)).toBe(path);
    expect(read(path)).toEqual(state);
  });

  it("has room for every team there is, and for nine at once", () => {
    for (const t of data.teams) expect(read(`all/${t.key}`)?.picks[t.league]).toBe(t.key);
    const nine = LEAGUES.map((l) => data.teams.find((t) => t.league === l)!.key).join(".");
    expect(fanPath(read(`all/${nine}`)!)).toBe(`all/${nine}`);
  });

  it.each([
    "1990", "1990/", "1990/nfl-zzz", "1990/nfl-nyj.nfl-nyg", "1990/nfl-nyj.", "1890/nfl-nyj", "2990/nfl-nyj", "1999-1980/nfl-nyj",
    "19900/nfl-nyj", "1990/NFL-NYJ", "1990-/nfl-nyj", "1990-xabc/nfl-nyj", "1990-live-r6/nfl-nyj", "all/nfl-nyj/x", "1990/../x", `1990/${"nfl-nyj.".repeat(5000)}`,
  ])("turns away %.40s", (path) => expect(read(path)).toBeNull());

  it("carries everything changed in Scoring", () => {
    expect(shareLinks(jets)).toEqual({ page: "/r/1990/nfl-nyj.nba-ny", picture: "/r/1990/nfl-nyj.nba-ny/card.png" });
    const own: State = { ...jets, mode: "custom", to: 2020, weights: { record: 0, consistency: 5, titles: 100 }, halfLife: 6, includeLive: true, off: ["MLB", "CFL"], includeInactive: false };
    const path = "1990-2020-w0.5.100-r6-live-xmlb.cfl-current/nfl-nyj.nba-ny";
    expect(fanPath(own)).toBe(path);
    expect(read(path)).toEqual(own);
    expect(plain(path)).toBe("1990-2020/nfl-nyj.nba-ny");
    expect(scoredLike("all/nfl-chi", path)).toBe("all-w0.5.100-r6-live-xmlb.cfl-current/nfl-chi");
    expect(scoredLike("all/nfl-chi", "1990/nfl-nyj")).toBe("all/nfl-chi");
  });

  it("sends an old link to the fan's page, and your own address nowhere", () => {
    const own = serialize({ mine: jets, link: null, showing: "mine", chosen: true }, max);
    const to = (search: string, kept: string | null = null) => oldLink(search, open(search, kept, defaults(max), data, min, max));
    expect(to("?y=1990&t=nfl-nyj.nba-ny&fbclid=1")).toBe("/r/1990/nfl-nyj.nba-ny");
    expect(to("?y=1985&w=40.20.40&x=mlb&t=nfl-chi", own)).toBe("/r/1985-w40.20.40-xmlb/nfl-chi");
    expect(to("?y=1990&t=nfl-nyj.nba-ny", own)).toBeNull();
    expect(to("?y=1990", own)).toBeNull();
    expect(to("?tab=cities", own)).toBeNull();
    expect(to("?y=abc&t=nfl-xxx")).toBe("/r/nobody");
    expect(to("?y=abc&t=nfl-xxx", own)).toBe("/r/nobody");
  });

  it("reads this browser's own fan without the team data", () => {
    const kept = (s: State, chosen = true) => savedPath(serialize({ mine: s, link: null, showing: "mine", chosen }, max));
    expect(kept(jets)).toEqual({ path: "1990/nfl-nyj.nba-ny", custom: false });
    expect(kept({ ...jets, mode: "all", halfLife: 6 })).toEqual({ path: "all/nfl-nyj.nba-ny", custom: true });
    expect(kept({ ...jets, picks: EMPTY_PICKS })).toBeNull();
    for (const none of [null, undefined, "{}", "not json", "null"]) expect(savedPath(none)).toBeNull();
  });

  it("only leads back to a real path", () => {
    expect(cameFrom("?vs=1990/nfl-nyj&fbclid=1")).toBe("1990/nfl-nyj");
    expect(cameFrom("?vs=1990/nfl-nyj/all/nfl-chi")).toBe("1990/nfl-nyj/all/nfl-chi");
    expect(cameFrom("?vs=1990/nfl-nyj//evil.example")).toBeNull();
    expect(cameFrom("?vs=//evil.example")).toBeNull();
    expect(cameFrom("")).toBeNull();
  });

  it("is one regular expression, whole", () => expect(new RegExp(`^${FAN}$`).test("1990/nfl-nyj?x")).toBe(false));
});

describe("somebody else's card", () => {
  it("never says you, for any fan", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i++) {
      const born = 1930 + Math.floor(random() * 94);
      const birth = random() < 0.7;
      const result = compute(data, toOptions({ ...defaults(max), mode: birth ? "birth" : "custom", year: born, to: Math.min(max, born + 20) }, min, max));
      const picks = Object.values(randomPicks(data.teams, LEAGUES, random)).filter((k): k is string => !!k).slice(0, 1 + Math.floor(random() * 5));
      const fan = summarize(result, picks);
      if (!fan) continue;
      const lines = [...story(result, fan, birth ? born : null), fanVerdict(fan).line, earlyDays(fan, birth) ?? "", titleShare(fan).share ?? "", ...fan.picks.map((s) => teamLine(s, birth ? born : null, result.to))];
      for (const l of lines.map(theirs)) expect(l).not.toMatch(/\b(you|your|yours|they (is|was|has)|(carried|helped|hurt|held|let) they)\b/i);
    }
  });

  it("reads like a person wrote it", () => {
    expect(theirs("The Yankees carried you and the Jets held you back. Without the Jets you would be at 95%")).toBe("The Yankees carried them and the Jets held them back. Without the Jets they would be at 95%");
    expect(theirs("No team of yours has won in your lifetime")).toBe("No team of theirs has won in their lifetime");
    expect(theirs("You’ve lived like Bears fans")).toBe("They’ve lived like Bears fans");
  });
});
