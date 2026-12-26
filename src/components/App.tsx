"use client";

import clsx from "clsx";
import { ArrowLeft, Moon, SlidersHorizontal, Sun } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import raw from "@/data/data.json";
import { teamAccent } from "@/lib/color";
import { bounds, compute, curveSteps, seasonLabel, summarize } from "@/lib/engine";
import { cameFrom, oldLink, shareLinks } from "@/lib/share";
import { defaults, encode, hasTeams, hasView, open, reduce, save, serialize, stored, toOptions, visible } from "@/lib/state";
import type { Picks, State, Tab } from "@/lib/state";
import { LEAGUES } from "@/lib/types";
import type { BirthYear, Dataset, League, Options } from "@/lib/types";
import { uncounted } from "@/lib/uncounted";
import { Curve } from "./Curve";
import { EmptyShoe } from "./Horseshoe";
import { LinkBar } from "./LinkBar";
import { Rankings } from "./Rankings";
import { Scorecard } from "./Scorecard";
import { Seasons } from "./Seasons";
import { Setup } from "./Setup";
import type { SetupView } from "./Setup";
import { TeamPicker } from "./TeamPicker";
import { ThisSeason, ThisSeasonLine, useThisSeason } from "./ThisSeason";
import { SetupWait, Welcome } from "./Welcome";
import { Tune } from "./Tune";
import { EASE, IconButton, Logo, ThemeContext, Wordmark } from "./ui";
import { YearDial } from "./YearDial";

const data = raw as unknown as Dataset;
const { min: MIN, max: MAX } = bounds(data);
const DEFAULT = JSON.stringify(toOptions(defaults(MAX), MIN, MAX));
const THEME_KEY = "fandex:theme";
/** Pause after the last change before the address and the saved copy are written, in ms. */
const SETTLE = 250;
// The map is a third of the data on this page and only one tab draws it, so it comes when it is wanted.
const loadCities = () => import("./Cities").then((m) => m.Cities, () => MapMissing);
const Cities = dynamic(loadCities, { loading: () => <div className="aspect-[4/3] rounded-[16px] border border-line bg-card lg:mr-[364px]" /> });

function MapMissing() {
  return <p className="py-12 text-center text-[14px] text-ink-2">The map didn’t load. Reload the page to try again</p>;
}

/** Leagues with data, in display order. */
const AVAILABLE = LEAGUES.filter((l) => data.leagues[l]);

const TABS: { value: Tab; label: string }[] = [
  { value: "rankings", label: "Rankings" },
  { value: "seasons", label: "Every season" },
  { value: "cities", label: "Cities" },
];

