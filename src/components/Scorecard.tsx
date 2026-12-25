"use client";

import NumberFlow from "@number-flow/react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cityLuck, standing, teamLuck } from "@/lib/engine";
import { customScoring, theirs as aboutThem } from "@/lib/share";
import { an, comparedWith, earlyDays, fanVerdict, leftOut, list, livedLike, story, teamLine, titleShare } from "@/lib/story";
import type { CityLuck, FanSummary, Result } from "@/lib/types";
import { Luck } from "./bits";
import { Horseshoe } from "./Horseshoe";
import { SavePicture, ShareButton, ShareIcon } from "./Share";
import { HeatLegend, HockeyNote, Tape } from "./Tape";
import { EASE, Logo, TitleMark, record } from "./ui";

const asIs = (s: string) => s;

/**
 * Where the fan lands among the cities, on the same line as their number: a city's mark
 * is the number a fan of its teams would have. With one league each mark is a team instead,
 * so the count agrees with the team's place in its league. Marks simply sit side by side where they
 * are close. Moving the pointer or a finger anywhere along the line reads out the
 * nearest city, so there is nothing small to aim at.
 */
function CityScale({ result, fan, theirs }: { result: Result; fan: FanSummary; theirs: boolean }) {
  const say = theirs ? aboutThem : asIs;
  const leagues = fan.picks.map((s) => s.team.league);
  const one = leagues.length === 1 ? leagues[0] : null;
  const cities = useMemo(() => {
    const own = fan.picks.map((s) => s.team.league);
    return own.length === 1 ? teamLuck(result, own[0]) : cityLuck(result, own);
  }, [result, fan.picks]);
  // How the fan's own cities, or their one team, would do is beside the point, so the comparison is with the others.
  const { twin, tally } = useMemo(() => {
    const home = new Set([...fan.picks, ...fan.skipped].map((s) => s.team.metro));
    const single = fan.picks.length === 1;
    const others = cities.filter((c) => (single ? c.teams[0] !== fan.picks[0] : !home.has(c.name)));
    const gap = (c: CityLuck) => Math.abs(c.index - fan.index);
    const near = others.filter((c) => gap(c) <= 5);
    const n = Math.round(fan.index);
    const worse = others.filter((c) => Math.round(c.index) < n).length;
    const better = others.filter((c) => Math.round(c.index) > n).length;
    // Last of all, and still luckier than a percent or two: say where those come from.
    const bottom = single && others.length > 0 && better === others.length;
    // Mixed cities can lean the other way from single fans near the middle: then the counts would only argue with the number.
    const agrees = n >= 50 ? worse >= better : better >= worse;
    return {
      // Nobody at either end has lived like anyone else.
      twin: near.length && worse && better ? near.reduce((a, c) => (gap(c) < gap(a) ? c : a)) : null,
      tally: !others.length || !agrees ? null : bottom ? `No other team had it worse. Fans of your own team count as half, which makes it ${n}%` : `${worse || "No"} other ${single ? (worse === 1 ? "team" : "teams") : worse === 1 ? "city" : "cities"} had it worse, ${better || "none"} had it better`,
    };
  }, [cities, fan]);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const active = cities.find((m) => m.name === hover) ?? null;
  const at = (index: number) => (index / 100) * width;
  const youX = at(fan.index);

  const scrub = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || !cities.length) return;
    const score = ((clientX - box.left) / box.width) * 100;
    let best = cities[0];
    for (const m of cities) if (Math.abs(m.index - score) < Math.abs(best.index - score)) best = m;
    setHover(best.name);
  };

  // Keep the floating label inside the line, and step the "You" tag aside when the two would collide.
  const labelX = active ? Math.max(64, Math.min(width - 64, at(active.index))) : 0;
  const crowded = !!active && Math.abs(labelX - youX) < 88;

  return (
    <div>
      <div
        ref={ref}
        className="relative h-[60px] cursor-crosshair touch-pan-y select-none"
        onPointerMove={(e) => scrub(e.clientX)}
        onPointerDown={(e) => scrub(e.clientX)}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={say(`You are at ${Math.round(fan.index)}%, among ${cities.length} ${one ? `${one} teams` : "cities"}.${tally ? ` ${tally}.` : ""}${twin ? ` You’ve lived like ${livedLike(twin, leagues.length)}.` : ""}`)}
      >
        <span className="absolute inset-x-0 bottom-0 h-px bg-line-2" />
        {cities.map((m) => {
          const on = active?.name === m.name;
          return (
            <span
              key={m.name}
              className="absolute bottom-0 w-[2px] origin-bottom rounded-t-[1px] transition-[transform,background-color] duration-150 ease-out"
              style={{
                left: at(m.index) - 1,
                height: 14,
                background: on ? "var(--text)" : "var(--text-3)",
                transform: on ? "scaleY(2)" : undefined,
                zIndex: on ? 2 : 1,
              }}
            />
          );
        })}

        <motion.span
          className="pointer-events-none absolute bottom-0 top-0 flex flex-col items-center"
          initial={false}
          animate={{ left: `${fan.index}%`, opacity: crowded ? 0.25 : 1 }}
          transition={{ duration: 0.4, ease: EASE }}
          style={{ x: "-50%" }}
        >
          <span className="num rounded-[4px] bg-accent px-1.5 text-[12px] leading-5 text-accent-ink">{theirs ? "Them" : "You"}</span>
          <span className="w-[2px] flex-1 rounded-t-[1px] bg-accent" />
        </motion.span>

        {active && (
          <span
            className="num pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-raised px-1.5 text-[12px] leading-5 text-ink ring-1 ring-line-2"
            style={{ left: labelX }}
          >
            {active.name} · {Math.round(active.index)}%
          </span>
        )}
      </div>
      <div className="num mt-1 flex justify-between text-[12px] leading-4 text-ink-3">
        <span>0%</span>
        <span>50%</span>
        <span>100%</span>
      </div>
      <p className="mt-2 text-[12px] leading-4 text-ink-3">Each mark is {one ? `${an(one)} ${one} team` : "a city"}</p>
      {/* Both lines share one space, so reading a mark never changes the card's height. */}
      <div className="mt-2 grid min-h-10 text-pretty text-[13px] leading-5 text-ink-2 *:[grid-area:1/1]">
        <p className={clsx(active && "invisible")}>
          {tally && say(tally)}
          {twin && <>{tally && ". "}{say("You’ve")} lived like <span className="text-ink">{livedLike(twin, leagues.length)}</span></>}
        </p>
        {active && <p><span className="text-ink">{active.name}</span> · {one ? place(result, active) : cityTeams(active)}</p>}
      </div>
    </div>
  );
}

