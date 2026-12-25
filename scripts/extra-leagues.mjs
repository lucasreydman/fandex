// The leagues beyond the big four: MLS, WNBA, NWSL, PWHL and CFL.
//
// Their history comes from reference files in scripts/source/leagues/ (standings,
// champions and franchise lineage compiled from Wikipedia), because the public
// feeds are thin or missing for older seasons. A live feed, where one exists,
// only supplies seasons newer than the reference file. Those count as in
// progress until the feed shows a completed final, which also names the
// champion and the runner-up. The CFL has no feed, so its file is kept by hand.

import { findFinal, pickBracket } from "./finals.mjs";
import { checkSeason, eliminated, overtimeLosses, unusable } from "./rules.mjs";

export const EXTRA = {
  MLS: { label: "MLS", espn: "soccer/usa.1", draws: true },
  WNBA: { label: "WNBA", espn: "basketball/wnba" },
  NWSL: { label: "NWSL", espn: "soccer/usa.nwsl", draws: true },
  PWHL: { label: "PWHL", hockeytech: "key=446521baf8c38984&client_code=pwhl&fmt=json", split: true },
  CFL: { label: "CFL", espnTeams: "football/cfl" }, // team logos only: ESPN has no CFL standings
};

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const plain = (s) => clean(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const slug = (s) => plain(s).replace(/[^a-z0-9]+/g, "").slice(0, 6);

// A draw is half a win in the leagues that have them, so 10-5-15 is not scored like 10-5.
const pctOf = (w, l, t, draws) => (draws ? (w + t / 2) / (w + l + t) : w / (w + l));

function pack(y, rows, draws, extra = {}) {
  const played = rows.filter((r) => r[2] + r[3] + (draws ? r[4] : 0) > 0);
  const sd = Math.sqrt(played.reduce((a, r) => a + (pctOf(r[2], r[3], r[4], draws) - 0.5) ** 2, 0) / played.length);
  const out = {};
  for (const [key, , w, l, t] of rows) if (key) out[key] = t ? [w, l, t] : [w, l];
  return { y, n: rows.length, sd: +sd.toFixed(5), ...extra, rows: out };
}

async function espnMeta(getJson, espnPath) {
  const d = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${espnPath}/teams?limit=100`);
  const meta = new Map();
  for (const { team: t } of d.sports[0].leagues[0].teams) {
    if (/^TBD/i.test(t.displayName)) continue;
    const logo = t.logos?.find((l) => l.rel?.includes("default"))?.href ?? t.logos?.[0]?.href ?? null;
    meta.set(plain(t.displayName), {
      id: String(t.id), name: clean(t.displayName), nick: clean(t.name || t.shortDisplayName), city: clean(t.location), abbr: t.abbreviation, color: `#${t.color || "444444"}`, alt: `#${t.alternateColor || "bbbbbb"}`,
      logo, logoDark: t.logos?.find((l) => l.rel?.includes("dark") && !l.rel.includes("scoreboard"))?.href ?? logo,
    });
  }
  return meta;
}

function walk(node, out = []) {
  for (const e of node?.standings?.entries ?? []) out.push(e);
  for (const c of node?.children ?? []) walk(c, out);
  return out;
}

const htBase = (cfg) => `https://lscluster.hockeytech.com/feed/index.php?feed=modulekit&${cfg.hockeytech}`;

/** Cities that only these leagues play in. */
export async function extraMetros(read) {
  const out = {};
  for (const league of Object.keys(EXTRA)) for (const [name, m] of Object.entries((await read(`leagues/${league}.json`)).metros ?? {})) out[name] ??= m;
  return out;
}

/**
 * The metro area a new club plays in: its city, or for soccer clubs the longest
 * known city their name starts with. Undefined when we cannot tell.
 */
export function findMetro({ city, name }, { metros, aliases = {} }) {
  const known = new Map([...Object.entries(aliases), ...Object.keys(metros).map((m) => [m, m])].map(([k, m]) => [plain(k), m]));
  if (known.has(plain(city))) return known.get(plain(city));
  const starts = [...known.keys()].filter((k) => plain(name).startsWith(`${k} `)).sort((a, b) => b.length - a.length);
  return known.get(starts[0]);
}

const DAY = 864e5;
const isRegular = (s) => /regular/i.test(s.season_name);