function list(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function App() {
  const [session, dispatch] = useReducer(reduce, null, () => ({ mine: defaults(MAX), link: null, showing: "mine" as const, chosen: false }));
  const state = visible(session);
  const [ready, setReady] = useState(false);
  /** True when the visitor is not the default fan the page was sent with. */
  const [own, setOwn] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  const [tuning, setTuning] = useState(false);
  const [welcome, setWelcome] = useState(false);
  /** How many times the visitor has gone back into the setup from their result. 0 while it is still the first visit's. */
  const [returns, setReturns] = useState(0);
  /** The headline and controls fold into a line once there is a team. With none, they are always out in full. */
  const [setup, setSetup] = useState<SetupView>("line");
  const view = hasTeams(state) ? setup : "full";

  /** The friend whose result the visitor came from, and whether the setup should now lead back to them. */
  const [friend, setFriend] = useState<string | null>(null);
  const [back, setBack] = useState(false);
  // A link can hold two fans, each with a slash in the path.
  const friends = friend && friend.split("/").length > 2 ? "friends’" : "friend’s";

  /** What this browser's saved copy says, so it is only written when the visitor changes something. */
  const written = useRef("");

  // The server renders the default view; the visitor's own link or last visit takes over on load.
  // Before the browser paints, so the default fan is never seen in place of the right one.
  useLayoutEffect(() => {
    const kept = stored();
    const session = open(window.location.search, kept ?? null, defaults(MAX), data, MIN, MAX);
    // Somebody else's result has a page of its own. One with nothing to count yet stays here, where the card says why.
    const seen = visible(session);
    const page = kept === undefined ? null : oldLink(window.location.search, session);
    if (page && (!hasTeams(seen) || summarize(compute(data, toOptions(seen, MIN, MAX)), Object.values(seen.picks).filter((k): k is string => !!k)))) {
      return window.location.replace(page);
    }
    written.current = serialize(session, MAX);
    dispatch({ type: "open", session });
    /* eslint-disable react-hooks/set-state-in-effect */
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    // A first visit with no shared link gets the short setup; a shared link shows what was shared.
    if (kept === null && !hasView(window.location.search)) setWelcome(true);
    // "What's yours?" on a friend's result leads here, to the setup for anyone who has no teams yet.
    const vs = cameFrom(window.location.search);
    if (vs) { setFriend(vs); if (!hasTeams(visible(session))) setWelcome(true); }
    setOwn(JSON.stringify(toOptions(visible(session), MIN, MAX)) !== DEFAULT || hasTeams(visible(session)));
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useLayoutEffect(() => {
    if (ready) delete document.documentElement.dataset.boot;
  }, [ready]);

  // The address and the saved copy follow a moment after the last change, not during a drag:
  // Safari refuses more than 100 address updates in ten seconds.
  useEffect(() => {
    if (!ready || (session.showing === "mine" && !session.chosen)) return;
    const t = setTimeout(() => {
      const url = `${window.location.pathname}${encode(visible(session), MAX)}`;
      if (url !== window.location.pathname + window.location.search) {
        try { window.history.replaceState(null, "", url); } catch { /* the browser refused: the next change tries again */ }
      }
    }, SETTLE);
    return () => clearTimeout(t);
  }, [session, ready]);
  useEffect(() => {
    if (!ready || serialize(session, MAX) === written.current) return;
    const t = setTimeout(() => {
      written.current = serialize(session, MAX);
      save(session, MAX);
    }, SETTLE);
    return () => clearTimeout(t);
  }, [session, ready]);

  // Set up, and saved first: on to the two results side by side.
  useEffect(() => {
    if (!back || !friend || !hasTeams(session.mine)) return;
    save(session, MAX);
    window.location.replace(`/r/${friend}`);
  }, [back, friend, session]);

  const set = useCallback((patch: Partial<State>) => dispatch({ type: "edit", patch }), []);

  const finishWelcome = (finished: boolean) => {
    setWelcome(false);
    // Closing it after coming back keeps what is there: the changes are already on the page behind it.
    if (!finished && returns) return;
    // Closing the setup counts as a visit, so it does not come back; from a link, it leads back to the link.
    if (!finished) { save(session, MAX); dispatch({ type: "link" }); }
    if (finished && friend) setBack(true);
    if (finished) { setSetup("line"); window.scrollTo({ top: 0, behavior: "instant" }); }
  };

  const goBack = () => { setReturns((n) => n + 1); setSetup("line"); setWelcome(true); };

  // The setup is gone and nothing on the page has the focus: carry on from the headline. Runs after the dialog has closed.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !welcome) document.getElementById("headline")?.focus({ preventScroll: true });
    wasOpen.current = welcome;
  }, [welcome]);

  // A first team picked on the page leaves everything where it is, so the next one can be picked too.
  const pick = (picks: Picks) => {
    if (view === "full") setSetup("full");
    set({ picks });
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch { /* storage blocked */ }
  };

  const picks = useMemo(() => LEAGUES.map((l) => state.picks[l]).filter((k): k is string => !!k), [state.picks]);

  const lead = picks.length ? data.teams.find((t) => t.key === picks[0]) : undefined;
  const accent = state.teamColors && lead ? teamAccent(lead.color, lead.alt, theme === "dark") : null;
  const style = accent ? ({ "--accent": accent.accent, "--accent-ink": accent.ink } as React.CSSProperties) : undefined;

  const counted = useMemo(() => AVAILABLE.filter((l) => !state.off.includes(l)), [state.off]);
  // Copy that names the leagues is built from the data, so it stays true as leagues are added or switched off.
  const starts = counted.map((l) => ({ l, y: data.leagues[l]!.seasons[0].y })).sort((a, b) => a.y - b.y);
  const allTimeNote = starts.length ? `Every season on record: ${list(starts.map((s) => `${s.l} from ${s.y}`))}` : "";
  const NUMBER = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  const intro = `${(NUMBER[AVAILABLE.length] ?? String(AVAILABLE.length)).replace(/^./, (c) => c.toUpperCase())} North American pro leagues, from baseball in ${MIN} to today, scored so a baseball dynasty and a hockey dynasty can be compared. Set your years and pick your teams to see how good you’ve had it`;
  const live = LEAGUES.flatMap((l) => {
    const s = data.leagues[l]?.seasons.at(-1);
    return s?.live ? [`${l} ${seasonLabel(l, s.y)}`] : [];
  });
  const liveNote = live.length ? `Under way now: ${list(live)}. Unfinished seasons are left out unless you switch this on` : "No season is in progress right now";

  return (
    <ThemeContext.Provider value={theme}>
      <MotionConfig reducedMotion="user">
        <div style={style} className="min-h-dvh">
          <header className="sticky top-0 z-30 border-b border-line bg-bg">
            <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 sm:px-8">
              <div className="flex items-center gap-1">
                {ready && session.showing === "mine" && hasTeams(state) && (
                  <span className="-ml-2"><IconButton label="Back to your teams and birth year" onClick={goBack}><ArrowLeft size={20} strokeWidth={1.5} /></IconButton></span>
                )}
                {/* Holds the arrow's place while a saved result loads, so the name does not move. */}
                {!ready && <span aria-hidden className="boot-card -ml-2 size-9" />}
                <a href="#top" aria-label="Fandex, back to top"><Wordmark /></a>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTuning(true)}
                  className="flex h-9 items-center gap-2 rounded-[10px] px-3 text-[14px] text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-ink active:scale-[0.98]"
                >
                  <SlidersHorizontal size={16} strokeWidth={1.5} /> Scoring
                </button>
                <IconButton label={theme === "dark" ? "Switch to light" : "Switch to dark"} onClick={toggleTheme}>
                  {theme === "dark" ? <Sun size={18} strokeWidth={1.5} /> : <Moon size={18} strokeWidth={1.5} />}
                </IconButton>
              </div>
            </div>
          </header>

          <main id="top" className="mx-auto max-w-[1280px] px-4 pb-24 sm:px-8">
            {session.showing === "link" && (
              <div className="pt-4">
                <LinkBar
                  hasOwn={hasTeams(session.mine)}
                  changed={!!session.changed}
                  onOwn={() => { if (!hasTeams(session.mine)) { setReturns(0); setWelcome(true); } dispatch({ type: "mine" }); setSetup("line"); }}
                  onKeep={() => dispatch({ type: "keep" })}
                />
              </div>
            )}
            {friend && !back && (!hasTeams(state) ? (
              <p className="pt-4 text-[15px] leading-6 text-ink-2">Pick your teams to see them next to your {friends}</p>
            ) : (
              <p className="pt-4 text-[15px] leading-6"><a href={`/r/${friend}`} className="font-medium text-ink underline decoration-line-2 underline-offset-4 transition-colors duration-150 hover:decoration-ink">See it next to your {friends}</a></p>
            ))}
            {!ready && <><Waiting /><SetupWait /></>}
            <div className="boot-page">
            <Setup view={view} onView={setSetup} state={state} teams={data.teams} intro={intro} theirs={session.showing === "link"}>
              <YearDial state={state} set={set} min={MIN} max={MAX} allTimeNote={allTimeNote} />
              <TeamPicker teams={data.teams} leagues={AVAILABLE} picks={state.picks} onChange={pick} />
            </Setup>

            {/* The page as sent shows the default fan. Someone else gets a fresh board rather than that one changed under them.
                It stays out of sight behind the setup, which would otherwise give the result away. */}
            <div className={clsx("boot-years", welcome && !returns && "invisible")}>
            <Board onTune={() => setTuning(true)} key={own ? "own" : "sent"} whole={!own} state={state} set={set} picks={picks} counted={counted} theirs={session.showing === "link"} />
            </div>
            </div>
          </main>

          <Welcome key={returns} returning={returns > 0} open={welcome} teams={data.teams} leagues={AVAILABLE} state={state} set={set} min={MIN} max={MAX} friends={friend ? friends : null} onDone={finishWelcome} />
          <Tune open={tuning} onClose={() => setTuning(false)} state={state} set={set} liveNote={liveNote} leagues={AVAILABLE} />
        </div>
      </MotionConfig>
    </ThemeContext.Provider>
  );
}