/** "4th best of 32 NFL teams". */
function place(result: Result, { teams: [s] }: CityLuck): string {
  const { place, of } = standing(result, s);
  return `${place} of ${of} ${s.team.league} teams`;
}

/** "Broncos, Nuggets and Avalanche", or just how many when the list would run on. */
function cityTeams(city: CityLuck): string {
  const n = city.teams.length;
  return n > 5 ? `${n} teams in these leagues` : list(city.teams.map((s) => s.team.nick));
}

function Stat({ label, value, lead, note, children }: { label: string; value?: number; lead?: string | null; note?: string; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 py-4">
      <div className="text-[13px] leading-5 text-ink-2">{label}</div>
      <div className="display mt-2 flex h-10 items-center gap-2 text-[36px] text-ink">
        {children ?? <NumberFlow value={value ?? 0} className="[--number-flow-mask-height:0.06em]" style={{ lineHeight: 1 }} />}
      </div>
      {lead && <div className="mt-2 text-[15px] leading-5 text-ink">{lead}</div>}
      {note && <div className={lead ? "mt-0.5 text-[12px] leading-4 text-ink-3" : "mt-2 text-[12px] leading-4 text-ink-3"}>{note}</div>}
    </div>
  );
}

const ACTION = "flex h-9 items-center gap-2 whitespace-nowrap rounded-[10px] px-3 text-[14px] font-medium transition-[background-color,transform,opacity] duration-150 active:scale-[0.98]";

