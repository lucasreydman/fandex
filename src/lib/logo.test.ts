import { describe, expect, it } from "vitest";
import raw from "../data/data.json";
import { sized } from "./logo";

describe("logo addresses", () => {
  it("asks ESPN for a small copy of the same picture, light or dark", () => {
    expect(sized("https://a.espncdn.com/i/teamlogos/nfl/500-dark/lv.png", 18)).toBe("https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500-dark/lv.png&w=80&h=80");
    expect(sized("https://a.espncdn.com/i/teamlogos/nfl/500/lv.png", 56)).toBe("https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500/lv.png&w=160&h=160");
  });

  it("uses the smaller copies the other hosts have, and only those", () => {
    expect(sized("https://r2.thesportsdb.com/images/media/team/badge/a.png/small", 28)).toMatch(/\/tiny$/);
    expect(sized("https://r2.thesportsdb.com/images/media/team/badge/a.png/small", 56)).toMatch(/\/small$/);
    expect(sized("https://assets.leaguestat.com/pwhl/logos/1.png", 24)).toBe("https://assets.leaguestat.com/pwhl/logos/50x50/1.png");
    expect(sized("https://assets.leaguestat.com/pwhl/logos/1.png", 36)).toBe("https://assets.leaguestat.com/pwhl/logos/1.png");
    expect(sized("https://assets.leaguestat.com/pwhl/logos/2.jpg", 24)).toBe("https://assets.leaguestat.com/pwhl/logos/2.jpg");
    expect(sized("https://example.com/a.png", 24)).toBe("https://example.com/a.png");
  });

  it("knows a host for every logo in the data", () => {
    const urls = raw.teams.flatMap((t) => [t.logo, t.logoDark]).filter((u): u is string => !!u && !u.endsWith(".jpg"));
    expect(urls.filter((u) => sized(u, 24) === u)).toEqual([]);
  });
});
