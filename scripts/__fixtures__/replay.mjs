// Plays the recorded replies back in place of the live feeds.

import { existsSync, readFileSync } from "node:fs";

const file = new URL("feeds.json", import.meta.url);
const FEEDS = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
export const DAY = new Date("2026-12-24T17:00:00Z");

/** Replies the tests need that the daily build does not ask for. */
const board = (path, dates) => `https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${dates}`;
const month = (path, m) => board(path, `${m}&limit=900`);
export const pwhl = (view) => `https://lscluster.hockeytech.com/feed/index.php?feed=modulekit&key=446521baf8c38984&client_code=pwhl&fmt=json&view=${view}`;
export const extraUrls = [
  // The finals of 2024, 2025 and 2026.
  ...[2024, 2025].map((y) => board("football/nfl", `${y}&seasontype=3&week=5`)),
  ...[202410, 202511, 202610].map((m) => month("baseball/mlb", m)),
  ...[202506, 202606].flatMap((m) => [month("basketball/nba", m), month("hockey/nhl", m)]),
  ...[202412, 202512, 202612].map((m) => month("soccer/usa.1", m)),
  ...[202411, 202511, 202611].map((m) => month("soccer/usa.nwsl", m)),
  ...[202410, 202510, 202610].map((m) => month("basketball/wnba", m)),
  ...[2024, 2025, 2026].flatMap((y) => ["soccer/usa.1", "soccer/usa.nwsl", "basketball/wnba"].map((p) => `https://site.api.espn.com/apis/v2/sports/${p}/standings?season=${y}`)),
  pwhl("brackets&season_id=6"),
  pwhl("brackets&season_id=9"),
];

/** The data as it was before 2024: a build has to fill the rest, new clubs included, from the replies. */
export function stripped(data) {
  const leagues = Object.fromEntries(Object.entries(data.leagues).map(([l, x]) => [l, { ...x, seasons: x.seasons.filter((s) => s.y < 2024) }]));
  return { ...data, leagues, teams: data.teams.filter((t) => leagues[t.league].seasons.some((s) => s.rows[t.key])) };
}

/** A getJson that answers from the recording. `stage` can change a reply (it gets a copy, and a way to read others) or throw. Seasons that were not recorded have not started. */
export function replay(stage = (url, reply) => reply) {
  const feeds = (url) => structuredClone(FEEDS[url]);
  return async (url) => {
    const saved = FEEDS[url] ?? (/standings\?season=/.test(url) ? {} : /scoreboard/.test(url) ? { events: [] } : undefined);
    const reply = stage(url, saved && structuredClone(saved), feeds);
    if (!reply) throw new Error(`the feed at ${new URL(url).host} answers HTTP 404`);
    return reply;
  };
}
