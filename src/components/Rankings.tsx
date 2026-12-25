"use client";

import clsx from "clsx";
import { ArrowDown, ArrowUp, ChevronDown, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { heatIndex } from "@/lib/color";
import { averageScore, standing } from "@/lib/engine";
import { searchTeams } from "@/lib/search";
import type { League, Result, TeamStat } from "@/lib/types";
import { Tape } from "./Tape";
import { EASE, LeagueLabel, Logo, MultiToggle, TitleMark, pct, record, Switch } from "./ui";

/** Earlier names this franchise carried inside the span, oldest first. */
function formerNames(s: TeamStat): string {
  return [...new Set(s.series.map((p) => p.as).filter(Boolean))].join(", ");
}

/** How a team stands in its own league, on the score and on the two figures behind it. */
function inLeague(result: Result, s: TeamStat): string {
  const { place, of } = standing(result, s);
  return `Against the ${of} ${s.team.league} teams: ${place} score, ${standing(result, s, "z").place} overall record, ${standing(result, s, "avgZ").place} typical season`;
}

type SortKey = "rank" | "pct" | "titles" | "finalsLost" | "seasons";

const COLS: { key: SortKey; label: string; title: string; hide?: string; get: (s: TeamStat) => number }[] = [
  { key: "seasons", label: "Yrs", title: "Seasons played in these years", hide: "max-lg:hidden", get: (s) => s.seasons },
  { key: "pct", label: "Win rate", title: "Wins divided by wins plus losses. A soccer draw counts as half a win; other ties are left out", get: (s) => s.pct },
  { key: "titles", label: "Titles", title: "Championships won", get: (s) => s.titles },
  { key: "finalsLost", label: "Lost final", title: "Finals reached and lost", hide: "max-md:hidden", get: (s) => s.finalsLost },
  { key: "rank", label: "Score", title: "Team score. 100 is the best franchise in these years, 0 the worst", get: (s) => -s.rank },
];

const GRID = "grid grid-cols-[20px_minmax(0,1fr)_44px_40px_44px] md:grid-cols-[40px_minmax(0,1fr)_72px_64px_80px_128px] lg:grid-cols-[40px_minmax(0,1fr)_64px_88px_72px_96px_200px] items-center gap-x-2 md:gap-x-3";

export function Rankings({
  result, picks, leagues, includeInactive, onIncludeInactive,
}: {
  result: Result;
  picks: string[];
  leagues: League[];
  includeInactive: boolean;
  onIncludeInactive: (v: boolean) => void;
}) {
  // Leagues picked to show. Empty means all of them.
  const [chosen, setChosen] = useState<League[]>([]);
  // A league switched off in Scoring drops out of the selection with it.
  const shown = useMemo(() => chosen.filter((l) => leagues.includes(l)), [chosen, leagues]);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "rank", dir: -1 });
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => {
    const col = COLS.find((c) => c.key === sort.key)!;
    const found = query.trim() ? new Set(searchTeams(result.teams.map((s) => s.team), query).map((h) => h.team.key)) : null;
    return result.teams
      .filter((s) => (!shown.length || shown.includes(s.team.league)) && (!found || found.has(s.team.key)))
      .sort((a, b) => (col.get(a) - col.get(b)) * sort.dir || a.rank - b.rank);
  }, [result, shown, sort, query]);

  const { first, last } = useMemo(() => {
    let a = Infinity, b = -Infinity;
    for (const s of result.teams) { a = Math.min(a, s.series[0].y); b = Math.max(b, s.series[s.series.length - 1].y); }
    return { first: a, last: b };
  }, [result]);

  const mine = new Set(picks);
  const middle = averageScore(result);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <MultiToggle<League>
          label="Leagues shown"
          values={shown}
          onChange={setChosen}
          options={leagues.map((l) => ({ value: l, label: <LeagueLabel league={l} /> }))}
        />
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-raised px-3 sm:max-w-[240px]">
          <Search size={16} strokeWidth={1.5} className="shrink-0 text-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search teams or cities"
            className="w-full min-w-0 bg-transparent text-[16px] outline-none sm:text-[14px] placeholder:text-ink-3"
          />
        </label>
        <Switch checked={includeInactive} onChange={onIncludeInactive} label="Inactive franchises" />
        {rows.length !== result.teams.length && <span className="num ml-auto text-[12px] text-ink-3 max-sm:hidden">{rows.length} of {result.teams.length} teams</span>}
      </div>

      <p className="mt-4 text-pretty text-[13px] leading-5 text-ink-2">
        Team score, from 0 for the worst team in these years to 100 for the best. An average team is at {Math.round(middle)}{picks.length > 0 && ". Not the % on your card, which is how many fans had it worse"}
      </p>
      <div className="mt-2" role="table" aria-label="Team rankings">
        <div role="rowgroup" className="sticky top-14 z-10">
          <div role="row" className={clsx(GRID, "h-10 border-b border-line-2 bg-bg px-2 text-[12px] text-ink-3")}>
            <span role="columnheader" className="text-right">#</span>
            <span role="columnheader">Team</span>
            {COLS.map((c) => {
              const active = sort.key === c.key;
              return (
                <span key={c.key} role="columnheader" aria-sort={active ? (sort.dir === -1 ? "descending" : "ascending") : undefined} className={c.hide}>
                  <button
                    type="button"
                    title={c.title}
                    onClick={() => setSort({ key: c.key, dir: active ? (sort.dir === -1 ? 1 : -1) : -1 })}
                    className={clsx(
                      "flex h-10 w-full items-center justify-end gap-1 whitespace-nowrap transition-colors duration-150 hover:text-ink",
                      // The score sits left of the row chevron, so its header stops there too.
                      c.key === "rank" && "md:pr-[22px]",
                      active && "text-ink",
                    )}
                  >
                    {active && (sort.dir === -1 ? <ArrowDown size={12} strokeWidth={1.5} /> : <ArrowUp size={12} strokeWidth={1.5} />)}
                    {c.label}
                  </button>
                </span>
              );
            })}
          </div>
        </div>

        {rows.map((s) => {
          const isOpen = open === s.team.key;
          const isMine = mine.has(s.team.key);
          const count = "num text-right text-[13px]";
          return (
            <motion.div key={s.team.key} layout="position" transition={{ duration: 0.45, ease: EASE }} role="rowgroup" className="border-b border-line">
              <div role="row" className={clsx(GRID, "relative h-12 rounded-[8px] px-2 transition-colors duration-150 hover:bg-raised", isMine && "bg-raised")}>
                <span role="cell" className="num text-right text-[13px] text-ink-3">
                  {isMine && <span className="absolute inset-y-2 left-0 w-[3px] rounded-[2px] bg-accent" />}
                  {s.rank}
                </span>
                <span role="cell" className="min-w-0">
                  {/* The button's click area covers the whole row, so every other cell stays plain text in the table. */}
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.team.key)} className="row-button flex w-full min-w-0 items-center gap-2 text-left md:gap-3">
                    <Logo team={s.team} size={28} />
                    <span className="min-w-0">
                      <span className="block whitespace-nowrap text-[14px] leading-5 text-ink"><span className="sm:hidden">{s.team.nick}</span><span className="max-sm:hidden">{s.team.name}</span></span>
                      <span className="num block whitespace-nowrap text-[12px] leading-4 text-ink-3">
                        {s.team.league}<span className="max-sm:hidden"> · {s.team.metro}</span>{s.team.inactive ? " · inactive" : ""}
                      </span>
                    </span>
                  </button>
                </span>
                <span role="cell" className={clsx(count, "text-ink-2 max-lg:hidden")}>{s.seasons}</span>
                <span role="cell" className={clsx(count, "text-ink")}>{pct(s.pct)}</span>
                <span role="cell" className={clsx(count, "flex items-center justify-end gap-1 text-ink")}>
                  {s.titles > 0 && <TitleMark size={10} className="text-accent" />}
                  {s.titles || <span className="text-ink-3">0</span>}
                </span>
                <span role="cell" className={clsx(count, "text-ink-2 max-md:hidden")}>{s.finalsLost}</span>
                <span role="cell" className="flex items-center justify-end gap-2">
                  <span className="hidden h-2 flex-1 overflow-hidden rounded-[2px] bg-raised md:block">
                    <span className="block h-full origin-left rounded-[2px] transition-[transform,background-color] duration-500 ease-out" style={{ transform: `scaleX(${Math.max(0.02, s.index / 100)})`, background: heatIndex(s.index, middle) }} />
                  </span>
                  <span className="num w-7 text-right text-[13px] text-ink">{Math.round(s.index)}</span>
                  <ChevronDown size={14} strokeWidth={1.5} className={clsx("text-ink-3 transition-transform duration-200 max-md:hidden", isOpen && "rotate-180")} />
                </span>
              </div>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25, ease: EASE }}
                    role="row"
                    className="px-2 pb-4 pt-1 md:pl-[60px]"
                  >
                    <div role="cell" aria-colspan={COLS.length + 2}>
                      <Tape league={s.team.league} series={s.series} first={first} last={last} />
                      <p className="num mt-2 text-[12px] leading-4 text-ink-3">
                        {record(s.w, s.l, s.t)} over {s.seasons} {s.seasons === 1 ? "season" : "seasons"} · {s.elite} great, {s.dud} awful · {s.finalsLost} {s.finalsLost === 1 ? "final" : "finals"} lost
                        {formerNames(s) && <> · includes {formerNames(s)}</>}
                      </p>
                      <p className="num mt-1 text-[12px] leading-4 text-ink-3">
                        {inLeague(result, s)}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
      {rows.length === 0 && <p className="py-12 text-center text-[14px] text-ink-3">{query.trim() ? `No team matches “${query.trim()}”` : "No teams to show"}</p>}
    </div>
  );
}
