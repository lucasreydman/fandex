import { describe, expect, it } from "vitest";
import { freshness } from "./fresh";
import type { Dataset } from "./types";

const data = (leagues: Record<string, { asOf?: string; live?: boolean }>) =>
  ({ generatedAt: "2026-12-24T17:14:43.452Z", leagues: Object.fromEntries(Object.entries(leagues).map(([l, s]) => [l, { seasons: [{ y: 2026, ...s }] }])) }) as unknown as Dataset;

describe("freshness", () => {
  it("names the last day the results cover", () => {
    expect(freshness(data({ NFL: { live: true, asOf: "2026-12-21" }, NBA: { live: true, asOf: "2026-12-23" } }))).toBe("Results through 23 December");
  });
  it("names a league only when it is behind", () => {
    const d = data({ NHL: { live: true, asOf: "2026-12-15" }, NBA: { live: true, asOf: "2026-12-23" }, MLB: { asOf: "2026-10-28" } });
    expect(freshness(d)).toBe("Results through 23 December, the NHL through 15 December");
  });
  it("falls back to the day the file was built", () => {
    expect(freshness(data({ NFL: { live: true } }))).toBe("Results through 23 December");
  });
});
