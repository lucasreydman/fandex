import type { NextConfig } from "next";
import { FAN } from "./src/lib/shape";

/** What fetches a link to draw its preview in a chat or a feed. An iPhone names the first and Twitterbot. */
const PREVIEWERS = ".*(?:facebookexternalhit|Facebot|Twitterbot|WhatsApp|Slackbot|Discordbot|TelegramBot|LinkedInBot|SkypeUriPreview|redditbot|Bluesky|Mastodon).*";
const TEAMS = { type: "query" as const, key: "t", value: "(?<teams>[a-z0-9.-]+)" };
const YEAR = { type: "query" as const, key: "y", value: "(?<from>\\d{4})" };
const no = (...keys: string[]) => keys.map((key) => ({ type: "query" as const, key }));

/**
 * Links from before results had pages, "/?y=1990&t=nfl-nyj". People are taken to the page by the app, which
 * knows whether the teams are their own. A previewer runs no scripts, so it is given the page here.
 */
const oldLinks = [
  { years: ":from", has: [YEAR, TEAMS], missing: no("to", "era") },
  { years: ":from-:until", has: [YEAR, { type: "query" as const, key: "to", value: "(?<until>\\d{4})" }, TEAMS], missing: no("era") },
  { years: "all", has: [{ type: "query" as const, key: "era", value: "all" }, TEAMS], missing: [] },
].map(({ years, has, missing }) => ({
  source: "/",
  has: [{ type: "header" as const, key: "user-agent", value: PREVIEWERS }, ...has],
  missing: [...missing, ...no("w", "r", "x", "live", "inactive")],
  destination: `/r/${years}/:teams`,
}));

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The full stop or bracket after a link in a sentence often gets taken along with it.
  redirects: async () => [{ source: `/r/:path(${FAN}(?:/${FAN})?):end([.,;:!?\\)]+)`, destination: "/r/:path", permanent: false }],
  // A shared link that is not even the shape of one gets a ready-made 404, before any work is done for it.
  rewrites: async () => ({
    beforeFiles: [...oldLinks, { source: `/r/:bad((?!${FAN}(?:/${FAN})?(?:/preview\\.png|/card\\.png)?$).*)`, destination: "/nobody" }],
    afterFiles: [],
    fallback: [],
  }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
