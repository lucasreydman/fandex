"use client";

import { ArrowLeft, ArrowRight, Dices } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { randomPicks } from "@/lib/fan";
import type { Picks, State } from "@/lib/state";
import { MORE } from "@/lib/types";
import type { League, Team } from "@/lib/types";
import { TeamBrowser } from "./TeamPicker";
import type { PickerView } from "./TeamPicker";
import { EASE, Logo, Wordmark } from "./ui";
import { typedYear, YearEntry, YearWait } from "./YearDial";

const SHEET = "w-[min(920px,calc(100vw-24px))] rounded-[16px] border border-line bg-card p-0 text-ink shadow-[var(--shadow)]";
const HEIGHT = "flex h-[min(700px,calc(100dvh-32px))] flex-col";
const BAR = "flex h-14 shrink-0 items-center justify-between border-b border-line px-6 max-sm:px-4 [@media(max-height:520px)]:h-11";
const STEP1 = "flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4 pt-5 text-center max-[359px]:pb-2 max-[359px]:pt-4 sm:px-10 sm:py-6 sm:[justify-content:safe_center] [@media(max-height:520px)]:py-3";
const ASK = "display text-[27px] leading-[1.05] max-[359px]:text-[22px] text-ink sm:text-[44px] [@media(max-height:520px)]:text-[28px]";
const WHY = "mx-auto mt-2 max-w-[32rem] text-balance text-[15px] leading-[22px] text-ink-2 max-[359px]:hidden [@media(max-height:520px)]:hidden";
const ENTRY = "mt-4 flex min-h-0 flex-1 flex-col max-[359px]:mt-2 sm:mt-5 sm:flex-none [@media(max-height:520px)]:mt-2";
const ADDS = "Fandex adds up every season your teams have played since. ";
const LATER = "You can switch to all time or any span of years afterwards";
const beside = (friends: string) => `Then you’ll see your result side by side with your ${friends}`;

/** The first question's sheet, still blank, for as long as the page is loading. lib/boot.ts decides whether it shows. */
export function SetupWait() {
  return (
    <div className="boot-setup fixed inset-0 z-50 place-items-center bg-black/35">
      {/* As wide and tall as a browser lets a dialog be, so that the real one lands exactly on it. */}
      <div className={`${SHEET} max-h-[calc(100%-6px-2em)] max-w-[calc(100%-6px-2em)] overflow-hidden`}>
        <div className={HEIGHT}>
        <div className={BAR}><Wordmark /></div>
        <div className={STEP1}>
          <p className={ASK}>What year were you born</p>
          <p className={WHY}>{ADDS}<span className="boot-new">{LATER}</span><span className="boot-friend">{beside("friend’s")}</span></p>
          <div className={ENTRY}><YearWait /></div>
        </div>
        {/* The room of the buttons. */}
        <div className="h-[69px] shrink-0 sm:h-[77px]" />
        </div>
      </div>
    </div>
  );
}

/**
 * First-visit setup: a birth year, which starts empty, then teams league by league, then straight to
 * the scorecard. Any league can be skipped, and picking a city fills them all.
 * The sheet keeps one size throughout, so moving between steps never makes it jump.
 */