// When a season's regular part and its final are due, from ESPN's list of stages.
function espnDates(d, y) {
  const info = d.seasons?.find((s) => s.year === y);
  const regular = info?.types?.filter((t) => /regular|sprint/i.test(t.name)).at(-1);
  const cup = info?.types?.find((t) => /^mls cup$|championship$/i.test(t.name));
  const ends = [info?.endDate, cup?.startDate].filter(Boolean).map((x) => new Date(x).getTime());
  return { regularEnd: regular?.endDate, postEnd: ends.length ? new Date(Math.min(...ends)).toISOString() : undefined };
}

/** One league, start to finish. Throws when it cannot be trusted. */
export async function buildExtraLeague(league, { read, full, accept, now, getJson, warn, note, prev, metros: places }) {
  const { metros } = places;
  const cfg = EXTRA[league];
  const ref = await read(`leagues/${league}.json`);
  const prevSeasons = new Map((prev?.leagues?.[league]?.seasons ?? []).map((s) => [s.y, s]));
  const teams = [];

  // Logos, colours and abbreviations from a feed; everything else from the reference file.
  let meta = new Map();
  let htSeasons = [];
  if (cfg.hockeytech) htSeasons = (await getJson(`${htBase(cfg)}&view=seasons`)).SiteKit.Seasons;
  try {
    if (cfg.espn || cfg.espnTeams) meta = await espnMeta(getJson, cfg.espn ?? cfg.espnTeams);
    if (cfg.hockeytech) {
      const t = await getJson(`${htBase(cfg)}&view=teamsbyseason&season_id=${htSeasons.find(isRegular).season_id}`);
      for (const x of t.SiteKit.Teamsbyseason) meta.set(plain(x.name), { id: String(x.id), name: clean(x.name), nick: clean(x.nickname), city: clean(x.city), abbr: x.code, color: "#444444", alt: "#bbbbbb", logo: x.team_logo_url, logoDark: x.team_logo_url });
    }
  } catch (e) { warn(`${league}: team feed failed (${e.message}), keeping previous logos`); }

  const byId = new Map([...meta.values()].map((m) => [m.id, m]));
  const before = prev?.teams?.filter((t) => t.league === league) ?? [];
  const byName = new Map();
  const byFeedId = new Map();
  const used = new Set();
  for (const t of ref.teams) {
    // A club keeps the key it was first published under, through a new name here or a new abbreviation in the feed.
    const listed = meta.get(plain(t.name));
    const old = before.find((p) => p.name === t.name) ?? before.find((p) => p.espnId === listed?.id);
    const fed = listed ?? byId.get(old?.espnId) ?? (old ? { id: old.espnId, abbr: old.abbr, color: old.color, alt: old.alt, logo: old.logo, logoDark: old.logoDark } : null);
    // The reference file can supply what the feed lacks: an abbreviation, colours, or a logo address.
    const given = Object.fromEntries(["abbr", "color", "alt", "logo"].filter((k) => t[k]).map((k) => [k, t[k]]));
    const m = fed || Object.keys(given).length ? { id: "none", logo: null, ...fed, ...given, ...(given.logo ? { logoDark: given.logo } : {}) } : null;
    if (!m?.logo && !given.color) warn(`${league}: no logo or colours for ${t.name}`);
    if (!metros[t.metro]) throw new Error(`${league}: unknown metro "${t.metro}" for ${t.name}`);
    let key = old?.key ?? `${league}-${m?.abbr ?? slug(t.nick ?? t.name)}`.toLowerCase();
    while (used.has(key) && key !== old?.key) key += "x";
    used.add(key);
    const eras = ref.eras?.[t.name];
    for (const e of eras ?? []) if (!metros[e[2]]) throw new Error(`${league}: unknown metro "${e[2]}" in eras for ${t.name}`);
    const team = {
      key, espnId: m?.id ?? "none", league, name: t.name, nick: t.nick ?? t.name, place: t.metro,
      abbr: m?.abbr ?? slug(t.nick ?? t.name).toUpperCase().slice(0, 3),
      color: m?.color ?? "#444444", alt: m?.alt ?? "#bbbbbb", logo: m?.logo ?? null, logoDark: m?.logoDark ?? m?.logo ?? null,
      metro: t.metro, ...(eras ? { eras } : {}),
    };
    teams.push(team);
    byName.set(t.name, team);
    if (m?.id && m.id !== "none") byFeedId.set(m.id, team);
  }

  // Folded clubs that keep their history, like the Houston Comets. The reference
  // file's standings name them "defunct:..."; here they become teams of their own.
  const folded = new Map();
  for (const t of ref.inactive ?? []) {
    const old = before.find((p) => p.name === t.name);
    if (!metros[t.metro]) throw new Error(`${league}: unknown metro "${t.metro}" for ${t.name}`);
    for (const e of t.eras ?? []) if (!metros[e[2]]) throw new Error(`${league}: unknown metro "${e[2]}" in eras for ${t.name}`);
    let key = old?.key ?? `${league}-${t.abbr}`.toLowerCase();
    while (used.has(key) && key !== old?.key) key += "x";
    used.add(key);
    const team = {
      key, espnId: "none", league, name: t.name, nick: t.nick ?? t.name, place: t.metro, abbr: t.abbr,
      color: t.color ?? "#444444", alt: t.alt ?? "#bbbbbb", logo: t.logo ?? null, logoDark: t.logo ?? null,
      metro: t.metro, ...(t.eras ? { eras: t.eras } : {}), inactive: true,
    };
    teams.push(team);
    for (const n of t.names ?? [t.name]) folded.set(n, team);
  }

  // Clubs that joined by themselves in an earlier run stay until the reference file takes them over.
  for (const old of before) {
    if (used.has(old.key) || old.inactive) continue;
    const m = byId.get(old.espnId);
    const team = { ...old, ...(m ? { abbr: m.abbr, color: m.color, alt: m.alt, logo: m.logo, logoDark: m.logoDark } : {}) };
    used.add(team.key);
    teams.push(team);
    if (old.espnId !== "none") byFeedId.set(old.espnId, team);
  }

  // A club the feed has added since. It joins once it has played in the regular season and we can place its city.
  const join = (id) => {
    const m = byId.get(id);
    const metro = m && findMetro(m, places);
    if (!metro) return null;
    let key = `${league}-${m.abbr}`.toLowerCase();
    while (used.has(key)) key += "x";
    used.add(key);
    const team = { key, espnId: id, league, name: m.name, nick: m.nick, place: metro, abbr: m.abbr, color: m.color, alt: m.alt, logo: m.logo, logoDark: m.logoDark, metro };
    teams.push(team);
    byFeedId.set(id, team);
    return team;
  };

  const keyOf = (name) => {
    if (name?.startsWith("defunct:")) return folded.get(name.slice(8))?.key ?? null;
    if (!name) return null;
    const t = byName.get(name);
    if (!t) warn(`${league}: reference file names "${name}", which is not in its team list`);
    return t?.key ?? null;
  };

  const champs = new Map((ref.champions ?? []).map((c) => [c.season, c]));
  const seasons = [];
  for (const [year, table] of Object.entries(ref.seasons)) {
    const y = Number(year);
    const rows = Object.entries(table).map(([name, r]) => [keyOf(name), name, r[0], r[1], r[2] ?? 0]);
    const diff = rows.reduce((a, r) => a + r[2] - r[3], 0);
    if (Math.abs(diff) > 1) warn(`${league} ${y}: reference standings do not balance (${diff})`);
    const c = champs.get(y);
    seasons.push(pack(y, rows, cfg.draws, c ? { decided: true, champ: keyOf(c.champion) ?? undefined, runnerUp: keyOf(c.runnerUp) ?? undefined } : {}));
  }
  seasons.sort((a, b) => a.y - b.y);
  const lastRef = seasons.at(-1)?.y ?? 0;

  // Settles a season from its final, once there is one. Until then it says when the final was due.
  const settle = async (s, find, { regularEnd, postEnd }) => {
    s.postEnd = postEnd;
    if (regularEnd && now < new Date(regularEnd)) return;
    let hit;
    try { hit = await find(); } catch (e) { warn(`${league} ${s.y}: champion lookup failed (${e.message})`); }
    if (!hit) return;
    const [champ, runnerUp] = [hit.champ, hit.runnerUp].map((id) => byFeedId.get(id)?.key);
    if (!champ) throw new Error(`the ${s.y} final was won by a club we do not know, number ${hit.champ}`);
    Object.assign(s, { live: undefined, ot: undefined, out: undefined, postEnd: undefined, decided: true, champ, runnerUp });
  };

  // Seasons the reference file has but does not say who won, and anything newer than the file.
  const open = seasons.filter((s) => !s.decided && s.y >= now.getUTCFullYear() - 2);
  for (const s of open) {
    const old = prevSeasons.get(s.y);
    if (old?.decided && !full) Object.assign(s, { decided: true, champ: old.champ, runnerUp: old.runnerUp });
  }
  // A newer season that has been settled is finished, so it is not read again.
  const kept = (y) => !full && prevSeasons.get(y)?.decided && seasons.push({ ...prevSeasons.get(y) });
  // Rows are [feed id, name, wins, losses, draws, in hockey how many of the losses came in overtime, and the playoff mark], for clubs that have played.
  const add = (y, table) => {
    if (table.length < 2) return;
    const strangers = table.filter((r) => !byFeedId.has(r[0])).length;
    if (strangers > table.length / 2) throw new Error(`${y} lists ${strangers} clubs we do not know`);
    const rows = table.map(([id, name, ...rec]) => [(byFeedId.get(id) ?? join(id))?.key ?? null, name, ...rec]);
    const problems = checkSeason(rows, { y, maxGames: 60, recent: true });
    if (problems.length && !(accept.includes(league) && !unusable(rows, y).length)) throw new Error(problems.join("; "));
    for (const p of problems) warn(`${league}: accepted although ${p}`);
    // The season still counts a club we cannot place, but nobody can pick it.
    for (const r of rows) if (!r[0]) note(league, `the ${y} table lists ${r[1]}, a club we could not place in a city`);
    return seasons[seasons.push(pack(y, rows, cfg.draws, { live: true, ot: overtimeLosses(rows), out: eliminated(rows) })) - 1];
  };

  if (cfg.espn) {
    const standings = (y) => getJson(`https://site.api.espn.com/apis/v2/sports/${cfg.espn}/standings?season=${y}`);
    const find = (y, dates) => () => findFinal(league, { espnPath: cfg.espn, y, feedYear: y, end: dates.postEnd ?? Date.UTC(y, 11, 31), now, getJson });
    for (const s of open.filter((s) => !s.decided)) {
      const dates = espnDates(await standings(s.y), s.y);
      await settle(s, find(s.y, dates), dates);
    }
    for (let y = lastRef + 1; y <= now.getUTCFullYear(); y++) {
      if (kept(y)) continue;
      const d = await standings(y);
      const rows = [];
      for (const e of walk(d)) {
        const v = (n) => e.stats?.find((x) => x.name === n)?.value ?? 0;
        const w = v("wins"), l = v("losses"), t = v("ties");
        if (w + l + t > 0) rows.push([String(e.team.id), clean(e.team.displayName), w, l, t, undefined, e.stats?.find((x) => x.name === "clincher")?.displayValue]);
      }
      const s = add(y, rows);
      const dates = espnDates(d, y);
      if (s) await settle(s, find(y, dates), dates);
    }
  }
  if (cfg.hockeytech) {
    for (const reg of htSeasons.filter(isRegular)) {
      // "2025-26 Regular Season" and "2026 Playoffs" belong to the season that began in 2025.
      const m = /(\d{4})-\d{2}/.exec(reg.season_name);
      const y = m ? Number(m[1]) : Number(/\d{4}/.exec(reg.season_name)[0]) - 1;
      let s = open.find((x) => x.y === y && !x.decided);
      if (!s) {
        if (y <= lastRef || new Date(reg.start_date) > now || kept(y)) continue;
        const d = await getJson(`${htBase(cfg)}&view=statviewtype&type=standings&stat=conference&season_id=${reg.season_id}`);
        const rows = d.SiteKit.Statviewtype.filter((r) => r.team_id).map((r) => {
          const ot = Number(r.ot_losses ?? 0) + Number(r.shootout_losses ?? 0);
          return [String(r.team_id), clean(r.name), Number(r.wins), Number(r.losses) + ot, 0, ot];
        }).filter((r) => r[2] + r[3] !== 0); // a number we cannot read stays in, for the rules to refuse
        s = add(y, rows);
      }
      if (!s) continue;
      const cup = htSeasons.find((x) => x.season_name.startsWith(`${y + 1} Playoffs`));
      const find = async () => cup && pickBracket((await getJson(`${htBase(cfg)}&view=brackets&season_id=${cup.season_id}`)).SiteKit?.Brackets?.rounds);
      await settle(s, find, { regularEnd: reg.end_date, postEnd: new Date(cup ? cup.end_date : new Date(reg.end_date).getTime() + 45 * DAY).toISOString() });
    }
  }
  for (const [y, old] of prevSeasons) if (old.live && !seasons.some((s) => s.y === y)) throw new Error(`the feed no longer has the ${y} season`);
  seasons.sort((a, b) => a.y - b.y);

  return { teams, data: { seasons, ...(cfg.draws ? { draws: true } : {}), ...(cfg.split ? { split: true } : {}) }, given: new Set(champs.keys()), ours: new Set(Object.keys(ref.seasons).map(Number)) };
}
