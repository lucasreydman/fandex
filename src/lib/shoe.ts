/**
 * The horseshoe that is also a stadium seen from above: one tier per team, the first one outermost,
 * and one seat per season, from the left gate round to the right one. The page, the link preview and
 * the saved picture all draw from the numbers here.
 */

/** Half of the sweep, in degrees from the bottom. The rest is the opening at the top. */
const SWEEP = 147;
export const BOX = { w: 360, h: 396 };
const CX = 180, CY = 194, RX = 178, RY = 200;
/** Where the number sits. */
export const MIDDLE = { x: CX, y: CY };
/** From one tier to the next, by how many there are: few teams get deep seats, nine still leave room for the number. */
const PITCH = [48, 38, 30, 24.5, 21, 18, 15.6, 13.7, 12.2];

export interface Shoe {
  tiers: number;
  /** Seats in a tier. */
  seats: number;
  pitch: number;
  /** Depth of one seat, without the aisle behind it. */
  depth: number;
  /** Half the width left inside the innermost tier. */
  inner: number;
}

export function shoe(tiers: number, seats: number): Shoe {
  const pitch = PITCH[Math.min(tiers, PITCH.length) - 1];
  const depth = pitch - (tiers > 6 ? 1.4 : 2.2);
  return { tiers, seats, pitch, depth, inner: RX - pitch * (tiers - 1) - depth };
}

const f = (n: number) => n.toFixed(1);
const at = (rx: number, ry: number, deg: number): [number, number] => {
  const q = (deg * Math.PI) / 180;
  return [CX + Math.sin(q) * rx, CY + Math.cos(q) * ry];
};
const step = (s: Shoe) => (2 * SWEEP) / s.seats;

/** The outline of one seat. Long seats, in a short history, follow the curve. */
export function seat(s: Shoe, tier: number, i: number): string {
  const st = step(s), aisle = Math.min(0.9, st * 0.15);
  const from = -SWEEP + i * st + aisle / 2, to = from + st - aisle;
  const out = tier * s.pitch, n = Math.max(1, Math.ceil(st / 5));
  const edge = (d: number) => Array.from({ length: n + 1 }, (_, k) => at(RX - d, RY - d, from + ((to - from) * k) / n));
  return `M${[...edge(out), ...edge(out + s.depth).reverse()].map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}Z`;
}

/** The middle of a seat, where a title leaves its nail hole. */
export function middle(s: Shoe, tier: number, i: number): { x: string; y: string } {
  const d = tier * s.pitch + s.depth / 2;
  const [x, y] = at(RX - d, RY - d, -SWEEP + (i + 0.5) * step(s));
  return { x: f(x), y: f(y) };
}

/** A nail hole's radius: as big as the seat allows, and never too small to see. */
export function hole(s: Shoe): number {
  const width = ((step(s) * Math.PI) / 180) * (RX - (s.tiers * s.pitch) / 2);
  return +Math.max(2.1, Math.min(6, s.depth * 0.27, width * 0.36)).toFixed(1);
}

/** The tier and seat at a point of the drawing, or null in the middle, in the opening and outside. `reach` is how far off still counts. */
export function locate(s: Shoe, x: number, y: number, reach: number): { tier: number; i: number } | null {
  let tier = 0, near = Infinity, deg = 0;
  for (let t = 0; t < s.tiers; t++) {
    const d = t * s.pitch + s.depth / 2, rx = RX - d, ry = RY - d;
    const u = (x - CX) / rx, v = (y - CY) / ry;
    const off = Math.abs(Math.hypot(u, v) - 1) * ((rx + ry) / 2);
    if (off < near) { near = off; tier = t; deg = (Math.atan2(u, v) * 180) / Math.PI; }
  }
  if (near > s.pitch / 2 + reach) return null;
  // The same slack past either gate, as an angle.
  const slack = (reach / RX) * (180 / Math.PI);
  if (Math.abs(deg) > SWEEP + slack) return null;
  return { tier, i: Math.max(0, Math.min(s.seats - 1, Math.floor((deg + SWEEP) / step(s)))) };
}

/** How big the number can be, in the units of the drawing. */
export function figure(s: Shoe, n: number): number {
  return Math.round(Math.min(144, s.inner * 1.1) * (n > 99 ? 0.76 : 1));
}

/** The logo's shoe: seven blocks with a nail hole each, in a box of 200. Fill it with the even-odd rule and the holes are holes. */
export const BLOCKS = Array.from({ length: 7 }, (_, i) => {
  const st = 292 / 7, a = -146 + i * st + 1.8, b = a + st - 3.6;
  const p = (rx: number, ry: number, d: number) => `${f(100 + Math.sin((d * Math.PI) / 180) * rx)} ${f(100 + Math.cos((d * Math.PI) / 180) * ry)}`;
  const m = (a + b) / 2, x = 100 + Math.sin((m * Math.PI) / 180) * 65, y = 100 + Math.cos((m * Math.PI) / 180) * 73;
  return `M${p(84, 92, a)}A84 92 0 0 0 ${p(84, 92, b)}L${p(46, 54, b)}A46 54 0 0 1 ${p(46, 54, a)}ZM${f(x - 7)} ${f(y)}a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z`;
}).join("");
/** The pitch inside it, and its lines. */
export const PITCH_BOX = { x: 74, y: 62, width: 52, height: 72, rx: 4 };
export const PITCH_LINES = "M74 98H90M110 98H126M88 62V73H112V62M88 134V123H112V134";
