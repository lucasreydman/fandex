import raw from "../data/data.json";
import { bounds, compute, standing, summarize } from "./engine";
import { customScoring, fanPath, readPath, theirs } from "./share";
import { toOptions } from "./state";
import { earlyDays, fanVerdict, leftOut, list, story, teamLine, teamName } from "./story";
import type { Dataset, SeasonPoint, Team } from "./types";

const data = raw as unknown as Dataset;
const { min: MIN, max: MAX } = bounds(data);

/** The day of the data. It goes in picture addresses, so that new results get a new picture. */
export const DATA_DAY = data.generatedAt.slice(0, 10);

export interface SideTeam {
  team: Pick<Team, "key" | "league" | "name" | "abbr" | "color" | "alt" | "logo" | "logoDark">;
  /** "4th best of 32". */
  place: string;
  /** "Last won in 2009, the year they turned 19". */
  line: string;
  titles: number;
  series: Omit<SeasonPoint, "metro">[];
}

/** One fan's finished result, small enough to send to a page and written about them, not to them. */
export interface Side {
  path: string;
  /** Something was changed in Scoring. */
  custom: boolean;
  /** "A fan born in 1990", "A fan, all time". */
  who: string;
  /** "born in 1990", "all time", "1980 to 1999". */
  years: string;
  /** The number on the card: the % of fans who had it worse. */
  n: number;
  title: string;
  line: string;
  story: string[];
  leftOut: string[];
  titles: number;
  finalsLost: number;
  elite: number;
  dud: number;
  /** Seasons counted, over all teams. */
  seasons: number;
  /** "Jets, Knicks, Yankees and Rangers", in full where two share a name, or "Jets, Knicks, Yankees and 6 more". */
  nicks: string;
  names: string;
  teams: SideTeam[];
  first: number;
  last: number;
}

/** Works out the fan a path stands for. Null for a path that is no real fan, or one with no finished season. */
export function side(path: string): Side | null {
  const s = readPath(path, data, MIN, MAX);
  if (!s) return null;
  const result = compute(data, toOptions(s, MIN, MAX));
  const fan = summarize(result, Object.values(s.picks).filter((k): k is string => !!k));
  if (!fan) return null;
  const born = s.mode === "birth" ? s.year : null;
  const years = born !== null ? `born in ${born}` : s.mode === "all" ? "all time" : `${s.year} to ${s.to}`;
  const v = fanVerdict(fan);
  const all = fan.picks.map((p) => p.team);
  const nicks = all.map((t) => teamName(t, all).replace(/^the /, ""));
  const seasons = fan.picks.flatMap((p) => p.series.map((x) => x.y));
  return {
    path: fanPath(s), custom: customScoring(fanPath(s)), years, who: born !== null ? `A fan ${years}` : `A fan, ${years}`,
    n: Math.round(fan.index), title: v.title, line: theirs(earlyDays(fan, born !== null) ?? v.line),
    story: story(result, fan, born).map(theirs), leftOut: leftOut(fan.skipped, all),
    titles: fan.titles, finalsLost: fan.finalsLost, elite: fan.elite, dud: fan.dud, seasons: seasons.length,
    nicks: list(nicks.length > 4 ? [...nicks.slice(0, 3), `${nicks.length - 3} more`] : nicks), names: list(all.map((t) => t.name)),
    teams: fan.picks.map((p) => {
      const { key, league, name, abbr, color, alt, logo, logoDark } = p.team;
      const { place, of } = standing(result, p);
      return {
        team: { key, league, name, abbr, color, alt, logo, logoDark },
        place: `${place.replace(/^[bw]/, (c) => c.toUpperCase())} of ${of}`, line: theirs(teamLine(p, born, result.to)), titles: p.titles,
        series: p.series.map(({ y, w, l, t, pct, z, champ, runnerUp, live, as }) => ({ y, w, l, t, pct, z, champ, runnerUp, live, as })),
      };
    }),
    first: Math.min(...seasons), last: Math.max(...seasons),
  };
}
