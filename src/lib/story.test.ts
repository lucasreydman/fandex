import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { cityLuck, compute, DEFAULT_WEIGHTS, skipped, standing, summarize, teamLuck } from "./engine";
import { earlyDays, fanVerdict, leftOut, livedLike, story, teamLine, teamName, titleShare } from "./story";
import { LEAGUES } from "./types";
import type { Dataset, League, Options, Team } from "./types";

const full = raw as unknown as Dataset;
// Everything through the seasons that started in 2023. The one after is kept, but still being
// played, so new results never move these.
const data: Dataset = {
  ...full,
  leagues: Object.fromEntries(LEAGUES.map((lg) => [lg, {
    ...full.leagues[lg]!,
    seasons: full.leagues[lg]!.seasons.filter((s) => s.y <= 2024).map((s) => (s.y < 2024 ? s : { ...s, live: true, decided: false, champ: undefined, runnerUp: undefined })),
  }])),
};
const score = (o: Partial<Options>) => compute(data, { from: 1903, to: 2024, includeLive: false, weights: DEFAULT_WEIGHTS, halfLife: 0, ...o });

describe("teams that do not count", () => {
  it("names the team and the reason", () => {
    const reason = (picks: string[], o: Partial<Options>) => {
      const result = score(o);
      return leftOut(skipped(result, picks), summarize(result, picks)?.picks.map((s) => s.team));
    };
    const others = LEAGUES.filter((l) => l !== "NFL");
    expect(reason(["nfl-nyj", "nba-ny"], { leagues: others })).toEqual(["Not counted: the Jets. The NFL is switched off in Scoring"]);
    expect(reason(["nhl-ari", "nba-ny"], { excludeInactive: true })).toEqual(["Not counted: the Coyotes. Inactive franchises are switched off in Scoring"]);
    expect(reason(["nhl-utah", "nba-ny"], {})).toEqual(["Not counted: the Mammoth. The 2024-25 NHL season is still being played"]);
    expect(reason(["mls-atx", "nba-ny"], { from: 1990, to: 2000 })).toEqual(["Not counted: Austin FC. The first season was 2021"]);
    expect(reason(["wnba-hou", "nba-ny"], { from: 2010 })).toEqual(["Not counted: the Comets. The last season was 2008"]);
    expect(reason(["nfl-cle", "nba-ny"], { from: 1996, to: 1998 })).toEqual(["Not counted: the Browns. There was no team in these years"]);
    // Two Rangers: the full name says which.
    expect(reason(["mlb-tex", "nhl-nyr"], { leagues: ["NHL"] })).toEqual(["Not counted: the Texas Rangers. MLB is switched off in Scoring"]);
    expect(reason(["nfl-nyj", "nba-ny"], {})).toEqual([]);
  });

  it("calls it early days only when there are few years", () => {
    const early = (o: Partial<Options>, born: boolean, ...picks: string[]) => earlyDays(summarize(score(o), picks)!, born);
    expect(early({ from: 2020 }, true, "nfl-buf")).toBe("Early days. One title could move this a lot");
    expect(early({ from: 1970, to: 1974 }, false, "nfl-buf")).toBe("Only a few years. One title could move this a lot");
    expect(early({ from: 2023 }, true, "nfl-buf", "nba-ny")).toBe("Just two years. One title could move this a lot");
    expect(early({ from: 2023 }, true, "nfl-buf")).toBe("Just one year. One title could move this a lot");
    expect(early({ from: 1970 }, true, "nfl-buf")).toBeNull();
    expect(early({ from: 2014 }, true, "nfl-buf")).toBeNull();
    // A new club is early days however long ago the fan was born.
    expect(early({ from: 1990, to: 1998 }, false, "nba-chi")).toBeNull();
    expect(early({ from: 1990 }, true, "nhl-sea")).toBe("Early days. One title could move this a lot");
  });
});

