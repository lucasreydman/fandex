// Days that will come, or have gone wrong before, played on top of the recorded replies.

const row = (d, name) => d.standings.entries.find((e) => e.team.displayName === name);
const set = (e, wins, losses) => { for (const s of e.stats) s.value = s.name === "wins" ? wins : s.name === "losses" ? losses : 0; };
const game = (note, winner, loser) => ({
  date: "2027-02-14T23:30Z", season: { year: 2026, type: 3, slug: "post-season" }, status: { type: { completed: true } },
  competitions: [{ notes: [{ headline: note }], competitors: [{ winner: true, team: winner }, { winner: false, team: loser }] }],
});

export const STAGES = {
  /** The Bills win the Super Bowl. */
  billsTitle: {
    now: new Date("2027-02-20T17:00:00Z"),
    stage: (url, d) => (/nfl\/scoreboard/.test(url) ? { events: [game("Super Bowl LXI", { id: "2", displayName: "Buffalo Bills" }, { id: "9", displayName: "Green Bay Packers" })] } : d),
  },
  /** Baseball's first day, when only two clubs have played. */
  openingDay: {
    now: new Date("2027-03-26T17:00:00Z"),
    stage: (url, d, feeds) => {
      if (!/mlb\/standings\?season=2027/.test(url)) return d;
      const next = feeds(url.replace("2027", "2026"));
      next.standings.season = 2027;
      next.seasons = [{ year: 2027, endDate: "2027-11-12T07:59Z", types: [{ id: "2", name: "Regular Season", endDate: "2027-09-29T06:59Z" }] }];
      for (const e of next.standings.entries) set(e, 0, 0);
      set(row(next, "New York Yankees"), 1, 0);
      set(row(next, "San Francisco Giants"), 0, 1);
      return next;
    },
  },
  /** The NHL refuses every request, as it did from 17 December 2026. */
  deadNhl: {
    stage: (url, d) => {
      if (/nhle\.com/.test(url)) throw new Error("the feed at api-web.nhle.com answers HTTP 400");
      return d;
    },
  },
  /** The NFL's list of clubs comes back one short. */
  nfl31: {
    stage: (url, d) => {
      if (/nfl\/teams/.test(url)) d.sports[0].leagues[0].teams.pop();
      return d;
    },
  },
  /** Two NBA clubs lose a game they had already played. */
  fewerGames: {
    stage: (url, d) => {
      if (/nba\/standings\?season=2027/.test(url)) {
        const down = (name, stat) => { row(d, name).stats.find((s) => s.name === stat).value -= 1; };
        down("New York Knicks", "wins");
        down("Boston Celtics", "losses");
      }
      return d;
    },
  },
};
