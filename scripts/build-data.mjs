// Builds src/data/data.json from public standings feeds.
//
// Self-healing rules:
//  - Completed seasons already in data.json are kept as they are; only missing
//    seasons and the two most recent seasons per league are fetched (use --full
//    to refetch everything).
//  - Every request retries with backoff.
//  - Each league is built and checked alone (scripts/rules.mjs). One that fails
//    keeps its last good copy and is reported as held back; the others ship.
//  - A season that is over and has its champion keeps its records, whatever the
//    feed says later. A change is reported and waits for --accept.
//
// Usage: node scripts/build-data.mjs [--full] [--check]
//   --out <file>     write somewhere else, leaving data.json alone
//   --report <file>  also write what was held back, for the refresh job
//   --accept <NHL,MLS>  take these leagues even if their numbers break a rule,
//                       once you have looked and know they are right

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildExtraLeague, EXTRA, extraMetros } from "./extra-leagues.mjs";
import { findFinal } from "./finals.mjs";
import { getJson as fetchJson, sleep } from "./get-json.mjs";
import { checkLeague, checkSeason, eliminated, overtimeLosses, resultsDay, rewritten, stampMoved, unusable } from "./rules.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "src", "data", "data.json");

const LEAGUES = {
  NFL: { path: "football/nfl", first: 1922, offset: 0, size: 32, sched: 17 },
  MLB: { path: "baseball/mlb", first: 1903, offset: 0, size: 30, sched: 162 },
  // NBA and NHL seasons are requested by END year; we store the START year.
  NBA: { path: "basketball/nba", first: 1946, offset: 1, size: 30, sched: 82 },
  // NHL records come from the league's own standings: ESPN's history has seasons with playoff games mixed in.
  NHL: { path: "hockey/nhl", first: 1917, offset: 1, size: 32, sched: 84 },
};

// The NHL names clubs as they were called that season, and eras.json says who they are now.
// The first Winnipeg Jets (1979-96) became the Coyotes; today's Jets are the former Atlanta
// Thrashers.
const NHL_ALIAS = { "Winnipeg Jets (1979)": "Arizona Coyotes" };

// The Ottawa Senators of 1917 to 1934 were another club, which folded.
const NHL_BEGAN = { "Ottawa Senators": 1992 };

// ESPN files the 1988-2002 Charlotte Hornets under the Pelicans. The NBA gave
// those seasons to today's Hornets when the name returned to Charlotte.
const REASSIGN = { NBA: [{ from: "New Orleans Pelicans", to: "Charlotte Hornets", before: 2002 }] };

// Two wartime mergers count for both clubs, as each franchise's own records have it.
const MERGED = {
  NFL: {
    1943: { match: /phil-pitt|steagles/i, clubs: ["Philadelphia Eagles", "Pittsburgh Steelers"] },
    1944: { match: /card-pitt/i, clubs: ["Arizona Cardinals", "Pittsburgh Steelers"] },
  },
};

// The Federal League of 1914-15 appears in baseball's standings but was a rival league.
const RIVAL_LEAGUE = { MLB: [1914, 1915] };

// The one inactive franchise among the big four, kept so its fans and its city keep their
// history. The NHL made Utah a new team in 2024 and left the Coyotes' record with Arizona.
// Older folded clubs, such as the Seals/Barons of 1967 to 1978, are not tracked.
const LEGACY = [
  {
    key: "nhl-ari", espnId: "legacy", league: "NHL", name: "Arizona Coyotes", nick: "Coyotes", place: "Arizona", abbr: "ARI",
    color: "#8c2633", alt: "#e2d6b5",
    logo: "https://a.espncdn.com/i/teamlogos/nhl/500/ari.png", logoDark: "https://a.espncdn.com/i/teamlogos/nhl/500-dark/ari.png",
    metro: "Phoenix", inactive: true,
  },
];

const PATCH_FILE = path.join(ROOT, "scripts", "source", "patches.json");
const PATCHES = existsSync(PATCH_FILE) ? JSON.parse(await readFile(PATCH_FILE, "utf8")) : {};

