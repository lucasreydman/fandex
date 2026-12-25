import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { bounds } from "./engine";
import { decode, defaults, EMPTY_PICKS, encode, open, reduce, serialize, visible } from "./state";
import type { Session, State } from "./state";
import type { Dataset } from "./types";

const data = raw as unknown as Dataset;
const { min, max } = bounds(data);
const base = defaults(max);
const visit = (search: string, stored: string | null = null) => open(search, stored, base, data, min, max);
const edit = (s: Session, patch: Partial<State>) => reduce(s, { type: "edit", patch });

const bears: State = { ...base, year: 1985, picks: { ...EMPTY_PICKS, NFL: "nfl-chi", MLB: "mlb-chc" } };
const saved = serialize({ mine: bears, link: null, showing: "mine", chosen: true }, max);
const FRIEND = "?y=1990&t=nfl-nyj.nba-ny.mlb-nyy.nhl-nyr";

const states: [string, State][] = [
  ["a birth year with teams", bears],
  ["no teams", { ...base, year: 1972 }],
  ["all time, birth year kept", { ...bears, mode: "all", year: 1972 }],
  ["custom years", { ...bears, mode: "custom", year: 1980, to: 1999 }],
  ["custom years put away for all time", { ...bears, mode: "all", year: 1980, to: 1999 }],
  ["scoring, leagues, tab and colours", {
    ...bears, weights: { record: 10, consistency: 0, titles: 90 }, halfLife: 15, includeLive: true,
    off: ["NHL", "CFL"], includeInactive: false, teamColors: false, tab: "cities",
  }],
];

describe("saving", () => {
  it.each(states)("keeps %s through a save and a visit to the bare address", (_, state) => {
    const s = visit("", serialize({ mine: state, link: null, showing: "mine", chosen: true }, max));
    expect(s).toEqual({ mine: state, link: null, showing: "mine", chosen: true });
  });

  it.each(states)("keeps %s through a reload", (_, state) => {
    const s = visit(encode(state, max), serialize({ mine: state, link: null, showing: "mine", chosen: true }, max));
    expect(s).toEqual({ mine: state, link: null, showing: "mine", chosen: true });
  });

  it("still reads what the first version saved", () => {
    const s = visit("", JSON.stringify({ q: "?y=1985&t=nfl-chi.mlb-chc", teamColors: false }));
    expect(s.mine).toEqual({ ...bears, teamColors: false });
    expect(visit("", "{}").mine).toEqual(base);
    expect(visit("", "not json").mine).toEqual(base);
  });

  it("saves no years or teams for someone who has chosen none", () => {
    expect(JSON.parse(serialize(visit(""), max))).toEqual({ teamColors: true });
    expect(JSON.parse(serialize(visit(FRIEND), max))).toEqual({ teamColors: true });
  });
});

describe("the address", () => {
  it.each(["fbclid=abc", "utm_source=x&utm_medium=y", "gclid=1"])("ignores %s", (junk) => {
    expect(visit(`?${junk}`, saved)).toEqual(visit("", saved));
    expect(visit(`?${junk}`)).toEqual(visit(""));
    expect(visit(`${FRIEND}&${junk}`, saved)).toEqual(visit(FRIEND, saved));
  });

  it("reads every kind of link already sent", () => {
    const s = decode("?y=1980&to=1999&t=nfl-nyj&w=10.20.70&r=6&x=nhl.cfl&live=1&inactive=0&tab=seasons", base, data, min, max);
    expect(s).toMatchObject({ mode: "custom", year: 1980, to: 1999, weights: { record: 10, consistency: 20, titles: 70 }, halfLife: 6, off: ["NHL", "CFL"], includeLive: true, includeInactive: false, tab: "seasons" });
    expect(s.picks).toEqual({ ...EMPTY_PICKS, NFL: "nfl-nyj" });
    expect(decode("?era=all&t=nfl-nyj", base, data, min, max).mode).toBe("all");
  });

  it("takes a link with teams and no year at the default year, not the visitor's", () => {
    expect(visible(visit("?t=nfl-nyj", saved)).year).toBe(base.year);
  });

  it("keeps your own fan when a link only names a tab", () => {
    const s = visit("?tab=cities", saved);
    expect(s.showing).toBe("mine");
    expect(s.mine).toEqual({ ...bears, tab: "cities" });
  });
});

describe("opening someone's link", () => {
  it("shows theirs and leaves the saved copy identical", () => {
    const s = visit(FRIEND, saved);
    expect(s.showing).toBe("link");
    expect(visible(s).picks.NFL).toBe("nfl-nyj");
    expect(serialize(s, max)).toBe(saved);
    // Looking around, or trying another year on their teams, still does not touch yours.
    expect(serialize(edit(edit(s, { tab: "cities" }), { year: 1970 }), max)).toBe(saved);
  });

  it("goes back to yours, and still has theirs", () => {
    const s = reduce(visit(FRIEND, saved), { type: "mine" });
    expect(visible(s)).toEqual(bears);
    expect(s.link!.picks.NFL).toBe("nfl-nyj");
    expect(visible(reduce(s, { type: "link" })).picks.NFL).toBe("nfl-nyj");
  });

  it("saves theirs only when asked to", () => {
    const s = reduce(visit(FRIEND, saved), { type: "keep" });
    expect(visible(visit("", serialize(s, max))).picks.NHL).toBe("nhl-nyr");
  });

  it("does not become a newcomer's own when they change it, until they keep it", () => {
    const s = visit(FRIEND);
    expect(edit(s, { tab: "seasons" })).toMatchObject({ showing: "link", changed: false });
    const s2 = edit(s, { year: 1991 });
    expect(s2).toMatchObject({ showing: "link", chosen: false, changed: true, mine: base });
    expect(visible(s2).year).toBe(1991);
    expect(serialize(s2, max)).toBe(serialize(s, max));
    expect(visible(visit("", serialize(reduce(s2, { type: "keep" }), max)))).toMatchObject({ year: 1991, picks: { NFL: "nfl-nyj" } });
  });

  it("saves a colour preference without saving their teams", () => {
    const s = visit("", serialize(edit(visit(FRIEND, saved), { teamColors: false }), max));
    expect(s.mine).toEqual({ ...bears, teamColors: false });
  });
});
