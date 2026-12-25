import { ifChampion, winPct } from "./engine";
import { playing } from "./fresh";
import { LEAGUES } from "./types";
import type { Dataset, FanSummary, League, LeagueData, Options, Result, Season, Team } from "./types";

/** A picked team in the season being played. */
export interface SeasonRow {
  team: Team;
  w: number;
  l: number;
  t: number;
  /** How many of the losses came in overtime, in hockey. */
  ot: number | null;
  /** How the record compares with the seasons in the fan's years. */
  note: string;
  /** How far from the nearer end that is, 0 being the best or the worst. Null when there is nothing to make of it: too early, or in the middle. */
  far: number | null;
  /** The fan's number if this team wins the title, or null when it no longer can. */
  title: number | null;
  /** Why there is no such number. */
  out: string | null;
}

/** Before this much of the season is played, a record says little. */
const EARLY = 0.25;

const played = (row: Season["rows"][string]) => row[0] + row[1] + (row[2] ?? 0);

/** Games in a full season: as many as last year, or more once someone has played more. */
function fullSeason(league: League, { seasons }: LeagueData, now: Season): number {
  const last = seasons.filter((s) => !s.live).at(-1);
  // The NHL went from 82 games to 84 in 2026-27.
  const longer = league === "NHL" && now.y >= 2026 ? 84 : 0;
  return Math.max(longer, ...[now, ...(last ? [last] : [])].flatMap((s) => Object.values(s.rows).map(played)));
}

/** "4th best of your 57 seasons", counting this one, from the nearer end. In the middle it is always from the best. */
function compare(pct: number, past: number[], born: boolean): { far: number | null; note: string } {
  if (!past.length) return { far: 0, note: born ? "The first season of your lifetime" : "The first season in these years" };
  const of = past.length + 1;
  const above = past.filter((p) => p > pct).length;
  const below = past.filter((p) => p < pct).length;
  const good = above <= below;
  const ahead = good ? above : below;
  const word = good ? "best" : "worst";
  const whose = `of ${born ? "your " : ""}${of} seasons`;
  const level = above + below < past.length;
  if (ahead >= Math.max(3, of / 3)) return { far: null, note: `${nth(above + 1)} best ${whose}` };
  const note = ahead ? `${nth(ahead + 1)} ${word} ${whose}` : `${level ? "Level with the" : "The"} ${word} ${whose}`;
  return { far: ahead, note };
}

export function nth(n: number): string {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${teen ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** One picked team's row in a season that is under way. */
export function seasonRow(data: Dataset, opts: Options, result: Result, picks: string[], born: boolean, team: Team, season: Season): SeasonRow | null {
  const league = data.leagues[team.league]!;
  const row = season.rows[team.key];
  if (!row) return null;
  const { games, pct } = winPct(row, !!league.draws);
  if (!games) return null;
  const full = fullSeason(team.league, league, season);
  const past = (result.byKey.get(team.key)?.series ?? []).filter((p) => !p.live).map((p) => p.pct);
  // The league says who is out. With no games left the playoffs may also have gone on without them.
  const out = season.out?.includes(team.key) ? "Out of the playoff race" : played(row) >= full ? "Regular season over" : null;
  const { far, note } = played(row) < full * EARLY ? { far: null, note: `${played(row)} of ${full} games played` } : compare(pct, past, born);
  return {
    team, w: row[0], l: row[1], t: row[2] ?? 0, ot: season.ot ? season.ot[team.key] ?? 0 : null,
    note, far,
    title: out ? null : ifChampion(data, opts, result, picks, team),
    out,
  };
}

/** Every picked team whose league is playing now, the one whose title would move the fan's number most first. */
export function thisSeason(data: Dataset, opts: Options, result: Result, fan: FanSummary, picks: string[], born: boolean, now: number): SeasonRow[] {
  const on = (league: League) => {
    const s = (!opts.leagues || opts.leagues.includes(league)) && playing(data, league, now);
    return s && s.y >= opts.from && s.y <= opts.to ? s : null;
  };
  const rise = (r: SeasonRow) => (r.title === null ? -Infinity : r.title - fan.index);
  return LEAGUES.flatMap((league) => {
    const team = data.teams.find((t) => t.league === league && picks.includes(t.key));
    const season = team && on(league);
    return (season && seasonRow(data, opts, result, picks, born, team, season)) || [];
  }).sort((a, b) => (rise(b) === rise(a) ? 0 : rise(b) - rise(a)));
}

/** The row worth saying next to the number: the one nearest to a best or a worst, or else the first. */
export function headline(rows: SeasonRow[]): SeasonRow | undefined {
  return rows.reduce<SeasonRow | undefined>((a, b) => (a && (a.far ?? Infinity) <= (b.far ?? Infinity) ? a : b), undefined);
}

/** "12-2", or "19-16-3" in hockey, where the third number is losses in overtime. */
export const recordNow = ({ w, l, t, ot }: SeasonRow) => (ot === null ? `${w}-${l}${t ? `-${t}` : ""}` : `${w}-${l - ot}-${ot}`);
