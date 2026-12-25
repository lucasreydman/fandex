import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { teamAccent } from "@/lib/color";
import { sized } from "@/lib/logo";
import { BLOCKS, BOX, figure, hole, middle, MIDDLE, PITCH_BOX, PITCH_LINES, seat, shoe } from "@/lib/shoe";
import type { Side, SideTeam } from "@/lib/side";
import { gap } from "@/lib/versus";

/**
 * One drawing in three cuts: the wide preview a chat shows for a link, the tall picture to save,
 * and the wide one with two fans on it. Colours are the site's light theme.
 */

const font = (name: string) => readFile(join(process.cwd(), "src/app/r/fonts", `${name}.ttf`));
const FONTS = await Promise.all(([400, 600, 900] as const).map(async (weight) => ({ name: "Gabarito", data: await font(`Gabarito-${weight}`), weight, style: "normal" as const })));

export const WIDE = { width: 1200, height: 630 };
const TALL = { width: 1080, height: 1920 };
export const INK2 = "#3f505b";
const INK = "#12222d", BG = "#dfe6ea", GOOD = "#12824a";

const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
/** Red to green for a season, as heat() in lib/color does it on the page. */
const fill = (z: number) => mix([255, 255, 255], z >= 0 ? [18, 130, 74] : [207, 61, 42], Math.min(1, Math.abs(z) / 2.2) ** 0.8);

const display: CSSProperties = { fontWeight: 900, lineHeight: 1, letterSpacing: "-0.02em" };
const col: CSSProperties = { display: "flex", flexDirection: "column" };
const row: CSSProperties = { display: "flex", alignItems: "center" };

export function Logo({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="4 4 192 192">
      <path d={BLOCKS} fill={INK} fillRule="evenodd" />
      <rect {...PITCH_BOX} fill={GOOD} />
      <path d={PITCH_LINES} fill="none" stroke={BG} strokeWidth="4" />
      <circle cx="100" cy="98" r="10" fill="none" stroke={BG} strokeWidth="4" />
    </svg>
  );
}

export function Name({ size }: { size: number }) {
  return (
    <div style={{ ...row, ...display, gap: size * 0.25, fontSize: size }}>
      <Logo size={size * 1.4} />
      Fandex
    </div>
  );
}

/** The fan's horseshoe with something in the middle of it, as on the page. */
export function Shoe({ side, width, children }: { side: Pick<Side, "teams" | "first" | "last">; width: number; children: ReactNode }) {
  const s = shoe(side.teams.length, side.last - side.first + 1);
  const k = width / BOX.w, r = hole(s);
  const year = { position: "absolute" as const, top: 0, fontSize: 15 * k, lineHeight: 1.2, fontWeight: 600 };
  return (
    <div style={{ display: "flex", position: "relative", width, height: BOX.h * k }}>
      <svg width={width} height={BOX.h * k} viewBox={`0 0 ${BOX.w} ${BOX.h}`}>
        {side.teams.flatMap(({ series }, t) => {
          const byYear = new Map(series.map((p) => [p.y, p]));
          return Array.from({ length: s.seats }, (_, i) => {
            const p = byYear.get(side.first + i);
            return <path key={`${t}.${i}`} d={seat(s, t, i)} fill={p ? fill(p.z) : "#d2dbe0"} />;
          });
        })}
        {side.teams.flatMap(({ series }, t) => series.filter((p) => p.champ).map((p) => {
          const { x, y } = middle(s, t, p.y - side.first);
          return <circle key={`${t}.${p.y}`} cx={x} cy={y} r={r} fill={BG} stroke={INK} strokeWidth={Math.max(1.3, r * 0.42)} />;
        }))}
      </svg>
      <div style={{ ...year, display: "flex", right: (BOX.w - 72) * k }}>{side.first}</div>
      <div style={{ ...year, display: "flex", left: 288 * k }}>{side.last > side.first ? side.last : ""}</div>
      <div style={{ ...col, position: "absolute", left: 0, top: 0, width, height: 2 * MIDDLE.y * k, alignItems: "center", justifyContent: "center" }}>{children}</div>
    </div>
  );
}