// The per-team endpoint also returns ABA records. These clubs entered the NBA in 1976-77.
const JOINED = { NBA: { "Brooklyn Nets": 1976, "Indiana Pacers": 1976, "Denver Nuggets": 1976, "San Antonio Spurs": 1976 } };

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const stat = (entry, ...names) => {
  for (const n of names) {
    const s = entry.stats?.find((x) => x.name === n);
    if (s && typeof s.value === "number") return s.value;
  }
  return 0;
};

/** ESPN's mark for where a club stands in the playoff race: "e" is eliminated. */
const clinched = (entry) => entry.stats?.find((x) => x.name === "clincher")?.displayValue;

const readSource = async (name) => JSON.parse(await readFile(path.join(ROOT, "scripts", "source", name), "utf8"));

// The clubs of one big-four league, as the feed lists them today. A club we have published
// before keeps its key, whatever the feed abbreviates it to now: saved picks and shared links hold it.
async function loadTeams(league, { getJson, metros, eras, prev }) {
  const cfg = LEAGUES[league];
  const teams = [];
  const known = new Map((prev?.teams ?? []).filter((t) => t.league === league).map((t) => [t.espnId, t.key]));
  const taken = new Set(known.values());
  const newKey = (abbr) => {
    let key = `${league}-${abbr}`.toLowerCase();
    while (taken.has(key)) key += "x";
    taken.add(key);
    return key;
  };
  const d = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${cfg.path}/teams?limit=100`);
  const list = d.sports[0].leagues[0].teams.map((x) => x.team).filter((t) => t.isActive && !t.isAllStar);
  if (list.length !== cfg.size) throw new Error(`the feed lists ${list.length} clubs, expected ${cfg.size}`);
  for (const t of list) {
    const name = clean(t.displayName);
    const metro = metros.teamMetro[name];
    if (!metro) throw new Error(`no city is set for ${name}, add it to scripts/source/metros.json`);
    const logo = t.logos?.find((l) => l.rel?.includes("default"))?.href ?? t.logos?.[0]?.href;
    const logoDark = t.logos?.find((l) => l.rel?.includes("dark") && !l.rel.includes("scoreboard"))?.href ?? logo;
    teams.push({
      key: known.get(String(t.id)) ?? newKey(t.abbreviation),
      espnId: String(t.id),
      league,
      name,
      nick: clean(t.name || t.shortDisplayName),
      place: clean(t.location),
      abbr: t.abbreviation,
      color: `#${t.color || "444444"}`,
      alt: `#${t.alternateColor || "bbbbbb"}`,
      logo,
      logoDark,
      metro,
    });
  }
  teams.push(...LEGACY.filter((t) => t.league === league).map((t) => ({ ...t })));
  for (const t of teams) {
    if (!metros.metros[t.metro]) throw new Error(`unknown metro "${t.metro}" for ${t.name}`);
    const list = eras[league]?.[t.name];
    if (!list) continue;
    for (const [, , metro] of list) if (!metros.metros[metro]) throw new Error(`eras.json: unknown metro "${metro}" for ${t.name}`);
    const last = list[list.length - 1];
    if (last[1] !== t.name && !t.inactive) throw new Error(`eras.json: ${t.name} should end with its current name, found "${last[1]}"`);
    t.eras = list;
  }
  for (const name of Object.keys(eras[league] ?? {})) if (!teams.some((t) => t.name === name)) throw new Error(`eras.json: no club called "${name}"`);
  return teams;
}

