"use client";

import clsx from "clsx";
import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { heat } from "@/lib/color";
import { seasonLabel } from "@/lib/engine";
import type { League, SeasonPoint } from "@/lib/types";
import { useScrub } from "./scrub";
import { TitleMark, pct, rating, record } from "./ui";

/** A finger this many pixels from a season still means that season. */
const TOUCH_REACH = 14;

type Point = Omit<SeasonPoint, "metro">;

/** One season in words, for the line under a chart. */
export function seasonText(p: Point): string {
  return `${record(p.w, p.l, p.t)} · ${pct(p.pct)}${rating(p.z)}${p.champ ? " · champions" : p.runnerUp ? " · lost the final" : ""}${p.live ? " · in progress" : ""}`;
}

/**
 * The season tape: one cell per season, red for bad years through green
 * for great ones, a nail hole over every title. Columns line up across teams when
 * they share the same first and last year. A tap or a click keeps a season's
 * record on show until the same one is tapped again.
 */
export function Tape({
  league, series, first, last, height = 28, readout = true,
}: {
  league: League;
  series: Point[];
  first: number;
  last: number;
  height?: number;
  readout?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const byYear = new Map(series.map((p) => [p.y, p]));
  const years: number[] = [];
  for (let y = first; y <= last; y++) years.push(y);
  const gap = years.length > 60 ? 1 : 2;
  const pin = pinned == null ? undefined : byYear.get(pinned);
  const shown = (hover == null ? undefined : byYear.get(hover)) ?? pin;
  const titles = series.filter((p) => p.champ).length;

  const yearAt = (clientX: number, reach: number): number | null => {
    const box = ref.current!.getBoundingClientRect();
    const step = box.width / years.length;
    const at = (clientX - box.left) / step;
    let best: number | null = null;
    let near = Infinity;
    for (const p of series) {
      // Distance from the pointer to the season's own cell, zero when it is over it.
      const d = Math.max(0, Math.abs(p.y - first + 0.5 - at) - 0.5) * step;
      if (d < near) { near = d; best = p.y; }
    }
    return near <= reach ? best : null;
  };
  const scrub = useScrub({
    onHover: (e) => setHover(e && yearAt(e.clientX, 0)),
    onPick: (e, slide, touch) => {
      const y = yearAt(e.clientX, touch ? TOUCH_REACH : 0);
      if (y != null) setPinned(!slide && y === pinned ? null : y);
    },
  });
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return setPinned(null);
    const i = pin ? series.indexOf(pin) : series.length;
    const to = ({ ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: series.length - 1 } as Record<string, number>)[e.key];
    if (to === undefined || !series.length) return;
    e.preventDefault();
    setPinned(series[Math.max(0, Math.min(series.length - 1, to))].y);
  };
  const say = (p: Point) => `${seasonLabel(league, p.y)}${p.as ? ` · ${p.as}` : ""} · ${seasonText(p)}`;

  return (
    <div className="min-w-0">
      <div
        ref={ref}
        className="flex touch-pan-y select-none items-end pt-3"
        style={{ gap }}
        {...scrub}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="slider"
        aria-label={`Season by season, ${first} to ${last}. ${titles} ${titles === 1 ? "title" : "titles"}`}
        aria-valuemin={first}
        aria-valuemax={last}
        aria-valuenow={pin?.y ?? last}
        aria-valuetext={pin ? say(pin) : "No season chosen"}
      >
        {years.map((y) => {
          const p = byYear.get(y);
          // Over a long span the cells are thinner than a box's two sides, so a missing year is just a baseline.
          if (!p) return <span key={y} className={clsx("min-w-0 flex-1", gap === 1 ? "border-b border-line-2" : "rounded-[2px] border border-dashed border-line")} style={{ height }} />;
          return (
            <span
              key={y}
              className={clsx(
                "relative min-w-0 flex-1 rounded-[2px] transition-[background-color,opacity] duration-300",
                hover != null && hover !== y && "opacity-55",
                p.live && "opacity-70",
              )}
              style={{ height, background: heat(p.z), outline: pin === p ? "1.5px solid var(--text)" : undefined, zIndex: pin === p ? 1 : undefined }}
            >
              {p.champ && <TitleMark size={9} className="absolute -top-[11px] left-1/2 -translate-x-1/2 text-ink" />}
              {p.runnerUp && !p.champ && <TitleMark hollow size={9} className="absolute -top-[11px] left-1/2 -translate-x-1/2 text-ink-2" />}
            </span>
          );
        })}
      </div>
      {readout && (
        // Two lines are kept free where the longest record would wrap, so nothing below moves.
        <div className="num mt-1 flex h-8 justify-between text-[12px] leading-4 text-ink-3 lg:h-4">
          {shown ? (
            <span className="text-ink-2">{say(shown)}</span>
          ) : (
            <>
              <span>{seasonLabel(league, Math.max(first, series[0]?.y ?? first))}</span>
              <span>{seasonLabel(league, Math.min(last, series[series.length - 1]?.y ?? last))}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Hockey fans know records by three numbers, the last one overtime losses. Here those are in with the losses. */
export function HockeyNote({ leagues }: { leagues: League[] }) {
  if (!leagues.some((l) => l === "NHL" || l === "PWHL")) return null;
  return <p className="mt-4 text-[12px] leading-4 text-ink-3">Overtime losses count as losses in these hockey records{leagues.includes("NHL") && ". A third number is ties"}</p>;
}

export function HeatLegend({ center = false }: { center?: boolean }) {
  return (
    <div className={clsx("flex flex-wrap items-center gap-y-1 whitespace-nowrap text-[12px] leading-4 text-ink-3", center ? "justify-center gap-x-3" : "gap-x-4 max-sm:gap-x-3")}>
      <span className="flex items-center gap-2">
      <span>Awful</span>
      <span className="flex gap-0.5">
        {[-2.2, -1.4, -0.7, 0, 0.7, 1.4, 2.2].map((z) => (
          <span key={z} className={clsx("h-3 rounded-[2px]", center ? "w-3" : "w-4 max-sm:w-3")} style={{ background: heat(z) }} />
        ))}
      </span>
      <span>Great</span>
      </span>
      <span className="flex items-center gap-1 text-ink-2">
        <TitleMark size={9} /> title
      </span>
      <span className="flex items-center gap-1 text-ink-2">
        <TitleMark hollow size={9} /> lost the final
      </span>
    </div>
  );
}
