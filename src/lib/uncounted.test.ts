import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { bounds, compute, summarize } from "./engine";
import { decode, defaults, toOptions } from "./state";
import { LEAGUES } from "./types";
import type { Dataset } from "./types";
import { uncounted } from "./uncounted";

const data = raw as unknown as Dataset;
const { min, max } = bounds(data);

function read(link: string) {
  const s = decode(link, defaults(max), data, min, max);
  const picks = LEAGUES.flatMap((l) => s.picks[l] ?? []);
  const options = toOptions(s, min, max);
  return { picks, options, fan: summarize(compute(data, options), picks), why: uncounted(data, picks, options) };
}

describe("teams that are picked but give no number", () => {
  it("suggests the nearest year that does", () => {
    // Later seasons are dropped by hand, so new ones in the data never change this.
    const { picks, options } = read("?y=2020&t=nba-ny.nhl-nyr");
    const old: Dataset = { ...data, leagues: Object.fromEntries(Object.entries(data.leagues).map(([l, d]) => [l, { ...d, seasons: d.seasons.filter((s) => s.y < 2020) }])) };
    expect(summarize(compute(old, options), picks)).toBeNull();
    const why = uncounted(old, picks, options)!;
    expect(why).toMatchObject({ title: "Your teams have no finished season since 2020", line: "Start from an earlier year to get your number", year: 2019 });
    expect(summarize(compute(old, { ...options, from: why.year! }), picks)).not.toBeNull();
  });

  it("names the years when they are custom, and suggests none before a club began", () => {
    const { fan, why } = read("?y=1950&to=1955&t=nhl-sea");
    expect(fan).toBeNull();
    expect(why).toEqual({ title: "Your team has no finished season from 1950 to 1955", line: "Your number needs at least one" });
  });

  it("points to Scoring when the league is off", () => {
    const { fan, why } = read("?y=1990&t=nfl-nyj&x=nfl");
    expect(fan).toBeNull();
    expect(why!.title).toBe("Your team is switched off");
    expect(why!.year).toBeUndefined();
  });

  it("says nothing with no teams", () => {
    expect(read("?y=1990").why).toBeNull();
  });
});
