"use client";

import clsx from "clsx";
import { memo, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { heat } from "@/lib/color";
import { seasonLabel } from "@/lib/engine";
import { BOX, figure, hole, locate, middle, MIDDLE, seat, shoe } from "@/lib/shoe";
import type { Shoe } from "@/lib/shoe";
import type { SideTeam } from "@/lib/side";
import type { SeasonPoint, Team } from "@/lib/types";
import { useScrub } from "./scrub";
import { HeatLegend, seasonText } from "./Tape";
import { Logo } from "./ui";

type Point = Omit<SeasonPoint, "metro">;
export interface Tier { team: SideTeam["team"]; series: Point[] }
type Spot = { tier: number; y: number };

/** A finger this far from a seat, in the units of the drawing, still means that seat. */
const TOUCH_REACH = 12;
/** A length of the drawing as a length on the page, whatever width the drawing has been given. */
const u = (n: number) => `${(n / BOX.w) * 100}cqw`;

/** All the seats. Kept apart so that reading one out redraws none of them. */
const Seats = memo(function Seats({ s, tiers, first }: { s: Shoe; tiers: Tier[]; first: number }) {
  const r = hole(s);
  return tiers.map(({ team, series }, t) => {
    const byYear = new Map(series.map((p) => [p.y, p]));
    return (
      <g key={team.key}>
        {Array.from({ length: s.seats }, (_, i) => {
          const p = byYear.get(first + i);
          // A seat nobody sat in: the team was not playing, or not yet.
          return <path key={i} d={seat(s, t, i)} className="seat" style={{ fill: p ? heat(p.z) : "var(--empty)", fillOpacity: p?.live ? 0.7 : undefined, animationDelay: `${Math.round((i / s.seats) * 600)}ms` }} />;
        })}
        {series.map((p) => {
          if (!p.champ && !p.runnerUp) return null;
          const { x, y } = middle(s, t, p.y - first);
          return p.champ
            ? <circle key={p.y} cx={x} cy={y} r={r} fill="var(--card)" stroke="var(--text)" strokeWidth={Math.max(1.3, r * 0.42)} />
            : <circle key={p.y} cx={x} cy={y} r={Math.max(1.2, r * 0.5)} fill="var(--text)" />;
        })}
      </g>
    );
  });
});

/**
 * A fan's seasons as a horseshoe, with their number in the middle. Pointing at a seat, tapping it or
 * walking there with the arrow keys reads that season out, in a space that is always kept free.
 */
export function Horseshoe({ tiers, first, last, n, children, className }: {
  tiers: Tier[];
  first: number;
  last: number;
  /** The number inside, which decides how big it can be. */
  n: number;
  /** What goes in the middle. Its type is sized with --figure and --words. */
  children: ReactNode;
  className?: string;
}) {
  const s = useMemo(() => shoe(tiers.length, last - first + 1), [tiers.length, first, last]);
  const [hover, setHover] = useState<Spot | null>(null);
  const [pinned, setPinned] = useState<Spot | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const read = (spot: Spot | null) => {
    const p = spot && tiers[spot.tier]?.series.find((x) => x.y === spot.y);
    return p ? { ...spot, p, team: tiers[spot.tier].team } : null;
  };
  const pin = read(pinned);
  const shown = read(hover) ?? pin;

  const spotAt = (e: { clientX: number; clientY: number }, reach: number): Spot | null => {
    const box = svg.current!.getBoundingClientRect();
    const k = BOX.w / box.width;
    const found = locate(s, (e.clientX - box.left) * k, (e.clientY - box.top) * k, reach);
    if (!found) return null;
    const spot = { tier: found.tier, y: first + found.i };
    if (read(spot) || !reach) return read(spot) && spot;
    // A finger on an empty seat means the nearest one somebody sat in.
    const near = tiers[spot.tier].series.reduce<Point | null>((a, p) => (!a || Math.abs(p.y - spot.y) < Math.abs(a.y - spot.y) ? p : a), null);
    return near && { tier: spot.tier, y: near.y };
  };
  const scrub = useScrub({
    onHover: (e) => setHover(e && spotAt(e, 0)),
    onPick: (e, slide, touch) => {
      const spot = spotAt(e, touch ? TOUCH_REACH : 0);
      if (!spot) return slide ? undefined : setPinned(null);
      // The same seat again puts it away, but only when it was hit, not when it was merely the nearest.
      const hit = spotAt(e, 0);
      setPinned(!slide && hit && hit.tier === pinned?.tier && hit.y === pinned.y ? null : spot);
    },
  });
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return setPinned(null);
    const tier = pin?.tier ?? 0;
    const go = (t: number, from: number, by: number) => {
      const { series } = tiers[t];
      // The same year on the next tier, or the closest that team has.
      const i = by ? series.findIndex((p) => p.y === from) + by : series.reduce((a, p, k) => (Math.abs(p.y - from) < Math.abs(series[a].y - from) ? k : a), 0);
      setPinned({ tier: t, y: series[Math.max(0, Math.min(series.length - 1, i))].y });
    };
    const y = pin?.y ?? last;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => go(tier, y, pin ? -1 : 0), ArrowRight: () => go(tier, y, pin ? 1 : 0),
      ArrowUp: () => go(Math.max(0, tier - 1), y, 0), ArrowDown: () => go(Math.min(tiers.length - 1, pin ? tier + 1 : 0), y, 0),
      Home: () => go(tier, first, 0), End: () => go(tier, last, 0),
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    moves[e.key]();
  };

  const say = (t: Tier["team"], p: Point) => `${t.nick} · ${seasonLabel(t.league, p.y)}${p.as ? ` · ${p.as}` : ""} · ${seasonText(p)}`;
  const titles = tiers.reduce((a, t) => a + t.series.filter((p) => p.champ).length, 0);
  const single = tiers.length === 1;

  return (
    <div className={className}>
      <div
        className="relative [container-type:inline-size]"
        style={{ "--figure": u(figure(s, n)), "--words": `max(11px, ${u(Math.min(21, s.inner * 0.195))})` } as React.CSSProperties}
      >
        <svg
          ref={svg}
          viewBox={`0 0 ${BOX.w} ${BOX.h}`}
          className="block h-auto w-full touch-pan-y select-none rounded-[8px] [-webkit-tap-highlight-color:transparent]"
          {...scrub}
          // The seat that was tapped shows where you are; only the keyboard needs the whole drawing outlined.
          onPointerDown={(e) => { e.currentTarget.dataset.pointer = ""; scrub.onPointerDown(e); }}
          onBlur={(e) => { delete e.currentTarget.dataset.pointer; }}
          onKeyDown={(e) => { delete e.currentTarget.dataset.pointer; onKeyDown(e); }}
          tabIndex={0}
          role="slider"
          aria-label={`Every season, one tier per team, ${first} to ${last}. ${titles} ${titles === 1 ? "title" : "titles"}`}
          aria-valuemin={first}
          aria-valuemax={last}
          aria-valuenow={pin?.y ?? last}
          aria-valuetext={pin ? say(pin.team, pin.p) : "No season chosen"}
        >
          <Seats s={s} tiers={tiers} first={first} />
          {shown && <path d={seat(s, shown.tier, shown.y - first)} fill="none" stroke="var(--text)" strokeWidth="2.6" strokeLinejoin="round" pointerEvents="none" />}
          <g className="fill-ink text-[14px] font-medium" pointerEvents="none">
            <text x="72" y="15" textAnchor="end">{first}</text>
            {last > first && <text x="288" y="15">{last}</text>}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-x-0 flex -translate-y-1/2 flex-col items-center text-center" style={{ top: `${(MIDDLE.y / BOX.h) * 100}%` }}>
          {children}
        </div>
      </div>
      {/* The key: the teams in the order of their tiers. */}
      <div aria-hidden className="mt-2 flex h-7 items-center justify-center gap-2 text-[13px] text-ink-2">
        {!single && <span>Outer</span>}
        {tiers.map(({ team }, i) => (
          <span key={team.key} className={clsx("transition-opacity duration-150", shown && shown.tier !== i && "opacity-30")}><Logo team={team as Team} size={24} /></span>
        ))}
        {single ? <span className="font-medium text-ink">{tiers[0].team.name}</span> : <span>Inner</span>}
      </div>
      <div className="mt-2 flex h-10 items-start justify-center text-balance text-center text-[14px] leading-5">
        {shown ? <p><span className="font-medium text-ink">{shown.team.nick}</span><span className="num text-ink-2">{say(shown.team, shown.p).slice(shown.team.nick.length)}</span></p> : <HeatLegend center />}
      </div>
    </div>
  );
}

/** The same shoe with nobody in it, for while a result is on its way. */
export function EmptyShoe({ className }: { className?: string }) {
  const s = shoe(3, 1);
  return <svg viewBox={`0 0 ${BOX.w} ${BOX.h}`} aria-hidden className={className}>{[0, 1, 2].map((t) => <path key={t} d={seat(s, t, 0)} fill="var(--raised)" />)}</svg>;
}
