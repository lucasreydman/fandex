import { seasonLabel } from "./engine";
import { LEAGUES } from "./types";
import type { FanSummary, League, Missing, Result, Team } from "./types";

/**
 * The sentences on the card. Team names take singular and plural verbs ("the Heat",
 * "the Jets", "Toronto FC"), so sentences keep to the past tense, where both read the same.
 */

/** A fan with fewer years than this has a number one title could still move a lot. */
const EARLY_YEARS = 10;

export function list(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Clubs whose names never take "the": Toronto FC, Inter Miami, Real Salt Lake. */
const BARE = /FC|SC$|KC$|^CF |United$|City$|CITY$|^Inter |^Real |^Racing$|^Gotham$/;

/** "the Jets", or the full name when two of the teams share a nickname. */
export function teamName(team: Team, among: Team[] = []): string {
  const shared = among.some((t) => t.key !== team.key && t.nick === team.nick);
  if (BARE.test(team.nick)) return team.nick;
  return `the ${shared ? team.name : team.nick}`;
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function leagueName(league: League): string {
  return league === "MLB" || league === "MLS" ? league : `the ${league}`;
}

/** Why picked teams are not part of the number, a line for each reason. */
export function leftOut(missing: Missing[], among: Team[] = []): string[] {
  const lines = new Map<string, Team[]>();
  for (const m of missing) {
    const { league } = m.team;
    const why = {
      league: `${leagueName(league)} is switched off in Scoring`,
      inactive: "inactive franchises are switched off in Scoring",
      playing: m.y === undefined ? "no season has finished in these years" : `the ${seasonLabel(league, m.y)} ${league} season is still being played`,
      later: `the first season was ${seasonLabel(league, m.y ?? 0)}`,
      folded: `the last season was ${seasonLabel(league, m.y ?? 0)}`,
      away: "there was no team in these years",
    }[m.why];
    lines.set(why, [...(lines.get(why) ?? []), m.team]);
  }
  const all = [...among, ...missing.map((m) => m.team)];
  return [...lines].map(([why, teams]) => `Not counted: ${list(teams.map((t) => teamName(t, all)))}. ${sentence(why)}`);
}

/** The heading and lines for a card where no picked team counts, or null when no team is picked. */
export function emptyCard(missing: Missing[]): { title: string; lines: string[] } | null {
  if (!missing.length) return null;
  if (missing.every((m) => m.why === "playing")) {
    const teams = missing.map((m) => m.team);
    return {
      title: "Your first season is still being played",
      lines: [`Your number starts with the first finished season for ${list(teams.map((t) => teamName(t, teams)))}`],
    };
  }
  return { title: "None of your teams count here", lines: leftOut(missing) };
}

/** A caution for a number resting on only a few years, or null. */
export function earlyDays(result: Result, born: boolean): string | null {
  const spans = LEAGUES.flatMap((l) => result.span[l] ?? []);
  const years = Math.max(...spans.map((s) => s.last)) - Math.min(...spans.map((s) => s.first)) + 1;
  if (years >= EARLY_YEARS) return null;
  return `${born ? "Early days" : "Only a few years"}. One title could move this a lot`;
}

/** Titles won against what an average club would have won, in whole titles. */
export function titleShare(fan: FanSummary): { share: string | null; average: string } {
  const due = Math.round(fan.due);
  const over = fan.titles - due;
  return {
    // Below one title nobody is owed anything yet.
    share: fan.due < 1 && !fan.titles ? null
      : over > 0 ? `${over} more than your share`
      : over < 0 ? `You are owed ${-over}`
      : "About what you were due",
    average: `An average fan over the same seasons would have seen ${fan.due < 1 ? "less than one" : `about ${due}`}`,
  };
}
