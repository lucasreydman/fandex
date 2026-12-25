"use client";

import clsx from "clsx";
import { motion } from "motion/react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import map from "@/data/map.json";
import { heatIndex } from "@/lib/color";
import { averageScore } from "@/lib/engine";
import type { MetroStat, Result } from "@/lib/types";
import { EASE, Logo, TitleMark, pct } from "./ui";

const points = map.metros as unknown as Record<string, [number, number]>;
const radius = (n: number) => 5 + Math.sqrt(n) * 4.5;
/** How far from a dot's centre, in screen pixels, a tap still means that dot. */
const REACH = 40;
/** Dots closer together than this on screen are too tight for a finger to tell apart. */
const TIGHT = 12;

/** Cities on the map by distance from a point, nearest first. */
function nearest(metros: MetroStat[], x: number, y: number): { m: MetroStat; d: number }[] {
  return metros
    .filter((m) => points[m.name])
    .map((m) => ({ m, d: Math.hypot(points[m.name][0] - x, points[m.name][1] - y) }))
    .sort((a, b) => a.d - b.d);
}

export function Cities({ result, picks }: { result: Result; picks: string[] }) {
  const middle = averageScore(result);
  const mine = useMemo(() => new Set(picks.map((k) => result.byKey.get(k)?.team.metro).filter(Boolean) as string[]), [picks, result]);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  // The card under the map follows the city that was picked, never the pointer. Cards differ in
  // height, and a page that changes length under a hovering pointer slides the map out from
  // under it, which drops the hover, which changes the card back: the whole view shakes.
  const shown = result.metros.find((m) => m.name === selected) ?? result.metros.find((m) => mine.has(m.name)) ?? result.metros[0];
  // Hovering only moves the outline and the label, neither of which takes up room.
  const active = result.metros.find((m) => m.name === hover) ?? shown;
  // Draw big circles first so small cities stay visible on top of them.
  const drawOrder = useMemo(() => [...result.metros].sort((a, b) => b.teams.length - a.teams.length), [result]);

  const svg = useRef<SVGSVGElement>(null);
  // Screen pixels per map unit, so the label stays readable and the reach stays finger sized on a phone.
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / map.w || 1);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cityAt = (e: { clientX: number; clientY: number }): string | null => {
    const box = svg.current!.getBoundingClientRect();
    const [near] = nearest(result.metros, (e.clientX - box.left) / scale, (e.clientY - box.top) / scale);
    return near && near.d * scale <= Math.max(REACH, radius(near.m.teams.length) * scale) ? near.m.name : null;
  };
  const home = shown && points[shown.name];
  const close = home ? nearest(result.metros, home[0], home[1]).filter((n) => n.m !== shown && n.d * scale < TIGHT).map((n) => n.m) : [];

  const spot = active && points[active.name];
  const text = active ? `${active.name} · city score ${Math.round(active.index)}` : "";
  const fontSize = 13 / scale;
  // Half the label's width, near enough to keep it inside the map at either edge.
  const half = text.length * fontSize * 0.29 + 4;

  return (
    <div className="grid gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <p className="text-pretty text-[13px] leading-5 text-ink-2 lg:col-span-2">
        City score, from 0 to 100, counting every team a city has had in these years. An average team is at {Math.round(middle)}{mine.size > 0 && ". Not the % on your card, which is how many fans had it worse"}
      </p>
      <div className="min-w-0">
        <div className="overflow-hidden rounded-[16px] border border-line bg-card">
          <svg
            ref={svg}
            viewBox={`0 0 ${map.w} ${map.h}`}
            className="block w-full cursor-pointer touch-manipulation"
            role="img"
            aria-label="Map of city scores across the United States and Canada. The list of cities holds the same scores"
            onPointerMove={(e) => { if (e.pointerType !== "touch") setHover(cityAt(e)); }}
            onPointerLeave={() => setHover(null)}
            onClick={(e) => { const name = cityAt(e); if (name) setSelected(name); }}
          >
            <path d={map.other} fill="var(--raised)" opacity="0.5" />
            <path d={map.land} fill="var(--raised)" />
            <path d={map.lakes} fill="var(--card)" />
            <path d={map.states} fill="none" stroke="var(--line-2)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
            {drawOrder.map((m) => {
              const p = points[m.name];
              if (!p) return null;
              return (
                <g key={m.name} transform={`translate(${p[0]} ${p[1]})`}>
                  {mine.has(m.name) && <circle r={radius(m.teams.length) + 4} fill="none" stroke="var(--accent)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
                  <motion.circle
                    initial={false}
                    animate={{ r: radius(m.teams.length) }}
                    transition={{ duration: 0.4, ease: EASE }}
                    style={{ fill: heatIndex(m.index, middle), transition: "fill 0.4s var(--ease)" }}
                    stroke="var(--card)"
                    strokeWidth={1}
                  />
                </g>
              );
            })}
            {active && spot && (
              <g pointerEvents="none">
                {/* Drawn again on top, so a city half hidden behind its neighbour shows whole when it is the one being read. */}
                <circle cx={spot[0]} cy={spot[1]} r={radius(active.teams.length)} fill={heatIndex(active.index, middle)} stroke="var(--text)" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
                <text
                  x={Math.max(half, Math.min(map.w - half, spot[0]))}
                  y={spot[1] - radius(active.teams.length) - 8 / scale > fontSize ? spot[1] - radius(active.teams.length) - 8 / scale : spot[1] + radius(active.teams.length) + 4 / scale + fontSize}
                  textAnchor="middle"
                  fontSize={fontSize}
                  fontWeight="500"
                  fill="var(--text)"
                  stroke="var(--card)"
                  strokeWidth={4 / scale}
                  paintOrder="stroke"
                  strokeLinejoin="round"
                >
                  {text}
                </text>
              </g>
            )}
          </svg>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] leading-4 text-ink-3">
          <span className="flex items-center gap-2">
            Cursed
            <span className="flex gap-0.5">
              {[2, 18, 34, 50, 66, 82, 98].map((v) => <span key={v} className="size-3 rounded-full" style={{ background: heatIndex(v, 50) }} />)}
            </span>
            Charmed
          </span>
          <span>Bigger circle, more teams</span>
          {mine.size > 0 && (
            <span className="flex items-center gap-2">
              <span className="size-3 rounded-full border-[1.5px] border-accent" /> Your cities
            </span>
          )}
        </div>
        {shown && <CityCard m={shown} total={result.teams.length} close={close} onPick={setSelected} />}
      </div>

      <ol className="scroll-quiet max-h-[720px] overflow-y-auto lg:pr-1">
        {result.metros.map((m) => (
          <CityRow key={m.name} m={m} on={active?.name === m.name} picked={shown?.name === m.name} mine={mine.has(m.name)} onPick={() => setSelected(m.name)} onHover={setHover} />
        ))}
      </ol>
    </div>
  );
}

