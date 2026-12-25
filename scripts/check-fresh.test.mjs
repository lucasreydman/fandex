import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findProblems } from "./check-fresh.mjs";
import { stampMoved } from "./rules.mjs";
import { plan } from "./tell-owner.mjs";

// What the daily commits of 17 November to 24 December 2026 held, the errors
// they met, and the games the scoreboards say were played meanwhile.
const autumn = JSON.parse(readFileSync(new URL("__fixtures__/autumn-2026.json", import.meta.url), "utf8"));
const played = async (league, since, until) => (autumn.played[league] ?? []).map((s) => ({ y: Number(s.slice(0, 4)), at: new Date(s.slice(5)) })).filter((g) => g.at >= since && g.at < until);
const FINAL = { MLS: "2026-12-18T05:00:00.000Z", NWSL: "2026-11-20T05:00:00.000Z" };

/** One saved run as the refresh would hold it today: dates on seasons in progress, and when an open final was due. */
function dataset(run, prev) {
  const now = new Date(run.at);
  const leagues = {};
  for (const [league, [y, games, live, decided]] of Object.entries(run.last)) {
    const s = { y, rows: { all: [games, 0] }, ...(live ? { live: true } : {}), ...(decided ? { decided: true } : !live ? { postEnd: FINAL[league] } : {}) };
    leagues[league] = stampMoved(prev?.leagues[league], { split: league === "PWHL", seasons: [s] }, now, "2026-11-16");
  }
  return { leagues };
}

/** GitHub's side of tell-owner, kept in memory. */
function tracker() {
  const issues = [];
  return {
    issues,
    apply(steps) {
      for (const s of steps) {
        if (s.do === "open") issues.push({ number: issues.length + 1, state: "open", title: s.title, body: s.body, user: { login: "github-actions[bot]" } });
        else if (s.do === "edit") Object.assign(issues[s.number - 1], { title: s.title, body: s.body });
        else issues[s.number - 1].state = "closed";
      }
    },
    open: () => issues.filter((i) => i.state === "open"),
  };
}

describe("quiet leagues", () => {
  it("would have caught this autumn's silent faults, once each, with no false alarm", async () => {
    const first = {};
    const hub = tracker();
    let data;
    // After the last saved day the data stands still, so only the finals are followed from there.
    const later = ["2026-12-26", "2026-12-28", "2026-12-30"].map((d) => ({ ...autumn.runs.at(-1), at: `${d}T17:00:00Z`, held: {}, after: true }));
    for (const run of [...autumn.runs, ...later]) {
      data = dataset(run, data);
      const report = { held: Object.entries(run.held).map(([league, e]) => ({ league, reason: `the feed answers ${e}` })) };
      const r = await findProblems({ data, report: run.after ? {} : { notes: [], held: [] }, now: new Date(run.at), played });
      expect(r.unsure).toEqual([]);
      for (const p of r.problems) first[p.title] ??= run.at.slice(0, 10);
      const withCause = await findProblems({ data, report, now: new Date(run.at), played });
      hub.apply(plan(withCause, hub.open()));
    }
    // Found from the missing games alone, without being told that the feed failed.
    expect(first).toEqual({
      "NWSL has no champion for 2026, and the final was due by 20 November 2026": "2026-11-30",
      "PWHL has started its 2026-27 season, and the site does not have it": "2026-12-07",
      "NHL has not updated since 15 December 2026": "2026-12-19",
      "MLS has no champion for 2026, and the final was due by 18 December 2026": "2026-12-28",
    });
    expect(hub.issues.map((i) => i.title.split(" ")[0]).sort()).toEqual(["MLS", "NHL", "NWSL", "PWHL"]);
    expect(hub.issues.find((i) => i.title.startsWith("NHL")).body).toContain("NHL has not updated since 15 December 2026");
  });

  const quiet = (more = {}) => ({ leagues: { NBA: { seasons: [{ y: 2026, live: true, asOf: "2027-02-11", rows: {}, ...more }] } } });
  it("says nothing during a break", async () => {
    expect((await findProblems({ data: quiet(), now: new Date("2027-02-18T17:00:00Z"), played: async () => [] })).problems).toEqual([]);
  });

  it("leaves a league alone when the scoreboard cannot be asked", async () => {
    const r = await findProblems({ data: quiet(), now: new Date("2027-02-18T17:00:00Z"), played: async () => { throw new Error("down"); } });
    expect(r).toEqual({ problems: [], unsure: ["NBA"] });
  });

  it("asks for the CFL once a year, from December", async () => {
    const cfl = (y) => ({ leagues: { CFL: { seasons: [{ y, decided: true, rows: {} }] } } });
    const ask = async (y, day) => (await findProblems({ data: cfl(y), now: new Date(day), played: async () => [] })).problems.map((p) => p.title);
    expect(await ask(2026, "2027-11-30T17:00:00Z")).toEqual([]);
    expect(await ask(2026, "2027-12-02T17:00:00Z")).toEqual(["CFL needs its 2027 season and Grey Cup added by hand, in scripts/source/leagues/CFL.json"]);
    expect(await ask(2026, "2028-02-02T17:00:00Z")).toHaveLength(1);
    expect(await ask(2027, "2028-02-02T17:00:00Z")).toEqual([]);
  });
});

describe("telling the owner", () => {
  const nhl = { league: "NHL", title: "NHL has not updated since 15 December 2026", lines: ["NHL has not updated since 15 December 2026"] };
  const mine = { user: { login: "github-actions[bot]" } };

  it("opens, leaves, edits and closes one issue", () => {
    const [open] = plan({ problems: [nhl] }, []);
    expect(open).toMatchObject({ do: "open", title: nhl.title });
    const issue = { ...mine, number: 7, title: open.title, body: open.body };
    expect(plan({ problems: [nhl] }, [issue])).toEqual([]);
    expect(plan({ problems: [nhl] }, [{ ...issue, body: issue.body.replace(/\n/g, "\r\n") }])).toEqual([]);
    expect(plan({ problems: [{ ...nhl, lines: [...nhl.lines, "the feed answers HTTP 400"] }] }, [issue])).toMatchObject([{ do: "edit", number: 7 }]);
    expect(plan({ problems: [] }, [issue])).toEqual([{ do: "close", number: 7, title: open.title }]);
    expect(plan({ problems: [], unsure: ["NHL"] }, [issue])).toEqual([]);
    expect(plan({ problems: [], unsure: ["all"] }, [issue])).toEqual([]);
  });

  it("ignores issues other people wrote, and mentions nobody", () => {
    const [open] = plan({ problems: [{ ...nhl, lines: ["club @someone <b>"] }] }, [{ number: 1, title: "x", body: "<!-- fandex-data:NHL -->", user: { login: "stranger" } }]);
    expect(open.do).toBe("open");
    expect(open.body).toContain("- club someone b");
  });
});