/** Stands in for the result, at its size, while the visitor's own is on its way. See lib/boot.ts. */
function Waiting() {
  return (
    <div className="boot-card" aria-hidden>
      <div className="pb-6 pt-6 sm:pt-8">
        <div className="display text-[24px] leading-7 text-ink">How lucky a fan you’ve been</div>
        <div className="mt-3 h-5 w-64 max-w-full rounded-[4px] bg-raised" />
      </div>
      <div className="h-[1100px] rounded-[16px] border border-line bg-card p-6 md:h-[720px] md:p-8">
        <div className="flex h-9 items-center"><div className="h-5 w-32 rounded-[4px] bg-raised" /></div>
        <EmptyShoe className="mt-3 block h-auto w-full max-md:-mx-4 max-md:w-[calc(100%+32px)] md:mt-2 md:max-w-[460px]" />
      </div>
    </div>
  );
}

/** Work on the chart stops this often, in ms, so that a slider never waits for it. */
const SLICE = 10;

/** The birth-year chart, worked out a few years at a time. The last one stays up until the next is whole. */
function useCurve(key: (Pick<Options, "leagues" | "weights" | "halfLife" | "includeLive" | "excludeInactive"> & { picks: string[] }) | null): BirthYear[] {
  const [points, setPoints] = useState<BirthYear[]>([]);
  useEffect(() => {
    if (!key?.picks.length) return;
    const { picks, ...scoring } = key;
    const steps = curveSteps(data, { from: MIN, to: MAX, ...scoring }, picks, MIN, MAX);
    let timer = setTimeout(function work() {
      const until = performance.now() + SLICE;
      while (performance.now() < until) {
        const { done, value } = steps.next();
        if (done) return setPoints(value);
      }
      timer = setTimeout(work);
    });
    return () => clearTimeout(timer);
  }, [key]);
  return points;
}