// One season from ESPN. Returns { y, rows: [[teamKey|null, name, w, l, t]], live } or null when the feed has no such season.
async function espnSeason(league, y, { getJson, now, warn, log, teamByEspn, teamByName, teams: currentTeams }) {
  const cfg = LEAGUES[league];
  const req = y + cfg.offset;
  const d = await getJson(`https://site.api.espn.com/apis/v2/sports/${cfg.path}/standings?season=${req}&level=1`);
  const st = d.standings;
  if (!st || st.season !== req) return null; // the feed falls back to the current season when it has nothing
  const rows = [];
  for (const e of st.entries ?? []) {
    const name = clean(e.team.displayName);
    let team = teamByEspn.get(`${league}:${e.team.id}`);
    const move = team && REASSIGN[league]?.find((r) => r.from === team.name && y < r.before);
    if (move) team = teamByName.get(`${league}:${move.to}`);
    const w = stat(e, "wins");
    const l = stat(e, "losses") + (league === "NHL" ? stat(e, "otLosses", "overtimeLosses") : 0);
    const t = stat(e, "ties");
    if (w + l + t === 0) continue;
    rows.push([team?.key ?? null, name, w, l, t, undefined, clinched(e)]);
  }
  if (!rows.length) return null;
  const gap = () => rows.reduce((a, r) => a + r[2] - r[3], 0);
  if (RIVAL_LEAGUE[league]?.includes(y)) {
    const own = rows.filter((r) => r[0]);
    rows.length = 0;
    rows.push(...own);
  }
  // Older standings in the feed leave clubs out. Where the reference standings
  // (scripts/source/patches.json) cover a season they are the record, and the
  // feed is only compared against them.
  const patch = PATCHES[league]?.[y];
  if (patch) {
    const feed = new Map(rows.filter((r) => r[0]).map((r) => [r[0], r]));
    const next = [];
    const notes = [];
    for (const [name, rec] of Object.entries(patch)) {
      const row = [null, name.replace(/^defunct:/, ""), rec[0], rec[1], rec[2] ?? 0];
      if (!name.startsWith("defunct:")) {
        const t = teamByName.get(`${league}:${name}`);
        if (!t) { warn(`patches.json: unknown ${league} team "${name}" in ${y}`); continue; }
        row[0] = t.key;
        const f = feed.get(t.key);
        if (!f) notes.push(`+${t.abbr}`);
        else if (f[2] !== row[2] || f[3] !== row[3] || (f[4] || 0) !== row[4]) notes.push(`${t.abbr} ${f[2]}-${f[3]}-${f[4] || 0} to ${row[2]}-${row[3]}-${row[4]}`);
      }
      next.push(row);
    }
    for (const key of feed.keys()) if (!next.some((r) => r[0] === key)) notes.push(`-${key}`);
    if (notes.length) log(`${league} ${y}: reference standings differ from the feed: ${notes.join(", ")}`);
    rows.length = 0;
    rows.push(...next);
  }
  if (Math.abs(gap()) > 1) {
    const have = new Set(rows.map((r) => r[0]));
    const absent = currentTeams.filter((t) => t.league === league && !have.has(t.key) && !(y < (JOINED[league]?.[t.name] ?? 0)));
    const core = cfg.path.replace("/", "/leagues/");
    const found = (await pool(absent, 4, async (t) => {
      try {
        const rec = await getJson(`https://sports.core.api.espn.com/v2/sports/${core}/seasons/${req}/types/2/teams/${t.espnId}/record`, 3);
        const item = rec.items?.find((i) => i.type === "total") ?? rec.items?.find((i) => i.name === "overall");
        const v = (n) => item?.stats?.find((x) => x.name === n)?.value ?? 0;
        const w = v("wins"), l = v("losses"), tt = v("ties");
        return w + l + tt > 0 ? [t.key, t.name, w, l, tt] : null;
      } catch { return null; }
    })).filter(Boolean);
    for (const r of found) {
      if (Math.abs(gap() + r[2] - r[3]) < Math.abs(gap())) { rows.push(r); log(`${league} ${y}: filled ${r[1]} ${r[2]}-${r[3]}`); }
    }
  }
  const info = d.seasons?.find((s) => s.year === req);
  const reg = info?.types?.find((t) => String(t.id) === "2");
  const live = reg?.endDate ? now < new Date(reg.endDate) : false;
  const postEnd = info?.endDate ?? null;
  return { y, rows, live, postEnd };
}

