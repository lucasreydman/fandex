"use client";

import clsx from "clsx";
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { heat } from "@/lib/color";
import { seasonLabel } from "@/lib/engine";
import type { League, Result, TeamStat } from "@/lib/types";
import { HeatLegend, seasonText } from "./Tape";
import { LeagueLabel, Logo, TitleMark, Segmented } from "./ui";

/** One season of one team. Kept as a key and a year so it survives a change of years. */
type Spot = { key: string; y: number };

const GAP = 2;
const NAME = "w-[164px] sm:w-[188px]";

function spotOf(target: EventTarget): Spot | null {
  const el = (target as Element).closest<HTMLElement>("[data-y]");
  return el ? { key: el.dataset.team!, y: Number(el.dataset.y) } : null;
}

/** Every team in a league against every season: the whole era on one sheet. */
export function Seasons({ result, picks, leagues }: { result: Result; picks: string[]; leagues: League[] }) {
  const firstLeague = (result.byKey.get(picks[0])?.team.league ?? "NFL") as League;
  const [chosen, setLeague] = useState<League>(firstLeague);
  // A league switched off in Scoring can no longer be shown; fall back to the first that can.
  const league = leagues.includes(chosen) ? chosen : leagues[0] ?? "NFL";
  const [hover, setHover] = useState<Spot | null>(null);
  // A tap or a click keeps a season on show until another is chosen.
  const [pinned, setPinned] = useState<Spot | null>(null);
  const teams = useMemo(() => result.teams.filter((s) => s.team.league === league).sort((a, b) => a.leagueRank - b.leagueRank), [result, league]);
  const span = result.span[league];
  const first = span?.first ?? 0;
  const last = span?.last ?? 0;
  const years = useMemo(() => Array.from({ length: last - first + 1 }, (_, i) => first + i), [first, last]);
  const grid = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);

  // The year labels sit outside the sideways scroller so they can stay put as the page scrolls; this keeps the two in step.
  const follow = useCallback(() => {
    if (labels.current && grid.current) labels.current.scrollLeft = grid.current.scrollLeft;
  }, []);
  // Open on the newest seasons: they are the ones people came for.
  useLayoutEffect(() => {
    if (grid.current) grid.current.scrollLeft = grid.current.scrollWidth;
    follow();
  }, [league, first, last, follow]);

  if (!span) return <p className="py-12 text-center text-[14px] text-ink-3">No {league} seasons in this span</p>;

  const find = (at: Spot | null) => {
    const s = at && teams.find((t) => t.team.key === at.key);
    const p = s && s.series.find((q) => q.y === at.y);
    return s && p ? { s, p } : null;
  };
  const pin = find(pinned);
  const shown = find(hover) ?? pin;
  const on = shown && { key: shown.s.team.key, y: shown.p.y };

  const cell = years.length > 70 ? 10 : years.length > 40 ? 14 : years.length > 12 ? 20 : 30;
  // Long spans use the plain year; short ones have room for 2025-26.
  const label = (y: number) => (years.length > 40 ? String(y) : seasonLabel(league, y));
  const labelWidth = label(last).length * 7;
  const labelEvery = [1, 2, 5, 10].find((n) => n * (cell + GAP) >= labelWidth + 6) ?? 10;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return setPinned(null);
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key) || !teams.length) return;
    e.preventDefault();
    let row = pin ? teams.indexOf(pin.s) : 0;
    if (pin && e.key === "ArrowUp") row = Math.max(0, row - 1);
    if (pin && e.key === "ArrowDown") row = Math.min(teams.length - 1, row + 1);
    const { team, series } = teams[row];
    const y = pin?.p.y ?? last;
    let i = series.reduce((a, p, j) => (Math.abs(p.y - y) < Math.abs(series[a].y - y) ? j : a), 0);
    if (pin && e.key === "ArrowLeft") i = Math.max(0, i - 1);
    if (pin && e.key === "ArrowRight") i = Math.min(series.length - 1, i + 1);
    if (e.key === "Home") i = 0;
    if (e.key === "End") i = series.length - 1;
    setPinned({ key: team.key, y: series[i].y });
    grid.current?.querySelector(`[data-team="${team.key}"][data-y="${series[i].y}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<League> label="League" size="sm" value={league} onChange={(l) => { setLeague(l); setHover(null); setPinned(null); }} options={leagues.map((l) => ({ value: l, label: <LeagueLabel league={l} /> }))} />
        <HeatLegend />
      </div>
      <div className="sticky top-14 z-20 mt-2 border-b border-line bg-bg pt-2">
        <p role="status" className="num h-10 text-[13px] leading-5 text-ink-2 lg:h-5">
          {shown ? (
            <>
              <span className="text-ink">{shown.p.as ?? shown.s.team.name}</span> · {seasonLabel(league, shown.p.y)} · {seasonText(shown.p)}
            </>
          ) : (
            <span className="text-ink-3">Ranked best to worst over these years. Hover or tap a season for its record</span>
          )}
        </p>
        <div aria-hidden className="mt-1 flex h-6 items-center">
          <span className={clsx("shrink-0", NAME)} />
          <div ref={labels} className="min-w-0 flex-1 overflow-hidden">
            <div className="flex min-w-full" style={{ gap: GAP }}>
              {years.map((y) => {
                // The newest year is always named, and its neighbours make way for it.
                const clear = (last - y + 1) * (cell + GAP) >= labelWidth * 2 + 8;
                return (
                  <span key={y} className="num relative h-4 flex-1 text-[11px] leading-4 text-ink-3" style={{ minWidth: cell }}>
                    {(y === last || (y % labelEvery === 0 && clear)) && (
                      <span className={clsx("absolute whitespace-nowrap", y === last ? "right-0" : "left-0", on?.y === y && "font-medium text-ink")}>{label(y)}</span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <div
        ref={grid}
        className="scroll-quiet overflow-x-auto pb-2 pt-1"
        onScroll={follow}
        onPointerOver={(e: PointerEvent) => { if (e.pointerType !== "touch") setHover(spotOf(e.target)); }}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const at = spotOf(e.target);
          if (at) setPinned(pinned?.key === at.key && pinned.y === at.y ? null : at);
        }}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="grid"
        aria-label={`${league} seasons, best team first. Arrow keys move between seasons`}
        aria-activedescendant={pin ? "season-pinned" : undefined}
      >
        <div role="rowgroup" className="inline-block min-w-full align-top">
          {teams.map((s) => (
            <SeasonRow
              key={s.team.key}
              s={s}
              years={years}
              cell={cell}
              mine={picks.includes(s.team.key)}
              on={on?.key === s.team.key ? on.y : null}
              pinned={pin?.s === s ? pin.p.y : null}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Kept apart so that reading one season redraws only the rows it touches. */
const SeasonRow = memo(function SeasonRow({ s, years, cell, mine, on, pinned }: { s: TeamStat; years: number[]; cell: number; mine: boolean; on: number | null; pinned: number | null }) {
  const byYear = new Map(s.series.map((p) => [p.y, p]));
  const { key, league, nick } = s.team;
  return (
    <div role="row" className="flex h-7 items-center">
      <span role="rowheader" className={clsx("sticky left-0 z-10 flex h-7 shrink-0 items-center gap-2 bg-bg pr-2", NAME)}>
        <span className="num w-5 text-right text-[12px] text-ink-3">{s.leagueRank}</span>
        <Logo team={s.team} size={20} />
        <span className={clsx("whitespace-nowrap text-[13px]", mine ? "font-medium text-ink" : "text-ink-2")}>{nick}</span>
        {mine && <span className="size-[6px] shrink-0 rounded-full bg-accent" />}
      </span>
      <div role="presentation" className="flex flex-1" style={{ gap: GAP }}>
        {years.map((y) => {
          const p = byYear.get(y);
          if (!p) return <span key={y} role="gridcell" className="h-6 flex-1" style={{ minWidth: cell }} />;
          return (
            <span
              key={y}
              role="gridcell"
              id={pinned === y ? "season-pinned" : undefined}
              aria-label={pinned === y ? `${nick}, ${seasonLabel(league, y)}, ${seasonText(p)}` : undefined}
              data-team={key}
              data-y={y}
              // Room for the pinned labels above and the team name on the left when the keyboard scrolls here.
              className="grid h-6 flex-1 scroll-mb-4 scroll-ml-[170px] scroll-mt-[150px] place-items-center rounded-[2px] transition-[background-color] duration-300 sm:scroll-ml-[194px]"
              style={{ minWidth: cell, background: heat(p.z), outline: on === y || pinned === y ? "1.5px solid var(--text)" : undefined }}
            >
              {(p.champ || p.runnerUp) && <TitleMark hollow={!p.champ} size={cell > 10 ? 10 : 8} className={Math.abs(p.z) > 1.2 ? "text-white" : "text-ink"} />}
            </span>
          );
        })}
      </div>
    </div>
  );
});
