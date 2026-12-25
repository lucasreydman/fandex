import { LEAGUES } from "./types";
import type { League, Team } from "./types";

/** What people call a team that its own name, city and past names don't cover. */
const NICKNAMES: Record<string, string[]> = {
  "nfl-chi": ["da bears"], "nfl-dal": ["boys"], "nfl-gb": ["pack", "gbp"], "nfl-jax": ["jags", "jac"], "nfl-kc": ["kcc"], "nfl-lv": ["lvr"],
  "nfl-min": ["vikes"], "nfl-ne": ["pats", "nep"], "nfl-no": ["nos"], "nfl-phi": ["birds"], "nfl-sea": ["hawks"], "nfl-sf": ["niners", "9ers", "sfo"],
  "nfl-tb": ["bucs", "tbb"], "nfl-wsh": ["skins", "was"],
  "nba-bos": ["celts"], "nba-cle": ["cavs"], "nba-dal": ["mavs"], "nba-gs": ["dubs", "gsw"], "nba-mem": ["grizz"], "nba-min": ["wolves", "twolves"],
  "nba-no": ["pels", "nop"], "nba-ny": ["nyk"], "nba-phi": ["sixers"], "nba-phx": ["pho"], "nba-por": ["blazers"], "nba-sa": ["sas"], "nba-tor": ["raps"], "nba-wsh": ["wiz", "was"],
  "mlb-ari": ["dbacks", "d backs"], "mlb-ath": ["as", "oak"], "mlb-bal": ["os"], "mlb-bos": ["bosox"], "mlb-chw": ["chisox", "cws"], "mlb-cle": ["guards"], "mlb-laa": ["halos"],
  "mlb-mil": ["brew crew"], "mlb-nyy": ["yanks"], "mlb-phi": ["phils"], "mlb-pit": ["bucs", "buccos"], "mlb-sd": ["pads", "sdp"], "mlb-sf": ["sfg"], "mlb-sea": ["ms"],
  "mlb-stl": ["cards"], "mlb-tor": ["jays"], "mlb-wsh": ["nats", "was"], "nfl-ari": ["cards"],
  "nhl-car": ["canes"], "nhl-chi": ["hawks"], "nhl-col": ["avs"], "nhl-cbj": ["jackets"], "nhl-edm": ["oil"], "nhl-la": ["lak"], "nhl-mtl": ["habs"], "nhl-nj": ["njd"], "nhl-nsh": ["preds"],
  "nhl-nyi": ["isles"], "nhl-ott": ["sens"], "nhl-pit": ["pens"], "nhl-sj": ["sjs"], "nhl-tb": ["bolts", "tbl"], "nhl-tor": ["leafs"], "nhl-van": ["nucks"], "nhl-vgk": ["knights"], "nhl-wsh": ["caps", "was"],
  "mls-mia": ["miami"], "mls-nyc": ["nycfc"], "mls-rbny": ["nyrb"], "mls-min": ["loons"],
  "cfl-wpg": ["bombers"], "cfl-mtl": ["als"], "cfl-ham": ["ticats"], "cfl-ssk": ["riders"], "cfl-tor": ["argos"], "cfl-cgy": ["stamps"],
};

/** Short ways to write a city. */
const CITY_SHORT: Record<string, string> = {
  "New York": "ny nyc", "Los Angeles": "la", Washington: "dc", Philadelphia: "philly", "Kansas City": "kc", "SF Bay Area": "sf",
};
/** Places people type that no team there is named after today. Only the city list uses these. */
const CITY_ALSO: Record<string, string> = { "SF Bay Area": "oakland" };

/** Lower case, no accents or punctuation, single spaces: "Montréal" and "St. Louis" become "montreal" and "st louis". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const tight = (text: string) => text.replaceAll(" ", "");
/** Every word typed starts a word of the text. */
const starts = (typed: string, text: string) => {
  const words = text.split(" ");
  return typed.split(" ").every((t) => words.some((w) => w.startsWith(t)));
};
const cityWords = (metro: string) => `${fold(metro)} ${CITY_SHORT[metro] ?? ""}`.trim();

