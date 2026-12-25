import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { compute, DEFAULT_WEIGHTS, skipped, summarize } from "./engine";
import { earlyDays, emptyCard, leftOut, titleShare } from "./story";
import { LEAGUES } from "./types";
import type { Dataset, Options } from "./types";

const full = raw as unknown as Dataset;
// Everything through the seasons that started in 2023. The one after is kept, but still being
// played, so new results never move these.
const data: Dataset = {
  ...full,
  leagues: Object.fromEntries(LEAGUES.map((lg) => [lg, {
    ...full.leagues[lg]!,
    seasons: full.leagues[lg]!.seasons.filter((s) => s.y <= 2024).map((s) => (s.y < 2024 ? s : { ...s, live: true, decided: false, champ: undefined, runnerUp: undefined })),
  }])),
};
const score = (o: Partial<Options>) => compute(data, { from: 1903, to: 2024, includeLive: false, weights: DEFAULT_WEIGHTS, halfLife: 0, ...o });

describe("teams that do not count", () => {
  it("never asks for a team when one is picked", () => {
    const result = score({ from: 2024 });
    const picks = ["nba-ny", "nhl-nyr"];
    expect(summarize(result, picks)).toBeNull();
    expect(emptyCard(skipped(result, picks))).toEqual({
      title: "Your first season is still being played",
      lines: ["Your number starts with the first finished season for the Knicks and the Rangers"],
    });
    expect(emptyCard(skipped(result, []))).toBeNull();
  });

  it("names the team and the reason", () => {
    const reason = (picks: string[], o: Partial<Options>) => {
      const result = score(o);
      return leftOut(skipped(result, picks), summarize(result, picks)?.picks.map((s) => s.team));
    };
    const others = LEAGUES.filter((l) => l !== "NFL");
    expect(reason(["nfl-nyj", "nba-ny"], { leagues: others })).toEqual(["Not counted: the Jets. The NFL is switched off in Scoring"]);
    expect(reason(["nhl-ari", "nba-ny"], { excludeInactive: true })).toEqual(["Not counted: the Coyotes. Inactive franchises are switched off in Scoring"]);
    expect(reason(["nhl-utah", "nba-ny"], {})).toEqual(["Not counted: the Mammoth. The 2024-25 NHL season is still being played"]);
    expect(reason(["mls-atx", "nba-ny"], { from: 1990, to: 2000 })).toEqual(["Not counted: Austin FC. The first season was 2021"]);
    expect(reason(["wnba-hou", "nba-ny"], { from: 2010 })).toEqual(["Not counted: the Comets. The last season was 2008"]);
    expect(reason(["nfl-cle", "nba-ny"], { from: 1996, to: 1998 })).toEqual(["Not counted: the Browns. There was no team in these years"]);
    // Two Rangers: the full name says which.
    expect(reason(["mlb-tex", "nhl-nyr"], { leagues: ["NHL"] })).toEqual(["Not counted: the Texas Rangers. MLB is switched off in Scoring"]);
    expect(reason(["nfl-nyj", "nba-ny"], {})).toEqual([]);
  });

  it("calls it early days only when there are few years", () => {
    expect(earlyDays(score({ from: 2020 }), true)).toBe("Early days. One title could move this a lot");
    expect(earlyDays(score({ from: 1970, to: 1974 }), false)).toBe("Only a few years. One title could move this a lot");
    expect(earlyDays(score({ from: 1970 }), true)).toBeNull();
    expect(earlyDays(score({ from: 2014 }), true)).toBeNull();
  });
});

describe("titles won against titles due", () => {
  const share = (picks: string[], from: number) => titleShare(summarize(score({ from }), picks)!);

  it("says owed, about even or more than your share", () => {
    expect(share(["nfl-buf", "nhl-buf"], 1985)).toEqual({ share: "You are owed 3", average: "An average fan over the same seasons would have seen about 3" });
    expect(share(["nfl-ne", "nba-bos", "mlb-bos", "nhl-bos"], 1987).share).toBe("8 more than your share");
    expect(share(["nfl-phi"], 1985).share).toBe("About what you were due");
  });

  it("says nothing about being owed before a whole title is due", () => {
    expect(share(["nfl-buf"], 2010)).toEqual({ share: null, average: "An average fan over the same seasons would have seen less than one" });
  });
});
