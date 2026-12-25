import { EARLY_YEARS, endYear, fanLuck, rivals, seasonLabel, standing, verdict } from "./engine";
import type { CityLuck, FanSummary, League, Missing, Result, Team, TeamStat } from "./types";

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
    : `Compared with everyone who could follow one of today’s teams in each of ${list(leagues.map(leagueName))}, over the same years. That makes ${ways} possible sets of teams`;
}

/** How many different years the fan's teams have played in. */
function yearsSeen(fan: FanSummary): number {
  return new Set(fan.picks.flatMap((s) => s.series.map((p) => endYear(s.team.league, p.y)))).size;
}

/** A caution for a number resting on only a few years, or null. */
export function earlyDays(fan: FanSummary, born: boolean): string | null {
  const years = yearsSeen(fan);
  // With several titles already, the number no longer hangs on the next one.
  if (years >= EARLY_YEARS || fan.titles > 1) return null;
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
        const lean = fan.picks.some((s) => { const c = count(s.series.filter((p) => !p.champ)); return c.below > c.above; });
        if (between.above > between.below) return lean ? "Multiple parades, and more good years than bad between them" : verdict(80).line;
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

type Title = NonNullable<TeamStat["lastTitle"]>;

const titleYear = (s: TeamStat, t: Title) => endYear(s.team.league, t.y);

/**
 * "2009", or "the 2010 season" for football, whose title game falls in the next year.
 * A chosen span can end before its last title was won: then "the 2004-05 season".
 */
function titleWhen(s: TeamStat, t: Title, to = Infinity): string {
  const { league } = s.team;
  const year = titleYear(s, t);
  if (league === "NFL") return `the ${year} ${t.afl ? "AFL " : ""}season`;
  return year > to ? `the ${seasonLabel(league, t.y)} season` : String(year);
}

/** Puts late titles last: a World Series, then that season's Super Bowl, then the next spring's finals. */
function titleOrder(s: TeamStat, { y }: Title): number {
  if (s.team.league === "NFL") return y + 1;
  return endYear(s.team.league, y) > y ? y + 1.5 : y + 0.5;
}

/** The last title against the fan's own life. The month of a birthday is not known, so never "you were". */
function ageThen(s: TeamStat, t: Title, born: number): string {
  const n = titleYear(s, t) - born;
  if (n > 0) return `the year you turned ${n}`;
  // Not one of the fan's titles: only seasons that start in the birth year or later count.
  if (n === 0 && t.y < born) return "in a season that began before you were born";
  if (n === 0) return "the year you were born";
  if (n === -1 && s.team.league === "NFL") return "the season before you were born";
  return n === -1 ? "the year before you were born" : `${-n} years before you were born`;
}

export const an = (league: League) => (/^[NM]/.test(league) ? "an" : "a");

/** Who helped and who hurt, or how a lone team ranks. */
function weight(result: Result, fan: FanSummary, name: (s: TeamStat) => string): string {
  const [only] = fan.picks;
  if (fan.picks.length === 1) {
    const { place, of } = standing(result, only);
    return `${sentence(name(only))} had the ${place} luck of ${of} ${only.team.league} teams`;
  }
  const own = fan.picks.map((s) => fanLuck(result, [s]));
  // Each one alone is about average, and still they add up to a low number: more than half of all fans with two teams, and more with more, have one in the top third of its league.
  if (Math.round(fan.index) < 40 && Math.min(...own) >= 40 && Math.max(...own) < 67) return "Your teams were all close to average, but most fans have at least one good one";
  const same = "Your teams have all had about the same luck";
  // Each team against its own league, as its row says: past the middle it helped, short of it it hurt.
  const place = new Map(fan.picks.map((s) => [s, fanLuck(result, [s])]));
  const order = [...fan.picks].sort((a, b) => place.get(b)! - place.get(a)! || b.composite - a.composite);
  const top = order[0], bottom = order[order.length - 1];
  if (Math.abs(Math.round(top.index) - Math.round(bottom.index)) < CLOSE) return same;
  const without = Math.round(fanLuck(result, order.slice(0, -1)));
  // Not worth saying when it moves the number by a point.
  const but = without - Math.round(fan.index) < 2 ? "" : `. Without ${name(bottom)} you would be at ${without}%`;
  if (Math.max(...own) < 50) return `${sentence(name(bottom))} hurt you most, and none of your teams made up for it${but}`;
  const lift = `${sentence(name(top))} ${Math.max(...own) >= 75 ? "carried you" : "helped you most"}`;
  // A team that never won in these years did let its fans down, whatever its record.
  if (Math.min(...own) >= 50) return `${lift}, and none of your teams ${fan.picks.every((s) => s.titles) ? "let you down" : "was worse than average"}`;
  return `${lift} and ${name(bottom)} held you back${but}`;
}

/** The teams whose title is the fan's most recent one. For a chosen span, one won in it comes first. */
function latest(fan: FanSummary, born: number | null): { s: TeamStat; t: Title; here: boolean }[] {
  const here = born === null && fan.picks.some((s) => s.lastTitleHere);
  const won = fan.picks.flatMap((s) => { const t = here ? s.lastTitleHere : s.lastTitle; return t ? [{ s, t, here }] : []; });
  const newest = Math.max(...won.map(({ s, t }) => titleOrder(s, t)));
  return won.filter(({ s, t }) => titleOrder(s, t) === newest);
}

/** How long it has been. A fan's wait counts every title on record, so one from before they were born still shows. */
function wait(result: Result, fan: FanSummary, born: number | null, name: (s: TeamStat) => string): string {
  const one = fan.picks.length === 1 ? fan.picks[0] : null;
  const last = latest(fan, born);
  if (!last.length) return one ? `Your team has never won ${an(one.team.league)} ${one.team.league} title` : "No team of yours has ever won a title in these leagues";
  const [{ s, t, here }] = last;
  const when = titleWhen(s, t, here ? result.to : undefined);
  const who = list(last.map((x) => name(x.s)));
  if (born === null) {
    const title = one ? when : `${who} in ${when}`;
    return here ? `Last title: ${title}` : `No title in these years. The last was ${one ? "in " : ""}${title}`;
  }
  // The Super Bowl of the season before is played in the birth year, so it may well be in their lifetime.
  const reach = s.team.league === "NFL" ? 1 : 0;
  if (titleYear(s, t) + reach < born) {
    return one ? `Your team has not won in your lifetime. The last title was in ${when}`
      : `No team of yours has won in your lifetime. The last was ${who} in ${when}`;
  }
  return `Last title: ${one ? when : `${who} in ${when}`}, ${ageThen(s, t, born)}`;
}

/** "went 12-4". Hockey's overtime losses count as losses here, so its record would look wrong to a fan: "won 17 of 71 games". */
function went({ team: { league } }: TeamStat, { y, w, l, t }: TeamStat["series"][number]): string {
  if (league === "PWHL" || (league === "NHL" && y >= 1999)) return `won ${w} of ${w + l + t} games`;
  return `went ${w}-${l}${t ? `-${t}` : ""}`;
}

/** The fan's best year. For anyone not lucky, the worst when that stands out more or the best is the title already told. */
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
    // The worst year is the teams' worst together. One of them may well have had a worse one of its own.
    if (!good && fan.picks.length > 1) {
      const low = seasons.filter(({ p }) => p.z < 0).sort((a, b) => a.p.z - b.p.z).slice(0, 2);
      return `${born === null ? "The" : "Your"} teams’ worst year together was ${y}, when ${list(low.map(({ s, p }) => `${name(s)} ${went(s, p)}`))}`;
    }
    const champs = good ? seasons.filter(({ p }) => p.champ) : [];
    if (champs.length > 1) return `${born === null ? "The" : "Your"} best year was ${y}, when ${list(champs.map(({ s }) => name(s)))} ${champs.length > 2 ? "all" : "both"} won it all`;
    return `${born === null ? "The" : "Your"} ${good ? "best" : "worst"} year was ${y}, when ${name(star.s)} ${went(star.s, star.p)}${star.p.champ ? " and won it all" : ""}`;
  };
  if (best.z > 0 && verdict(fan.index).min >= 61) return tell(best.y, true);
  const told = latest(fan, born).some(({ s, t }) => titleYear(s, t) === best.y);
  if (best.z > 0 && !told && best.z >= -worst.z) return tell(best.y, true);
  if (worst.z < 0) return tell(worst.y, false);
  return best.z > 0 && !told ? tell(best.y, true) : null;
}

