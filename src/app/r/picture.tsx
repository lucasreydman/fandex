import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { teamAccent } from "@/lib/color";
import { sized } from "@/lib/logo";
import type { Side, SideTeam } from "@/lib/side";
import { gap } from "@/lib/versus";

/**
 * One drawing in three cuts: the wide preview a chat shows for a link, the tall picture to save,
 * and the wide one with two fans on it. Colours are the site's dark theme.
 */

const font = (name: string) => readFile(join(process.cwd(), "src/app/r/fonts", `${name}.ttf`));
const [regular, medium, condensed] = await Promise.all([font("Archivo-Regular"), font("Archivo-Medium"), font("Archivo-Condensed-SemiBold")]);
const FONTS = [
  { name: "Archivo", data: regular, weight: 400 as const, style: "normal" as const },
  { name: "Archivo", data: medium, weight: 500 as const, style: "normal" as const },
  { name: "Condensed", data: condensed, weight: 600 as const, style: "normal" as const },
];

export const WIDE = { width: 1200, height: 630 };
const TALL = { width: 1080, height: 1920 };
export const INK2 = "#aaa69d";
const INK = "#eeece6", INK3 = "#928e85", BG = "#131312";

const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
/** Red to green for a season, as heat() in lib/color does it on the page. */
const fill = (z: number) => mix([44, 44, 41], z >= 0 ? [55, 168, 107] : [229, 89, 60], Math.min(1, Math.abs(z) / 2.2) ** 0.8);

const display: CSSProperties = { fontFamily: "Condensed", fontWeight: 600, lineHeight: 1 };
const col: CSSProperties = { display: "flex", flexDirection: "column" };
const row: CSSProperties = { display: "flex", alignItems: "center" };

export function Name({ size }: { size: number }) {
  return (
    <div style={{ ...row, ...display, gap: size * 0.4, fontSize: size }}>
      <svg width={size * 0.85} height={size * 0.85} viewBox="0 0 10 10">
        <path d="M1 0.5v9" stroke={INK} strokeWidth="1.2" strokeLinecap="round" fill="none" />
        <path d="M1.6 1.2 9.4 3.6 1.6 6z" fill="#ee6a4d" />
      </svg>
      Fandex
    </div>
  );
}

