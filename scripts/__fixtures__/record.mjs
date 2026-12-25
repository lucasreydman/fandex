// Records real feed replies, cut down to the fields we read, so the tests run offline.
//
// Usage: node scripts/__fixtures__/record.mjs
// It runs the normal build against the live feeds and saves every reply to feeds.json.
// Only needed when a feed changes shape. The tests are written around 24 December 2026,
// so check what they expect after recording on another day.

import { readFile, writeFile } from "node:fs/promises";
import { build } from "../build-data.mjs";
import { getJson } from "../get-json.mjs";
import { extraUrls, stripped } from "./replay.mjs";

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
const STATS = ["wins", "losses", "ties", "clincher"];
const entry = (e) => ({ team: pick(e.team, ["id", "displayName", "location", "abbreviation"]), stats: e.stats.filter((s) => STATS.includes(s.name)).map((s) => pick(s, s.name === "clincher" ? ["name", "displayValue"] : ["name", "value"])) });
const table = (n) => ({
  ...(n.standings ? { standings: { season: n.standings.season, entries: n.standings.entries?.map(entry) } } : {}),
  ...(n.children ? { children: n.children.map(table) } : {}),
});

function trim(url, d) {
  if (/\/teams\?limit/.test(url)) {
    const team = (t) => ({
      ...pick(t, ["id", "abbreviation", "displayName", "name", "shortDisplayName", "location", "color", "alternateColor", "isActive", "isAllStar"]),
      logos: t.logos?.filter((l) => l.rel.includes("default") || (l.rel.includes("dark") && !l.rel.includes("scoreboard"))).slice(0, 2).map((l) => pick(l, ["href", "rel"])),
    });
    return { sports: [{ leagues: [{ teams: d.sports[0].leagues[0].teams.map((x) => ({ team: team(x.team) })) }] }] };
  }
  if (/\/standings\?season=/.test(url)) {
    // Finished soccer and WNBA tables come from our own files; only the dates are read.
    const datesOnly = /soccer|wnba/.test(url);
    const year = Number(/season=(\d+)/.exec(url)[1]);
    const seasons = d.seasons?.filter((s) => s.year === year).map((s) => ({ ...pick(s, ["year", "startDate", "endDate"]), types: s.types.map((t) => pick(t, ["id", "name", "startDate", "endDate"])) }));
    return { ...(datesOnly ? {} : table(d)), seasons };
  }
  if (/scoreboard/.test(url)) {
    // A month of games is mostly ordinary ones. The last dozen hold the final and enough others to be told apart from it.
    return {
      events: d.events?.slice(-12).map((e) => ({
        ...pick(e, ["date", "name", "season"]), status: { type: pick(e.status.type, ["completed"]) },
        competitions: e.competitions.map((c) => ({
          notes: c.notes?.map((n) => pick(n, ["headline"])), series: c.series && pick(c.series, ["completed"]),
          competitors: c.competitors.map((x) => ({ winner: x.winner, team: pick(x.team, ["id", "displayName"]) })),
        })),
      })),
    };
  }
  if (/standings-season/.test(url)) return { seasons: d.seasons.slice(-4).map((s) => pick(s, ["id", "standingsStart", "standingsEnd"])) };
  if (/api-web/.test(url)) return { standings: d.standings.map((r) => pick(r, ["teamName", "wins", "losses", "otLosses", "ties", "clinchIndicator"])) };
  if (/view=statviewtype/.test(url)) return { SiteKit: { Statviewtype: d.SiteKit.Statviewtype.map((r) => pick(r, ["name", "team_id", "wins", "losses", "ot_losses", "shootout_losses"])) } };
  if (/view=teamsbyseason/.test(url)) return { SiteKit: { Teamsbyseason: d.SiteKit.Teamsbyseason.map((t) => pick(t, ["id", "name", "city", "code", "nickname", "team_logo_url"])) } };
  if (/view=brackets/.test(url)) {
    const rounds = d.SiteKit.Brackets.rounds.map((r) => ({ round: r.round, matchups: r.matchups.map((m) => pick(m, ["team1", "team2", "team1_wins", "team2_wins"])) }));
    return { SiteKit: { Brackets: { rounds } } };
  }
  if (/view=schedule/.test(url)) return { SiteKit: { Schedule: d.SiteKit.Schedule.map((g) => pick(g, ["date_played", "final"])) } };
  return d;
}

const saved = {};
const record = async (url, tries) => {
  const d = await getJson(url, tries);
  saved[url] = trim(url, d);
  return d;
};
const data = JSON.parse(await readFile(new URL("../../src/data/data.json", import.meta.url), "utf8"));
const { held } = await build({ prev: stripped(data), getJson: record });
if (held.length) throw new Error(`not saved: ${JSON.stringify(held)}`);
for (const url of extraUrls) await record(url);
const lines = Object.keys(saved).sort().map((u) => `${JSON.stringify(u)}:${JSON.stringify(saved[u])}`);
await writeFile(new URL("feeds.json", import.meta.url), `{\n${lines.join(",\n")}\n}\n`);
console.log(`${lines.length} replies saved`);
