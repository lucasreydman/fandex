import { LEAGUES } from "./types";
import type { Dataset, League, Season } from "./types";

type Dated = Season & { /** The day this season's results last moved. */ asOf?: string };

const DAY = 864e5;
// Shorter silences are ordinary: an NFL week, an All-Star break.
const BEHIND_DAYS = 7;

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const the = (l: League) => (["MLS", "NWSL"].includes(l) ? l : `the ${l}`);

/** "Results through 23 December", and any league in season that stopped before that. */
export function freshness(data: Dataset): string {
  const last = LEAGUES.flatMap((l) => {
    const s = data.leagues[l]?.seasons.at(-1) as Dated | undefined;
    return s?.asOf ? [{ l, live: !!s.live, asOf: s.asOf }] : [];
  });
  // A run holds results up to the night before it.
  const newest = last.map((x) => x.asOf).sort().at(-1) ?? new Date(Date.parse(data.generatedAt) - 29 * 36e5).toISOString().slice(0, 10);
  const behind = last.filter((x) => x.live && Date.parse(newest) - Date.parse(x.asOf) > BEHIND_DAYS * DAY);
  return [`Results through ${day(newest)}`, ...behind.map((x) => `${the(x.l)} through ${day(x.asOf)}`)].join(", ");
}
