// Finds who won a finished season from the feeds, for seasons newer than our
// reference files. A season has a champion only once its last game is complete.

// How ESPN marks a deciding game: a note on the game, or a season stage of its own in soccer.
const FINAL = {
  NFL: { note: /super bowl/i, single: true },
  NBA: { note: /^nba finals/i },
  MLB: { note: /^world series/i },
  NHL: { note: /^stanley cup final/i },
  WNBA: { note: /^wnba finals/i },
  MLS: { stage: "mls-cup" },
  NWSL: { stage: "playoffs---championship" },
};

/** The deciding game among some scoreboard events of season y, as { champ, runnerUp } feed ids, or null while it is undecided. */
export function pickFinal(league, events, feedYear) {
  const rule = FINAL[league];
  const latest = [...events].sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const e of latest) {
    const c = e.competitions?.[0];
    if (!c || !e.status?.type?.completed || (feedYear && e.season?.year !== feedYear)) continue;
    if (rule.stage ? e.season?.slug !== rule.stage : !c.notes?.some((n) => rule.note.test(n.headline ?? ""))) continue;
    if (!rule.stage && !rule.single && !c.series?.completed) continue;
    const win = c.competitors.find((x) => x.winner);
    const lose = c.competitors.find((x) => !x.winner);
    if (win && lose) return { champ: String(win.team.id), runnerUp: String(lose.team.id) };
  }
  return null;
}

/**
 * Looks for the final of a season on ESPN's scoreboard, a month at a time from
 * just after the season's last day back through the whole postseason.
 */
export async function findFinal(league, { espnPath, y, feedYear, end, now, getJson }) {
  const board = `https://site.api.espn.com/apis/site/v2/sports/${espnPath}/scoreboard`;
  if (league === "NFL") return pickFinal(league, (await getJson(`${board}?dates=${y}&seasontype=3&week=5`)).events ?? [], feedYear);
  const last = new Date(Math.min(new Date(end).getTime() + 15 * 864e5, now.getTime()));
  for (let back = 0; back < 4; back++) {
    const month = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() - back, 1)).toISOString().slice(0, 7).replace("-", "");
    const hit = pickFinal(league, (await getJson(`${board}?dates=${month}&limit=900`)).events ?? [], feedYear);
    if (hit) return hit;
  }
  return null;
}

/** The PWHL has no scoreboard on ESPN, so its champion is read off the playoff bracket: the last round is one series, won by the first club to three. */
export function pickBracket(rounds) {
  const wins = (m) => [Number(m.team1_wins), Number(m.team2_wins)];
  const last = [...(rounds ?? [])].sort((a, b) => Number(a.round) - Number(b.round)).at(-1);
  if (!last || last.matchups?.length !== 1) return null;
  // Should the series ever get longer, the earlier rounds show how many wins one takes.
  const needed = Math.max(3, ...rounds.filter((r) => r !== last).flatMap((r) => r.matchups.flatMap(wins)));
  const m = last.matchups[0];
  const [a, b] = wins(m);
  if (Math.max(a, b) < needed) return null;
  const [champ, runnerUp] = a > b ? [m.team1, m.team2] : [m.team2, m.team1];
  return { champ: String(champ), runnerUp: String(runnerUp) };
}
