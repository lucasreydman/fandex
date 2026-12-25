// What has to be true before a league's new data replaces its old data.
//
// Each league is judged alone: one that breaks a rule keeps its last good copy
// while the others ship. Everything here is a plain function of the data, so
// the rules can be tested without a feed.

export const gamesIn = (season) => Object.values(season.rows).reduce((a, r) => a + r[0] + r[1] + (r[2] ?? 0), 0);

/** How many of each club's losses came in overtime, where the feed says (a sixth number in its row): hockey fans read a record in three numbers. */
export function overtimeLosses(rows) {
  const known = rows.filter((r) => r[0] && r[5] !== undefined);
  return known.length ? Object.fromEntries(known.map((r) => [r[0], r[5]])) : undefined;
}

/** Clubs the league says can no longer reach the playoffs (marked "e" in a seventh number's place in its row). */
export function eliminated(rows) {
  const out = rows.filter((r) => r[0] && r[6] === "e").map((r) => r[0]).sort();
  return out.length ? out : undefined;
}

/** Records nobody can use, not even on purpose: a missing number, or two rows for one club. */
export function unusable(rows, y) {
  const problems = rows.filter((r) => !r.slice(2, 5).every((n) => Number.isInteger(n) && n >= 0)).map((r) => `${y} has an impossible record for ${r[1]}`);
  const keys = rows.map((r) => r[0]).filter(Boolean);
  if (new Set(keys).size !== keys.length) problems.push(`${y} lists a club twice`);
  return problems;
}

/** Problems inside one season, from rows of [key, name, wins, losses, ties]. */
export function checkSeason(rows, { y, maxGames, recent }) {
  const W = rows.reduce((a, r) => a + r[2], 0);
  const L = rows.reduce((a, r) => a + r[3], 0);
  const problems = unusable(rows, y);
  // Every game has one winner and one loser. Early records have a few holes, so allow a little slack there.
  if (Math.abs(W - L) > (recent ? 1 : Math.max(2, 0.01 * W))) problems.push(`${y} has ${W} wins but ${L} losses`);
  for (const [, name, w, l, t] of rows) {
    if (w + l + t > maxGames) problems.push(`${y} has ${w + l + t} games for ${name}`);
  }
  return problems;
}

/**
 * Seasons that were over, with a champion, whose records the feed has since
 * changed, as [{ season, old, text }]. `ours` holds the years whose records come
 * from our own reference files, which may correct them.
 */
export function rewritten(prev, next, { ours = new Set(), names = new Map() } = {}) {
  const byYear = new Map(next.seasons.map((s) => [s.y, s]));
  const record = (s, key) => s.rows[key]?.map((n) => n || 0).join("-") ?? "nothing";
  const out = [];
  for (const old of prev?.seasons ?? []) {
    const season = byYear.get(old.y);
    if (!season || old.live || !old.decided || ours.has(old.y)) continue;
    const off = [...new Set([...Object.keys(old.rows), ...Object.keys(season.rows)])].filter((k) => record(old, k) !== record(season, k));
    if (!off.length && old.n === season.n) continue;
    const what = off.slice(0, 3).map((k) => `${names.get(k) ?? k} ${record(season, k)} against ${record(old, k)}`);
    if (off.length > 3) what.push(`and ${off.length - 3} more`);
    if (!off.length) what.push(`${season.n} clubs against ${old.n}`);
    out.push({ season, old, text: `the feed changed the finished ${old.y} season (${what.join(", ")})` });
  }
  return out;
}

/**
 * Problems with a league's new seasons against the copy it would replace.
 * `size` is how many clubs the latest finished season must have, and `given`
 * holds the years whose champion comes from our own reference files, which may
 * correct what a feed said.
 */
export function checkLeague(prev, next, { size, given = new Set(), names = new Map() } = {}) {
  const problems = [];
  const name = (key) => (key ? names.get(key) ?? key : "nobody");
  const byYear = new Map(next.seasons.map((s) => [s.y, s]));
  for (const old of prev?.seasons ?? []) {
    const s = byYear.get(old.y);
    if (!s) { problems.push(`the ${old.y} season is gone`); continue; }
    const lost = Object.keys(old.rows).filter((k) => !s.rows[k]);
    if (lost.length) problems.push(`${old.y} is missing ${lost.slice(0, 3).map(name).join(", ")}${lost.length > 3 ? ` and ${lost.length - 3} more` : ""}`);
    const [before, now] = [gamesIn(old), gamesIn(s)];
    if (!lost.length && now < before) problems.push(`${old.y} has fewer games than the last copy (${now / 2} against ${before / 2})`);
    if (!old.live && s.live) problems.push(`${old.y} was finished and is now in progress`);
    if (old.decided && !given.has(old.y) && (!s.decided || s.champ !== old.champ)) problems.push(`the ${old.y} champion changed from ${name(old.champ)} to ${name(s.champ)}`);
  }
  const done = next.seasons.filter((s) => !s.live).at(-1);
  if (size && (!done || Object.keys(done.rows).length !== size)) problems.push(`the latest finished season has ${done ? Object.keys(done.rows).length : 0} clubs, expected ${size}`);
  for (const s of next.seasons.slice(-2)) {
    const rows = Object.values(s.rows);
    if (rows.length !== s.n) continue;
    const gap = rows.reduce((a, r) => a + r[0] - r[1], 0);
    if (Math.abs(gap) > 1) problems.push(`${s.y} wins and losses are ${Math.abs(gap)} apart`);
  }
  return problems;
}

/** The last day whose results a run can hold in full: yesterday, by North American time. */
export const resultsDay = (now) => new Date(now.getTime() - 29 * 36e5).toISOString().slice(0, 10);

/**
 * Marks each season in progress with `asOf`, the day its results last moved. It
 * changes only when games were added, so a feed that stops shows as a date that
 * stands still. A season that ends keeps its last date.
 */
export function stampMoved(prev, next, now, prevDay) {
  const before = new Map((prev?.seasons ?? []).map((s) => [s.y, s]));
  for (const s of next.seasons) {
    const old = before.get(s.y);
    if (!s.live && !old?.live && !old?.asOf) continue;
    s.asOf = old && gamesIn(old) === gamesIn(s) ? old.asOf ?? prevDay : resultsDay(now);
  }
  return next;
}