interface Entry { nick: string; name: string; abbr: string; place: string; full: string; also: string[]; old: { label: string; text: string; bare: string }[] }
const cache = new WeakMap<Team, Entry>();

function entry(t: Team): Entry {
  let e = cache.get(t);
  if (!e) {
    const name = fold(t.name);
    e = {
      nick: fold(t.nick), name, abbr: fold(t.abbr), place: `${fold(t.place)} ${cityWords(t.metro)}`, full: `${name} ${cityWords(t.metro)}`,
      also: NICKNAMES[t.key] ?? [],
      old: (t.eras ?? []).filter(([, n]) => n !== t.name).map(([, n, metro]) => ({ label: n, text: `${fold(n)} ${cityWords(metro)}`, bare: tight(fold(n)) })).reverse(),
    };
    cache.set(t, e);
  }
  return e;
}

export interface Hit {
  team: Team;
  /** The earlier name that matched, when today's name did not. */
  was?: string;
}

/** Lower is better. The first number is the kind of match, the second settles ties inside it. */
function score(t: Team, q: string, here: boolean): { kind: number; fine: number; was?: string } | null {
  const e = entry(t);
  const solid = tight(q);
  // "BOS" is Boston first and an abbreviation second, unless it is this league's own.
  if (e.abbr === q && q.length > 2 && (here || !starts(q, e.place))) return { kind: 0, fine: 0 };
  if (e.nick === q || e.name === q || e.also.includes(q)) return { kind: 0, fine: 1 };
  if (tight(e.nick).startsWith(solid) || (q.length > 2 && !starts(q, e.place) && e.also.some((a) => a.startsWith(q)))) return { kind: 0, fine: 2 };
  if (e.abbr === q || starts(q, e.name)) return { kind: 1, fine: 0 };
  if (starts(q, e.full)) return { kind: 1, fine: 1 };
  if (solid.length > 2 && tight(e.name).includes(solid)) return { kind: 2, fine: 0 };
  const old = e.old.find((o) => starts(q, o.text) || (solid.length > 2 && o.bare.includes(solid)));
  return old ? { kind: 3, fine: 0, was: old.label } : null;
}

/**
 * Teams that match what was typed, best first. Takes abbreviations, nicknames,
 * cities and earlier names. An earlier name only counts when nothing goes by it
 * today, so "new york" doesn't bring up San Francisco's Giants. With `league`,
 * that league's teams lead among equally good matches.
 */
export function searchTeams(teams: Team[], text: string, league?: League): Hit[] {
  const q = fold(text);
  if (!q) return [];
  const hits = teams.flatMap((team) => {
    const here = team.league === league;
    // One letter says too little to go looking in other leagues.
    if (league && !here && q.length < 2) return [];
    const s = score(team, q, here);
    return s ? [{ team, here, ...s }] : [];
  });
  const today = hits.some((h) => h.kind < 2);
  return hits
    .filter((h) => !today || h.kind < 3)
    .sort((a, b) => a.kind - b.kind || Number(b.here) - Number(a.here) || Number(!!a.team.inactive) - Number(!!b.team.inactive)
      || a.fine - b.fine || LEAGUES.indexOf(a.team.league) - LEAGUES.indexOf(b.team.league) || a.team.nick.localeCompare(b.team.nick))
    .map(({ team, was }) => (was ? { team, was } : { team }));
}

/** Cities whose own name matches, then cities with a team that does. */
export function searchCities(cities: [string, Team[]][], text: string): [string, Team[]][] {
  const q = fold(text);
  if (!q) return cities;
  const named = cities.filter(([name]) => starts(q, `${cityWords(name)} ${CITY_ALSO[name] ?? ""}`));
  const homes = new Set(searchTeams(cities.flatMap(([, ts]) => ts), text).map((h) => h.team.metro));
  return [...named, ...cities.filter((c) => homes.has(c[0]) && !named.includes(c))];
}
