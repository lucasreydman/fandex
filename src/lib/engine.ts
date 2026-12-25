import { LEAGUES } from "./types";
import type { BirthYear, CityLuck, CitySpell, Dataset, FanSummary, League, MetroStat, Missing, Options, Result, Season, SeasonPoint, Team, TeamStat, Weights } from "./types";

export const DEFAULT_WEIGHTS: Weights = { record: 50, consistency: 30, titles: 20 };

// A season's z-scores are spread about 1.6 times narrower than the long-run
// ones, so the average is scaled up before it is weighted.
const SEASON_Z_SCALE = 1.6;

// A short track record is weaker evidence than a long one, so scores are pulled
// toward average by n / (n + PRIOR_SEASONS). Nine seasons keep 69% of their
// score, thirty keep 88%. It stops a young expansion team outranking decades of work.
const PRIOR_SEASONS = 4;

/** With fewer years than this behind it, a number is one title away from being a different number. */
export const EARLY_YEARS = 10;

/** Leagues whose seasons start in autumn and end in spring. */
const SPLIT: League[] = ["NBA", "NHL", "PWHL"];

/** The year people file a season under: the one its title was won in, or for football the one it started in. */
export function endYear(league: League, y: number): number {
  return SPLIT.includes(league) ? y + 1 : y;
}

export function seasonLabel(league: League, y: number): string {
  return SPLIT.includes(league) ? `${y}-${String((y + 1) % 100).padStart(2, "0")}` : String(y);
}

/** What the franchise was called, and where it played, in the season that started in year y. */
export function eraAt(team: Team, y: number): { name: string; metro: string } {
  if (!team.eras?.length) return { name: team.name, metro: team.metro };
  let era = team.eras[0];
  for (const e of team.eras) if (e[0] <= y) era = e;
  return { name: era[1], metro: era[2] };
}

export function bounds(data: Dataset): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const lg of LEAGUES) {
    const s = data.leagues[lg]?.seasons;
    if (!s?.length) continue;
    min = Math.min(min, s[0].y);
    max = Math.max(max, s[s.length - 1].y);
  }
  return { min, max };
}

