import { LEAGUES } from "./types";
import type { Dataset, League, Season } from "./types";

type Dated = Season & { /** The day this season's results last moved. */ asOf?: string };

const DAY = 864e5;
// Shorter silences are ordinary: an NFL week, an All-Star break.
const BEHIND_DAYS = 7;
// Results are a day or two old when they arrive, and the page may be a day older than that.
const OLD_DAYS = 10;

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const the = (l: League) => (["MLS", "NWSL"].includes(l) ? l : `the ${l}`);

const newestDay = (data: Dataset) => LEAGUES.flatMap((l) => (data.leagues[l]?.seasons.at(-1) as Dated | undefined)?.asOf ?? []).sort().at(-1);
const isBehind = (asOf: string, newest: string) => Date.parse(newest) - Date.parse(asOf) > BEHIND_DAYS * DAY;

/** The season a league is playing now, or null when it is between seasons or its results are not known to be up to date. */
export function playing(data: Dataset, league: League, now: number): Season | null {
  const s = data.leagues[league]?.seasons.at(-1) as Dated | undefined;
  if (!s?.live || !s.asOf || isBehind(s.asOf, newestDay(data)!) || now - Date.parse(s.asOf) > OLD_DAYS * DAY) return null;
  return s;
}

// A run holds results up to the night before it.
const lastDay = (data: Dataset) => newestDay(data) ?? new Date(Date.parse(data.generatedAt) - 29 * 36e5).toISOString().slice(0, 10);

/** "Results through 23 December". */
export const through = (data: Dataset) => `Results through ${day(lastDay(data))}`;

/** The same, and any league in season that stopped before that. */
export function freshness(data: Dataset): string {
  const last = LEAGUES.flatMap((l) => {
    const s = data.leagues[l]?.seasons.at(-1) as Dated | undefined;
    return s?.asOf ? [{ l, live: !!s.live, asOf: s.asOf }] : [];
  });
  const newest = lastDay(data);
  const behind = last.filter((x) => x.live && isBehind(x.asOf, newest));
  return [through(data), ...behind.map((x) => `${the(x.l)} through ${day(x.asOf)}`)].join(", ");
}