/** Everything worked out from the years and teams: the result, then the tabs. */
function Board({ state, set, picks, counted, whole, theirs, onTune }: {
  state: State;
  set: (patch: Partial<State>) => void;
  picks: string[];
  /** Leagues that are scored, in display order. */
  counted: League[];
  /** True for the page as sent, which arrives with everything on it. */
  whole: boolean;
  /** The teams came from someone's link, so the words are about them. */
  theirs: boolean;
  /** Opens Scoring. */
  onTune: () => void;
}) {
  const options = useMemo(() => toOptions(state, MIN, MAX), [state]);
  const deferred = useDeferredValue(options);
  const result = useMemo(() => compute(data, deferred), [deferred]);
  const fan = useMemo(() => summarize(result, picks), [result, picks]);

  const season = useThisSeason({ data, options: deferred, result, fan, picks, born: state.mode === "birth" });

  // Teams can be picked and still give no number, such as in a year with no finished season yet.
  const empty = fan ? null : uncounted(data, picks, deferred);

  // The result is painted first. The chart and the tabs, which take longer, follow right behind it.
  const rest = useDeferredValue(true, whole);

  // The birth-year curve does not depend on the dial, so dragging the dial never recomputes it.
  const charted = state.mode === "birth";
  const curveKey = useDeferredValue(useMemo(() => ({ picks: charted ? picks : [], leagues: counted, weights: state.weights, halfLife: state.halfLife, includeLive: state.includeLive, excludeInactive: !state.includeInactive }), [charted, picks, counted, state.weights, state.halfLife, state.includeLive, state.includeInactive]));
  const points = useCurve(rest ? curveKey : null);

  // Every title your teams have won, so the birth-year chart can count the ones another birthday would have seen.
  const titleYears = useMemo(() => picks.flatMap((key) => {
    const team = data.teams.find((t) => t.key === key);
    if (!team || state.off.includes(team.league) || (team.inactive && !state.includeInactive)) return [];
    return data.leagues[team.league]!.seasons
      .filter((s) => (state.includeLive || !s.live) && (s.champ === key || s.also?.some((a) => a.champ === key)))
      .map((s) => s.y);
  }), [picks, state.off, state.includeInactive, state.includeLive]);

  const eraLabel = state.mode === "all" ? "all time" : state.mode === "custom" ? `${options.from} to ${options.to}` : `since ${options.from}`;
  const top = result.teams[0];
  const bottom = result.teams[result.teams.length - 1];

  return (
    <>
      <div id="card" className="grid scroll-mt-20 gap-6">
        {fan ? (
          <>
            <Scorecard result={result} fan={fan} eraLabel={eraLabel} born={charted ? deferred.from : null} theirs={theirs} onTune={onTune} links={shareLinks(state)} now={theirs ? null : <ThisSeasonLine rows={season} fan={fan} born={charted} />} />
            {!theirs && <ThisSeason data={data} live={deferred.includeLive} fan={fan} rows={season} born={charted} />}
            {charted && points.length > 1 && (
              <Curve points={points} current={state.year} index={fan.index} titleYears={titleYears} theirs={theirs} />
            )}
          </>
        ) : (
          <section className="flex flex-col items-start gap-6 rounded-[16px] border border-line bg-card p-6 md:flex-row md:items-center md:justify-between md:p-8">
            <div>
              <h2 className="text-[20px] font-medium leading-7 text-ink">{empty?.title ?? "Pick a team to get your number"}</h2>
              <p className="mt-1 text-[15px] text-ink-2">{empty?.line ?? "One is enough. Add a team in each league you follow for the full picture"}</p>
              {empty?.year && state.mode === "birth" && (
                <button type="button" onClick={() => set({ year: empty.year })} className="mt-4 h-11 rounded-[10px] bg-ink px-5 text-[15px] font-medium text-bg transition-[transform,opacity] duration-150 active:scale-[0.98]">
                  Try {empty.year}
                </button>
              )}
            </div>
            {top && bottom && (
              <div className="flex flex-wrap gap-x-10 gap-y-4">
                {[{ s: top, label: `Best team to follow ${eraLabel}` }, { s: bottom, label: "Worst" }].map(({ s, label }) => (
                  <div key={label} className="flex items-center gap-3">
                    <Logo team={s.team} size={40} />
                    <div>
                      <div className="text-[13px] leading-5 text-ink-3">{label}</div>
                      <div className="text-[15px] leading-5 text-ink">{s.team.name}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {rest && <section className="mt-16" aria-label="Explore">
        <div role="tablist" aria-label="Views" className="flex gap-6 border-b border-line">
          {TABS.map((t) => {
            const active = state.tab === t.value;
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => set({ tab: t.value })}
                onPointerEnter={t.value === "cities" ? loadCities : undefined}
                onFocus={t.value === "cities" ? loadCities : undefined}
                className={clsx("relative h-11 text-[15px] transition-colors duration-150", active ? "font-medium text-ink" : "text-ink-2 hover:text-ink")}
              >
                {t.label}
                {active && <motion.span layoutId="tab-line" className="absolute inset-x-0 -bottom-px h-[2px] bg-ink" transition={{ duration: 0.3, ease: EASE }} />}
              </button>
            );
          })}
          <span className="num ml-auto hidden self-center text-[12px] text-ink-3 sm:block">
            {result.teams.length} teams · {eraLabel}
          </span>
        </div>
        {/* Tabs fade in when switched, never on arrival: the page has to be readable before any script runs. */}
        <AnimatePresence initial={false}>
        <motion.div key={state.tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ display: "none", transition: { duration: 0 } }} transition={{ duration: 0.3, ease: EASE }} className="pt-6">
          {state.tab === "rankings" && <Rankings result={result} picks={picks} leagues={counted} includeInactive={state.includeInactive} onIncludeInactive={(v) => set({ includeInactive: v })} />}
          {state.tab === "seasons" && <Seasons result={result} picks={picks} leagues={counted} />}
          {state.tab === "cities" && <Cities result={result} picks={picks} />}
        </motion.div>
        </AnimatePresence>
      </section>}
    </>
  );
}
