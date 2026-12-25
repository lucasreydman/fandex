import { DEFAULT_WEIGHTS } from "./engine";
import { LEAGUES } from "./types";
import type { Dataset, League, Options, Weights } from "./types";

export type Mode = "birth" | "all" | "custom";
export type Tab = "rankings" | "seasons" | "cities";
export type Picks = Record<League, string | null>;

export interface State {
  mode: Mode;
  /** Birth year in "birth" mode, first season in "custom" mode. */
  year: number;
  to: number;
  picks: Picks;
  weights: Weights;
  halfLife: number;
  includeLive: boolean;
  /** Leagues switched off in Scoring. */
  off: League[];
  /** Franchises that no longer play are ranked alongside the rest. */
  includeInactive: boolean;
  teamColors: boolean;
  tab: Tab;
}

export const EMPTY_PICKS: Picks = { NFL: null, NBA: null, MLB: null, NHL: null, MLS: null, WNBA: null, NWSL: null, PWHL: null, CFL: null };

export function defaults(max: number): State {
  return {
    mode: "birth", year: 2005, to: max, picks: { ...EMPTY_PICKS },
    weights: { ...DEFAULT_WEIGHTS }, halfLife: 0, includeLive: false, off: [], includeInactive: true, teamColors: true, tab: "rankings",
  };
}

export function toOptions(s: State, min: number, max: number): Options {
  const from = s.mode === "all" ? min : s.mode === "birth" ? s.year : s.year;
  const to = s.mode === "custom" ? Math.max(from, s.to) : max;
  return { from, to, includeLive: s.includeLive, weights: s.weights, halfLife: s.halfLife, leagues: s.off.length ? LEAGUES.filter((l) => !s.off.includes(l)) : undefined, excludeInactive: !s.includeInactive };
}

