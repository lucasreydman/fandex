import type { Dataset, Options } from "./types";

/** Why teams that are picked give no number, in a heading and a line, with a start year that would. */
export function uncounted(data: Dataset, picks: string[], o: Options): { title: string; line: string; year?: number } | null {
  const teams = data.teams.filter((t) => picks.includes(t.key));
  if (!teams.length) return null;
  const one = teams.length === 1;
  const on = teams.filter((t) => (!o.leagues || o.leagues.includes(t.league)) && !(o.excludeInactive && t.inactive));
  if (!on.length) {
    return { title: one ? "Your team is switched off" : "Your teams are switched off", line: `Switch ${one ? "it" : "them"} back on in Scoring to get your number` };
  }
  const years = on.flatMap((t) => data.leagues[t.league]?.seasons.filter((s) => (o.includeLive || !s.live) && s.rows[t.key]).map((s) => s.y) ?? []);
  const earlier = years.filter((y) => y < o.from);
  const latest = Math.max(...on.flatMap((t) => data.leagues[t.league]?.seasons.at(-1)?.y ?? []));
  return {
    title: `Your ${one ? "team has" : "teams have"} no finished season ${o.to < latest ? `from ${o.from} to ${o.to}` : `since ${o.from}`}`,
    line: earlier.length ? "Start from an earlier year to get your number" : "Your number needs at least one",
    ...(earlier.length && { year: Math.max(...earlier) }),
  };
}
