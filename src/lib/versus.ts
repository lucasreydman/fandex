import type { Side } from "./side";

/** Which of two fans is the visitor: 0, 1 or neither. */
export type Mine = 0 | 1 | null;

/** What to call a fan beside another one. */
export function label(i: 0 | 1, mine: Mine): string {
  return mine === i ? "You" : mine === null ? "A fan" : "Them";
}

/** "The fan born in 1985", or which side they are on when their years do not tell them apart. */
export function theFan(sides: [Side, Side], i: 0 | 1): string {
  const born = sides.every((s) => s.years.startsWith("born")) && sides[0].years !== sides[1].years;
  return born ? `The fan ${sides[i].years}` : `The fan on the ${i ? "right" : "left"}`;
}

/** Who had it better and by how much, in one sentence. */
export function gap(sides: [Side, Side], mine: Mine): string {
  const by = sides[0].n - sides[1].n;
  // Level on the rounded number, which is not to say that their lives were the same.
  if (!by) return `${mine === null ? "Two fans" : "You’re"} level at ${sides[0].n}%`;
  const i = by > 0 ? 0 : 1;
  const who = mine === i ? "You" : mine !== null ? "They" : theFan(sides, i);
  return `${who} had it better, by ${Math.abs(by)} ${Math.abs(by) === 1 ? "point" : "points"}`;
}

/**
 * The figures that are compared, with the better side of each: 0, 1 or neither. A lost final is
 * neither good nor bad. Awful seasons are a share, or the fan with more teams would always have more.
 */
export function rows([a, b]: [Side, Side]): { name: string; values: [string, string]; better: Mine }[] {
  const awful = [a, b].map((s) => Math.round((s.dud / s.seasons) * 100));
  return [
    { name: "Titles", values: [`${a.titles}`, `${b.titles}`], better: a.titles === b.titles ? null : a.titles > b.titles ? 0 : 1 },
    { name: "Finals lost", values: [`${a.finalsLost}`, `${b.finalsLost}`], better: null },
    { name: "Share of seasons that were awful", values: [`${awful[0]}%`, `${awful[1]}%`], better: awful[0] === awful[1] ? null : awful[0] < awful[1] ? 0 : 1 },
  ];
}
