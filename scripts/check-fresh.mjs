// Looks for leagues that have gone quiet, after the daily refresh.
//
// It trusts no single cause. If a league's games stop adding up it asks the
// scoreboard whether any were played, so a break for the All-Star game or the
// Olympics raises nothing, and a fault nobody thought of still does.
//
// Usage: node scripts/check-fresh.mjs [--data <file>] [--report <file>] [--out <file>] [--blocked]
//   --data    look at this file instead of data.json
//   --report  what build-data.mjs held back
//   --out     where to write the problems (they are always printed)
//   --blocked the run failed before it could publish

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getJson as fetchJson } from "./get-json.mjs";

const DAY = 864e5;
const QUIET_DAYS = 4;
const CHAMPION_DAYS = 10;

// ESPN names NBA and NHL seasons by the year they end; we use the year they start.
const BOARD = {
  NFL: ["football/nfl", 0], NBA: ["basketball/nba", 1], MLB: ["baseball/mlb", 0], NHL: ["hockey/nhl", 1],
  MLS: ["soccer/usa.1", 0], WNBA: ["basketball/wnba", 0], NWSL: ["soccer/usa.nwsl", 0],
};
const PWHL = "https://lscluster.hockeytech.com/feed/index.php?feed=modulekit&key=446521baf8c38984&client_code=pwhl&fmt=json";

/** Regular-season games completed between two moments, as [{ y, at }], from a source other than the standings. */
export async function gamesPlayed(league, since, until, getJson = fetchJson) {
  const inside = (g) => g.at >= since && g.at < until;
  if (BOARD[league]) {
    const [sport, offset] = BOARD[league];
    const out = [];
    for (let m = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), 1)); m < until; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
      const d = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${sport}/scoreboard?dates=${m.toISOString().slice(0, 7).replace("-", "")}&limit=900`);
      for (const e of d.events ?? []) if (e.season?.slug === "regular-season" && e.status?.type?.completed) out.push({ y: e.season.year - offset, at: new Date(e.date) });
    }
    return out.filter(inside);
  }
  if (league === "PWHL") {
    const seasons = (await getJson(`${PWHL}&view=seasons`)).SiteKit.Seasons;
    const s = seasons.find((x) => /regular/i.test(x.season_name) && new Date(x.start_date) < until && new Date(x.end_date).getTime() + DAY > since.getTime());
    if (!s) return [];
    const games = (await getJson(`${PWHL}&view=schedule&season_id=${s.season_id}`)).SiteKit.Schedule ?? [];
    const start = new Date(s.start_date);
    const y = start.getUTCMonth() >= 6 ? start.getUTCFullYear() : start.getUTCFullYear() - 1;
    // The feed gives a day and a local time; midnight after the game is close enough.
    return games.filter((g) => g.final === "1").map((g) => ({ y, at: new Date(new Date(g.date_played).getTime() + DAY) })).filter(inside);
  }
  return []; // the CFL has no feed to ask
}

const longDay = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const label = (league, y, split) => (split || ["NBA", "NHL"].includes(league) ? `${y}-${String((y + 1) % 100).padStart(2, "0")}` : String(y));

/**
 * Every league that needs a person, as { league, title, lines }, at most one
 * entry per league. `unsure` lists leagues we could not check, whose open
 * issues must be left alone. Nothing here changes from one day to the next
 * while a problem stays the same.
 */
export async function findProblems({ data, report = {}, now, played = gamesPlayed }) {
  const problems = [];
  const unsure = [];
  for (const [league, { seasons, split }] of Object.entries(data.leagues)) {
    const found = []; // the first is the title
    const held = report.held?.find((h) => h.league === league);
    const last = seasons.at(-1);
    const until = new Date(now.getTime() - DAY); // yesterday's late games may still be on their way
    try {
      if (last.live && last.asOf) {
        // Results "as of" a day run to the early hours of the next one, UTC.
        const since = new Date(new Date(last.asOf).getTime() + DAY + 9 * 36e5);
        if (now - since > (QUIET_DAYS - 1) * DAY && (await played(league, since, until)).some((g) => g.y === last.y)) {
          found.push(`${league} has not updated since ${longDay(last.asOf)}`);
        }
      } else if (!last.live) {
        const missing = (await played(league, new Date(now.getTime() - 5 * DAY), until)).find((g) => !seasons.some((s) => s.y === g.y));
        if (missing) found.push(`${league} has started its ${label(league, missing.y, split)} season, and the site does not have it`);
      }
    } catch (e) {
      unsure.push(league);
      console.error(`${league}: could not ask whether games were played: ${e.message}`);
    }
    if (held) found.push(`${league} was held back: ${held.reason}`);
    for (const s of seasons.slice(-3)) {
      if (!s.decided && s.postEnd && now - new Date(s.postEnd) > CHAMPION_DAYS * DAY) found.push(`${league} has no champion for ${label(league, s.y, split)}, and the final was due by ${longDay(s.postEnd)}`);
    }
    for (const n of report.notes ?? []) if (n.league === league) found.push(`${league}: ${n.text}`);
    if (league === "CFL") {
      // The Grey Cup is played in mid November, and nothing can read it for us.
      const y = now.getUTCMonth() === 11 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
      if (!seasons.some((s) => s.y >= y && s.decided)) found.push(`CFL needs its ${y} season and Grey Cup added by hand, in scripts/source/leagues/CFL.json`);
    }
    if (found.length) problems.push({ league, title: found[0], lines: found });
  }
  return { problems, unsure };
}

async function main() {
  const value = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  let result;
  if (process.argv.includes("--blocked")) {
    const title = "The daily update is stuck and nothing was published";
    result = { problems: [{ league: "SITE", title, lines: [title, "A step failed before the data could be published. The log of the latest Refresh data run says which"] }], unsure: ["all"] };
  } else {
    const data = JSON.parse(await readFile(value("--data") ?? path.join(root, "src", "data", "data.json"), "utf8"));
    const report = value("--report") ? JSON.parse(await readFile(value("--report"), "utf8")) : {};
    result = await findProblems({ data, report, now: new Date() });
  }
  for (const p of result.problems) console.log(`- ${p.lines.join("\n    ")}`);
  if (!result.problems.length) console.log("every league is up to date");
  if (value("--out")) await writeFile(value("--out"), JSON.stringify(result));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
