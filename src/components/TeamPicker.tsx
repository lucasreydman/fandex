"use client";

import clsx from "clsx";
import { ArrowLeft, ArrowRight, Check, Dices, MapPin, Plus, Search, Undo2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cityPicks, randomPicks } from "@/lib/fan";
import { LEAGUE_MARK } from "@/lib/leagues";
import { searchCities, searchTeams } from "@/lib/search";
import type { Hit } from "@/lib/search";
import { EMPTY_PICKS } from "@/lib/state";
import type { Picks } from "@/lib/state";
import { CORE, MORE } from "@/lib/types";
import type { League, Team } from "@/lib/types";
import { EASE, LeagueLabel, LeagueMark, Logo, Segmented } from "./ui";

export type PickerView = League | "city";

/**
 * League tabs, search and the logo grid. Shared by the picker sheet and the
 * first-visit setup. Picking a team, or skipping a league, moves on to the next
 * league down the line that still needs one; onComplete fires after the last.
 * Picking a city fills every league at once and finishes, unless the city has
 * more than one team in a league: then it asks which one is yours.
 */
export function TeamBrowser({
  teams, leagues, picks, onChange, view, setView, onComplete, confirm = false, trailing, className,
}: {
  teams: Team[];
  /** Leagues that have data, in display order. */
  leagues: League[];
  picks: Picks;
  onChange: (p: Picks) => void;
  view: PickerView;
  setView: (v: PickerView) => void;
  /** Called with the picks as they stand, which the caller's own state may not have caught up with yet. */
  onComplete?: (picks: Picks) => void;
  /** There are teams to lose, so a city that has to be asked about changes nothing until Done. */
  confirm?: boolean;
  trailing?: ReactNode;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const tabs = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // Which way the next league slides in: forward down the line, or back.
  const [dir, setDir] = useState(1);
  // The city being asked about, when it has rival teams.
  const [asking, setAsking] = useState<string | null>(null);
  const [draft, setDraft] = useState<Picks | null>(null);
  const answers = draft ?? picks;
  const answer = confirm ? setDraft : onChange;
  // Whether more leagues sit off to the right of the row.
  const [moreTabs, setMoreTabs] = useState(false);
  const metros = useMemo(() => {
    const m = new Map<string, Team[]>();
    for (const t of teams) if (!t.inactive) m.set(t.metro, [...(m.get(t.metro) ?? []), t]);
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [teams]);

  const searching = !!query.trim();
  // A search looks past the open league, so typing any team finds it.
  const list: Hit[] = useMemo(() => {
    if (view === "city") return [];
    if (query.trim()) return searchTeams(teams.filter((t) => leagues.includes(t.league)), query, view);
    return teams.filter((t) => t.league === view).sort((a, b) => Number(!!a.inactive) - Number(!!b.inactive) || a.nick.localeCompare(b.nick)).map((team) => ({ team }));
  }, [teams, leagues, view, query]);
  const cityList = useMemo(() => (view === "city" ? searchCities(metros, query) : []), [metros, view, query]);
  const rivals = useMemo(() => {
    const own = asking && metros.find(([name]) => name === asking)?.[1];
    return own ? cityPicks(own, leagues) : null;
  }, [asking, metros, leagues]);
  const place = (v: PickerView) => (v === "city" ? leagues.length : leagues.indexOf(v));
  // What had the focus is about to go, so hand it to the list: the next Tab lands on the first choice there.
  const keepFocus = () => { if (body.current?.contains(document.activeElement)) body.current.focus({ preventScroll: true }); };
  const go = (v: PickerView) => { keepFocus(); setDir(place(v) >= place(view) ? 1 : -1); setView(v); setQuery(""); setAsking(null); setDraft(null); if (draft && v !== "city") onChange(draft); };

  // On a narrow screen the league row scrolls, so keep the current league in sight; each league starts at the top of its list.
  useEffect(() => {
    tabs.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
    body.current?.scrollTo({ top: 0 });
  }, [view, asking, query]);

  useEffect(() => {
    const row = tabs.current?.querySelector('[role="radiogroup"]');
    if (!row) return;
    const look = () => setMoreTabs(row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
    const size = new ResizeObserver(look);
    size.observe(row);
    row.addEventListener("scroll", look, { passive: true });
    return () => { size.disconnect(); row.removeEventListener("scroll", look); };
  }, []);

  /** On to the next league after this one that has no team yet, or finish when there is none. */
  const advance = (from: League, next: Picks) => {
    const todo = leagues.slice(leagues.indexOf(from) + 1).find((l) => !next[l]);
    if (todo) go(todo);
    else onComplete?.(next);
  };

  /** Clicking your own team again lets it go; Enter in the search box only ever picks. */
  const choose = (t: Team, keep = false) => {
    const next = { ...picks, [t.league]: picks[t.league] === t.key && !keep ? null : t.key };
    onChange(next);
    if (!next[t.league]) return;
    if (t.league === view) advance(t.league, next);
    // Found through search from another league: take it, and carry on with this one.
    else { keepFocus(); setQuery(""); }
  };

  const chooseCity = (name: string, ts: Team[]) => {
    const { picks: next, ask } = cityPicks(ts, leagues);
    if (!ask.length) { onChange(next); return onComplete?.(next); }
    answer(next);
    keepFocus();
    setDir(1);
    setQuery("");
    setAsking(name);
  };

  const enter = () => {
    if (!searching) return;
    if (view === "city") { if (cityList[0]) chooseCity(...cityList[0]); }
    else if (list[0]) choose(list[0].team, true);
  };

  const tile = ({ team: t, was }: Hit, first: boolean) => {
    const on = picks[t.league] === t.key;
    return (
      <button
        key={t.key}
        type="button"
        aria-pressed={on}
        onClick={() => choose(t)}
        className={clsx(
          "flex min-h-[96px] flex-col items-center justify-start gap-2 rounded-[8px] px-1 py-3 transition-[background-color,transform] duration-150 active:scale-[0.97]",
          // The first match is the one Enter takes.
          on ? "bg-raised ring-1 ring-ink" : first ? "bg-raised ring-1 ring-line-2" : "hover:bg-raised",
        )}
      >
        <Logo team={t} size={40} />
        <span className="w-full text-balance break-words text-center text-[12px] leading-4 text-ink-2">
          {t.nick}
          {t.league !== view && <span className="block text-ink-3">{t.league}</span>}
          {was && <span className="block text-ink-3">was {was}</span>}
          {t.inactive && <span className="block text-ink-3">inactive</span>}
        </span>
      </button>
    );
  };

  const league = view === "city" ? null : view;
  const isLast = !!league && !leagues.slice(leagues.indexOf(league) + 1).some((l) => !picks[l]);

  return (
    <div className={clsx("flex min-h-0 flex-col", className)}>
      {/* One row that never wraps: the leagues scroll sideways when they don't fit, and the city shortcut and close button stay put. */}
      <div className="flex items-center gap-2 px-4 pt-4">
        <div ref={tabs} className={clsx("flex min-w-0 flex-1", moreTabs && "[mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)]")}>
          <Segmented<PickerView>
            label="League"
            size="sm"
            value={view}
            onChange={go}
            options={leagues.map((l) => ({
              value: l as PickerView,
              label: (
                <span className="flex items-center gap-1.5">
                  <LeagueMark league={l} size={16} />
                  {l}
                  {picks[l] && <span className="size-[5px] rounded-full bg-accent" />}
                </span>
              ),
            }))}
          />
        </div>
        <button
          type="button"
          aria-pressed={view === "city"}
          onClick={() => go("city")}
          className={clsx(
            "flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 text-[13px] font-medium transition-[background-color,border-color,color] duration-150",
            view === "city" ? "border-ink bg-raised text-ink" : "border-line-2 text-ink-2 hover:bg-raised hover:text-ink",
          )}
        >
          <MapPin size={15} strokeWidth={1.5} /> <span className="max-sm:hidden">By city</span><span className="sm:hidden">City</span>
        </button>
        {trailing}
      </div>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        {rivals ? (
          <>
            <button
              type="button"
              onClick={() => { setDir(-1); setAsking(null); setDraft(null); }}
              className="-ml-3 flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[14px] text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-ink active:scale-[0.98]"
            >
              <ArrowLeft size={16} strokeWidth={1.5} /> All cities
            </button>
            <button
              type="button"
              disabled={!leagues.some((l) => answers[l])}
              onClick={() => { if (draft) onChange(draft); onComplete?.(answers); }}
              className="ml-auto flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[14px] text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-ink active:scale-[0.98] disabled:opacity-40"
            >
              Done <Check size={16} strokeWidth={1.5} />
            </button>
          </>
        ) : (
          <>
          <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-raised px-3 outline-2 outline-offset-2 outline-transparent focus-within:outline-ink sm:max-w-[260px]">
            <Search size={16} strokeWidth={1.5} className="shrink-0 text-ink-3" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); enter(); } }}
              placeholder={league ? "Search any team" : "Search cities"}
              autoComplete="off"
              aria-label={league ? "Search teams" : "Search cities"}
              className="w-full min-w-0 bg-transparent text-[16px] placeholder:text-ink-3 sm:text-[14px]"
                style={{ outline: "none" }}
            />
          </label>
          {league ? (
            <button
              type="button"
              onClick={() => advance(league, picks)}
              className="ml-auto flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-[14px] text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-ink active:scale-[0.98]"
            >
              {picks[league] ? (isLast ? "Done" : "Next") : `Skip ${league}`}
              {picks[league] && isLast ? <Check size={16} strokeWidth={1.5} /> : <ArrowRight size={16} strokeWidth={1.5} />}
            </button>
          ) : (
            <span className="ml-auto text-right text-[13px] leading-4 text-ink-3 max-sm:hidden">Pick a city to take all of its teams</span>
          )}
          </>
        )}
      </div>
      <div ref={body} tabIndex={-1} className="scroll-quiet outline-none min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4">
        <AnimatePresence mode="wait" initial={false} custom={dir}>
        <motion.div
          key={asking ?? view}
          custom={dir}
          variants={{
            enter: (d: number) => ({ opacity: 0, x: d * 24 }),
            show: { opacity: 1, x: 0, transition: { duration: 0.26, ease: EASE } },
            leave: (d: number) => ({ opacity: 0, x: d * -24, transition: { duration: 0.14, ease: "easeIn" } }),
          }}
          initial="enter"
          animate="show"
          exit="leave"
        >
        {rivals ? (
          <div>
            <h3 className="text-[15px] font-medium text-ink">Which {asking} teams are yours</h3>
            <p className="mt-1 text-[14px] leading-5 text-ink-2">Leave a league blank to skip it</p>
            <div className="mt-3 border-t border-line">
              {rivals.ask.map(({ league: l, teams: ts }) => (
                <div key={l} role="group" aria-label={l} className="flex items-center gap-3 border-b border-line py-2">
                  <span className="w-[72px] shrink-0 text-[13px] text-ink-2"><LeagueLabel league={l} /></span>
                  <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                    {ts.map((t) => {
                      const on = answers[l] === t.key;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => answer({ ...answers, [l]: on ? null : t.key })}
                          className={clsx(
                            "flex min-h-11 items-center gap-2 rounded-[8px] px-3 text-left text-[14px] leading-4 transition-[background-color,transform] duration-150 active:scale-[0.98]",
                            on ? "bg-raised text-ink ring-1 ring-inset ring-ink" : "text-ink-2 hover:bg-raised",
                          )}
                        >
                          <Logo team={t} size={24} /> {t.nick}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            {leagues.some((l) => rivals.picks[l]) && (
              <p className="mt-3 text-[13px] leading-5 text-ink-3">
                Already in: {teams.filter((t) => rivals.picks[t.league] === t.key).map((t) => `${t.nick} (${t.league})`).join(", ")}
              </p>
            )}
          </div>
        ) : view === "city" ? (
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {cityList.map(([name, ts], i) => (
              <button
                key={name}
                type="button"
                onClick={() => chooseCity(name, ts)}
                className={clsx("flex h-11 items-center gap-3 rounded-[8px] px-3 text-left transition-colors duration-150 hover:bg-raised", searching && i === 0 && "bg-raised ring-1 ring-line-2")}
              >
                <span className="min-w-0 flex-1 text-[14px] leading-5">{name}</span>
                <span className="flex -space-x-1">
                  {ts.slice(0, 6).map((t) => <Logo key={t.key} team={t} size={22} />)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
            {list.map((h, i) => tile(h, searching && i === 0))}
          </div>
        )}
        {!rivals && (view === "city" ? cityList.length : list.length) === 0 && (
          <p className="py-12 text-center text-[14px] text-ink-3">No match for “{query}”</p>
        )}
        </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export function TeamPicker({ teams, leagues, picks, onChange }: { teams: Team[]; leagues: League[]; picks: Picks; onChange: (p: Picks) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<PickerView>("NFL");
  const [session, setSession] = useState(0);
  const byKey = useMemo(() => new Map(teams.map((t) => [t.key, t])), [teams]);

  const open = (v: PickerView) => {
    setView(v);
    setSession((n) => n + 1); // a fresh browser each time, so the search box starts empty
    ref.current?.showModal();
  };
  const close = () => ref.current?.close();

  // A city, a random fan or Clear takes every team at once, so the ones before are kept to go back to.
  const [undo, setUndo] = useState<{ before: Picks; after: Picks } | null>(null);
  const same = (a: Picks, b: Picks) => leagues.every((l) => a[l] === b[l]);
  const replace = (after: Picks) => {
    if (leagues.some((l) => picks[l])) setUndo({ before: undo && same(undo.after, picks) ? undo.before : picks, after });
    onChange(after);
  };
  const change = (next: Picks) => (leagues.filter((l) => next[l] !== picks[l]).length > 1 ? replace(next) : onChange(next));

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    // Click on the backdrop closes the sheet.
    const onClick = (e: MouseEvent) => { if (e.target === d) d.close(); };
    d.addEventListener("click", onClick);
    return () => d.removeEventListener("click", onClick);
  }, []);

  const count = leagues.filter((l) => picks[l]).length;
  const more = MORE.filter((l) => leagues.includes(l));

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-[15px] font-medium text-ink">Your teams</h2>
        <span className="text-[13px] text-ink-3">One per league, skip any you don’t follow</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        {CORE.map((l) => {
          const t = picks[l] ? byKey.get(picks[l]!) : undefined;
          return (
            <button
              key={l}
              type="button"
              onClick={() => open(l)}
              className={clsx(
                "group flex min-h-[124px] min-w-0 flex-col items-center justify-center gap-2 rounded-[12px] border py-3 text-center transition-[background-color,border-color,transform] duration-150 active:scale-[0.98]",
                t ? "border-line bg-card hover:border-line-2" : "border-dashed border-line-2 hover:bg-raised",
              )}
            >
              {t ? (
                <motion.span key={t.key} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3, ease: EASE }}>
                  <Logo team={t} size={56} />
                </motion.span>
              ) : (
                <span className="grid size-14 place-items-center rounded-full bg-raised text-ink-3 transition-colors duration-150 group-hover:text-ink">
                  {/* The league's own mark says what goes here; a plus where there is none. */}
                  <LeagueMark league={l} size={32} className="opacity-70 transition-opacity duration-150 group-hover:opacity-100" />
                  {!LEAGUE_MARK[l] && <Plus size={18} strokeWidth={1.5} />}
                </span>
              )}
              <span className="w-full px-2 text-[13px] leading-4">
                <span className="num block text-[12px] text-ink-3">{l}</span>
                <span className={clsx("block text-balance break-words", t ? "text-ink" : "text-ink-2")}>{t ? t.nick : "Pick a team"}</span>
              </span>
            </button>
          );
        })}
      </div>
      {more.length > 0 && (
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
          {more.map((l) => {
            const t = picks[l] ? byKey.get(picks[l]!) : undefined;
            return (
              <button
                key={l}
                type="button"
                onClick={() => open(l)}
                className={clsx(
                  "group flex min-h-[104px] min-w-0 flex-col items-center justify-center gap-2 rounded-[12px] border px-2 py-3 text-center transition-[background-color,border-color,transform] duration-150 active:scale-[0.98]",
                  t ? "border-line bg-card hover:border-line-2" : "border-dashed border-line-2 hover:bg-raised",
                )}
              >
                {t ? (
                  <Logo team={t} size={36} />
                ) : (
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-raised text-ink-3 transition-colors duration-150 group-hover:text-ink">
                    <LeagueMark league={l} size={22} className="opacity-70 transition-opacity duration-150 group-hover:opacity-100" />
                    {!LEAGUE_MARK[l] && <Plus size={16} strokeWidth={1.5} />}
                  </span>
                )}
                <span className="w-full text-[13px] leading-4">
                  <span className="num block text-[12px] text-ink-3">{l}</span>
                  <span className={clsx("block text-balance break-words", t ? "text-ink" : "text-ink-2")}>{t ? t.nick : "Add"}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
        <button type="button" onClick={() => open("city")} className="flex h-8 items-center gap-2 transition-colors duration-150 hover:text-ink">
          <MapPin size={16} strokeWidth={1.5} /> Pick a whole city
        </button>
        <button type="button" onClick={() => replace(randomPicks(teams, leagues))} className="flex h-8 items-center gap-2 transition-colors duration-150 hover:text-ink">
          <Dices size={16} strokeWidth={1.5} /> Random fan
        </button>
        {count > 0 && (
          <button type="button" onClick={() => replace({ ...EMPTY_PICKS })} className="flex h-8 items-center gap-2 transition-colors duration-150 hover:text-ink">
            <X size={16} strokeWidth={1.5} /> Clear
          </button>
        )}
        {undo && same(undo.after, picks) && !same(undo.before, picks) && (
          <button type="button" onClick={() => { onChange(undo.before); setUndo(null); }} className="flex h-8 items-center gap-2 font-medium text-ink">
            <Undo2 size={16} strokeWidth={1.5} /> Undo
          </button>
        )}
      </div>

      <dialog
        ref={ref}
        aria-label="Pick your teams"
        className="m-auto w-[min(980px,calc(100vw-24px))] rounded-[16px] border border-line bg-card p-0 text-ink shadow-[var(--shadow)]"
      >
        <TeamBrowser
          key={session}
          teams={teams}
          leagues={leagues}
          picks={picks}
          onChange={change}
          confirm={count > 0}
          view={view}
          setView={setView}
          onComplete={close}
          className="h-[min(640px,calc(100dvh-48px))]"
          trailing={
            <button type="button" aria-label="Close" onClick={close} className="grid size-8 place-items-center rounded-[8px] text-ink-2 transition-colors duration-150 hover:bg-raised hover:text-ink">
              <X size={18} strokeWidth={1.5} />
            </button>
          }
        />
      </dialog>
    </div>
  );
}