function std(values: number[]): { mean: number; sd: number } {
  if (!values.length) return { mean: 0, sd: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  return { mean, sd };
}

// Seasons that ended with nobody crowned: the 1904 and 1994 World Series were never played,
// and the 1919 Stanley Cup final was called off.
const NO_TITLE: Partial<Record<League, number[]>> = { MLB: [1904, 1994], NHL: [1918] };

/** The titles won in a season: usually one, two in the early AFL years, none until it is decided. */
export function titlesDecided(league: League, s: Season): number {
  return s.decided && !NO_TITLE[league]?.includes(s.y) ? 1 + (s.also?.length ?? 0) : 0;
}

/** What one season adds to a franchise's totals. */
interface Line { w: number; l: number; t: number; pct: number; z: number; k: number; surplus: number; due: number; champ: boolean; runnerUp: boolean }
type Scored = SeasonPoint & Line;

/** The games of a season that count, and its win rate. Soccer draws count as half a win; the rare tie elsewhere is left out. */
export function winPct(row: Season["rows"][string], draws: boolean): { games: number; pct: number } {
  const t = draws ? row[2] ?? 0 : 0;
  const games = row[0] + row[1] + t;
  return { games, pct: (row[0] + t / 2) / games };
}

/** A franchise's season as the scoring sees it, or null when it did not play. */
function line(league: League, s: Season, key: string, draws: boolean, k: number): Line | null {
  const row = s.rows[key];
  if (!row) return null;
  const t = row[2] ?? 0;
  const { games, pct } = winPct(row, draws);
  if (!games) return null;
  const champ = s.champ === key || !!s.also?.some((a) => a.champ === key);
  const runnerUp = s.runnerUp === key || !!s.also?.some((a) => a.runnerUp === key);
  // Titles against what an average club would expect that year. The AFL years
  // of 1960-65 had two championships on offer; a live season has none yet.
  const available = 1 + (s.also?.length ?? 0);
  return {
    w: row[0], l: row[1], t, pct, z: s.sd > 0 ? (pct - 0.5) / s.sd : 0, k, champ, runnerUp, due: titlesDecided(league, s) / s.n,
    surplus: s.decided ? k * ((champ ? 1 : 0) - available / s.n) : 0,
  };
}

/** Running totals. Only ever added to, so a span can grow a season at a time. */
class Totals {
  seasons = 0; w = 0; l = 0; t = 0; titles = 0; due = 0; finalsLost = 0; elite = 0; dud = 0;
  won = 0; played = 0; private zSum = 0; private kSum = 0; private surplus = 0;
  private draws: boolean;
  constructor(draws: boolean) { this.draws = draws; }
  add(p: Line) {
    this.seasons++;
    this.w += p.w; this.l += p.l; this.t += p.t;
    // Where draws are part of the game they count as half a win; elsewhere the rare tie is left out.
    this.won += p.k * (p.w + (this.draws ? p.t / 2 : 0));
    this.played += p.k * (p.w + p.l + (this.draws ? p.t : 0));
    this.zSum += p.k * p.z; this.kSum += p.k; this.surplus += p.surplus;
    this.due += p.due;
    if (p.champ) this.titles++;
    if (p.runnerUp) this.finalsLost++;
    if (p.z >= 1) this.elite++;
    if (p.z <= -1) this.dud++;
  }
  get pct() { return this.won / this.played; }
  get avgZ() { return this.zSum / this.kSum; }
  get titleRate() { return this.surplus / this.kSum; }
}

function total(points: Scored[], draws: boolean): Totals {
  const t = new Totals(draws);
  for (const p of points) t.add(p);
  return t;
}

/** The last step of the scoring: how a franchise's totals compare with the rest of its league. */
function scorer(league: Totals[], weights: Weights) {
  const wSum = weights.record + weights.consistency + weights.titles || 1;
  // How spread out this league is over the span: RMS distance of franchise records from .500.
  const leagueSd = Math.sqrt(league.reduce((a, t) => a + (t.pct - 0.5) ** 2, 0) / league.length);
  const title = std(league.map((t) => t.titleRate));
  return (t: Totals) => {
    const z = leagueSd > 0 ? (t.pct - 0.5) / leagueSd : 0;
    const titleZ = title.sd > 0 ? (t.titleRate - title.mean) / title.sd : 0;
    const blend = (weights.record * z + weights.consistency * t.avgZ * SEASON_Z_SCALE + weights.titles * titleZ) / wSum;
    return { z, titleZ, composite: blend * (t.seasons / (t.seasons + PRIOR_SEASONS)) };
  };
}

/** Where a composite falls between the worst franchise (0) and the best (100). */
function place(composite: number, min: number, max: number): number {
  return max > min ? ((composite - min) / (max - min)) * 100 : 50;
}
/** Where an average team lands on the team and city scale. Not 50: the best franchises are further from the middle than the worst. */
export function averageScore(result: Result): number {
  return clamp(place(0, result.min, result.max));
}
/** Win rate across several teams, by the same rule as each one's own. */
function winRate(teams: { won: number; played: number }[]): number {
  return teams.reduce((a, s) => a + s.won, 0) / teams.reduce((a, s) => a + s.played, 0);
}
const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** The seasons of a league that count, and how much each weighs. */
function counted(data: Dataset, opts: Options, league: League) {
  const source = data.leagues[league];
  if (!source || (opts.leagues && !opts.leagues.includes(league))) return null;
  const seasons = source.seasons.filter((s) => s.y >= opts.from && s.y <= opts.to && (opts.includeLive || !s.live));
  if (!seasons.length) return null;
  const latest = seasons[seasons.length - 1].y;
  return {
    league, seasons, draws: !!source.draws,
    teams: data.teams.filter((t) => t.league === league && !(opts.excludeInactive && t.inactive)),
    weightOf: (y: number) => (opts.halfLife > 0 ? 0.5 ** ((latest - y) / opts.halfLife) : 1),
  };
}

/** Each franchise's latest title in these seasons. */
function lastTitles(seasons: Season[]): Map<string, TeamStat["lastTitle"]> {
  const last = new Map<string, TeamStat["lastTitle"]>();
  for (const s of seasons) {
    if (s.champ) last.set(s.champ, { y: s.y });
    for (const a of s.also ?? []) if (a.champ) last.set(a.champ, { y: s.y, afl: true });
  }
  return last;
}

/** Why a franchise has no season that counts. */
function whyMissing(data: Dataset, opts: Options, team: Team): Missing {
  if (opts.leagues && !opts.leagues.includes(team.league)) return { team, why: "league" };
  if (opts.excludeInactive && team.inactive) return { team, why: "inactive" };
  const played = (data.leagues[team.league]?.seasons ?? []).filter((s) => s.rows[team.key]);
  const live = played.find((s) => s.live && s.y >= opts.from && s.y <= opts.to);
  if (live) return { team, why: "playing", y: live.y };
  const first = played[0]?.y, last = played[played.length - 1]?.y;
  if (first !== undefined && first > opts.to) return { team, why: "later", y: first };
  if (last !== undefined && last < opts.from) return team.inactive ? { team, why: "folded", y: last } : { team, why: "playing" };
  return { team, why: "away" };
}

export function compute(data: Dataset, opts: Options): Result {
  const stats: TeamStat[] = [];
  const spells: CitySpell[] = [];
  const span = {} as Result["span"];

  for (const league of LEAGUES) {
    const source = counted(data, opts, league);
    span[league] = null;
    if (!source) continue;
    const { seasons, draws, weightOf } = source;
    span[league] = { first: seasons[0].y, last: seasons[seasons.length - 1].y, count: seasons.length };

    const last = lastTitles(data.leagues[league]!.seasons);
    const here = lastTitles(seasons);
    const rows: { stat: TeamStat; points: Scored[]; totals: Totals }[] = [];
    for (const team of source.teams) {
      const points: Scored[] = [];
      for (const s of seasons) {
        const p = line(league, s, team.key, draws, weightOf(s.y));
        if (!p) continue;
        const era = eraAt(team, s.y);
        points.push({ ...p, y: s.y, live: !!s.live, as: era.name !== team.name ? era.name : undefined, metro: era.metro });
      }
      if (!points.length) continue;
      const totals = total(points, draws);
      rows.push({
        totals, points,
        stat: {
          team, seasons: totals.seasons, w: totals.w, l: totals.l, t: totals.t, pct: totals.pct, won: totals.won, played: totals.played, z: 0, avgZ: totals.avgZ,
          elite: totals.elite, dud: totals.dud, titles: totals.titles, due: totals.due, finalsLost: totals.finalsLost,
          titleZ: 0, composite: 0, index: 0, rank: 0, leagueRank: 0, lastTitle: last.get(team.key) ?? null, lastTitleHere: here.get(team.key) ?? null, series: points,
        },
      });
    }

    const score = scorer(rows.map((r) => r.totals), opts.weights);
    for (const r of rows) {
      Object.assign(r.stat, score(r.totals));
      // A franchise's seasons count toward the city it was playing in at the time.
      const byMetro = new Map<string, Scored[]>();
      for (const p of r.points) {
        const g = byMetro.get(p.metro);
        if (g) g.push(p); else byMetro.set(p.metro, [p]);
      }
      const home = eraAt(r.stat.team, r.points[r.points.length - 1].y).metro;
      for (const [metro, points] of byMetro) {
        const t = byMetro.size === 1 ? r.totals : total(points, draws);
        const last = points[points.length - 1];
        spells.push({
          team: r.stat.team, stat: r.stat, metro,
          name: last.as ?? r.stat.team.name,
          first: points[0].y, last: last.y,
          seasons: t.seasons, w: t.w, l: t.l, pct: t.pct, won: t.won, played: t.played, titles: t.titles, finalsLost: t.finalsLost,
          composite: score(t).composite, index: 0,
          current: metro === home && metro === r.stat.team.metro && !r.stat.team.inactive,
        });
      }
    }
    rows.map((r) => r.stat).sort((a, b) => b.composite - a.composite).forEach((s, i) => (s.leagueRank = i + 1));
    stats.push(...rows.map((r) => r.stat));
  }

  stats.sort((a, b) => b.composite - a.composite);
  const max = stats.length ? stats[0].composite : 1;
  const min = stats.length ? stats[stats.length - 1].composite : 0;
  const toIndex = (c: number) => place(c, min, max);
  stats.forEach((s, i) => { s.rank = i + 1; s.index = toIndex(s.composite); });

  const groups = new Map<string, CitySpell[]>();
  for (const s of spells) {
    // A short stay can score outside the range set by whole franchises, so keep it on the scale.
    s.index = clamp(toIndex(s.composite));
    const g = groups.get(s.metro);
    if (g) g.push(s); else groups.set(s.metro, [s]);
  }
  const metros: MetroStat[] = [...groups].map(([name, teams]) => {
    // Weighted by seasons, so a two-year stopover doesn't count like a sixty-year stay.
    const n = teams.reduce((a, s) => a + s.seasons, 0);
    const composite = teams.reduce((a, s) => a + s.composite * s.seasons, 0) / n;
    const m = data.metros[name];
    teams.sort((a, b) => Number(b.current) - Number(a.current) || b.composite - a.composite);
    return {
      name, lat: m.lat, lon: m.lon, region: m.region, teams, composite, index: clamp(toIndex(composite)),
      pct: winRate(teams), titles: teams.reduce((a, s) => a + s.titles, 0),
      finalsLost: teams.reduce((a, s) => a + s.finalsLost, 0), rank: 0,
    };
  });
  metros.sort((a, b) => b.composite - a.composite).forEach((m, i) => (m.rank = i + 1));

  const byKey = new Map(stats.map((s) => [s.team.key, s]));
  const missing = new Map(data.teams.filter((t) => !byKey.has(t.key)).map((t) => [t.key, whyMissing(data, opts, t)]));
  return { to: opts.to, teams: stats, byKey, missing, metros, min, max, span };
}

/** The picked teams that are not part of the number. */
export function skipped(result: Result, picks: string[]): Missing[] {
  return picks.flatMap((k) => result.missing.get(k) ?? []);
}

/** How finely scores are sorted when they are added up across leagues. */
const STEP = 0.005;

/** How many ways there are to reach each total, taking one score from each pool. */
function totals(pools: number[][]): { low: number; ways: Float64Array } {
  let low = 0;
  let ways = new Float64Array([1]);
  for (const pool of pools) {
    const steps = pool.map((c) => Math.round(c / STEP));
    const min = Math.min(...steps);
    const next = new Float64Array(ways.length + Math.max(...steps) - min);
    for (let i = 0; i < ways.length; i++) {
      const n = ways[i];
      if (n) for (const v of steps) next[i + v - min] += n;
    }
    low += min;
    ways = next;
  }
  return { low, ways };
}

/**
 * The share of fans who had it worse, 1 to 99: everyone who could follow one team from each
 * pool, any team as likely as the next, with equals counted as half. Exact, not sampled.
 */
function luck(mine: number[], pools: number[][]): number {
  let worse = 0;
  if (pools.length === 1) {
    // Equal scores can differ in the last digit, depending on the order their seasons were added.
    for (const c of pools[0]) worse += Math.abs(c - mine[0]) < 1e-9 ? 0.5 : c < mine[0] ? 1 : 0;
  } else {
    // Half the leagues against the other half, which is far quicker than adding them all up.
    const half = pools.length >> 1;
    const a = totals(pools.slice(0, half));
    const b = totals(pools.slice(half));
    const target = mine.reduce((sum, c) => sum + Math.round(c / STEP), 0) - a.low - b.low;
    let below = 0;
    let seen = 0;
    for (let i = a.ways.length - 1; i >= 0; i--) {
      // Everything in b that leaves the pair under the target, then the ones that meet it.
      const meets = target - i;
      while (seen < meets && seen < b.ways.length) below += b.ways[seen++];
      worse += a.ways[i] * (below + (meets >= 0 && meets < b.ways.length ? b.ways[meets] / 2 : 0));
    }
  }
  return Math.max(1, Math.min(99, (worse / pools.reduce((n, p) => n * p.length, 1)) * 100));
}

/** The teams a league's fans can follow: the ones playing today. */
export function rivals(result: Result, league: League): TeamStat[] {
  const all = result.teams.filter((s) => s.team.league === league);
  const current = all.filter((s) => !s.team.inactive);
  return current.length ? current : all;
}

/** Where a team stands among its own league's current ones, counted from the nearer end: "4th best", "3rd worst". */
export function standing(result: Result, s: TeamStat, by: "composite" | "z" | "avgZ" = "composite"): { place: string; of: number } {
  const others = rivals(result, s.team.league).filter((t) => t !== s);
  const above = others.filter((t) => t[by] > s[by]).length;
  const below = others.filter((t) => t[by] < s[by]).length;
  const of = others.length + 1;
  const nth = (n: number, end: string) => (n ? `${ordinal(n + 1)} ${end}` : end);
  return { place: above < of / 2 ? nth(above, "best") : nth(below, "worst"), of };
}

function ordinal(n: number): string {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${teen ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** The number for a set of teams, one per league: the share of fans of the same leagues who had it worse. */
export function fanLuck(result: Result, teams: TeamStat[]): number {
  return luck(teams.map((s) => s.composite), teams.map((s) => rivals(result, s.team.league).map((r) => r.composite)));
}

/**
 * The number a fan of each city's own teams would have, in the leagues this fan follows.
 * Where a city has two teams in a league, it is halfway between them.
 */
export function cityLuck(result: Result, leagues: League[]): CityLuck[] {
  const pools = new Map(leagues.map((l) => [l, rivals(result, l)]));
  const cities = new Map<string, TeamStat[]>();
  for (const l of leagues) for (const s of pools.get(l)!) {
    if (s.team.inactive) continue;
    const g = cities.get(s.team.metro);
    if (g) g.push(s); else cities.set(s.team.metro, [s]);
  }
  return [...cities].map(([name, teams]) => {
    const own = leagues.filter((l) => teams.some((s) => s.team.league === l));
    const mine = own.map((l) => {
      const here = teams.filter((s) => s.team.league === l);
      return here.reduce((a, s) => a + s.composite, 0) / here.length;
    });
    return { name, teams, index: luck(mine, own.map((l) => pools.get(l)!.map((s) => s.composite))) };
  }).sort((a, b) => b.index - a.index);
}

/** The same for a fan of one league, team by team, so that two teams in one city are not blended. */
export function teamLuck(result: Result, league: League): CityLuck[] {
  return rivals(result, league)
    .map((s) => ({ name: s.team.name, teams: [s], index: fanLuck(result, [s]) }))
    .sort((a, b) => b.index - a.index);
}

export function summarize(result: Result, picks: string[]): FanSummary | null {
  const chosen = picks.map((k) => result.byKey.get(k)).filter((s): s is TeamStat => !!s);
  if (!chosen.length) return null;

  // The year your teams were collectively at their best and worst. A team that did not play
  // counts as an average one, so a lone hot team doesn't win and a young club rules nothing out.
  // The year with the most titles comes first.
  const byYear = new Map<number, number>();
  const won = new Map<number, number>();
  for (const s of chosen) for (const p of s.series) {
    if (p.live) continue;
    const y = endYear(s.team.league, p.y);
    if (p.champ) won.set(y, (won.get(y) ?? 0) + 1);
    byYear.set(y, (byYear.get(y) ?? 0) + p.z / chosen.length);
  }
  const most = Math.max(0, ...won.values());
  let bestYear: FanSummary["bestYear"] = null;
  let worstYear: FanSummary["worstYear"] = null;
  for (const [y, z] of byYear) {
    if ((won.get(y) ?? 0) === most && (!bestYear || z > bestYear.z)) bestYear = { y, z };
    if (!worstYear || z < worstYear.z) worstYear = { y, z };
  }

  return {
    picks: chosen, skipped: skipped(result, picks), index: fanLuck(result, chosen),
    titles: chosen.reduce((a, s) => a + s.titles, 0),
    due: chosen.reduce((a, s) => a + s.due, 0),
    finalsLost: chosen.reduce((a, s) => a + s.finalsLost, 0),
    elite: chosen.reduce((a, s) => a + s.elite, 0),
    dud: chosen.reduce((a, s) => a + s.dud, 0),
    seasons: chosen.reduce((a, s) => a + s.seasons, 0),
    pct: winRate(chosen),
    bestYear, worstYear,
  };
}

/**
 * The fan's number if the season being played ended as it stands, with this team the champion.
 * It goes through the same scoring as the real thing, for the one league that would change.
 */
export function ifChampion(data: Dataset, opts: Options, result: Result, picks: string[], team: Team): number | null {
  const { league, key } = team;
  const source = data.leagues[league];
  const last = source?.seasons.at(-1);
  if (!source || !last?.live) return null;
  const won: Season = { ...last, live: false, decided: true, champ: key };
  const after = compute({ ...data, leagues: { [league]: { ...source, seasons: [...source.seasons.slice(0, -1), won] } } }, opts);
  const teams = [...result.teams.filter((s) => s.team.league !== league), ...after.teams];
  return summarize({ ...result, teams, byKey: new Map(teams.map((s) => [s.team.key, s])) }, picks)?.index ?? null;
}

/**
 * The fan's number for every possible starting year, for the "what if you were born in" curve.
 * Walks the seasons once from the newest back, adding each to running totals and reading
 * the score off as it goes. A season's weight hangs on the newest season, never on the
 * starting year, so nothing already added has to change.
 *
 * A year is settled once most of the teams have EARLY_YEARS finished seasons behind them.
 * Only settled years are fit to be called the luckiest or unluckiest. A club that has never
 * played that many has no say.
 */
export function curve(...args: Parameters<typeof curveSteps>): BirthYear[] {
  const steps = curveSteps(...args);
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** The same, stopping after every year, so that a page can draw and answer taps in between. */
export function* curveSteps(data: Dataset, opts: Options, picks: string[], minYear: number, maxYear: number): Generator<void, BirthYear[]> {
  const chosen = data.teams.filter((t) => picks.includes(t.key));
  // Only the leagues this fan follows have a say.
  const leagues = chosen.flatMap((own) => {
    const source = counted(data, { ...opts, from: minYear }, own.league);
    return source ? [{ ...source, own, byYear: new Map(source.seasons.map((s) => [s.y, s])), totals: new Map<string, Totals>(), composites: new Map<string, number>(), pool: [] as number[], finished: 0 }] : [];
  });
  const newest = Math.max(maxYear, ...leagues.map((l) => l.seasons[l.seasons.length - 1].y));
  const tested = () => leagues.filter((l) => l.finished >= EARLY_YEARS).length;
  const out: { y: number; index: number; tested: number }[] = [];
  for (let y = newest; y >= minYear; y--) {
    for (const lg of leagues) {
      const s = lg.byYear.get(y);
      if (!s) continue;
      const k = lg.weightOf(y);
      for (const team of lg.teams) {
        const p = line(lg.league, s, team.key, lg.draws, k);
        if (!p) continue;
        let t = lg.totals.get(team.key);
        if (!t) lg.totals.set(team.key, (t = new Totals(lg.draws)));
        t.add(p);
        if (!s.live && team === lg.own) lg.finished++;
      }
      const score = scorer([...lg.totals.values()], opts.weights);
      for (const [key, t] of lg.totals) lg.composites.set(key, score(t).composite);
      const current = lg.teams.filter((t) => !t.inactive && lg.composites.has(t.key));
      lg.pool = current.length ? current.map((t) => lg.composites.get(t.key)!) : [...lg.composites.values()];
    }
    if (y > maxYear) continue;
    const playing = leagues.filter((l) => l.composites.has(l.own.key));
    if (!playing.length) continue;
    out.push({ y, index: luck(playing.map((l) => l.composites.get(l.own.key)!), playing.map((l) => l.pool)), tested: tested() });
    yield;
  }
  // Only the whole walk shows which teams ever get there.
  const ever = tested();
  return out.reverse().map((p) => ({ y: p.y, index: p.index, settled: p.tested > ever / 2 }));
}

/** Fixed shares of fans, the same above the middle as below it: the middle fifth is average. */
export const VERDICTS: { min: number; title: string; line: string }[] = [
  { min: 95, title: "Spoiled rotten", line: "You have never known real suffering" },
  { min: 80, title: "Charmed life", line: "Multiple parades, and the years between were good too" },
  { min: 61, title: "Pretty good", line: "More good years than bad" },
  { min: 40, title: "Perfectly average", line: "The average fan experience, give or take a wild card exit" },
  { min: 21, title: "Rough", line: "You know the lottery odds by heart" },
  { min: 6, title: "Suffering", line: "Hope is a renewable resource, apparently" },
  { min: -Infinity, title: "Condolences", line: "Please seek support" },
];

export function verdict(index: number) {
  return VERDICTS.find((v) => Math.round(index) >= v.min) ?? VERDICTS[VERDICTS.length - 1];
}