describe("the line under the verdict", () => {
  const under = (from: number, ...picks: string[]) => fanVerdict(summarize(score({ from }), picks)!).line;

  it("claims only what the seasons show", () => {
    // One title since 2010, so no "multiple parades".
    expect(under(2010, "nfl-gb")).toBe("More good years than bad");
    // Four great years and one awful one since 2005.
    expect(under(2005, "nfl-buf")).toBe("The average fan experience, give or take a wild card exit");
    expect(under(1970, "nhl-bos")).toBe("Multiple parades, and the years between were good too");
  });

  it("takes titles into account at both ends", () => {
    const says = (picks: string[], from: number, to = 2024) => fanVerdict(summarize(score({ from, to }), picks)!);
    // Good seasons and no title is not a charmed life.
    expect(says(["nfl-buf"], 2018)).toEqual({ title: "Good team, no ring", line: "More good years than bad, and still no parade" });
    // Six titles in ten years, and two poor years at the end.
    expect(says(["nba-chi"], 1990, 1999)).toEqual({ title: "Spoiled rotten", line: "Multiple parades, and they made up for the lean years" });
    // The made-up low end: the same fan at a different number.
    const chicago = summarize(score({ from: 1990 }), ["nba-chi", "nhl-chi"])!;
    expect(fanVerdict({ ...chicago, index: 12 })).toEqual({ title: "Parades and pain", line: "You got the parades, but others had better years between them" });
    expect(fanVerdict({ ...chicago, index: 12, due: 20 })).toEqual({ title: "Suffering", line: "You got your parades, but others got more" });
  });

  it("never contradicts the figures below it", () => {
    const seen = new Set<string>();
    for (const from of [1950, 1970, 1985, 1995, 2005, 2013]) {
      const result = score({ from });
      for (const a of result.teams) for (const b of [a, result.teams[(a.rank * 7) % result.teams.length]]) {
        const fan = summarize(result, [...new Set([a.team.key, b.team.key])])!;
        const { title, line } = fanVerdict(fan);
        if (!fan.titles) expect(title).not.toMatch(/Charmed|Spoiled|Parades/);
        if (/no ring/.test(title)) expect(fan.titles).toBe(0);
        seen.add(line);
        if (/parades/.test(line)) {
          expect(fan.titles).toBeGreaterThan(1);
        }
        if (/years between were good/.test(line)) {
          const between = fan.picks.flatMap((s) => s.series).filter((p) => !p.champ);
          expect(between.filter((p) => p.z > 0).length).toBeGreaterThan(between.filter((p) => p.z < 0).length);
        }
        if (/no parade/.test(line)) expect(fan.titles).toBe(0);
        if (/never known/.test(line)) expect(fan.dud).toBe(0);
        if (/More good|Plenty of good/.test(line)) expect(fan.elite).toBeGreaterThan(fan.dud);
        if (/not enough to show/.test(line)) expect(titleShare(fan).share).toMatch(/owed/);
        if (/lottery/.test(line)) expect(fan.dud).toBeGreaterThan(fan.elite);
      }
    }
    expect(seen.size).toBeGreaterThan(8);
  });
});

describe("titles won against titles due", () => {
  const share = (picks: string[], from: number) => titleShare(summarize(score({ from }), picks)!);

  it("says owed, about even or more than your share", () => {
    expect(share(["nfl-buf", "nhl-buf"], 1985)).toEqual({ share: "You are owed 3", average: "An average fan over the same seasons would have seen about 3" });
    expect(share(["nfl-ne", "nba-bos", "mlb-bos", "nhl-bos"], 1987).share).toBe("8 more than your share");
    expect(share(["nfl-phi"], 1985).share).toBe("About what you were due");
  });

  it("says nothing about being owed before a whole title is due", () => {
    expect(share(["nfl-buf"], 2010)).toEqual({ share: null, average: "An average fan over the same seasons would have seen less than one" });
  });
});