function CityRow({ m, on, picked, mine, onPick, onHover }: { m: MetroStat; on: boolean; picked: boolean; mine: boolean; onPick: () => void; onHover: (n: string | null) => void }) {
  // Only clubs still in town: a club that left has another city's badge today.
  const here = m.teams.filter((s) => s.current);
  return (
    <motion.li layout="position" transition={{ duration: 0.45, ease: EASE }}>
      <button
        type="button"
        onClick={onPick}
        aria-pressed={picked}
        onPointerEnter={(e) => { if (e.pointerType !== "touch") onHover(m.name); }}
        onPointerLeave={() => onHover(null)}
        onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) onHover(m.name); }}
        onBlur={() => onHover(null)}
        className={clsx(
          "relative grid h-10 w-full grid-cols-[28px_minmax(0,1fr)_auto_32px] items-center gap-3 rounded-[8px] px-2 text-left transition-colors duration-150 hover:bg-raised",
          on && "bg-raised",
        )}
      >
        {mine && <span className="absolute inset-y-2 left-0 w-[3px] rounded-[2px] bg-accent" />}
        <span className="num text-right text-[12px] text-ink-3">{m.rank}</span>
        <span className="whitespace-nowrap text-[14px] text-ink">{m.name}</span>
        <span className="flex -space-x-1">
          {here.slice(0, 5).map((s) => <Logo key={s.team.key} team={s.team} size={18} />)}
          {here.length === 0 && <span className="text-[12px] text-ink-3">No team now</span>}
        </span>
        <span className="num text-right text-[13px] text-ink">{Math.round(m.index)}</span>
      </button>
    </motion.li>
  );
}

function CityCard({ m, total, close, onPick }: { m: MetroStat; total: number; close: MetroStat[]; onPick: (name: string) => void }) {
  return (
    <div className="mt-4 rounded-[16px] border border-line bg-card p-6 md:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="text-[20px] font-medium leading-7 text-ink">{m.name}</h3>
        <p className="num text-[13px] text-ink-2">
          #{m.rank} of cities · city score {Math.round(m.index)} · {pct(m.pct)} · {m.titles} {m.titles === 1 ? "title" : "titles"} · {m.finalsLost} {m.finalsLost === 1 ? "final" : "finals"} lost
        </p>
      </div>
      {close.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
          Right beside it on the map
          {close.map((c) => (
            <button key={c.name} type="button" onClick={() => onPick(c.name)} className="h-8 rounded-[8px] border border-line-2 px-3 text-ink transition-colors duration-150 hover:bg-raised">
              {c.name}
            </button>
          ))}
        </p>
      )}
      <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {m.teams.map((s) => (
          <li key={s.team.key} className="flex min-h-10 items-center gap-3 py-1">
            <Logo team={s.team} size={28} className={s.current ? undefined : "opacity-60"} />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] leading-5 text-ink">{s.name}</span>
              <span className="num block text-[12px] leading-4 text-ink-3">
                {pct(s.pct)}{" · "}
                {s.current
                  ? `#${s.stat.rank} of ${total}${s.seasons < s.stat.seasons ? ` · since ${s.first}` : ""}`
                  : `${s.first === s.last ? s.first : `${s.first} to ${s.last}`} · now ${s.team.inactive ? "inactive" : s.team.name}`}
              </span>
            </span>
            {s.titles > 0 && (
              <span className="num flex items-center gap-1 text-[13px] text-ink">
                <TitleMark size={10} className="text-accent" /> {s.titles}
              </span>
            )}
            <span className="num w-7 text-right text-[13px] text-ink-2">{Math.round(s.index)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
