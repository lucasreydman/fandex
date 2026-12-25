import { EARLY_YEARS, endYear, fanLuck, rivals, seasonLabel, standing, verdict } from "./engine";
import type { FanSummary, League, Missing, Result, Team, TeamStat } from "./types";

/**
 * The sentences on the card. Team names take singular and plural verbs ("the Heat",
 * "the Jets", "Toronto FC"), so sentences keep to the past tense, where both read the same.
 */

/** Teams whose scores are closer than this count as equally lucky. */
const CLOSE = 8;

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

/** Who the fan is measured against, in plain words. */
export function comparedWith(result: Result, fan: FanSummary): string {
  const leagues = fan.picks.map((s) => s.team.league);
  const ways = leagues.reduce((n, l) => n * rivals(result, l).length, 1).toLocaleString("en-US");
  return leagues.length === 1
    ? `Compared with fans of all ${ways} ${leagues[0]} teams, over the same years`
    : `Compared with everyone who could follow one of today’s teams in each of ${list(leagues.map(leagueName))}, over the same years. That makes ${ways} kinds of fan`;
}

/** How many different years the fan's teams have played in. */
function yearsSeen(fan: FanSummary): number {
  return new Set(fan.picks.flatMap((s) => s.series.map((p) => endYear(s.team.league, p.y)))).size;
}

/** A caution for a number resting on only a few years, or null. */
export function earlyDays(fan: FanSummary, born: boolean): string | null {
  const years = yearsSeen(fan);
  if (years >= EARLY_YEARS) return null;
  const few = years === 1 ? "Just one year" : years === 2 ? "Just two years" : born ? "Early days" : "Only a few years";
  return `${few}. One title could move this a lot`;
}

/**
 * The words under the number. They come from the number, but a line that claims something is used
 * only when the fan's own seasons bear it out, and nobody without a title is told they were spoiled.
 */