/** A result: the horseshoe with "Luckier than 82% of fans" inside, in the words and the shape of the card. */
function Result({ side, width }: { side: Side; width: number }) {
  const s = shoe(side.teams.length, 1), k = width / BOX.w;
  const size = figure(s, side.n) * k, text = Math.min(21, s.inner * 0.195) * k;
  return (
    <Shoe side={side} width={width}>
      <div style={{ fontSize: text, lineHeight: 1.2, fontWeight: 600 }}>Luckier than</div>
      <div style={{ ...display, display: "flex", alignItems: "flex-end", fontSize: size, lineHeight: 0.92, letterSpacing: "0.005em" }}>
        {side.n}
        <div style={{ fontSize: size * 0.42, marginLeft: size * 0.04, marginBottom: size * 0.07 }}>%</div>
      </div>
      <div style={{ fontSize: text, lineHeight: 1.2, fontWeight: 600, marginTop: text * 0.35 }}>of fans</div>
    </Shoe>
  );
}

/** A team's seasons, with a nail hole over every title. Teams that share first and last line up. */
function Strip({ series, first, last, width, height }: { series: Pick<SideTeam["series"][number], "y" | "z" | "champ">[]; first: number; last: number; width: number; height: number }) {
  const n = last - first + 1;
  const space = n > 60 ? 1 : n > 30 ? 2 : 4;
  const cell = (width - space * (n - 1)) / n;
  const top = 12;
  return (
    <svg width={width} height={height + top} viewBox={`0 0 ${width} ${height + top}`}>
      {series.map((p) => {
        const x = (p.y - first) * (cell + space);
        return [
          <rect key={p.y} x={x} y={top} width={cell} height={height} rx={Math.min(3, cell / 4)} fill={fill(p.z)} />,
          p.champ && <circle key={`t${p.y}`} cx={Math.max(5, Math.min(width - 5, x + cell / 2))} cy={5} r={3.4} fill="none" stroke={INK} strokeWidth={2.2} />,
        ];
      })}
    </svg>
  );
}

type Art = Map<string, string | null>;
const kept = new Map<string, Promise<string | null>>();

