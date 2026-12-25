"use client";

import { useMemo, useSyncExternalStore } from "react";
import { through } from "@/lib/fresh";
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
  // At either end of the scale a title may change nothing, which takes one line to say and not a column of the same number.
  const stakes = rows.some((r) => r.title !== null && Math.round(r.title) !== from);
  const notes = [
    through(data),
    !options.includeLive && "Counts when it ends",
    !stakes && rows.some((r) => r.title !== null) && `Even a title leaves you at ${from}%`,
  ].filter(Boolean);

  return (
    <section aria-labelledby="this-season" className="rounded-[16px] border border-line bg-card px-6 py-5 md:px-8 md:py-6">
      <div className="flex items-end justify-between gap-6">
        <div>
          <h3 id="this-season" className="text-[15px] font-medium leading-5 text-ink">This season so far</h3>
          <p className="mt-0.5 text-[13px] leading-[18px] text-ink-2">{notes.join(". ")}</p>
        </div>
        {/* A phone has room to say it once, above the numbers. Wider screens say it on each row. */}
        {stakes && <p aria-hidden className="shrink-0 md:hidden text-right text-[13px] leading-[18px] text-ink-2">Win it all and you<br />go from {from}% to</p>}
      </div>
      <ul className="mt-3 grid gap-3">
        {rows.map(({ team, w, l, t, ot, note, title, out }) => (
          <li key={team.key} className="flex items-center gap-3">
            <Logo team={team} size={36} />
            <div className="min-w-0 flex-1 md:max-w-[312px] lg:max-w-[348px]">
              <div className="text-[15px] leading-5 text-ink">{team.name} <span className="num whitespace-nowrap text-[14px]">{ot === null ? record(w, l, t) : `${w}-${l - ot}-${ot}`}</span></div>
              <div className="text-[13px] leading-[18px] text-ink-2">{note}</div>
            </div>
            {stakes && title !== null && (
              <p className="flex shrink-0 items-baseline gap-2 md:flex-1">
                <span className="text-[15px] text-ink-2 max-md:sr-only">Win it all and you go from {from}% to</span>
                <span className="display text-[28px] text-ink">{Math.round(title)}<span className="text-[18px] text-ink-3">%</span></span>
              </p>
            )}
            {out && <p className="shrink-0 text-ink-2 max-md:w-[84px] max-md:text-right max-md:text-[13px] max-md:leading-[18px] md:flex-1 md:text-[15px]">{out}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