const plain = (s) => clean(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Who an NHL club of season y is today, or undefined for one that folded. */
export function nhlClub(feedName, y, teams) {
  const name = NHL_ALIAS[plain(feedName)] ?? plain(feedName);
  const t = teams.find((x) => x.name === name) ?? teams.find((x) => x.eras?.some((e) => e[1] === name));
  return t && y >= (NHL_BEGAN[t.name] ?? 0) ? t : undefined;
}

// NHL seasons from the league's own standings, which are kept by date: the last day of a season is its final table.
async function nhlSeasons({ getJson, now, teams }) {
  const list = await getJson("https://api-web.nhle.com/v1/standings-season");
  const byYear = new Map(list.seasons.map((s) => [Math.floor(s.id / 10000), s]));
  return async (y) => {
    const info = byYear.get(y);
    if (!info || now < new Date(info.standingsStart)) return null;
    const d = await getJson(`https://api-web.nhle.com/v1/standings/${info.standingsEnd}`);
    const rows = [];
    for (const r of d.standings ?? []) {
      const w = r.wins ?? 0;
      const l = (r.losses ?? 0) + (r.otLosses ?? 0);
      const t = r.ties ?? 0;
      if (w + l + t === 0) continue;
      rows.push([nhlClub(r.teamName.default, y, teams)?.key ?? null, r.teamName.default, w, l, t, r.otLosses ?? 0, r.clinchIndicator]);
    }
    if (!rows.length) return null;
    // Regular season runs to mid April, the Final to late June. A season that runs late still has a moving last day.
    const live = now < new Date(Date.UTC(y + 1, 3, 20)) || now - new Date(info.standingsEnd) < 2 * 864e5;
    return { y, rows, live, postEnd: new Date(Date.UTC(y + 1, 5, 30)).toISOString() };
  };
}

function pack(league, s, teamByName) {
  // RMS distance from .500 across every team that played that season, current or not.
  const pcts = s.rows.filter((r) => r[2] + r[3] > 0).map((r) => r[2] / (r[2] + r[3]));
  const sd = Math.sqrt(pcts.reduce((a, p) => a + (p - 0.5) ** 2, 0) / pcts.length);
  const rows = {};
  const merged = MERGED[league]?.[s.y];
  for (const [key, name, w, l, t] of s.rows) {
    const rec = t ? [w, l, t] : [w, l];
    if (key) rows[key] = rec;
    else if (merged?.match.test(name)) for (const club of merged.clubs) rows[teamByName.get(`${league}:${club}`).key] = rec;
  }
  return { y: s.y, n: s.rows.length, sd: +sd.toFixed(5), live: s.live || undefined, postEnd: s.postEnd || undefined, rows, ot: s.live ? overtimeLosses(s.rows) : undefined, out: s.live ? eliminated(s.rows) : undefined };
}

// One big-four league, start to finish. Throws when it cannot be trusted.
async function buildLeague(league, ctx) {
  const { now, prev, full, warn, log, champs } = ctx;
  const cfg = LEAGUES[league];
  const teams = await loadTeams(league, ctx);
  const teamByEspn = new Map(teams.map((t) => [`${t.league}:${t.espnId}`, t]));
  const teamByName = new Map(teams.map((t) => [`${t.league}:${t.name}`, t]));
  const own = { ...ctx, teams, teamByEspn, teamByName };
  const season = league === "NHL" ? await nhlSeasons(own) : (y) => espnSeason(league, y, own);

  const resolve = (name) => {
    if (!name || name.startsWith("defunct:")) return null;
    const t = teamByName.get(`${league}:${name}`);
    if (!t) warn(`champions.json: unknown ${league} team "${name}"`);
    return t?.key ?? null;
  };

  const thisYear = now.getUTCFullYear();
  const volatileFrom = thisYear - 2;
  const prevByYear = new Map((prev?.leagues?.[league]?.seasons ?? []).map((s) => [s.y, s]));
  const unmatched = new Map();
  const years = Array.from({ length: thisYear - cfg.first + 1 }, (_, i) => cfg.first + i);

  const fetched = await pool(years, league === "NHL" ? 2 : 6, async (y) => {
    const old = prevByYear.get(y);
    if (old && !full && y < volatileFrom && !old.live) return old;
    // A season that ended and has its champion can wait for a better day. Any other season is news, so a failure holds the league.
    const settled = old && !old.live && old.decided;
    const recent = y >= volatileFrom;
    const rules = { y, maxGames: cfg.sched + 8, recent };
    try {
      let s = await season(y);
      if (!s) {
        if (old?.live) throw new Error(`the feed no longer has the ${y} season`);
        return old ? { ...old } : null;
      }
      let problems = checkSeason(s.rows, rules);
      if (problems.length && s.live) {
        // Read while the feed was being updated? Look once more before believing it.
        await ctx.wait(20000);
        s = await season(y);
        if (!s) throw new Error(`the feed no longer has the ${y} season`);
        problems = checkSeason(s.rows, rules);
      }
      if (problems.length) {
        const accepted = ctx.accept.includes(league) && !unusable(s.rows, y).length;
        if ((recent || old) && !accepted) throw new Error(problems.join("; "));
        warn(`${league} ${y}: ${problems.join("; ")} - accepted with a gap`);
      }
      if (recent) for (const r of s.rows) if (!r[0]) ctx.note(league, `the ${y} table lists ${r[1]}, a club we do not know`);
      for (const r of s.rows) if (!r[0]) unmatched.set(r[1], (unmatched.get(r[1]) ?? 0) + 1);
      return pack(league, s, teamByName);
    } catch (e) {
      if (!settled && recent) throw e;
      warn(`${league} ${y}: ${e.message} - ${old ? "kept previous copy" : "season missing"}`);
      return old ? { ...old } : null;
    }
  });

  const champByYear = new Map((champs[league] ?? []).map((c) => [c.season, c]));
  const alsoByYear = new Map((league === "NFL" ? champs.AFL ?? [] : []).map((c) => [c.season, c]));
  const seasons = [];
  for (const s of fetched) {
    if (!s) continue;
    const old = prevByYear.get(s.y);
    const c = champByYear.get(s.y);
    if (c) {
      s.champ = resolve(c.champion) ?? undefined;
      s.runnerUp = resolve(c.runnerUp) ?? undefined;
      s.decided = true;
    } else if (!s.live) {
      // Newer than the reference list: read it off the postseason scoreboard, and remember it.
      if (old?.decided) { s.champ = old.champ; s.runnerUp = old.runnerUp; s.decided = true; }
      else {
        try {
          const hit = s.postEnd && (await findFinal(league, { espnPath: cfg.path, y: s.y, feedYear: s.y + cfg.offset, end: s.postEnd, now, getJson: ctx.getJson }));
          if (hit) {
            const [champ, runnerUp] = [hit.champ, hit.runnerUp].map((id) => teamByEspn.get(`${league}:${id}`)?.key);
            if (!champ) throw new Error(`the final was won by a club we do not know, number ${hit.champ}`);
            Object.assign(s, { champ, runnerUp, decided: true });
          }
        } catch (e) { warn(`${league} ${s.y}: champion lookup failed (${e.message})`); }
      }
    }
    const extra = alsoByYear.get(s.y);
    if (extra) s.also = [{ champ: resolve(extra.champion) ?? undefined, runnerUp: resolve(extra.runnerUp) ?? undefined }];
    seasons.push(s);
  }
  if (unmatched.size) log(`${league} clubs with no current franchise: ${[...unmatched].map(([k, n]) => `${k}×${n}`).join(", ")}`);
  return { teams, data: { seasons }, size: cfg.size, given: new Set(champByYear.keys()), ours: new Set(Object.keys(PATCHES[league] ?? {}).map(Number)) };
}

/**
 * Builds the whole data set. A league that throws or breaks a rule is listed in
 * `held` with the reason, and keeps the teams and seasons it had in `prev`.
 * `notes` are things a person should look at that hold nothing back.
 */
export async function build({ prev = null, now = new Date(), full = false, accept = [], getJson = fetchJson, read = readSource, wait = sleep, log = console.log } = {}) {
  const warnings = [];
  const warn = (m) => { warnings.push(m); log(`warn: ${m}`); };
  const notes = [];
  const note = (league, text) => { notes.push({ league, text }); log(`note: ${league}: ${text}`); };
  const source = await read("metros.json");
  const metros = { ...source, metros: { ...source.metros, ...(await extraMetros(read)) } };
  const ctx = { read, prev, now, full, accept, getJson, wait, log, warn, note, metros, eras: await read("eras.json"), champs: await read("champions.json") };
  const teams = [];
  const leagues = {};
  const held = [];

  for (const league of [...Object.keys(LEAGUES), ...Object.keys(EXTRA)]) {
    const old = prev?.leagues?.[league];
    const oldTeams = prev?.teams?.filter((t) => t.league === league) ?? [];
    try {
      const r = await (LEAGUES[league] ? buildLeague(league, ctx) : buildExtraLeague(league, ctx));
      const names = new Map([...oldTeams, ...r.teams].map((t) => [t.key, t.name]));
      for (const { season, old: was, text } of rewritten(old, r.data, { ...r, names })) {
        if (accept.includes(league)) { warn(`${league}: accepted although ${text}`); continue; }
        Object.assign(season, { n: was.n, sd: was.sd, rows: was.rows });
        note(league, `${text}, and the site kept its own records`);
      }
      const problems = checkLeague(old, r.data, { ...r, names });
      if (problems.length && !accept.includes(league)) throw new Error(problems.join("; "));
      for (const p of problems) warn(`${league}: accepted although ${p}`);
      // A missing logo is worth a look, not worth stopping for: the site draws the club's letters instead.
      for (const t of r.teams.filter((t) => !t.logo)) {
        const had = oldTeams.find((o) => o.key === t.key && o.logo);
        if (had) Object.assign(t, { logo: had.logo, logoDark: had.logoDark });
        else note(league, `${t.name} has no logo`);
      }
      teams.push(...r.teams);
      leagues[league] = stampMoved(old, r.data, now, prev && resultsDay(new Date(prev.generatedAt)));
      const { seasons } = r.data;
      log(`${league}: ${r.teams.length} teams, ${seasons.length} seasons, ${seasons[0].y}-${seasons.at(-1).y}${seasons.at(-1).live ? " (live)" : ""}`);
    } catch (e) {
      held.push({ league, reason: e.message });
      log(`${league}: HELD BACK, ${old ? "last good copy kept" : "no copy to fall back on"}: ${e.message}`);
      if (!old) continue;
      teams.push(...oldTeams);
      leagues[league] = old;
      for (const t of oldTeams) for (const m of [t.metro, ...(t.eras ?? []).map((e) => e[2])]) metros.metros[m] ??= prev.metros[m];
    }
  }

  const body = { teams, metros: metros.metros, leagues };
  const changed = !prev || JSON.stringify({ teams: prev.teams, metros: prev.metros, leagues: prev.leagues }) !== JSON.stringify(body);
  return { data: { generatedAt: now.toISOString(), warnings, ...body }, changed, held, notes };
}

async function main() {
  const flag = (name) => process.argv.includes(name);
  const value = (name) => (flag(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
  const out = value("--out") ? path.resolve(value("--out")) : DATA;
  const prev = existsSync(DATA) ? JSON.parse(await readFile(DATA, "utf8")) : null;
  const { data, changed, held, notes } = await build({ prev, full: flag("--full"), accept: (value("--accept") ?? "").toUpperCase().split(",") });
  const missing = held.filter((h) => !data.leagues[h.league]);
  if (missing.length) throw new Error(`nothing to publish for ${missing.map((h) => h.league).join(", ")}`);
  if (value("--report")) await writeFile(value("--report"), JSON.stringify({ at: data.generatedAt, held, notes }));
  if (flag("--check") || (!changed && out === DATA)) console.log(changed ? "changes found (not written)" : "no changes, file left as is");
  else {
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, JSON.stringify(data));
    console.log(`updated: ${path.relative(ROOT, out)} (${data.warnings.length} warnings)`);
  }
  if (held.length) console.log(`held back: ${held.map((h) => h.league).join(", ")}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error("build-data failed, existing data left untouched:", e.message);
    process.exit(1);
  });
}
