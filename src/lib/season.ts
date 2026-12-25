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
  /** The fan's number if this team wins the title, or null when a title is out of reach. */
  title: number | null;
  /** Why there is no such number. */
  out: string | null;
}

/** Before this much of the season is played, a record says little. */
const EARLY = 0.25;
/** Champions from before this year won leagues too different to say what a title takes today. */
const MODERN = 1980;

const played = (row: Season["rows"][string]) => row[0] + row[1] + (row[2] ?? 0);

/** Games in a full season: as many as last year, or more once someone has played more. */
function fullSeason(league: League, { seasons }: LeagueData, now: Season): number {
  const last = seasons.filter((s) => !s.live).at(-1);
  // The NHL went from 82 games to 84 in 2026-27.
  const longer = league === "NHL" && now.y >= 2026 ? 84 : 0;
  return Math.max(longer, ...[now, ...(last ? [last] : [])].flatMap((s) => Object.values(s.rows).map(played)));
}

/** The poorest record that has won this league's title in modern times. */
function poorestChampion({ seasons, draws }: LeagueData): number {
  return Math.min(1, ...seasons.flatMap((s) => (s.y >= MODERN && !s.live && s.champ && s.rows[s.champ] ? [winPct(s.rows[s.champ], !!draws).pct] : [])));
}

/** "4th best of your 57 seasons", counting this one, from the nearer end. */
function compare(pct: number, past: number[], born: boolean): string {
  if (!past.length) return born ? "The first season of your lifetime" : "The first season in these years";
  const of = past.length + 1;
  const above = past.filter((p) => p > pct).length;
  const below = past.filter((p) => p < pct).length;
  const good = above <= below;
  const ahead = good ? above : below;
  const word = good ? "best" : "worst";
  const whose = `of ${born ? "your " : ""}${of} seasons`;
  if (ahead) return `${nth(ahead + 1)} ${word} ${whose}`;
  if (above + below < past.length) return `Level with the ${word} ${whose}`;
  return `The ${word} ${whose}`;
}

function nth(n: number): string {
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
  const left = full - played(row);
  const past = (result.byKey.get(team.key)?.series ?? []).filter((p) => !p.live).map((p) => p.pct);
  // With no games left the playoffs may have gone without them. Before that, winning every one may still not be enough.
  const out = left <= 0 ? "Regular season over" : (pct * games + left) / (games + left) < poorestChampion(league) ? "Too far back to win it all" : null;
  return {
    team, w: row[0], l: row[1], t: row[2] ?? 0, ot: season.ot ? season.ot[team.key] ?? 0 : null,
    note: played(row) < full * EARLY ? `${played(row)} of ${full} games played` : compare(pct, past, born),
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