/** Up to three sentences on why the number is what it is: who did it, how long the wait is, and the year that stands out. */
export function story(result: Result, fan: FanSummary, born: number | null): string[] {
  const teams = [...fan.picks.map((s) => s.team), ...fan.skipped.map((m) => m.team)];
  const name = (s: TeamStat) => teamName(s.team, teams);
  return [weight(result, fan, name), wait(result, fan, born, name), standout(fan, born, name)].filter((l): l is string => !!l);
}

/** One team's last title, for its own row. */
export function teamLine(s: TeamStat, born: number | null, to?: number): string {
  const { lastTitle: last, lastTitleHere: here } = s;
  if (!last) return `No ${s.team.league} title${s.team.inactive ? "" : " yet"}`;
  if (born !== null) return `Last won in ${titleWhen(s, last)}, ${ageThen(s, last, born)}`;
  return here ? `Last won in ${titleWhen(s, here, to)}` : `No title in these years, last won in ${titleWhen(s, last)}`;
}

/** Whose life the fan's was closest to, by team: "Raiders fans", "Denver’s Broncos and Nuggets fans". */
export function livedLike({ name, teams }: CityLuck, leagues: number): string {
  const nicks = list(teams.map((s) => s.team.nick));
  if (leagues === 1) return `${nicks} fans`;
  return teams.length > 4 ? `fans of ${name}’s ${teams.length} teams` : `${name}’s ${nicks} fans`;
}