export function Scorecard({ result, fan, eraLabel, born, theirs, links, now, onTune }: {
  result: Result;
  fan: FanSummary;
  eraLabel: string;
  /** The birth year, when the years were chosen that way. */
  born: number | null;
  /** The teams came from someone's link, so the words are about them. */
  theirs: boolean;
  links: { page: string; picture: string };
  /** A line about the season being played, under the verdict. */
  now?: React.ReactNode;
  /** Opens Scoring. */
  onTune: () => void;
}) {
  const say = theirs ? aboutThem : asIs;
  const [explained, setExplained] = useState(false);
  const n = Math.round(fan.index);
  const v = fanVerdict(fan);
  const titles = titleShare(fan);
  const lines = story(result, fan, born).map(say);
  const early = earlyDays(fan, born !== null);
  const uncounted = leftOut(fan.skipped, fan.picks.map((s) => s.team));
  const { first, last } = useMemo(() => {
    let a = Infinity, b = -Infinity;
    for (const s of fan.picks) for (const p of s.series) { a = Math.min(a, p.y); b = Math.max(b, p.y); }
    return { first: a, last: b };
  }, [fan.picks]);

  // Teams that began after the fan was born have no luck to show from before that.
  const since = born !== null && first > born ? `since ${first}` : eraLabel;

  return (
    <section aria-label={say("Your record")} className="rounded-[16px] border border-line bg-card">
      <div className="p-6 md:p-8">
        <div className="flex items-center justify-between gap-x-3">
          <span className="min-w-0 text-[13px] leading-5 text-ink-2">Fan luck, {since}</span>
          <span className="ml-auto flex items-center gap-2">
            <SavePicture path={links.picture} name="fandex.png" className={clsx(ACTION, "border border-line-2 text-ink hover:bg-raised max-sm:px-2.5")} />
            <ShareButton path={links.page} text={`${theirs ? "This fan is" : "I’m"} luckier than ${n}% of fans. What about you?`} className={clsx(ACTION, "bg-ink text-bg max-sm:px-2.5")}>
              <ShareIcon size={16} strokeWidth={1.5} /> Share
            </ShareButton>
          </span>
        </div>
        <div className="mt-3 grid items-center gap-x-12 md:mt-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-16">
          <Horseshoe tiers={fan.picks} first={first} last={last} n={n} className="mx-auto w-full max-w-[460px] max-md:-mx-4 max-md:w-auto max-md:max-w-none">
            <Luck
              n={<NumberFlow value={n} className="[--number-flow-mask-height:0.06em]" style={{ lineHeight: 0.86 }} />}
              of={(
                <button
                  type="button"
                  aria-expanded={explained}
                  aria-controls="compared-with"
                  onClick={() => setExplained(!explained)}
                  className="pointer-events-auto -mb-2 flex min-h-10 items-center gap-1 px-3"
                >
                  <span className="ml-1">of fans</span>
                  <ChevronDown size={16} strokeWidth={2} className={clsx("text-ink-2 transition-transform duration-200", explained && "rotate-180")} />
                </button>
              )}
            />
          </Horseshoe>
          <div className="max-md:mt-3">
            <p id="compared-with" hidden={!explained} className="mb-4 text-pretty text-[13px] leading-5 text-ink-2">{comparedWith(result, fan)}</p>
            <h2 className="display text-[32px] leading-9 text-ink lg:text-[40px] lg:leading-[44px]">{v.title}</h2>
            <p className="mt-1 text-[16px] leading-6 text-ink-2">{say(early ?? v.line)}</p>
            {customScoring(links.page.replace("/r/", "")) && (
              <p className="mt-1 text-[13px] leading-5 text-ink-2">
                With {theirs ? "custom" : "your own"} scoring ·{" "}
                <button type="button" onClick={onTune} className="min-h-8 font-medium text-ink underline decoration-line-2 underline-offset-4 transition-colors duration-150 hover:decoration-ink">Change</button>
              </p>
            )}
            {now}
            <div className="mt-6"><CityScale result={result} fan={fan} theirs={theirs} /></div>
            <div className="mt-6 grid gap-y-3 text-pretty text-[17px] leading-6 text-ink">
              {lines.map((l) => <p key={l}>{l}</p>)}
            </div>
          </div>
        </div>
        {uncounted.length > 0 && (
          <div className="mt-6 grid gap-1 text-[13px] leading-5 text-ink-2">
            {uncounted.map((l) => <p key={l}>{l}</p>)}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-x-6 border-t border-line px-6 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] md:px-8">
        <div className="col-span-3 md:col-span-1">
          <Stat label="Titles" lead={titles.share && say(titles.share)} note={titles.average}>
            <NumberFlow value={fan.titles} className="[--number-flow-mask-height:0.06em]" style={{ lineHeight: 1 }} />
            {fan.titles > 0 && <TitleMark size={18} className="text-accent" />}
          </Stat>
        </div>
        <Stat label="Finals lost" value={fan.finalsLost} />
        <Stat label="Great seasons" value={fan.elite} note="Best 1 in 6" />
        <Stat label="Awful seasons" value={fan.dud} note="Worst 1 in 6" />
      </div>

      <div className="border-t border-line p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[15px] font-medium text-ink">Season by season</h3>
          <HeatLegend />
        </div>
        <ul className="mt-4 grid gap-4">
          {fan.picks.map((s) => ({ s, ...standing(result, s) })).map(({ s, place, of }) => (
            <li key={s.team.key} className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-6 gap-y-1 md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[336px_minmax(0,1fr)]">
              <div className="flex min-w-0 items-center gap-3">
                <Logo team={s.team} size={36} />
                <div className="min-w-0">
                  <div className="text-[15px] leading-5 text-ink">{s.team.name}</div>
                  {fan.picks.length > 1 && <div className="mt-0.5 text-[13px] leading-[18px] text-ink-2">{say(teamLine(s, born, result.to))}</div>}
                  <div className="num flex flex-wrap gap-x-3 text-[12px] leading-4 text-ink-3">
                    <span>{place.replace(/^[bw]/, (c) => c.toUpperCase())} of {of} teams</span> <span className="whitespace-nowrap">{record(s.w, s.l, s.t)}</span>
                  </div>
                </div>
              </div>
              <Tape league={s.team.league} series={s.series} first={first} last={last} />
            </li>
          ))}
        </ul>
        <HockeyNote leagues={fan.picks.map((s) => s.team.league)} />
      </div>
    </section>
  );
}
