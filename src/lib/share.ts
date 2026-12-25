import { DEFAULT_WEIGHTS } from "./engine";
import { FAN } from "./shape";
import { decode, defaults, EMPTY_PICKS, encode } from "./state";
import type { State } from "./state";
import { LEAGUES } from "./types";
import type { Dataset } from "./types";

/** Parameters that change how a fan is scored, and not whose years and teams they are. */
const SCORING = ["w", "r", "x", "live", "inactive"];

/** Nothing in Scoring has been changed, so the plain path says it all. */
export function standard(s: State): boolean {
  const w = s.weights;
  return w.record === DEFAULT_WEIGHTS.record && w.consistency === DEFAULT_WEIGHTS.consistency && w.titles === DEFAULT_WEIGHTS.titles
    && !s.halfLife && !s.includeLive && !s.off.length && s.includeInactive;
}

/** A fan's years and teams as a path: "1990/nfl-nyj.nba-ny". */
export function fanPath(s: State): string {
  const years = s.mode === "all" ? "all" : s.mode === "custom" ? `${s.year}-${s.to}` : String(s.year);
  return `${years}/${LEAGUES.flatMap((l) => s.picks[l] ?? []).join(".")}`;
}

/** Reads a path back, or null when any part of it is not a real year or team. Nothing is guessed. */
export function readPath(path: string, data: Dataset, min: number, max: number): State | null {
  if (!new RegExp(`^${FAN}$`).test(path)) return null;
  const [years, teams] = path.split("/");
  const s: State = { ...defaults(max), picks: { ...EMPTY_PICKS } };
  if (years === "all") s.mode = "all";
  else {
    const [from, to] = years.split("-").map(Number);
    if (from < min || from > max) return null;
    s.year = from;
    if (to !== undefined) {
      if (to < from || to > max) return null;
      s.mode = "custom";
      s.to = to;
    }
  }
  for (const key of teams.split(".")) {
    const team = data.teams.find((t) => t.key === key);
    if (!team || s.picks[team.league]) return null;
    s.picks[team.league] = key;
  }
  return s;
}

/** The same fan with the scoring choices of a query, which only a saved picture carries. */
export function withScoring(s: State, query: URLSearchParams, data: Dataset, min: number, max: number): State {
  const q = new URLSearchParams(encode(s, max));
  for (const k of SCORING) if (query.has(k)) q.set(k, query.get(k)!);
  return decode(`?${q}`, s, data, min, max);
}

/** The scoring part of a fan's address, or nothing. */
function scoringQuery(s: State, max: number): string {
  const q = new URLSearchParams(encode(s, max));
  for (const k of [...q.keys()]) if (!SCORING.includes(k)) q.delete(k);
  return q.size ? `?${q}` : "";
}

/** Where a fan's result is sent from, and where its picture is. Custom scoring keeps the old kind of link. */
export function shareLinks(s: State, max: number): { page: string; picture: string } {
  const path = `/r/${fanPath(s)}`;
  return {
    page: standard(s) ? path : `/${encode({ ...s, tab: "rankings" }, max)}`,
    picture: `${path}/card.png${scoringQuery(s, max)}`,
  };
}

/** The fan this browser has saved, as a path, read without loading any team data. */
export function savedPath(stored: string | null | undefined): { path: string; custom: boolean } | null {
  try {
    const q = new URLSearchParams((JSON.parse(stored ?? "{}") as { q?: string }).q);
    const years = q.get("era") === "all" ? "all" : `${q.get("y")}${q.has("to") ? `-${q.get("to")}` : ""}`;
    const path = `${years}/${q.get("t")}`;
    return new RegExp(`^${FAN}$`).test(path) ? { path, custom: SCORING.some((k) => q.has(k)) } : null;
  } catch {
    return null;
  }
}

/** The friend a visitor came from, "?vs=1990/nfl-nyj", so the setup can lead back to them. */
export function cameFrom(search: string): string | null {
  const vs = new URLSearchParams(search).get("vs");
  return vs && new RegExp(`^${FAN}$`).test(vs) ? vs : null;
}

/** The card speaks to its owner. The same sentence about somebody else. */
export function theirs(s: string): string {
  return s
    .replace(/\b(carried|helped|hurt|held|let) you\b/g, "$1 them")
    .replace(/\byours\b/g, "theirs").replace(/\bYour\b/g, "Their").replace(/\byour\b/g, "their")
    .replace(/\bYou\b/g, "They").replace(/\byou\b/g, "they");
}