/** A team's seasons, with a pennant over every title. Teams that share first and last line up. */
export function Strip({ series, first, last, width, height }: { series: Pick<SideTeam["series"][number], "y" | "z" | "champ">[]; first: number; last: number; width: number; height: number }) {
  const n = last - first + 1;
  const space = n > 60 ? 1 : n > 30 ? 2 : 4;
  const cell = (width - space * (n - 1)) / n;
  // Tall enough that a pennant over a thin strip is still a pennant.
  const top = Math.max(12, Math.round(height * 0.42));
  return (
    <svg width={width} height={height + top} viewBox={`0 0 ${width} ${height + top}`}>
      {series.map((p) => {
        const x = (p.y - first) * (cell + space);
        const h = top * 0.8, left = Math.max(0, Math.min(width - h * 0.9, x + cell / 2 - h * 0.4));
        return [
          <rect key={p.y} x={x} y={top} width={cell} height={height} rx={Math.min(3, cell / 4)} fill={fill(p.z)} />,
          p.champ && <path key={`t${p.y}`} transform={`translate(${left} 0) scale(${h / 10})`} d="M0.4 0h1.2v2.1L9.4 4.4 1.6 6.8V10H0.4z" fill={INK} />,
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
    const url = team.logoDark ?? team.logo;
    if (!url) return [team.key, null] as const;
    if (!kept.has(url)) kept.set(url, logo(url));
    const found = await kept.get(url)!;
    // Ask again next time.
    if (!found) kept.delete(url);
    return [team.key, found] as const;
  })));
}

function Teams({ side, art, width, size, strip, space }: { side: Side; art: Art; width: number; size: number; strip: number; space: number }) {
  return (
    <div style={{ ...col, width, gap: space }}>
      {side.teams.map(({ team, titles, series }) => (
        <div key={team.key} style={{ ...col }}>
          <div style={{ ...row, justifyContent: "space-between", fontSize: size, lineHeight: 1.2, fontWeight: 500 }}>
            <div style={{ ...row, gap: size * 0.45 }}>
              {art.get(team.key)
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={art.get(team.key)!} alt="" width={size * 1.15} height={size * 1.15} style={{ objectFit: "contain" }} />
                : <div style={{ width: size * 0.28, height: size * 0.8, borderRadius: 3, background: teamAccent(team.color, team.alt, true)?.accent ?? INK2 }} />}
              {team.name}
            </div>
            <div style={{ fontSize: size * 0.8, fontWeight: 400, color: titles ? INK : INK3 }}>{titles === 1 ? "1 title" : titles ? `${titles} titles` : "No titles"}</div>
          </div>
          <Strip series={series} first={side.first} last={side.last} width={width} height={strip} />
        </div>
      ))}
    </div>
  );
}

/** "Luckier than 82% of fans", in the words and the shape of the card. */
function Luck({ n, size, text }: { n: number; size: number; text: number }) {
  return (
    <div style={col}>
      <div style={{ fontSize: text }}>Luckier than</div>
      <div style={{ ...display, display: "flex", alignItems: "flex-end", fontSize: size, lineHeight: 0.86, letterSpacing: size * 0.012, marginTop: text * 0.5 }}>
        {n}
        <div style={{ fontSize: size * 0.4, color: INK3, marginLeft: size * 0.02, marginBottom: size * 0.03 }}>%</div>
      </div>
      <div style={{ fontSize: text, marginTop: text * 0.1 }}>of fans</div>
    </div>
  );
}

export function Sheet({ padding, children }: { padding: number; children: ReactNode }) {
  return <div style={{ ...col, width: "100%", height: "100%", justifyContent: "space-between", background: BG, color: INK, padding, fontFamily: "Archivo" }}>{children}</div>;
}

/** Type and strips shrink together so that nine teams fit as whole as one. */
function WideCard({ side, art }: { side: Side; art: Art }) {
  const k = side.teams.length;
  const size = k <= 4 ? 34 : k <= 6 ? 28 : 24;
  const strip = k <= 2 ? 64 : k <= 4 ? 44 : k <= 6 ? 26 : 9;
  return (
    <Sheet padding={52}>
      <div style={{ ...row, justifyContent: "space-between" }}>
        <Name size={36} />
      </div>
      <div style={{ ...row, justifyContent: "space-between", flex: 1 }}>
        <div style={{ ...col, width: 440 }}>
          <div style={{ fontSize: 32, color: INK2, marginBottom: 24 }}>{side.who}</div>
          <Luck n={side.n} size={230} text={38} />
          <div style={{ fontSize: 40, fontWeight: 500, marginTop: 22 }}>{side.title}</div>
          {side.custom && <div style={{ fontSize: 26, color: INK2, marginTop: 4 }}>With their own scoring</div>}
        </div>
        <Teams side={side} art={art} width={600} size={size} strip={strip} space={k <= 4 ? 16 : k <= 6 ? 10 : 7} />
      </div>
    </Sheet>
  );
}

function TallCard({ side, art }: { side: Side; art: Art }) {
  const k = side.teams.length;
  const size = k <= 4 ? 50 : k <= 6 ? 44 : 40;
  const strip = k <= 2 ? 120 : k <= 4 ? 76 : k <= 6 ? 50 : 28;
  return (
    <Sheet padding={72}>
      <div style={{ ...row, justifyContent: "space-between" }}>
        <Name size={56} />
        <div style={{ fontSize: 32, color: INK2 }}>thefandex.vercel.app</div>
      </div>
      <div style={col}>
        <div style={{ fontSize: 48, color: INK2, marginBottom: 32 }}>{side.who}</div>
        <Luck n={side.n} size={k > 6 ? 330 : 420} text={60} />
        <div style={{ fontSize: 68, fontWeight: 500, marginTop: 28 }}>{side.title}</div>
        {side.custom && <div style={{ fontSize: 34, color: INK2, marginTop: 8 }}>With their own scoring</div>}
      </div>
      <div style={col}>
        <Teams side={side} art={art} width={936} size={size} strip={strip} space={k <= 4 ? 30 : k <= 6 ? 20 : 17} />
        <div style={{ fontSize: 30, color: INK3, marginTop: 32 }}>One block a season. Green is good, red is bad, a flag is a title</div>
      </div>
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
      <div style={{ fontSize: 40, fontWeight: 500 }}>{gap(sides, null)}</div>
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