describe("the sentences on the card", () => {
  const card = (born: number, picks: string[]) => {
    const result = score({ from: born });
    const fan = summarize(result, picks)!;
    return { fan, result, lines: story(result, fan, born), rows: fan.picks.map((s) => teamLine(s, born)) };
  };

  it("reads well for a few known fans", () => {
    const ny = card(1990, ["nfl-nyj", "nba-ny", "mlb-nyy", "nhl-nyr"]);
    expect(ny.lines[0]).toMatch(/^The Yankees carried you and the Jets held you back\. Without the Jets you would be at \d+%$/);
    expect(ny.lines.slice(1)).toEqual([
      "Last title: the Yankees in 2009, the year you turned 19",
      "Your best year was 1994, when the Rangers went 52-24-8 and won it all",
    ]);
    // Overtime losses are in with the losses, so a hockey record would look wrong.
    expect(card(1998, ["nhl-stl"]).lines[2]).toMatch(/^Your (best|worst) year was \d{4}, when the Blues won \d+ of \d+ games/);
    expect(ny.rows).toEqual([
      "Last won in the 1968 season, 22 years before you were born",
      "Last won in 1973, 17 years before you were born",
      "Last won in 2009, the year you turned 19",
      "Last won in 1994, the year you turned 4",
    ]);
    expect(card(1985, ["nfl-buf", "nhl-buf"]).lines[1]).toBe("No team of yours has won in your lifetime. The last was the Bills in the 1965 AFL season");
    expect(card(1980, ["mlb-sea"]).lines.slice(1)).toEqual(["Your team has never won an MLB title", "Your best year was 2001, when the Mariners went 116-46"]);
    // The title came in the spring of the birth year, or in the Super Bowl early that year.
    expect(card(1994, ["nhl-nyr", "nba-ny"]).lines[1]).toBe("Last title: the Rangers in 1994, in a season that began before you were born");
    expect(card(2009, ["nfl-pit"]).lines[1]).toBe("Last title: the 2008 season, the season before you were born");
    // Too young a club for a best year.
    expect(card(2022, ["nhl-sea"]).lines).toHaveLength(2);
  });

  it("names a year with a title as the best one", () => {
    // Their 15-1 season of 2011 was the better record, but 1929, 1962 and the rest ended in a title.
    expect(card(1903, ["nfl-gb"]).lines[2]).toMatch(/^Your best year was \d{4}, when the Packers went .+ and won it all$/);
  });

  it("counts a bad team from the worst end", () => {
    expect(card(1990, ["nfl-cle"]).lines[0]).toBe("The Browns had the worst luck of 32 NFL teams");
    expect(card(1990, ["nfl-nyj"]).lines[0]).toMatch(/^The Jets had the \d+(st|nd|rd|th) worst luck of 32 NFL teams$/);
  });

  it("leaves ages out when the years were not chosen by birth", () => {
    const result = score({});
    const fan = summarize(result, ["mlb-nyy", "nfl-buf"])!;
    expect(story(result, fan, null).join()).not.toMatch(/born|turned|lifetime|Your best|Your worst/);
    expect(teamLine(fan.picks[0], null)).toBe("Last won in 2009");
  });

  it("reports the last title inside a chosen span", () => {
    const span = (from: number, to: number, ...picks: string[]) => {
      const result = score({ from, to });
      const fan = summarize(result, picks)!;
      return { last: story(result, fan, null)[1], rows: fan.picks.map((s) => teamLine(s, null, result.to)) };
    };
    const chicago = span(1993, 2004, "nba-chi", "mlb-chc", "nfl-chi");
    expect(chicago.last).toBe("Last title: the Bulls in 1998");
    expect(chicago.rows.sort()).toEqual(["Last won in 1998", "No title in these years, last won in 2016", "No title in these years, last won in the 1985 season"]);
    expect(span(1993, 2004, "mlb-chc").last).toBe("No title in these years. The last was in 2016");
    expect(span(1993, 2004, "mlb-chc", "nfl-chi").last).toBe("No title in these years. The last was the Cubs in 2016");
    // The last season of the span ended the year after it.
    expect(span(1993, 2004, "nba-sa").last).toBe("Last title: the 2004-05 season");
  });

  it("gives a lucky fan their best year, even when it is the title already told", () => {
    expect(card(1998, ["mls-sea"]).lines[2]).toBe("Your best year was 2019, when the Sounders went 16-10-8 and won it all");
    expect(card(1980, ["nfl-dal"]).lines[2]).toMatch(/^Your best year was 1995, when the Cowboys went 12-4 and won it all$/);
  });

  it("agrees with the marks on the card when there is one league", () => {
    const { result, fan } = card(1998, ["mls-sea"]);
    const marks = teamLuck(result, "MLS");
    const better = marks.filter((m) => m.index > fan.index).length;
    expect(standing(result, fan.picks[0]).place).toBe(better ? `${better + 1}${["st", "nd", "rd"][better] ?? "th"} best` : "best");
    expect(marks.find((m) => m.teams[0] === fan.picks[0])!.index).toBe(fan.index);
  });

  it("names the teams of the city a fan has lived like", () => {
    const { result } = card(2000, ["nfl-cle"]);
    expect(livedLike(teamLuck(result, "NFL").find((m) => m.name === "Las Vegas Raiders")!, 1)).toBe("Raiders fans");
    const city = (name: string, leagues: League[]) => livedLike(cityLuck(result, leagues).find((c) => c.name === name)!, leagues.length);
    expect(city("Las Vegas", ["NFL", "NBA"])).toBe("Las Vegas’s Raiders fans");
    expect(city("New York", ["NFL", "NBA", "MLB"])).toBe("fans of New York’s 6 teams");
  });

  it("knows when 24 teams last won", () => {
    // Checked by hand against the record books, through the seasons that started in 2023.
    const known: Record<string, string> = {
      "New York Yankees": "2009", "Chicago Cubs": "2016", "Boston Red Sox": "2018", "Cleveland Guardians": "1948", "Athletics": "1989",
      "Baltimore Orioles": "1983", "New York Knicks": "1973", "Chicago Bulls": "1998", "Philadelphia 76ers": "1983", "Boston Celtics": "2024",
      "Oklahoma City Thunder": "1979", "Sacramento Kings": "1951", "New York Rangers": "1994", "Toronto Maple Leafs": "1967", "Boston Bruins": "2011",
      "Montreal Canadiens": "1993", "Philadelphia Flyers": "1975", "New York Jets": "the 1968 season", "Detroit Lions": "the 1957 season",
      "Cleveland Browns": "the 1964 season", "Buffalo Bills": "the 1965 AFL season", "Los Angeles Chargers": "the 1963 AFL season",
      "Chicago Bears": "the 1985 season", "New England Patriots": "the 2018 season",
    };
    const all = new Map(score({}).teams.map((s) => [s.team.name, s]));
    for (const [name, when] of Object.entries(known)) expect(teamLine(all.get(name)!, null), name).toBe(`Last won in ${when}`);
    expect(teamLine(all.get("Seattle Mariners")!, null)).toBe("No MLB title yet");
  });

  it("holds up for 1,000 random fans, with every figure recounted from the data", () => {
    let seed = 11;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const births = Array.from({ length: 15 }, (_, i) => 1950 + i * 5);
    const results = new Map(births.map((y) => [y, score({ from: y })]));
    const off: string[] = [];
    let checked = 0;

    // Recounts, straight from the seasons and sharing nothing with the engine.
    const ends = (lg: League, y: number) => (["NBA", "NHL", "PWHL"].includes(lg) ? y + 1 : y);
    const finished = (t: Team) => data.leagues[t.league]!.seasons.filter((s) => !s.live);
    const won = (t: Team, s: { champ?: string; also?: { champ?: string }[] }) => s.champ === t.key || !!s.also?.some((a) => a.champ === t.key);
    const lastWin = (t: Team) => { const s = finished(t).filter((x) => won(t, x)).at(-1); return s ? ends(t.league, s.y) : null; };
    const standing = (t: Team, born: number, year: number) => {
      const s = finished(t).find((x) => x.y >= born && ends(t.league, x.y) === year);
      const row = s?.rows[t.key];
      if (!s || !row) return null;
      const half = data.leagues[t.league]!.draws ? row[2] ?? 0 : 0;
      return { z: ((row[0] + half / 2) / (row[0] + row[1] + half) - 0.5) / s.sd, record: row.filter((n, i) => i < 2 || n).join("-"), wins: `${row[0]} of ${row[0] + row[1] + (row[2] ?? 0)}`, champ: won(t, s) };
    };
    const age = (year: number, born: number, nfl: boolean, early = false) =>
      year > born ? `the year you turned ${year - born}` : year === born ? (early ? "in a season that began before you were born" : "the year you were born")
        : year === born - 1 ? `the ${nfl ? "season" : "year"} before you were born` : `${born - year} years before you were born`;

    for (let i = 0; checked < 1000 && i < 2000; i++) {
      const born = births[Math.floor(rnd() * births.length)];
      const result = results.get(born)!;
      const picks = LEAGUES.filter((l) => rnd() < (["NFL", "NBA", "MLB", "NHL"].includes(l) ? 0.55 : 0.15)).map((l) => {
        const pool = result.teams.filter((s) => s.team.league === l);
        return pool.length ? pool[Math.floor(rnd() * pool.length)].team.key : "";
      });
      const fan = summarize(result, picks);
      if (!fan) continue;
      checked++;
      const lines = story(result, fan, born);
      const rows = fan.picks.map((s) => teamLine(s, born));
      const teams = fan.picks.map((s) => s.team);
      const text = lines.join(" | ");
      const bad = (why: string) => off.push(`${born} ${picks.join(".")}: ${why}: ${text}`);
      const byName = (n: string) => teams.find((t) => teamName(t, teams).toLowerCase() === n.toLowerCase())!;

      if (lines.length < 2 || lines.length > 3) bad("count");
      if (new Set(lines).size !== lines.length || lines.some((l) => !l.trim())) bad("empty or repeated");
      if (/undefined|null|NaN|Infinity|\u2014|\.$|\.( \||$)/.test([...lines, ...rows].join(" | "))) bad("broken text");

      const pull = lines[0].match(/^(.+) (?:carried you|helped you most) and (.+) held you back(?:\. Without .+ you would be at (\d+)%)?$/);
      const both = lines[0].match(/^(.+) (?:carried you|helped you most), and none of your teams (?:let you down|was worse than average)$/);
      const neither = lines[0].match(/^(.+) hurt you most, and none of your teams made up for it(?:\. Without .+ you would be at (\d+)%)?$/);
      if (fan.picks.length > 1 && !pull && !both && !neither && !/^Your teams (have all had|were all close)/.test(lines[0])) bad("first line");
      // Each team's place among its own league's current ones, counted afresh.
      const own = teams.map((t) => {
        const mine = result.byKey.get(t.key)!.composite;
        const others = result.teams.filter((s) => s.team.league === t.league && !s.team.inactive).map((s) => s.composite);
        return (others.filter((c) => c < mine).length + others.filter((c) => c === mine).length / 2) / others.length;
      });
      const plain = own.length > 1 && fan.index < 39.5 && Math.min(...own) >= 0.4 && Math.max(...own) < 0.67;
      if (plain !== lines[0].startsWith("Your teams were all close")) bad("close to average");
      if (both && Math.min(...own) < 0.5) bad("one let you down");
      if (lines[0].endsWith("let you down") && fan.picks.some((s) => !s.titles)) bad("one never won");
      if (neither && Math.max(...own) >= 0.5) bad("one helped");
      if (pull && (Math.max(...own) < 0.5 || Math.min(...own) >= 0.5)) bad("helped or hurt");
      if (pull) {
        const [top, bottom] = [byName(pull[1]), byName(pull[2])];
        if (own[teams.indexOf(top)] !== Math.max(...own) || own[teams.indexOf(bottom)] !== Math.min(...own)) bad("wrong team");
        const rest = summarize(result, teams.filter((t) => t !== bottom).map((t) => t.key))!;
        if (pull[3] && Number(pull[3]) !== Math.round(rest.index)) bad("without");
      }

      const wins = teams.map((t) => ({ t, y: lastWin(t) })).filter((x): x is { t: Team; y: number } => x.y !== null);
      const newest = Math.max(...wins.map((x) => x.y + (x.t.league === "NFL" ? 1 : 0)));
      if (/never won|ever won/.test(lines[1]) !== !wins.length) bad("never");
      if (/in your lifetime/.test(lines[1]) !== (wins.length > 0 && newest < born)) bad("lifetime");
      if (/lifetime|ever won/.test(lines[1]) && (fan.titles || /won it all|Last title/.test(text))) bad("contradiction");
      const said = lines[1].match(/^Last title: .*?(\d{4})( season)?, (.+)$/);
      if (said) {
        if (!wins.some((x) => x.y === Number(said[1]) && (x.t.league === "NFL") === !!said[2] && x.y + (said[2] ? 1 : 0) === newest)) bad("last title");
        if (said[3] !== age(Number(said[1]), born, !!said[2], wins.some((x) => x.y === born && ends(x.t.league, 0) === 1))) bad("age");
      }
      teams.forEach((t, j) => {
        const y = lastWin(t), nfl = t.league === "NFL";
        const afl = nfl && !!finished(t).find((s) => s.y === y)?.also?.some((a) => a.champ === t.key);
        const want = y === null ? `No ${t.league} title${t.inactive ? "" : " yet"}` : `Last won in ${nfl ? `the ${y} ${afl ? "AFL " : ""}season` : y}, ${age(y, born, nfl, ends(t.league, 0) === 1)}`;
        if (rows[j] !== want) bad(`row ${rows[j]}, not ${want}`);
      });

      const year = lines[2]?.match(/^Your (?:teams’ )?(best|worst) year (?:together )?was (\d{4}), when (.+?) (?:went ([\d-]+)|won (\d+ of \d+) games)( and won it all)?(?: and (.+) (?:went [\d-]+|won \d+ of \d+ games))?$/);
      // Several champions in one year: exactly the teams that won then.
      const shared = lines[2]?.match(/^Your best year was (\d{4}), when (.+) (both|all) won it all$/);
      const champs = (y: number) => teams.filter((t) => standing(t, born, y)?.champ);
      const most = Math.max(...Array.from({ length: 2025 - born }, (_, k) => champs(born + k).length));
      if (lines[2] && !year && !shared) bad("third line");
      if (shared) {
        const named = shared[2].split(/, | and /).map((n) => byName(n)?.key).sort();
        const real = champs(Number(shared[1])).map((t) => t.key).sort();
        if (named.join() !== real.join() || real.length !== most || (real.length === 2) !== (shared[3] === "both")) bad("shared year");
      }
      if (year?.[1] === "best" && most > 1) bad("a year with more titles");
      if (year?.[7] && !byName(year[7])) bad("second team");
      if (year) {
        const s = standing(byName(year[3]), born, Number(year[2]));
        if (!s || (year[4] ? s.record !== year[4] : s.wins !== year[5]) || s.champ !== !!year[6]) bad("record");
        const mean = (y: number) => teams.reduce((a, t) => a + (standing(t, born, y)?.z ?? 0), 0);
        const every = Array.from({ length: 2025 - born }, (_, k) => born + k).filter((y) => teams.some((t) => standing(t, born, y))).map(mean);
        const titled = Array.from({ length: 2025 - born }, (_, k) => born + k).filter((y) => teams.some((t) => standing(t, born, y)?.champ)).map(mean);
        const edge = year[1] === "best" ? Math.max(...(titled.length ? titled : every)) : Math.min(...every);
        if (Math.abs(mean(Number(year[2])) - edge) > 1e-9) bad("not the year");
      }
    }
    expect(off.slice(0, 5)).toEqual([]);
    expect(checked).toBe(1000);
  }, 60_000);
});
