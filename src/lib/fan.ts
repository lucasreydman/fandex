import { EMPTY_PICKS } from "./state";
import type { Picks } from "./state";
import { CORE } from "./types";
import type { League, Team } from "./types";

/**
 * A believable fan: one team in each of the big four, from one home city as far
 * as it has them, and half the time one more hometown team from the other leagues.
 */
export function randomPicks(teams: Team[], leagues: League[], random: () => number = Math.random): Picks {
  const any = <T,>(pool: T[]): T | undefined => pool[Math.floor(random() * pool.length)];
  const active = teams.filter((t) => !t.inactive && leagues.includes(t.league));
  const home = any(active.filter((t) => CORE.includes(t.league)))?.metro;
  const next: Picks = { ...EMPTY_PICKS };
  for (const l of CORE) {
    const pool = active.filter((t) => t.league === l);
    next[l] = (any(pool.filter((t) => t.metro === home)) ?? any(pool))?.key ?? null;
  }
  const extra = random() < 0.5 ? any(active.filter((t) => t.metro === home && !CORE.includes(t.league))) : undefined;
  if (extra) next[extra.league] = extra.key;
  return next;
}

/** A city's teams: the leagues where it has just one are settled, and the rest are left to ask about. */
export function cityPicks(teams: Team[], leagues: League[]): { picks: Picks; ask: { league: League; teams: Team[] }[] } {
  const picks: Picks = { ...EMPTY_PICKS };
  const ask: { league: League; teams: Team[] }[] = [];
  for (const league of leagues) {
    const own = teams.filter((t) => t.league === league && !t.inactive);
    if (own.length === 1) picks[league] = own[0].key;
    else if (own.length) ask.push({ league, teams: own });
  }
  return { picks, ask };
}