export function fanVerdict(fan: FanSummary): { title: string; line: string } {
  const { title, line, min } = verdict(fan.index);
  const { titles } = fan;
  const seasons = fan.picks.flatMap((s) => s.series);
  const count = (of: typeof seasons) => ({ above: of.filter((p) => p.z > 0).length, below: of.filter((p) => p.z < 0).length });
  const all = count(seasons);
  const between = count(seasons.filter((p) => !p.champ));
  const good = all.above > all.below && fan.elite > fan.dud;
  const extra = titles - Math.round(fan.due);

  if (min >= 61) {
    const lucky = !titles && min >= 80 ? (fan.picks.length > 1 ? "Good teams, no rings" : "Good team, no ring") : title;
    const why = () => {
      if (min >= 95 && titles && !fan.dud) return line;
      if (min >= 80 && titles > 1) {
        if (between.above > between.below) return verdict(80).line;
        if (between.below) return "Multiple parades, and they made up for the lean years";
      }
      if (!good) return "The good years made up for the bad ones";
      return titles ? verdict(61).line : "More good years than bad, and still no parade";
    };
    return { title: lucky, line: why() };
  }
  if (min >= 40) return { title, line };
  // An unlucky fan who still saw titles is never told there was nothing.
  if (titles > 1 && extra > 0) return { title: min >= 21 ? title : "Parades and pain", line: "You got the parades, but others had better years between them" };
  if (min < 21) {
    if (titles > 1) return { title, line: extra < 0 ? "You got your parades, but others got more" : "You got your parades, and a lot of losing around them" };
    if (titles && between.below > between.above) return { title, line: "One parade, and a lot of losing around it" };
    return { title, line };
  }
  if (all.below > all.above && fan.dud > fan.elite) return { title, line };
  if (!good) return { title, line: "Some good years, not enough of them" };
  if (!titles) return { title, line: "Plenty of good years, no parade" };
  return { title, line: extra < 0 ? "Plenty of good years, not enough to show for them" : "Plenty of good years, but others had more" };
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

const titleYear = (s: TeamStat) => (s.lastTitle ? endYear(s.team.league, s.lastTitle.y) : null);

/** "2009", or "the 2010 season" for football, whose title game falls in the next year. */
function titleWhen(s: TeamStat): string {
  const year = titleYear(s);
  return s.team.league === "NFL" ? `the ${year} ${s.lastTitle?.afl ? "AFL " : ""}season` : String(year);
}

/** Puts late titles last: a World Series, then that season's Super Bowl, then the next spring's finals. */
function titleOrder(s: TeamStat): number {
  const { y } = s.lastTitle!;
  if (s.team.league === "NFL") return y + 1;
  return endYear(s.team.league, y) > y ? y + 1.5 : y + 0.5;
}

/** The last title against the fan's own life. The month of a birthday is not known, so never "you were". */
function ageThen(s: TeamStat, born: number): string {
  const n = titleYear(s)! - born;
  if (n > 0) return `the year you turned ${n}`;
  // Not one of the fan's titles: only seasons that start in the birth year or later count.
  if (n === 0 && s.lastTitle!.y < born) return "in a season that began before you were born";
  if (n === 0) return "the year you were born";
  if (n === -1 && s.team.league === "NFL") return "the season before you were born";
  return n === -1 ? "the year before you were born" : `${-n} years before you were born`;
}

const an = (league: League) => (/^[NM]/.test(league) ? "an" : "a");

/** Who helped and who hurt, or how a lone team ranks. */
function weight(result: Result, fan: FanSummary, name: (s: TeamStat) => string): string {
  const [only] = fan.picks;
  if (fan.picks.length === 1) {
    const { place, of } = standing(result, only);
    return `${sentence(name(only))} had the ${place} luck of ${of} ${only.team.league} teams`;
  }
  const same = "Your teams have all had about the same luck";
  const order = [...fan.picks].sort((a, b) => b.composite - a.composite);
  const top = order[0], bottom = order[order.length - 1];
  if (Math.round(top.index) - Math.round(bottom.index) < CLOSE) return same;
  // Each team against its own league: past the middle it helped, short of it it hurt.
  const own = order.map((s) => fanLuck(result, [s]));
  const without = Math.round(fanLuck(result, order.slice(0, -1)));
  // Not worth saying when it moves the number by a point.
  const but = without - Math.round(fan.index) < 2 ? "" : `. Without ${name(bottom)} you would be at ${without}%`;
  if (Math.max(...own) < 50) return `${sentence(name(bottom))} hurt you most, and none of your teams made up for it${but}`;
  const lift = `${sentence(name(top))} ${own[0] >= 75 ? "carried you" : "helped you most"}`;
  return Math.min(...own) >= 50 ? `${lift}, and none of your teams let you down` : `${lift} and ${name(bottom)} held you back${but}`;
}

/** The teams whose title is the fan's most recent one. */
function latest(fan: FanSummary): TeamStat[] {
  const won = fan.picks.filter((s) => s.lastTitle);
  const newest = Math.max(...won.map(titleOrder));
  return won.filter((s) => titleOrder(s) === newest);
}

/** How long it has been. Counts every title on record, not only the years chosen. */
function wait(fan: FanSummary, born: number | null, name: (s: TeamStat) => string): string {
  const one = fan.picks.length === 1 ? fan.picks[0] : null;
  const last = latest(fan);
  if (!last.length) return one ? `Your team has never won ${an(one.team.league)} ${one.team.league} title` : "No team of yours has ever won a title in these leagues";
  const when = titleWhen(last[0]);
  const who = list(last.map(name));
  // The Super Bowl of the season before is played in the birth year, so it may well be in their lifetime.
  const reach = last[0].team.league === "NFL" ? 1 : 0;
  if (born !== null && titleYear(last[0])! + reach < born) {
    return one ? `Your team has not won in your lifetime. The last title was in ${when}`
      : `No team of yours has won in your lifetime. The last was ${who} in ${when}`;
  }
  return `Last title: ${one ? when : `${who} in ${when}`}${born === null ? "" : `, ${ageThen(last[0], born)}`}`;
}

/** The fan's best year, or the worst when that stands out more or the best is the title already told. */
function standout(fan: FanSummary, born: number | null, name: (s: TeamStat) => string): string | null {
  const { bestYear: best, worstYear: worst } = fan;
  if (!best || !worst) return null;
  const years = new Set(fan.picks.flatMap((s) => s.series.filter((p) => !p.live).map((p) => endYear(s.team.league, p.y))));
  if (years.size < 3) return null;
  const season = (s: TeamStat, y: number) => s.series.find((p) => !p.live && endYear(s.team.league, p.y) === y);
  const tell = (y: number, good: boolean) => {
    const seasons = fan.picks.flatMap((s) => { const p = season(s, y); return p ? [{ s, p }] : []; });
    // The champion if there was one, or else whoever stood out most.
    const star = seasons.reduce((a, b) => {
      if (good && a.p.champ !== b.p.champ) return a.p.champ ? a : b;
      return (good ? b.p.z > a.p.z : b.p.z < a.p.z) ? b : a;
    });
    const { w, l, t, champ } = star.p;
    return `${born === null ? "The" : "Your"} ${good ? "best" : "worst"} year was ${y}, when ${name(star.s)} went ${w}-${l}${t ? `-${t}` : ""}${champ ? " and won it all" : ""}`;
  };
  const told = latest(fan).some((s) => titleYear(s) === best.y);
  if (best.z > 0 && !told && best.z >= -worst.z) return tell(best.y, true);
  if (worst.z < 0) return tell(worst.y, false);
  return best.z > 0 && !told ? tell(best.y, true) : null;
}

/** Up to three sentences on why the number is what it is: who did it, how long the wait is, and the year that stands out. */
export function story(result: Result, fan: FanSummary, born: number | null): string[] {
  const teams = [...fan.picks.map((s) => s.team), ...fan.skipped.map((m) => m.team)];
  const name = (s: TeamStat) => teamName(s.team, teams);
  return [weight(result, fan, name), wait(fan, born, name), standout(fan, born, name)].filter((l): l is string => !!l);
}

/** One team's last title, for its own row. */
export function teamLine(s: TeamStat, born: number | null): string {
  if (!s.lastTitle) return `No ${s.team.league} title${s.team.inactive ? "" : " yet"}`;
  return `Last won in ${titleWhen(s)}${born === null ? "" : `, ${ageThen(s, born)}`}`;
}
