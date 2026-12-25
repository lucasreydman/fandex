import { describe, expect, it } from "vitest";
import { BOOT_SCRIPT } from "./boot";

/** Runs the inline script the way a page would and says what it marked. */
function boot(search: string, stored: string | null | Error): string | undefined {
  const dataset: { boot?: string } = {};
  const storage = { getItem: () => { if (stored instanceof Error) throw stored; return stored; } };
  new Function("location", "localStorage", "document", "addEventListener", BOOT_SCRIPT)({ search }, storage, { documentElement: { dataset } }, () => {});
  return dataset.boot;
}
const saved = (q: string) => JSON.stringify({ q, teamColors: true });

describe("the first paint", () => {
  it("asks someone new the first question at once, with or without a tracker in the address", () => {
    expect(boot("", null)).toBe("setup");
    expect(boot("?fbclid=1", null)).toBe("setup");
    expect(boot("?vs=1990/nfl-nyj", null)).toBe("friend");
    expect(boot("?vs=1990/nfl-nyj", new Error("blocked"))).toBe("friend");
    expect(boot("?vs=1990/nfl-nyj", saved("?y=1985"))).toBe("friend");
    expect(boot("?vs=1990/nfl-nyj", saved("?y=1985&t=nfl-chi"))).toBe("card");
  });

  it("shows the page as sent when there is no setup and nothing saved", () => {
    expect(boot("", new Error("blocked"))).toBeUndefined();
    expect(boot("?tab=cities", null)).toBe("years");
    expect(boot("", "{}")).toBeUndefined();
    expect(boot("", "not json")).toBeUndefined();
  });

  it("waits for a result when there are teams, from the link or saved", () => {
    expect(boot("?y=1990&t=nfl-nyj", null)).toBe("card");
    expect(boot("?y=1990&t=nfl-nyj", new Error("blocked"))).toBe("card");
    expect(boot("", saved("?y=1985&t=nfl-chi"))).toBe("card");
    expect(boot("?utm_source=x", saved("?y=1985&t=nfl-chi"))).toBe("card");
    expect(boot("?tab=cities", saved("?y=1985&t=nfl-chi"))).toBe("card");
  });

  it("hides only the years when there are no teams", () => {
    expect(boot("?y=1990", saved("?y=1985&t=nfl-chi"))).toBe("years");
    expect(boot("", saved("?era=all"))).toBe("years");
  });
});
