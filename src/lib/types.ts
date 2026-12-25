export type League = "NFL" | "NBA" | "MLB" | "NHL" | "MLS" | "WNBA" | "NWSL" | "PWHL" | "CFL";
/** The big four, which every view leads with. */
export const CORE: League[] = ["NFL", "NBA", "MLB", "NHL"];
export const MORE: League[] = ["MLS", "WNBA", "NWSL", "PWHL", "CFL"];
export const LEAGUES: League[] = [...CORE, ...MORE];

export interface Team {
  key: string;
  league: League;
  name: string;
  nick: string;
  place: string;
  abbr: string;
  color: string;
  alt: string;
  logo: string | null;
  logoDark: string | null;
  /** Where the franchise plays now. */
  metro: string;
  /** [first season, name then, metro then], oldest first. Present only for franchises that moved or were renamed. */
  eras?: [number, string, string][];
  /** A franchise that no longer plays but keeps its history, like the Arizona Coyotes. */
  inactive?: boolean;
}

export interface Season {
  /** Year the season started. */
  y: number;
  /** Clubs that played that season, including ones that no longer exist. */
  n: number;
  /** Spread of that season's records: RMS distance from .500. */
  sd: number;
  live?: boolean;
  decided?: boolean;
  champ?: string;
  runnerUp?: string;
  /** A second championship decided that season: the AFL title games of 1960-65. */
  also?: { champ?: string; runnerUp?: string }[];
  rows: Record<string, [number, number] | [number, number, number]>;
  /** Hockey, while the season is played: how many of each club's losses came in overtime. */
  ot?: Record<string, number>;
  /** While the season is played: the clubs their league has ruled out of the playoffs. */
  out?: string[];
}

export interface LeagueData {
  seasons: Season[];
  /** Draws are common and count as half a win (soccer). */
  draws?: boolean;
  /** Seasons span two calendar years and are labelled 2025-26. */
  split?: boolean;
}

export interface Dataset {
  generatedAt: string;
  warnings: string[];
  teams: Team[];
  metros: Record<string, { lat: number; lon: number; region: string }>;
  /** A league is absent when its reference data has not been built. */
  leagues: Partial<Record<League, LeagueData>>;
}

export interface Weights {
  /** Overall record across the whole span. */
  record: number;
  /** How good the typical season was. */
  consistency: number;
  /** Championships, against what an average club would have won. */
  titles: number;
}

export interface Options {
  from: number;
  to: number;
  includeLive: boolean;
  weights: Weights;
  /** Half-life in seasons for weighting recent years more. 0 turns it off. */
  halfLife: number;
  /** Leagues to score. All of them when left out. */
  leagues?: League[];
  /** Leave out franchises that no longer play, from the rankings, the cities and the scale. */
  excludeInactive?: boolean;
}

export interface SeasonPoint {
  y: number;
  w: number;
  l: number;
  t: number;
  pct: number;
  z: number;
  champ: boolean;
  runnerUp: boolean;
  live: boolean;
  /** The franchise's name that season, when it was not today's name. */
  as?: string;
  /** The metro area it played in that season. */
  metro: string;
}

export interface TeamStat {
  team: Team;
  seasons: number;
  w: number;
  l: number;
  t: number;
  pct: number;
  /** The two halves of pct, for adding teams together: wins, with a soccer draw as half, and the games that count. */
  won: number;
  played: number;
  z: number;
  avgZ: number;
  elite: number;
  dud: number;
  titles: number;
  /** Titles an average club would have won in the same seasons. */
  due: number;
  finalsLost: number;
  titleZ: number;
  composite: number;
  /** The team score: 0 is the worst franchise in the span, 100 the best. */
  index: number;
  rank: number;
  leagueRank: number;
  /** The season of its latest title on record, inside the span or not. afl marks an AFL title of 1960-65. */
  lastTitle: { y: number; afl?: boolean } | null;
  /** The latest one won in the years being scored. */
  lastTitleHere: TeamStat["lastTitle"];
  series: SeasonPoint[];
}

/** A franchise's time in one city: the Sonics' Seattle years, the Raiders' two stays in Oakland. */
export interface CitySpell {
  team: Team;
  stat: TeamStat;
  metro: string;
  /** What the club was called when it last played there. */
  name: string;
  first: number;
  last: number;
  seasons: number;
  w: number;
  l: number;
  pct: number;
  won: number;
  played: number;
  titles: number;
  finalsLost: number;
  composite: number;
  index: number;
  /** Still playing there today. */
  current: boolean;
}

export interface MetroStat {
  name: string;
  lat: number;
  lon: number;
  region: string;
  teams: CitySpell[];
  composite: number;
  index: number;
  pct: number;
  titles: number;
  finalsLost: number;
  rank: number;
}

/**
 * A franchise with no season that counts, and why: its league or inactive clubs are
 * switched off, its first season is still being played, it started later or folded
 * earlier than the years chosen, or it sat them out.
 */
export interface Missing {
  team: Team;
  why: "league" | "inactive" | "playing" | "later" | "folded" | "away";
  /** The season being played, the first one or the last one. */
  y?: number;
}

export interface Result {
  /** The last year chosen. */
  to: number;
  teams: TeamStat[];
  byKey: Map<string, TeamStat>;
  /** Every franchise that is not in teams. */
  missing: Map<string, Missing>;
  metros: MetroStat[];
  min: number;
  max: number;
  span: Record<League, { first: number; last: number; count: number } | null>;
}

export interface FanSummary {
  picks: TeamStat[];
  /** Teams the fan picked that are not part of the number. */
  skipped: Missing[];
  /** The share of fans who had it worse, 1 to 99. Not the 0 to 100 line that teams and cities are scored on. */
  index: number;
  titles: number;
  /** Titles an average club would have won in the same seasons. */
  due: number;
  finalsLost: number;
  elite: number;
  dud: number;
  seasons: number;
  pct: number;
  /** Filed under the year the season ended: 1995-96 is 1996. */
  bestYear: { y: number; z: number } | null;
  worstYear: { y: number; z: number } | null;
}

/** A mark on the card's row: a city and its teams in the fan's leagues, or one team, with the number a fan of them would have. */
export interface CityLuck {
  name: string;
  teams: TeamStat[];
  index: number;
}

/** A fan's number had they been born in year y. */
export interface BirthYear {
  y: number;
  index: number;
  /** Enough finished seasons behind it to be compared with other years. */
  settled: boolean;
}
