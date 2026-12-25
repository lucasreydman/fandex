import { DEFAULT_WEIGHTS } from "./engine";
import { FAN, SCORING, YEARS } from "./shape";
import { decode, defaults, EMPTY_PICKS, hasTeams, visible } from "./state";
import type { Session, State } from "./state";
import { LEAGUES } from "./types";
import type { Dataset } from "./types";

/** Parameters that change how a fan is scored, and not whose years and teams they are. */
const PARAMS = ["w", "r", "live", "x", "inactive"];
const PARTS = new RegExp(`^(${YEARS})(${SCORING})/(.+)$`);

/** What has been changed in Scoring, as it stands in a path, or nothing. */
function scoringPart(s: State): string {
  const w = s.weights;
  const changed = w.record !== DEFAULT_WEIGHTS.record || w.consistency !== DEFAULT_WEIGHTS.consistency || w.titles !== DEFAULT_WEIGHTS.titles;
  return [
    changed && `-w${w.record}.${w.consistency}.${w.titles}`, s.halfLife && `-r${s.halfLife}`, s.includeLive && "-live",
    s.off.length && `-x${s.off.join(".").toLowerCase()}`, !s.includeInactive && "-current",
  ].filter(Boolean).join("");
}

/** A fan's years, scoring and teams as a path: "1990/nfl-nyj.nba-ny". */
export function fanPath(s: State): string {
  const years = s.mode === "all" ? "all" : s.mode === "custom" ? `${s.year}-${s.to}` : String(s.year);
  return `${years}${scoringPart(s)}/${LEAGUES.flatMap((l) => s.picks[l] ?? []).join(".")}`;
}

/** The same fan with nothing changed in Scoring. */
export const plain = (path: string) => path.replace(PARTS, "$1/$3");
/** The same fan scored the way another one is, so that the two can be compared. */
export const scoredLike = (path: string, other: string) => path.replace(PARTS, `$1${PARTS.exec(other)?.[2] ?? ""}/$3`);
export const customScoring = (path: string) => !!PARTS.exec(path)?.[2];

/** Reads a path back, or null when any part of it is not a real year or team. Nothing is guessed. */
export function readPath(path: string, data: Dataset, min: number, max: number): State | null {
  if (!new RegExp(`^${FAN}$`).test(path)) return null;
  const [, years, scoring, teams] = PARTS.exec(path)!;
  const q = new URLSearchParams();
  for (const part of scoring.split("-").slice(1)) {
    if (part === "live") q.set("live", "1");
    else if (part === "current") q.set("inactive", "0");
    else q.set(part[0], part.slice(1));
  }
  const s: State = { ...decode(`?${q}`, defaults(max), data, min, max), picks: { ...EMPTY_PICKS } };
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

/** Where a fan's result is sent from, and where its picture is. */
export function shareLinks(s: State): { page: string; picture: string } {
  const page = `/r/${fanPath(s)}`;
  return { page, picture: `${page}/card.png` };
}

/** The fan this browser has saved, as a path with the standard scoring, read without loading any team data. */
export function savedPath(stored: string | null | undefined): { path: string; custom: boolean } | null {
  try {
    const q = new URLSearchParams((JSON.parse(stored ?? "{}") as { q?: string }).q);
    const years = q.get("era") === "all" ? "all" : `${q.get("y")}${q.has("to") ? `-${q.get("to")}` : ""}`;
    const path = `${years}/${q.get("t")}`;
    return new RegExp(`^${FAN}$`).test(path) ? { path, custom: PARAMS.some((k) => q.has(k)) } : null;
  } catch {
    return null;
  }
}

/**
 * Where a link of the old kind, "/?y=1990&t=nfl-nyj", leads now: to that fan's own page, or to the
 * page for a broken link when none of its teams is real. Null for anything else, such as a link with only a year.
 */
export function oldLink(search: string, session: Session): string | null {
  if (!new URLSearchParams(search).get("t")) return null;
  if (!hasTeams(visible(session))) return "/r/nobody";
  return session.showing === "link" ? `/r/${fanPath(visible(session))}` : null;
}

/** The friend a visitor came from, "?vs=1990/nfl-nyj", or the two on one link, so the setup can lead back to them. */
export function cameFrom(search: string): string | null {
  const vs = new URLSearchParams(search).get("vs");
  return vs && new RegExp(`^${FAN}(?:/${FAN})?$`).test(vs) ? vs : null;
}

/** The card speaks to its owner. The same sentence about somebody else. */
export function theirs(s: string): string {
  return s
    .replace(/\b(carried|helped|hurt|held|let) you\b/g, "$1 them")
    .replace(/\byours\b/g, "theirs").replace(/\bYour\b/g, "Their").replace(/\byour\b/g, "their")
    .replace(/\bYou\b/g, "They").replace(/\byou\b/g, "they");
}