export function encode(s: State, max: number): string {
  const p = new URLSearchParams();
  if (s.mode === "all") p.set("era", "all");
  else {
    p.set("y", String(s.year));
    if (s.mode === "custom") p.set("to", String(s.to));
  }
  const picks = LEAGUES.map((l) => s.picks[l]).filter(Boolean);
  if (picks.length) p.set("t", picks.join("."));
  const w = s.weights;
  if (w.record !== DEFAULT_WEIGHTS.record || w.consistency !== DEFAULT_WEIGHTS.consistency || w.titles !== DEFAULT_WEIGHTS.titles) {
    p.set("w", `${w.record}.${w.consistency}.${w.titles}`);
  }
  if (s.halfLife) p.set("r", String(s.halfLife));
  if (s.includeLive) p.set("live", "1");
  if (s.off.length) p.set("x", s.off.join(".").toLowerCase());
  if (!s.includeInactive) p.set("inactive", "0");
  if (s.tab !== "rankings") p.set("tab", s.tab);
  void max;
  const q = p.toString();
  return q ? `?${q}` : "";
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Every parameter a Fandex link can carry. Anything else, such as fbclid or utm_source, is not ours and is ignored. */
export const PARAMS = ["y", "t", "to", "era", "w", "r", "x", "live", "inactive", "tab"];
/** The ones that say whose fandom it is. */
export const FAN_PARAMS = ["y", "t", "era"];

const hasAny = (search: string, keys: string[]) => {
  const p = new URLSearchParams(search);
  return keys.some((k) => p.has(k));
};
export const hasView = (search: string) => hasAny(search, PARAMS);
const hasFan = (search: string) => hasAny(search, FAN_PARAMS);

/**
 * Reads a link. One that names a fan is complete in itself: whatever it leaves out is the default.
 * One that names only a tab or a scoring choice changes just that part of the base.
 */
export function decode(search: string, base: State, data: Dataset, min: number, max: number): State {
  const p = new URLSearchParams(search);
  if (!hasView(search)) return base;
  const whole = hasFan(search);
  const s: State = whole ? { ...defaults(max), teamColors: base.teamColors } : { ...base };
  const y = Number(p.get("y"));
  if (p.get("era") === "all") s.mode = "all";
  else if (Number.isFinite(y) && y > 0) {
    s.year = clamp(Math.round(y), min, max);
    const to = Number(p.get("to"));
    if (p.has("to") && Number.isFinite(to)) { s.mode = "custom"; s.to = clamp(Math.round(to), s.year, max); }
  }
  const byKey = new Map(data.teams.map((t) => [t.key, t]));
  for (const key of (p.get("t") ?? "").split(".")) {
    const t = byKey.get(key);
    if (t) s.picks[t.league] = t.key;
  }
  const w = (p.get("w") ?? "").split(".").map(Number);
  if (w.length === 3 && w.every((n) => Number.isFinite(n) && n >= 0) && w.some((n) => n > 0)) {
    s.weights = { record: clamp(w[0], 0, 100), consistency: clamp(w[1], 0, 100), titles: clamp(w[2], 0, 100) };
  }
  const r = Number(p.get("r"));
  if ([6, 15].includes(r)) s.halfLife = r;
  if (p.has("live")) s.includeLive = p.get("live") === "1";
  if (p.has("x")) s.off = LEAGUES.filter((l) => p.get("x")!.split(".").includes(l.toLowerCase()));
  if (p.has("inactive")) s.includeInactive = p.get("inactive") !== "0";
  const tab = p.get("tab");
  if (tab === "rankings" || tab === "seasons" || tab === "cities") s.tab = tab;
  return s;
}

/** The same fan: the same years and the same teams. Scoring, tabs and colours are only ways of looking. */
export function sameFan(a: State, b: State): boolean {
  if (a.mode !== b.mode) return false;
  if (a.mode !== "all" && a.year !== b.year) return false;
  if (a.mode === "custom" && a.to !== b.to) return false;
  return LEAGUES.every((l) => a.picks[l] === b.picks[l]);
}

export function hasTeams(s: State): boolean {
  return LEAGUES.some((l) => s.picks[l]);
}

/**
 * Two fans are held apart: the visitor's own, which is the only one ever saved, and the
 * one a link brought in. The link stays around after the visitor goes back to their own.
 */
export interface Session {
  mine: State;
  link: State | null;
  showing: "mine" | "link";
  /** False until the visitor has chosen something, now or on an earlier visit. */
  chosen: boolean;
  /** Yours began as the link on this page, changed by you just now. */
  adopted?: boolean;
}

export function visible(s: Session): State {
  return s.showing === "link" && s.link ? s.link : s.mine;
}

/** The session for a fresh page: this address, and whatever this browser has saved. */
export function open(search: string, stored: string | null, base: State, data: Dataset, min: number, max: number): Session {
  const saved = parse(stored, base, data, min, max);
  const mine = saved.state;
  const own: Session = { mine, link: null, showing: "mine", chosen: saved.chosen };
  if (!hasView(search)) return own;
  // A link that names no years and no teams is only a way of looking at your own.
  if (!hasFan(search)) return { ...own, mine: decode(search, mine, data, min, max) };
  const seen = decode(search, mine, data, min, max);
  // Your own address after a reload, or the untouched default.
  if (sameFan(seen, mine)) return { ...own, mine: { ...seen, year: mine.year, to: mine.to } };
  return { ...own, link: seen, showing: "link" };
}

export type Action =
  | { type: "open"; session: Session }
  | { type: "edit"; patch: Partial<State> }
  /** Save the fan from the link as your own. */
  | { type: "keep" }
  | { type: "mine" }
  | { type: "link" };

export function reduce(s: Session, a: Action): Session {
  switch (a.type) {
    case "open": return a.session;
    case "keep": return s.link ? { ...s, mine: s.link, showing: "mine", chosen: true } : s;
    case "mine": return { ...s, showing: "mine", adopted: false };
    case "link": return s.link ? { ...s, showing: "link", adopted: false } : s;
    case "edit": {
      if (s.showing === "mine" || !s.link) return { ...s, mine: { ...s.mine, ...a.patch }, chosen: true };
      const link = { ...s.link, ...a.patch };
      // Colours are a preference of this browser, whoever is on screen.
      const mine = a.patch.teamColors === undefined ? s.mine : { ...s.mine, teamColors: a.patch.teamColors };
      // With no teams of their own to lose, a visitor who changes the years or teams is making it theirs.
      if (!hasTeams(s.mine) && !sameFan(link, s.link)) return { ...s, mine: link, showing: "mine", chosen: true, adopted: true };
      return { ...s, mine, link };
    }
  }
}

export const KEY = "fandex:v1";

function parse(stored: string | null, base: State, data: Dataset, min: number, max: number): { state: State; chosen: boolean } {
  try {
    const saved = JSON.parse(stored ?? "{}") as { q?: string; teamColors?: boolean; year?: number; to?: number };
    const s = saved.q ? decode(saved.q, base, data, min, max) : { ...base };
    s.teamColors = saved.teamColors ?? base.teamColors;
    // The address leaves out years the current view does not use, so they are kept beside it.
    if (s.mode === "all" && Number.isInteger(saved.year)) s.year = clamp(saved.year!, min, max);
    if (s.mode !== "custom" && Number.isInteger(saved.to)) s.to = clamp(saved.to!, min, max);
    return { state: s, chosen: !!saved.q };
  } catch {
    return { state: base, chosen: false };
  }
}

/** What this browser has saved, or null. Undefined when storage is blocked. */
export function stored(): string | null | undefined {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return undefined;
  }
}

export function serialize(s: Session, max: number): string {
  const { mine, chosen } = s;
  return JSON.stringify({
    ...(chosen && { q: encode(mine, max), year: mine.year, ...(mine.to !== max && { to: mine.to }) }),
    teamColors: mine.teamColors,
  });
}

export function save(s: Session, max: number) {
  try {
    localStorage.setItem(KEY, serialize(s, max));
  } catch {
    /* private mode or blocked storage: the URL still carries the state */
  }
}