/** A logo as part of the picture itself, or null when it cannot be had quickly: then the team keeps its bar of colour. */
async function logo(url: string): Promise<string | null> {
  try {
    const res = await fetch(sized(url, 100), { signal: AbortSignal.timeout(2500) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpeg)/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

async function art(side: Side): Promise<Art> {
  return new Map(await Promise.all(side.teams.map(async ({ team }) => {
    const url = team.logo ?? team.logoDark;
    if (!url) return [team.key, null] as const;
    if (!kept.has(url)) kept.set(url, logo(url));
    const found = await kept.get(url)!;
    // Ask again next time.
    if (!found) kept.delete(url);
    return [team.key, found] as const;
  })));
}

/** The teams in the order of their tiers, from the outside in. */
function Teams({ side, art, size, space }: { side: Side; art: Art; size: number; space: number }) {
  return (
    <div style={{ ...col, gap: space }}>
      {side.teams.map(({ team, titles }) => (
        <div key={team.key} style={{ ...row, justifyContent: "space-between", fontSize: size, lineHeight: 1.2, fontWeight: 600 }}>
          <div style={{ ...row, gap: size * 0.45 }}>
            {art.get(team.key)
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={art.get(team.key)!} alt="" width={size * 1.15} height={size * 1.15} style={{ objectFit: "contain" }} />
              : <div style={{ width: size * 0.28, height: size * 0.8, borderRadius: 3, background: teamAccent(team.color, team.alt, false)?.accent ?? INK2 }} />}
            {team.name}
          </div>
          <div style={{ fontSize: size * 0.85, fontWeight: titles ? 600 : 400, color: titles ? INK : INK2 }}>{titles === 1 ? "1 title" : titles ? `${titles} titles` : "No titles"}</div>
        </div>
      ))}
    </div>
  );
}

/** The number on its own, where two fans share a picture. */
function Luck({ n, size, text }: { n: number; size: number; text: number }) {
  return (
    <div style={col}>
      <div style={{ fontSize: text }}>Luckier than</div>
      <div style={{ ...display, display: "flex", alignItems: "flex-end", fontSize: size, lineHeight: 0.86, letterSpacing: "0.01em", marginTop: text * 0.5 }}>
        {n}
        <div style={{ fontSize: size * 0.4, marginLeft: size * 0.02, marginBottom: size * 0.03 }}>%</div>
      </div>
      <div style={{ fontSize: text, marginTop: text * 0.1 }}>of fans</div>
    </div>
  );
}

export function Sheet({ padding, children }: { padding: number; children: ReactNode }) {
  return <div style={{ ...col, width: "100%", height: "100%", justifyContent: "space-between", background: BG, color: INK, padding, fontFamily: "Gabarito" }}>{children}</div>;
}

/** Type shrinks so that nine teams fit as whole as one. */
function WideCard({ side, art }: { side: Side; art: Art }) {
  const k = side.teams.length;
  return (
    <Sheet padding={40}>
      <div style={{ ...row, justifyContent: "space-between", flex: 1 }}>
        <Result side={side} width={496} />
        <div style={{ ...col, width: 560, height: "100%", justifyContent: "space-between" }}>
          <Name size={40} />
          <div style={col}>
            <div style={{ fontSize: 30, color: INK2 }}>{side.who}</div>
            <div style={{ ...display, fontSize: 56, lineHeight: 1.05, marginTop: 6 }}>{side.title}</div>
            {side.custom && <div style={{ fontSize: 26, color: INK2, marginTop: 6 }}>With their own scoring</div>}
          </div>
          <Teams side={side} art={art} size={k <= 4 ? 34 : k <= 6 ? 30 : 25} space={k <= 4 ? 14 : k <= 6 ? 9 : 4} />
        </div>
      </div>
    </Sheet>
  );
}

function TallCard({ side, art }: { side: Side; art: Art }) {
  const k = side.teams.length;
  return (
    <Sheet padding={72}>
      <div style={{ ...row, justifyContent: "space-between" }}>
        <Name size={60} />
        <div style={{ fontSize: 34, color: INK2 }}>thefandex.vercel.app</div>
      </div>
      <div style={{ ...col, alignItems: "center" }}>
        <Result side={side} width={k > 6 ? 810 : 936} />
        <div style={{ ...display, fontSize: 84, marginTop: 24, textAlign: "center" }}>{side.title}</div>
        <div style={{ fontSize: 44, color: INK2, marginTop: 12 }}>{side.who}</div>
        {side.custom && <div style={{ fontSize: 34, color: INK2, marginTop: 4 }}>With their own scoring</div>}
      </div>
      <Teams side={side} art={art} size={k <= 4 ? 50 : k <= 6 ? 44 : 38} space={k <= 4 ? 24 : k <= 6 ? 16 : 9} />
    </Sheet>
  );
}

function PairCard({ sides }: { sides: [Side, Side] }) {
  const most = Math.max(...sides.map((s) => s.teams.length));
  // The longest names just fit at 24. With more than six teams there is room for names or strips, not both.
  const size = 24;
  const strip = most <= 2 ? 48 : most <= 4 ? 26 : most <= 6 ? 14 : 0;
  return (
    <Sheet padding={52}>
      <Name size={36} />
      <div style={{ ...row, alignItems: "flex-start", gap: 48 }}>
        {sides.map((side, i) => (
          <div key={i} style={{ ...col, width: 524, gap: 12 }}>
            <div style={{ fontSize: 28, color: INK2 }}>{side.custom ? `${side.who}, custom scoring` : side.who}</div>
            <div style={{ ...row, alignItems: "flex-start", gap: 24 }}>
              <div style={{ ...col, width: 200 }}>
                <Luck n={side.n} size={140} text={28} />
              </div>
              <div style={{ ...col, width: 300, gap: most <= 4 ? 10 : 5 }}>
                {side.teams.map(({ team, series }) => (
                  <div key={team.key} style={{ ...col, fontSize: size, lineHeight: 1.15, whiteSpace: "nowrap" }}>
                    {team.name}
                    {strip > 0 && <Strip series={series} first={side.first} last={side.last} width={300} height={strip} />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ ...display, fontSize: 44 }}>{gap(sides, null)}</div>
    </Sheet>
  );
}

/**
 * Pictures change only with the data, which comes once a day in a new deploy with an emptied cache.
 * Addresses carry the day of the data, so a day in the browser and a week in the cache are safe.
 */
const CACHE = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800";

export function draw(drawing: ReactElement, size: { width: number; height: number } = WIDE): ImageResponse {
  return new ImageResponse(drawing, { ...size, fonts: FONTS, headers: { "Cache-Control": CACHE } });
}

export const wide = async (side: Side) => draw(<WideCard side={side} art={await art(side)} />);
export const tall = async (side: Side) => draw(<TallCard side={side} art={await art(side)} />, TALL);
export const pair = (a: Side, b: Side) => draw(<PairCard sides={[a, b]} />);
export const missing = () => new Response("No such fan", { status: 404, headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
