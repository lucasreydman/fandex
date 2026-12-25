"use client";

import { Minus, Plus } from "lucide-react";
import { motion } from "motion/react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useScrub } from "./scrub";
import type { BirthYear } from "@/lib/types";
import { EASE } from "./ui";

const H = 220;
const PAD = { l: 42, r: 8, t: 12, b: 28 };
/** The second birthday starts a generation before yours. */
const GENERATION = 30;
/** The chart goes back this many years, to the oldest fans about, unless an older year is asked for. */
const LIFETIME = 90;
/** With no more than this between the best and worst years, in points, no year is worth naming. */
const FLAT = 3;

/** Kinds of mark, shared by the rows and the chart so one explains the other. */
const MARK = {
  you: { fill: "var(--accent)", stroke: "var(--card)" },
  other: { fill: "var(--card)", stroke: "var(--text)" },
  best: { fill: "var(--good)", stroke: "var(--card)" },
};

/**
 * The same teams from another birthday: yours, a second year to try, such as a
 * parent's, and the luckiest one. The chart shows every birth year, and a click
 * or tap on it moves the second year. It never touches your own.
 */
export function Curve({
  points: every, current, index, titleYears, theirs = false,
}: {
  points: BirthYear[];
  current: number;
  /** Your own number, as the card shows it. */
  index: number;
  /** The year of every title these teams have won. */
  titleYears: number[];
  /** The teams came from someone's link. */
  theirs?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  // Follows your year, a generation back, until you set it.
  const [chosen, setChosen] = useState<number | null>(null);
  const fade = useId();
  const oldest = Math.min((every.at(-1)?.y ?? 0) - LIFETIME, current, chosen ?? current);
  const points = every.filter((p) => p.y >= oldest);
  const drawable = points.length > 1;

  // Drawn at its real size, so the labels are the same size on a phone as on a desk.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || 640);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [drawable]);

  const min = points[0]?.y ?? 0;
  const max = points[points.length - 1]?.y ?? 0;
  const clamp = (y: number) => Math.max(min, Math.min(max, y));
  const yearAt = (clientX: number) => {
    const px = clientX - ref.current!.getBoundingClientRect().left;
    return clamp(Math.round(min + ((px - PAD.l) / (width - PAD.l - PAD.r)) * (max - min)));
  };
  const scrub = useScrub({
    onHover: (e) => setHover(e && yearAt(e.clientX)),
    onPick: (e) => setChosen(yearAt(e.clientX)),
  });
  if (!drawable) return null;

  const x = (y: number) => PAD.l + ((y - min) / (max - min)) * (width - PAD.l - PAD.r);
  const yy = (v: number) => PAD.t + (1 - v / 100) * (H - PAD.t - PAD.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.y).toFixed(1)} ${yy(p.index).toFixed(1)}`).join(" ");
  const byYear = new Map(points.map((p) => [p.y, p]));
  const other = byYear.get(clamp(chosen ?? current - GENERATION)) ?? points[0];
  const you = byYear.get(current);
  const hov = hover == null ? undefined : byYear.get(hover);
  // A birth year with next to no history behind it is never the luckiest or unluckiest.
  const ranked = points.filter((p) => p.settled);
  const until = ranked.at(-1)?.y ?? min;
  const titles = (y: number) => titleYears.filter((t) => t >= y).length;
  // Of years that read the same the luckiest is the one with the most titles, then the latest.
  const top = ranked.length ? ranked.reduce((a, p) => (Math.round(p.index) - Math.round(a.index) || titles(p.y) - titles(a.y)) >= 0 ? p : a) : null;
  const worst = ranked.length ? ranked.reduce((a, p) => (Math.round(p.index) <= Math.round(a.index) ? p : a)) : null;
  const [low, high] = [worst, top].map((p) => Math.round(p?.index ?? 0));
  const flat = high - low <= FLAT;
  const best = flat ? null : top && you?.settled && Math.round(you.index) === high && titles(you.y) === titles(top.y) ? you : top;

  // Year labels as close together as they can sit without touching.
  const perYear = (width - PAD.l - PAD.r) / (max - min);
  const step = [10, 20, 40, 50].find((n) => n * perYear >= 48) ?? 50;
  const ticks: number[] = [];
  for (let y = Math.ceil(min / step) * step; y <= max; y += step) ticks.push(y);

  const recent = until < max ? `. Years after ${until} are too short to call` : "";
  const summary = !worst ? "Too few seasons to call a luckiest year"
    : flat ? `It hardly matters when you were born: ${low === high ? `${high}%` : `${low}% to ${high}%`} every year${until < max ? ` up to ${until}` : ""}`
    : `Unluckiest year to be born: ${worst.y} (${low}%)${recent}`;

  return (
    <section aria-label="Luck by birth year" className="rounded-[16px] border border-line bg-card p-6 md:p-8">
      <h3 className="text-[15px] font-medium text-ink">Same teams, another birthday</h3>
      <p className="mt-1 text-[13px] leading-5 text-ink-2">Try a parent, a child or a friend. Type a year, or tap the chart</p>

      <div className="mt-4 grid divide-y divide-line sm:grid-cols-3 sm:gap-x-6 sm:divide-y-0">
        <Row mark="you" label={theirs ? "Them, born" : "You, born"} score={index} titles={titles(current)}>
          <span className="display text-[28px] text-ink">{current}</span>
        </Row>
        <Row mark="other" label="Someone born" score={other.index} titles={titles(other.y)}>
          <YearField value={other.y} min={every[0].y} max={max} onChange={setChosen} />
        </Row>
        {best && <Row mark="best" label="Luckiest, born" score={best.index} titles={titles(best.y)}>
          <span className="display text-[28px] text-ink">{best.y}</span>
        </Row>}
      </div>

      <div
        ref={ref}
        className="mt-6 cursor-crosshair touch-pan-y select-none"
        {...scrub}
        role="img"
        aria-label={`Fan luck by birth year from ${min} to ${max}.${best && worst ? ` Highest for ${best.y}, lowest for ${worst.y}.` : ""} ${summary}`}
      >
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} className="block max-w-full overflow-visible">
          {/* The line fades out where the years are too recent to count. */}
          <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1={0} x2={width} y1={0} y2={0}>
            <stop offset={x(until) / width} stopColor="var(--text)" />
            <stop offset={x(until) / width} stopColor="var(--text)" stopOpacity="0.3" />
          </linearGradient>
          {[0, 50, 100].map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={width - PAD.r} y1={yy(v)} y2={yy(v)} stroke="var(--line)" strokeDasharray={v === 50 ? "0" : "2 4"} />
              <text x={0} y={yy(v) + 4} className="num" fontSize="12" fill="var(--text-3)">{v}%</text>
            </g>
          ))}
          {ticks.map((y) => (
            <text key={y} x={Math.min(x(y), width - 15)} y={H - 6} textAnchor="middle" className="num" fontSize="12" fill="var(--text-3)">{y}</text>
          ))}
          <motion.path
            // A new width or first year is a redraw, not a change worth animating.
            key={`${width} ${min}`}
            d={d}
            fill="none"
            stroke={`url(#${fade})`}
            strokeWidth="1.75"
            strokeLinejoin="round"
            strokeLinecap="round"
            initial={false}
            animate={{ d }}
            transition={{ duration: 0.5, ease: EASE }}
          />
          <line x1={x(other.y)} x2={x(other.y)} y1={yy(other.index)} y2={H - PAD.b} stroke="var(--line-2)" />
          {best && <circle cx={x(best.y)} cy={yy(best.index)} r="5" {...MARK.best} strokeWidth="2" />}
          <circle cx={x(other.y)} cy={yy(other.index)} r="5" {...MARK.other} strokeWidth="1.75" />
          {you && <circle cx={x(you.y)} cy={yy(you.index)} r="6" {...MARK.you} strokeWidth="2" />}
          {hov && <line x1={x(hov.y)} x2={x(hov.y)} y1={PAD.t} y2={H - PAD.b} stroke="var(--line-2)" pointerEvents="none" />}
          {hov && <circle cx={x(hov.y)} cy={yy(hov.index)} r="3" fill="var(--text)" pointerEvents="none" />}
        </svg>
      </div>
      <p className="num mt-2 min-h-10 text-[13px] leading-5 md:min-h-5 text-ink-2">
        {hov ? <>Born {hov.y}: luckier than {Math.round(hov.index)}% of fans</> : summary}
      </p>
    </section>
  );
}

