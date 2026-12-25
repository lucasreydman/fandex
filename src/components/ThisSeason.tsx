"use client";

import { useMemo, useSyncExternalStore } from "react";
import { thisSeason } from "@/lib/season";
import type { Dataset, FanSummary, Options, Result } from "@/lib/types";
import { Logo, record } from "./ui";

/** When the page was opened. The server only knows when the data was built. */
const OPENED = Date.now();
const never = () => () => {};

/** The picked teams that are playing now, a short row each. Nothing at all between seasons. */
export function ThisSeason({ data, options, result, fan, picks, born }: { data: Dataset; options: Options; result: Result; fan: FanSummary; picks: string[]; born: boolean }) {
  const now = useSyncExternalStore(never, () => OPENED, () => Date.parse(data.generatedAt));
  const rows = useMemo(() => thisSeason(data, options, result, fan, picks, born, now), [data, options, result, fan, picks, born, now]);
  if (!rows.length) return null;
  const from = Math.round(fan.index);
  const stakes = rows.some((r) => r.title !== null);

  return (
    <section aria-labelledby="this-season" className="rounded-[16px] border border-line bg-card px-6 py-5 md:px-8 md:py-6">
      <div className="flex items-end justify-between gap-6">
        <div>
          <h3 id="this-season" className="text-[15px] font-medium leading-5 text-ink">This season so far</h3>
          {!options.includeLive && <p className="mt-0.5 text-[13px] leading-[18px] text-ink-2">Counts when it ends</p>}
        </div>
        {stakes && <p aria-hidden className="shrink-0 text-right text-[13px] leading-[18px] text-ink-2">Win it all and you<br />go from {from}% to</p>}
      </div>
      <ul className="mt-3 grid gap-3">
        {rows.map(({ team, w, l, t, note, title }) => (
          <li key={team.key} className="flex items-center gap-3">
            <Logo team={team} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] leading-5 text-ink">{team.name} <span className="num whitespace-nowrap text-[14px]">{record(w, l, t)}</span></div>
              <div className="text-[13px] leading-[18px] text-ink-2">{note}</div>
            </div>
            {title !== null && (
              <div className="shrink-0">
                <span className="sr-only">Win it all and you go from {from}% to {Math.round(title)}%</span>
                <span aria-hidden className="display text-[28px] text-ink">{Math.round(title)}<span className="text-[18px] text-ink-3">%</span></span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
