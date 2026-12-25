import type { Side } from "./side";

/** Which of two fans is the visitor: 0, 1 or neither. */
export type Mine = 0 | 1 | null;

/** What to call a fan beside another one. */
export function label(i: 0 | 1, mine: Mine): string {
  return mine === i ? "You" : mine === null ? "A fan" : "Them";
}

/** Who had it better and by how much, in one sentence. */
export function gap(sides: [Side, Side], mine: Mine): string {
  const by = sides[0].n - sides[1].n;
  if (!by) return mine === null ? "Both have had exactly the same luck" : "You’ve both had exactly the same luck";
  const i = by > 0 ? 0 : 1;
  const born = sides.every((s) => s.years.startsWith("born")) && sides[0].years !== sides[1].years;
  const who = mine === i ? "You" : mine !== null ? "They" : born ? `The fan ${sides[i].years}` : `The fan on the ${i ? "right" : "left"}`;
  return `${who} had it better, by ${Math.abs(by)} ${Math.abs(by) === 1 ? "point" : "points"}`;
}

/** The figures that are compared, with the better side of each: 0, 1 or neither. */
export function rows([a, b]: [Side, Side]): { name: string; values: [number, number]; better: Mine }[] {
  const row = (name: string, x: number, y: number, more: boolean) => ({ name, values: [x, y] as [number, number], better: (x === y ? null : x > y === more ? 0 : 1) as Mine });
  return [
    row("Titles", a.titles, b.titles, true),
    row("Finals lost", a.finalsLost, b.finalsLost, false),
    row("Awful seasons", a.dud, b.dud, false),
  ];
}