function Row({ mark, label, score, titles, children }: { mark: keyof typeof MARK; label: string; score: number; titles: number; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 sm:flex-col sm:items-start sm:gap-2">
      <div>
        <div className="flex items-center gap-2 text-[13px] leading-5 text-ink-2">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><circle cx="6" cy="6" r="5" {...MARK[mark]} strokeWidth="1.5" /></svg>
          {label}
        </div>
        <div className="mt-1 flex h-9 items-center">{children}</div>
      </div>
      <div className="flex items-baseline gap-3 max-sm:flex-col max-sm:items-end max-sm:gap-1">
        <span className="display text-[44px] text-ink">{Math.round(score)}<span className="text-[24px] text-ink-3">%</span></span>
        <span className="text-[13px] leading-5 text-ink-2">{titles === 0 ? "No titles seen" : `${titles} ${titles === 1 ? "title" : "titles"} seen`}</span>
      </div>
    </div>
  );
}

/** A year to type or nudge, the small sibling of the main birth year. */
function YearField({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (y: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const move = (y: number) => { setDraft(null); onChange(Math.max(min, Math.min(max, y))); };
  const btn = "grid size-9 place-items-center rounded-[10px] border border-line-2 text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-ink active:scale-[0.97] disabled:opacity-30";
  return (
    <span className="flex items-center gap-2">
      <input
        type="text"
        inputMode="numeric"
        maxLength={4}
        aria-label="Second birth year"
        title="Type a year"
        value={draft ?? String(value)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const text = e.target.value.replace(/\D/g, "").slice(0, 4);
          setDraft(text);
          if (text.length === 4) onChange(Math.max(min, Math.min(max, Number(text))));
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); move(value + (e.key === "ArrowUp" ? 1 : -1)); }
        }}
        className="display mr-1 w-[4.1ch] rounded-none border-b-2 border-dashed border-line-2 bg-transparent text-[28px] text-ink outline-none transition-colors duration-150 hover:border-ink-3 focus:border-solid focus:border-ink"
      />
      <button type="button" aria-label="Second birth year: one year earlier" className={btn} disabled={value <= min} onClick={() => move(value - 1)}><Minus size={16} strokeWidth={1.5} /></button>
      <button type="button" aria-label="Second birth year: one year later" className={btn} disabled={value >= max} onClick={() => move(value + 1)}><Plus size={16} strokeWidth={1.5} /></button>
    </span>
  );
}
