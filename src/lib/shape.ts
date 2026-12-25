/**
 * What the path of a shared result looks like, as a regular expression: "1990/nfl-nyj.nba-ny",
 * "all/nfl-nyj" or "1980-1999/nfl-nyj". Changes made in Scoring follow the years, always in this
 * order: "1990-w40.20.40-r6-live-xmlb.cfl-current/nfl-nyj". Kept free of imports and of capturing groups, because
 * next.config.ts uses it to turn away anything else before a page or a picture is made.
 */
export const YEARS = "(?:all|[12]\\d{3}(?:-[12]\\d{3})?)";
const LEAGUE = "(?:nfl|nba|mlb|nhl|mls|wnba|nwsl|pwhl|cfl)";
const TEAM = `${LEAGUE}-[a-z0-9]{1,6}`;
export const SCORING = `(?:-w\\d{1,3}\\.\\d{1,3}\\.\\d{1,3})?(?:-r(?:6|15))?(?:-live)?(?:-x${LEAGUE}(?:\\.${LEAGUE}){0,8})?(?:-current)?`;
export const FAN = `${YEARS}${SCORING}/${TEAM}(?:\\.${TEAM}){0,8}`;
