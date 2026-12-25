"use client";

import { ArrowDown } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useMemo, useSyncExternalStore } from "react";
import { through } from "@/lib/fresh";
import { headline, nth, recordNow, thisSeason } from "@/lib/season";
import type { SeasonRow } from "@/lib/season";
import type { Dataset, FanSummary, Options, Result } from "@/lib/types";
import { Logo } from "./ui";

/** When the page was opened. The server only knows when the data was built. */
const OPENED = Date.now();
const never = () => () => {};
const NONE: SeasonRow[] = [];

/** Whether a title would move the number as it is shown. */
const lifts = (r: SeasonRow, fan: FanSummary) => r.title !== null && Math.round(r.title) > Math.round(fan.index);

/** The picked teams that are playing now. None at all between seasons. */
export function useThisSeason({ data, options, result, fan, picks, born }: { data: Dataset; options: Options; result: Result; fan: FanSummary | null; picks: string[]; born: boolean }): SeasonRow[] {
  const now = useSyncExternalStore(never, () => OPENED, () => Date.parse(data.generatedAt));
  return useMemo(() => (fan ? thisSeason(data, options, result, fan, picks, born, now) : NONE), [data, options, result, fan, picks, born, now]);
}

/** The one that stands out most, in a line that leads down to the rest. */
/** Near either end of the scale a title may not move the number. It is still a title, so count it. */
const another = (fan: FanSummary, born: boolean) => `A title would be ${born ? `your ${nth(fan.titles + 1)}` : `number ${fan.titles + 1}`}`;

export function ThisSeasonLine({ rows, fan, born }: { rows: SeasonRow[]; fan: FanSummary; born: boolean }) {
  const still = useReducedMotion();
  const row = headline(rows);
  if (!row) return null;
  // A record in the middle of the pack says little, but what is still to play for does.
  const says = row.far !== null || row.out ? row.note : lifts(row, fan) ? `win it all and you go to ${Math.round(row.title!)}%` : another(fan, born);
  return (
    <button
      type="button"
      onClick={() => document.getElementById("this-season")?.scrollIntoView({ behavior: still ? "instant" : "smooth" })}
      className="group -mb-2 mt-2 flex min-h-11 items-center gap-2.5 text-left text-[15px] leading-5 text-ink"
    >
      <Logo team={row.team} size={28} />
      <span className="text-pretty">
        <span className="underline decoration-line-2 underline-offset-4 transition-colors duration-150 group-hover:decoration-ink">{row.team.name} <span className="num whitespace-nowrap text-[14px]">{recordNow(row)}</span></span>
        , {says.replace(/^[A-Z]/, (c) => c.toLowerCase())}
      </span>
      <ArrowDown size={16} strokeWidth={1.5} className="shrink-0 text-ink-2" />
    </button>
  );
}

/** A short row for each picked team that is playing now, with what a title would do. */
export function ThisSeason({ data, live, fan, rows, born }: { data: Dataset; /** Unfinished seasons count already. */ live: boolean; fan: FanSummary; rows: SeasonRow[]; born: boolean }) {
  if (!rows.length) return null;
  const from = Math.round(fan.index);
  // When no title would move the number, every row would say the same.
  const once = rows.length > 1 && !rows.some((r) => lifts(r, fan)) && rows.some((r) => !r.out);

  return (
    <section aria-labelledby="this-season" className="rounded-[16px] border border-line bg-card px-6 py-5 md:px-8 md:py-6">
      <div>
        <h3 id="this-season" className="scroll-mt-24 text-[15px] font-medium leading-5 text-ink">This season so far</h3>
        <p className="mt-0.5 text-[13px] leading-[18px] text-ink-2">{through(data)}{!live && <>. <span className="md:whitespace-nowrap">Not in your number until it ends</span></>}</p>
        {once && <p className="mt-2 text-[15px] leading-5 text-ink">{another(fan, born)}</p>}
      </div>
      <ul className="mt-3 grid gap-3">
        {rows.map((r) => (
          <li key={r.team.key} className="flex items-center gap-3">
            <Logo team={r.team} size={36} />
            <div className="min-w-0 flex-1 md:max-w-[312px] lg:max-w-[348px]">
              <div className="text-[15px] leading-5 text-ink">{r.team.name} <span className="num whitespace-nowrap text-[14px]">{recordNow(r)}</span></div>
              <div className="text-[13px] leading-[18px] text-ink-2">{r.note}</div>
            </div>
            {lifts(r, fan) ? (
              <p className="flex shrink-0 items-baseline gap-1.5 text-ink-2 max-md:flex-col-reverse max-md:items-end max-md:gap-0.5 max-md:text-[13px] max-md:leading-4 md:flex-1 md:text-[15px]">
                <span><span className="max-md:sr-only">Win it all and you go </span>from {from}%<span className="max-md:sr-only"> to</span><span aria-hidden className="md:hidden"> with a title</span></span>
                <span className="display text-[28px] text-ink">{Math.round(r.title!)}<span className="text-[18px] text-ink-3">%</span></span>
              </p>
            ) : (
              <p className="shrink-0 text-ink-2 max-md:w-[92px] max-md:text-right max-md:text-[13px] max-md:leading-[18px] md:flex-1 md:text-[15px]">{r.out ?? (once ? null : another(fan, born))}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
