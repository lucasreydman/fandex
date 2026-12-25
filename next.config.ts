import type { NextConfig } from "next";
import { FAN } from "./src/lib/shape";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // A shared link that is not even the shape of one gets a ready-made 404, before any work is done for it.
  rewrites: async () => ({
    beforeFiles: [{ source: `/r/:bad((?!${FAN}(?:/${FAN})?(?:/preview\\.png|/card\\.png)?$).*)`, destination: "/nobody" }],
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
