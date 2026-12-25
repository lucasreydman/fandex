/**
 * What the path of a shared result looks like, as a regular expression: "1990/nfl-nyj.nba-ny",
 * "all/nfl-nyj" or "1980-1999/nfl-nyj". Kept free of imports and of capturing groups, because
 * next.config.ts uses it to turn away anything else before a page or a picture is made.
 */
const YEARS = "(?:all|[12]\\d{3}(?:-[12]\\d{3})?)";
const TEAM = "(?:nfl|nba|mlb|nhl|mls|wnba|nwsl|pwhl|cfl)-[a-z0-9]{1,6}";
export const FAN = `${YEARS}/${TEAM}(?:\\.${TEAM}){0,8}`;
