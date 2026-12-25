# Fandex

Every NFL, NBA, MLB and NHL season since 1903 on one scale, and how your own teams have done since the year you were born. Pick a birth year (or all time, or any span of years) and one team per league; the site scores every NFL, NBA, MLB and NHL season since on one scale, ranks all 124 franchises and 49 cities, and tells you how lucky a fan you have been.

It started as a spreadsheet (`big4_win_pct_since_2005.xlsx`). The engine reproduces that sheet's numbers and a test keeps it that way.

## Run it

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # engine against the original spreadsheet
pnpm lint && pnpm typecheck
```

## How the score works

Each team gets a **team score**, on a line from the worst franchise in the span (0) to the best (100):

- **Record** (50%): win rate, measured from .500 in units of how spread out the league is, so baseball's tight records and football's wide ones compare. Regular season only; ties are left out and NHL overtime losses are losses.
- **Typical season** (30%): the average season's standing against that year's league.
- **Championships** (20%): titles above what an average club would have won, 1 in n each year.
- Short histories are pulled toward average. The shares can be changed in the Scoring panel.

A fan gets a different number: **the share of fans who had it worse**. "Luckier than 82% of fans" compares your teams' scores, added up, with every way to follow one current team in each of the same leagues over the same years. It is counted exactly, not sampled: ties are half, and it shows 1 to 99. An average fan lands near 50 whatever the years and leagues, and the verdicts are fixed shares of fans, with the middle fifth average. The birth-year chart, the "without the Jets" line and the city marks on the card all use this number and carry a % sign. Team and city scores never do, so the card gives each team's place in its league instead ("14th best of 32"). With one league each mark on the card is a team instead of a city. With no title the top verdicts become "Good team, no ring".

All of it lives in `src/lib/engine.ts`. The sentences on the card (who carried you, the last title, the year that stood out, titles you were due) are written in `src/lib/story.ts`. The rows for a season under way, with what a title would do to the fan's number, come from `src/lib/season.ts`. Which teams are out of the playoff race is the league's own word, kept from the standings feeds.

## Data

`src/data/data.json` holds every season: MLB from 1903, NHL from 1917, NFL from 1922, NBA from 1946.

- NFL, NBA and MLB standings come from ESPN's public standings feed; NHL from the league's own standings (ESPN's hockey history has seasons with playoff games mixed in).
- Champions and losing finalists are in `scripts/source/champions.json`, compiled from Wikipedia. Seasons newer than that file are read off the postseason scoreboard automatically (`scripts/finals.mjs`).
- A few old NFL seasons are missing clubs in the feed; `scripts/source/patches.json` fills them.
- `scripts/source/patches.json` holds reference standings for the older NFL and NBA seasons, compiled from Wikipedia. ESPN's history silently omits clubs (most Baltimore Colts seasons, several Bengals seasons, the 1974 Steelers) and has a few wrong records, so where the reference covers a season it is the record and the feed is only compared against it.

## More leagues

MLS (1996), the WNBA (1997), NWSL (2013), the PWHL (2023-24) and the CFL (1958) sit alongside the big four. Each has a reference file in `scripts/source/leagues/` holding its teams, standings, champions and franchise lineage, compiled from Wikipedia; `scripts/extra-leagues.mjs` turns those into seasons. A live feed (ESPN for MLS, WNBA and NWSL; the league's own feed for the PWHL) only adds seasons newer than the reference file. A season counts as in progress until the feed shows a completed final, which also names the champion and the runner-up, so none of these need a hand edit. The CFL has no public feed: add its season and Grey Cup to `CFL.json` each November. A new club in a feed joins by itself once it has played, if its city matches a known one (`aliases` in `scripts/source/metros.json` holds other spellings, such as Vegas); otherwise the season ships without it and the run says so.

- In soccer a draw counts as half a win.
- Each league is scored against its own spread, so the nine share one scale.
- Any league can be switched off in the Scoring panel.
- Four folded clubs keep their history as inactive franchises, the ones likely to still have fans: the NHL's Coyotes, who stopped playing in 2024, and the three that won a title, the Houston Comets, Sacramento Monarchs and FC Kansas City. They can be picked and ranked, and their cities are credited. A switch in the rankings and in the Scoring panel leaves them out.
- Other folded clubs are not tracked individually: anything from before about 1960, the NHL's Seals/Barons, the CFL's American teams of 1993 to 1995, the Tampa Bay Mutiny, Miami Fusion and Chivas USA, the Charlotte Sting, Cleveland Rockers, Miami Sol and first Portland Fire, and the Boston Breakers. Their seasons still count toward the size and spread of the league they played in, so everyone else's numbers are unchanged.
- ESPN carries no CFL or PWHL league artwork and no CFL club logos, so those come from TheSportsDB.

## Franchise history

Lineage follows each league's official record, and `src/lib/history.test.ts` pins it down for all teams: first season, every season since, and the known gaps.

- A club keeps the id it was first published under, because saved picks and shared links hold it. A new abbreviation in a feed only changes the label.
- A relocated or renamed franchise keeps its seasons. `scripts/source/eras.json` records what it was called and where it played each year, so the Thunder's 1979 title shows as the Seattle SuperSonics and the Dodgers' 1955 as Brooklyn.
- Cities are scored on the seasons actually played there. Seattle keeps the Sonics' years, Montreal the Expos', and former homes such as Hartford and Quebec City appear on the map when the span reaches back to them.
- The 1988 to 2002 Charlotte Hornets belong to today's Hornets (the NBA reassigned them); the Pelicans begin in 2002.
- The Browns keep their pre-1996 history and sit out 1996 to 1998; the Ravens begin in 1996.
- The Arizona Coyotes are kept as an inactive franchise ending in 2024, and Utah starts as a new club that year, as the NHL has it. The first Winnipeg Jets (1979 to 1996) are part of the Coyotes' history, and today's Jets begin as the 1999 Atlanta Thrashers; the city of Winnipeg is still credited with both.
- The wartime merged teams (Phil-Pitt 1943, Card-Pitt 1944) count for both clubs.
- The AFL's 1960 to 1969 seasons count for its clubs, and the AFL title games of 1960 to 1965 count as championships. From 1966 the Super Bowl is the title.
- Not counted: the ABA, WHA and AAFC, the Federal League of 1914 to 1915, and anything before each league's first season in the data.

### How it stays right

`pnpm data` refreshes it. Finished seasons are kept as they are and only the recent ones are refetched; every request retries; and the file is only rewritten when something actually changed. `pnpm data:full` refetches everything.

Each league is built and judged alone. `scripts/rules.mjs` refuses one whose wins and losses do not match, that has fewer games than the last copy, or that loses a season, a club or a title. A refused league keeps its last good copy and the others go out as usual. When you have looked and the numbers are right, `node scripts/build-data.mjs --accept NHL` takes that league anyway, unless a record cannot be read or a club is listed twice; `--out <file>` writes somewhere else and leaves `data.json` alone.

A season that is over and has its champion keeps its records. If a feed changes one later, the site keeps its own, the rest of the league still updates, and an issue says which clubs differ. `--accept` takes the change here too. NFL, NBA and MLB seasons from 2005 are also checked against the original spreadsheet, so correct `src/lib/__fixtures__/sheet-2005.json` in the same commit. Changes to our own reference files need no `--accept`.

A GitHub Action (`.github/workflows/refresh-data.yml`) runs this every morning, runs the tests and the production build, and commits the file, which redeploys the site. If a league was held back the run then ends red, after the others are published.

After each run `scripts/check-fresh.mjs` looks for leagues that have gone quiet: results that have stood still for four days while the scoreboard shows games, a season under way that the site does not have, a finished season with no champion ten days after its final, a club nobody knows, a club without a logo, and each December the CFL season to add by hand. `scripts/tell-owner.mjs` keeps one GitHub issue open per league with a problem and closes it once it is gone. Run by hand it only prints what it would do.

The tests replay real feed replies saved in `scripts/__fixtures__/`, so they need no network, along with days that would once have stopped every update: a title for a club whose count was pinned, an opening day when two clubs have played, a feed that refuses, a club missing from a list, a season with fewer games than yesterday, and a finished season whose records changed.

`pnpm map` redraws the base map (`src/data/map.json`) from Natural Earth shapes.

## Stack

Next.js (App Router), Tailwind CSS, Motion for layout animation, NumberFlow for figures. No database and no API keys: the page is static and its scoring runs in the browser, so every control responds instantly.

A shared result has its own page and preview picture, `/r/1990/nfl-nyj.nba-ny` (or `/r/all/...`, `/r/1980-1999/...`), made on the server by the same engine the first time it is opened and kept until the next deploy. Changes made in Scoring travel in the path too, `/r/1990-w40.20.40-xmlb/...`, and a comparison scores both fans that way. Links from before, `/?y=...&t=...`, lead to the same pages.

Not affiliated with any league or team. Logos are loaded from ESPN and belong to their owners.
