import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { bounds, compute, summarize } from "./engine";
import { randomPicks } from "./fan";
import { cameFrom, fanPath, readPath, savedPath, shareLinks, theirs } from "./share";
import { FAN } from "./shape";
import { decode, defaults, EMPTY_PICKS, serialize, toOptions } from "./state";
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
    "19900/nfl-nyj", "1990/NFL-NYJ", "all/nfl-nyj/x", "1990/../x", `1990/${"nfl-nyj.".repeat(5000)}`,
  ])("turns away %.40s", (path) => expect(read(path)).toBeNull());

  it("keeps custom scoring on the old kind of link, and in the picture", () => {
    expect(shareLinks(jets, max)).toEqual({ page: "/r/1990/nfl-nyj.nba-ny", picture: "/r/1990/nfl-nyj.nba-ny/card.png" });
    const own = { ...jets, halfLife: 6, off: ["CFL" as const] };
    const { page, picture } = shareLinks(own, max);
    expect(decode(page.slice(1), defaults(max), data, min, max)).toEqual(own);
    expect(picture).toBe("/r/1990/nfl-nyj.nba-ny/card.png?r=6&x=cfl");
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