export function Welcome({
  open, returning, teams, leagues, state, set, min, max, friends, onDone,
}: {
  open: boolean;
  /** Reopened from a result: it starts on the teams, with the birth year already filled in one step back. */
  returning: boolean;
  teams: Team[];
  leagues: League[];
  state: State;
  set: (patch: Partial<State>) => void;
  min: number;
  max: number;
  /** "friend’s", when the setup leads back to a friend's result. */
  friends: string | null;
  /** finished is true when the visitor picked something, false when they chose to browse. */
  onDone: (finished: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<1 | 2>(returning ? 2 : 1);
  const [view, setView] = useState<PickerView>("NFL");
  const [typed, setTyped] = useState(returning && state.mode === "birth" ? String(state.year) : "");
  // Set after going down the whole line without picking anyone.
  const [nobody, setNobody] = useState(false);
  const year = typedYear(typed, min, max);
  const byKey = useMemo(() => new Map(teams.map((t) => [t.key, t])), [teams]);
  const chosen = leagues.map((l) => state.picks[l]).filter(Boolean) as string[];

  // Before the browser paints, so there is no gap after the stand-in.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Not the search box when it opens on the teams: a phone would put its keyboard over them.
      d.querySelector<HTMLElement>(returning ? "h2" : "input")?.focus({ preventScroll: true });
    }
    if (!open && d.open) d.close();
  }, [open, returning]);

  // Escape counts as "just browse", or as "close" after coming back.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onCancel = (e: Event) => { e.preventDefault(); onDone(false); };
    d.addEventListener("cancel", onCancel);
    return () => d.removeEventListener("cancel", onCancel);
  }, [onDone]);

  const next = () => {
    if (year === null) return;
    set({ mode: "birth", year });
    setStep(2);
  };
  // With a keyboard, step 2 starts in the search box. On a touch screen that would open the phone's keyboard over the logos, so the heading takes the focus.
  const arrive = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const typing = window.matchMedia("(pointer: fine)").matches ? el.parentElement?.querySelector("input") : null;
    (typing ?? el.querySelector("h2"))?.focus({ preventScroll: true });
  }, []);
  const hint = nobody && !chosen.length
    ? "Pick at least one team to get your number"
    : view !== "city" && MORE.includes(view)
      ? "The rest are optional. Add any you follow"
      : "One per league. Skip any you don’t follow, or pick your city to take them all";
  // On a phone the teams picked take the hint's second line, so it says the same in one.
  const shortHint = !chosen.length ? hint : view !== "city" && MORE.includes(view) ? "The rest are optional" : "Skip any you don’t follow";

  const primary = "flex h-11 items-center gap-2 whitespace-nowrap rounded-[10px] bg-ink px-5 max-sm:px-4 text-[15px] font-medium text-bg transition-[transform,opacity] duration-150 active:scale-[0.98] disabled:opacity-40";
  const quiet = "flex h-11 items-center gap-2 whitespace-nowrap rounded-[10px] px-3 text-[14px] max-sm:px-2 text-ink-2 transition-colors duration-150 hover:bg-raised hover:text-ink";

  return (
    <dialog
      ref={ref}
      aria-label="Set up Fandex"
      className={`at-once m-auto ${SHEET}`}
    >
      <div className={HEIGHT}>
        <div className={BAR}>
          <Wordmark />
          <span className="num text-[12px] text-ink-3">Step {step} of 2</span>
        </div>

        <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: step === 2 ? 24 : -24 }}
          animate={{ opacity: 1, x: 0, transition: { duration: 0.28, ease: EASE } }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
        {step === 1 ? (
          <div className={STEP1}>
            <h2 className={ASK}>What year were you born</h2>
            <p className={WHY}>{ADDS}{friends ? beside(friends) : LATER}</p>
            <div className={ENTRY}>
              <YearEntry text={typed} onText={setTyped} onEnter={next} min={min} max={max} label="Birth year" />
            </div>
          </div>
        ) : (
          <>
            <div ref={arrive} className="[@media(max-height:520px)]:sr-only px-4 pb-2 pt-4 sm:px-10 sm:pb-4 sm:pt-6">
              <h2 tabIndex={-1} className="display text-[34px] leading-[1.05] text-ink outline-none sm:text-[44px]">Who do you root for</h2>
              {/* As tall as it gets from the start, so a first pick never moves the leagues below. */}
              <div className="mt-2 flex min-h-[54px] flex-col gap-x-4 gap-y-1 sm:mt-3 sm:min-h-16 sm:flex-row sm:items-center sm:flex-wrap sm:content-start sm:gap-y-2 lg:min-h-8">
                <p role="status" className="text-[15px] leading-[22px] text-ink-2">
                  <span className="sm:hidden">{shortHint}</span><span className="max-sm:hidden">{hint}</span>
                </p>
                {chosen.length > 0 && (
                  <span role="img" aria-label={`Picked: ${chosen.map((k) => byKey.get(k)!.name).join(", ")}`} className="flex items-center gap-1 sm:gap-2">
                    {chosen.map((k) => (
                      <motion.span key={k} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3, ease: EASE }}>
                        <Logo team={byKey.get(k)!} size={28} />
                      </motion.span>
                    ))}
                  </span>
                )}
              </div>
            </div>
            <TeamBrowser
              teams={teams}
              leagues={leagues}
              picks={state.picks}
              onChange={(p: Picks) => set({ picks: p })}
              view={view}
              setView={setView}
              onComplete={(p) => {
                if (leagues.some((l) => p[l])) return onDone(true);
                // Every league skipped: say so and start the line again.
                setNobody(true);
                setView(leagues[0]);
              }}
              className="min-h-0 flex-1 border-t border-line"
            />
          </>
        )}
        </motion.div>
        </AnimatePresence>

        <div className="flex shrink-0 items-center justify-between gap-1 border-t border-line px-3 py-3 sm:gap-2 sm:px-6 sm:py-4 [@media(max-height:520px)]:py-2">
          {step === 1 ? (
            <>
              <button type="button" className={quiet} onClick={() => onDone(false)}>{returning ? "Close" : "Just browse"}</button>
              <div className="flex items-center gap-1 sm:gap-2">
                <button type="button" className={quiet} onClick={() => { set({ mode: "all" }); setStep(2); }}>Use all time</button>
                <button type="button" className={primary} disabled={year === null} onClick={next}>
                  Next <ArrowRight size={16} strokeWidth={1.5} className="max-[374px]:hidden" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Back" className={`${quiet} max-sm:w-11 max-sm:justify-center`} onClick={() => setStep(1)}>
                  <ArrowLeft size={16} strokeWidth={1.5} /> <span className="max-sm:hidden">Back</span>
                </button>
                <button type="button" className={quiet} onClick={() => set({ picks: randomPicks(teams, leagues) })}>
                  <Dices size={16} strokeWidth={1.5} className="max-[374px]:hidden" /> Random
                </button>
              </div>
              <button type="button" className={primary} disabled={!chosen.length} onClick={() => onDone(true)}>
                {!chosen.length ? "Pick a team" : friends ? "Compare us" : "Show my Fandex"} {chosen.length > 0 && <ArrowRight size={16} strokeWidth={1.5} className="max-[374px]:hidden" />}
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
