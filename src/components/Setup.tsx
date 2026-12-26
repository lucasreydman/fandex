"use client";

import clsx from "clsx";
import { ArrowRight, Check, Pencil } from "lucide-react";
import { useRef } from "react";
import type { ReactNode } from "react";
import type { State } from "@/lib/state";
import { LEAGUES } from "@/lib/types";
import type { Team } from "@/lib/types";

/** How the top of the page stands: the full welcome, one line, or that line with the controls under it. */
export type SetupView = "full" | "line" | "open";

/** The years in a few words: "Born 1990", "All time", "1980 to 1999". */
function years(s: State): string {
  return s.mode === "all" ? "All time" : s.mode === "custom" ? `${s.year} to ${s.to}` : `Born ${s.year}`;
}

/**
 * The headline and the controls. Until there is a team they are the page; after that they fold into one
 * line above the result, and its button opens them again in the same place.
 */
export function Setup({
  view, onView, state, teams, intro, theirs = false, children,
}: {
  view: SetupView;
  onView: (v: "line" | "open") => void;
  state: State;
  teams: Team[];
  intro: string;
  /** The teams came from someone's link. */
  theirs?: boolean;
  /** The year and team controls. */
  children: ReactNode;
}) {
  const toggle = useRef<HTMLButtonElement>(null);
  const full = view === "full";
  const picked = LEAGUES.flatMap((l) => teams.find((t) => t.key === state.picks[l]) ?? []);
  // Teams switched off in Scoring are not in the result, so the line does not list them.
  const on = picked.filter((t) => !state.off.includes(t.league) && (state.includeInactive || !t.inactive));

  // Folding from the bottom of the controls takes away what was on screen, so go back up to the result.
  const finish = () => {
    onView("line");
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      toggle.current?.focus({ preventScroll: true });
    });
  };

  return (
    <section aria-label="Your years and teams" className={full ? "pb-12 pt-12 lg:pt-16" : "pb-6 pt-6 sm:pt-8"}>
      {/* Takes the focus when the first-visit setup closes, so the next Tab goes on from here. */}
      <h1 id="headline" tabIndex={-1} className={clsx("display scroll-mt-20 text-ink outline-none", full ? "text-[44px] leading-[1.02] tracking-[-0.01em] sm:text-[64px]" : "text-[24px] leading-7")}>{full ? "Every season, one scale" : theirs ? "How lucky a fan they’ve been" : "How lucky a fan you’ve been"}</h1>
      {full ? (
        <p className="mt-4 max-w-[36rem] text-pretty text-[18px] leading-7 text-ink-2">{intro}</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="text-[15px] leading-6 text-ink-2">{years(state)} · {on.map((t) => t.nick).join(", ") || "no teams counted"}</p>
          <button
            ref={toggle}
            type="button"
            aria-expanded={view === "open"}
            aria-controls="controls"
            onClick={() => onView(view === "open" ? "line" : "open")}
            className="flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-[10px] border border-line-2 bg-card px-3 text-[14px] font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-raised active:scale-[0.98]"
          >
            {view === "open" ? <><Check size={16} strokeWidth={1.5} /> Done</> : <><Pencil size={16} strokeWidth={1.5} /> Change years or teams</>}
          </button>
        </div>
      )}
      <div id="controls" hidden={view === "line"} className={clsx("boot-years", full ? "mt-10" : "mt-6")}>
        {view !== "line" && (
          <>
            <div className="grid gap-x-16 gap-y-10 lg:grid-cols-2">{children}</div>
            {picked.length > 0 && (
              <button
                type="button"
                onClick={finish}
                className="mt-8 flex h-11 items-center gap-2 rounded-[10px] bg-ink px-5 text-[15px] font-medium text-bg transition-[transform,opacity] duration-150 active:scale-[0.98] max-sm:w-full max-sm:justify-center"
              >
                {full ? <>Show my Fandex <ArrowRight size={16} strokeWidth={1.5} /></> : "Done"}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
