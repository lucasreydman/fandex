// Plays the recorded replies back in place of the live feeds.

import { existsSync, readFileSync } from "node:fs";

const file = new URL("feeds.json", import.meta.url);
const FEEDS = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
export const DAY = new Date("2026-12-24T17:00:00Z");

/** Replies the tests need that the daily build does not ask for. */
export const extraUrls = [];

/** The data as it would be with nothing fetched since 2024, so a build has to fill the rest from the replies. */
export const stripped = (data) => ({
  ...data,
  leagues: Object.fromEntries(Object.entries(data.leagues).map(([l, x]) => [l, { ...x, seasons: x.seasons.filter((s) => s.y < 2024) }])),
});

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
