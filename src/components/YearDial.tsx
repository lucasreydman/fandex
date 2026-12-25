"use client";

import clsx from "clsx";
import { Delete, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BOX, middle, MIDDLE, seat, shoe } from "@/lib/shoe";
import type { Mode, State } from "@/lib/state";
import { Segmented } from "./ui";

type Handle = { value: number; onChange: (v: number) => void; label: string };

/**
 * The year ruler. With `end` it carries two handles and shades the span between
 * them. Handles are 12px wide to grab; ticks are inset by half of that so a
 * handle sits exactly on its year.
 */
export function Ruler({ min, max, value, onChange, label, end, blank = false }: Handle & { min: number; max: number; end?: Handle; /** No year yet: the handle rests at value, greyed out, until it is moved or pressed. */ blank?: boolean }) {
  const decades: number[] = [];
  for (let y = Math.ceil(min / 10) * 10; y <= max; y += 10) decades.push(y);
  const pos = (y: number) => `${((y - min) / (max - min)) * 100}%`;
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-x-0 top-[23px] h-px bg-line-2" />
      <div className="pointer-events-none absolute inset-x-1.5 top-0 h-8">
        {decades.map((y) => (
          <span key={y} className="absolute bottom-2 w-px bg-line-2" style={{ left: pos(y), height: y % 50 === 0 ? 16 : 8 }} />
        ))}
        {end && <span className="absolute bottom-[7px] h-[3px] rounded-[1px] bg-ink" style={{ left: pos(value), right: `calc(100% - ${pos(end.value)})` }} />}
      </div>
      <input type="range" className={end ? "ruler dual relative block" : "ruler relative block"} min={min} max={max} step={1} value={value} aria-label={label}
        aria-valuetext={blank ? "No year yet" : undefined}
        style={blank ? ({ "--accent": "var(--text-3)" } as React.CSSProperties) : undefined}
        onPointerUp={blank ? (e) => onChange(Number(e.currentTarget.value)) : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {end && (
        <input type="range" className="ruler dual absolute inset-x-0 top-0 block" min={min} max={max} step={1} value={end.value} aria-label={end.label} onChange={(e) => end.onChange(Number(e.target.value))} />
      )}
      <div className="num pointer-events-none relative mx-1.5 h-4 text-[12px] leading-4 text-ink-3">
        {decades.filter((y) => y % 20 === 0).map((y) => (
          <span key={y} className="absolute -translate-x-1/2" style={{ left: pos(y) }}>
            {y}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The year itself is the control: click it and type. The minus and plus keys
 * beside it nudge one year, and so do the arrow keys while typing.
 */
export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const commit = (text: string) => {
    const n = Number(text);
    if (text.length === 4 && Number.isFinite(n)) onChange(clamp(n));
  };
  const btn = "grid size-9 place-items-center rounded-[10px] border border-line-2 bg-card text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-ink active:scale-[0.97] disabled:opacity-30";
  return (
    <div className="flex items-center gap-3">
      <input
        type="text"
        inputMode="numeric"
        maxLength={4}
        aria-label={label}
        title="Type a year"
        value={draft ?? String(value)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const text = e.target.value.replace(/\D/g, "").slice(0, 4);
          setDraft(text);
          commit(text);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            setDraft(null);
            onChange(clamp(value + (e.key === "ArrowUp" ? 1 : -1)));
          }
        }}
        className="display w-[4.1ch] cursor-text rounded-none border-b-2 border-dashed border-line-2 bg-transparent text-[72px] text-ink outline-none transition-colors duration-150 hover:border-ink-3 focus:border-solid focus:border-ink sm:text-[88px]"
        style={{ lineHeight: 1.05 }}
      />
      <div className="flex gap-2">
        <button type="button" aria-label={`${label}: one year earlier`} className={btn} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <Minus size={16} strokeWidth={1.5} />
        </button>
        <button type="button" aria-label={`${label}: one year later`} className={btn} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Plus size={16} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}

const PHONE = "(max-width: 639px)";
const watchPhone = (tell: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", tell);
  return () => m.removeEventListener("change", tell);
};
/** Where the handle rests, and where the minus and plus keys start from, before there is a year. */
const RESTING = 1990;

/** The year typed so far, once it is a whole year inside the range. */
export function typedYear(text: string, min: number, max: number): number | null {
  const n = Number(text);
  return text.length === 4 && n >= min && n <= max ? n : null;
}

/** The logo's horseshoe until there is a year. Then it takes a seat for every season since. */
function YearShoe({ year, max }: { year: number | null; max: number }) {
  const s = shoe(1, year === null ? 7 : max - year + 1);
  return (
    <svg key={year ?? "none"} viewBox={`0 0 ${BOX.w} ${BOX.h}`} aria-hidden className="absolute inset-0 size-full">
      {Array.from({ length: s.seats }, (_, i) => (
        <path key={i} d={seat(s, 0, i)} className={year === null ? "fill-ink" : "seat fill-ink"} style={{ animationDelay: `${Math.round((i / s.seats) * 400)}ms` }} />
      ))}
      {year === null ? Array.from({ length: 7 }, (_, i) => { const { x, y } = middle(s, 0, i); return <circle key={i} cx={x} cy={y} r="10" fill="var(--card)" />; }) : (
        <g className="fill-ink text-[15px] font-medium">
          <text x="72" y="15" textAnchor="end">{year}</text>
          {year < max && <text x="288" y="15">{max}</text>}
        </g>
      )}
    </svg>
  );
}

const STAND = "relative mx-auto min-h-[108px] w-full max-w-[420px] flex-1 [container-type:size] sm:h-[300px] sm:flex-none sm:[@media(max-height:520px)]:h-[130px]";

/** The empty horseshoe while the page loads, exactly where YearEntry then puts it: below it is the room of the keys or the ruler. */
export function YearWait() {
  return (
    <div className="flex min-h-0 flex-1 flex-col sm:flex-none">
      <div className={STAND}><YearShoe year={null} max={RESTING} /></div>
      <div className="h-[240px] shrink-0 sm:h-[80px]" />
    </div>
  );
}

/**
 * A birth year that starts empty. On a phone the number keys are part of the
 * sheet, so the phone's own keyboard never covers it; elsewhere the ruler sits there.
 */
export function YearEntry({ text, onText, onEnter, min, max, label }: { text: string; onText: (text: string) => void; onEnter: () => void; min: number; max: number; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const phone = useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);
  const year = typedYear(text, min, max);
  const outside = text.length === 4 && year === null;
  // Coming back to this step puts you back in the box.
  useEffect(() => input.current?.focus({ preventScroll: true }), []);

  const nudge = (by: number) => onText(String(year === null ? RESTING : Math.max(min, Math.min(max, year + by))));
  // A digit after a full year starts a new one.
  const press = (d: string) => onText(text.length >= 4 ? d : text + d);
  const step = "grid size-11 place-items-center rounded-[10px] border border-line-2 bg-card text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-ink active:scale-[0.97] disabled:opacity-30 sm:size-9";
  const key = "num grid min-h-11 place-items-center rounded-[10px] bg-raised text-[22px] text-ink transition-transform duration-100 active:scale-[0.97]";
  return (
    <div className="flex min-h-0 flex-1 flex-col sm:flex-none">
      <div className={STAND}>
        <YearShoe year={year} max={max} />
        <input
          ref={input}
          type="text"
          inputMode={phone ? "none" : "numeric"}
          autoComplete="off"
          maxLength={4}
          aria-label={label}
          aria-invalid={outside}
          placeholder="Year"
          value={text}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onText(e.target.value.replace(/\D/g, "").slice(0, 4))}
          onKeyDown={(e) => {
            if (e.key === "Enter") onEnter();
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              nudge(e.key === "ArrowUp" ? 1 : -1);
            }
          }}
          className="display absolute left-1/2 w-[4.2ch] -translate-x-1/2 -translate-y-1/2 rounded-none border-b-2 border-dashed border-line-2 bg-transparent text-center text-ink outline-none transition-colors duration-150 placeholder:text-ink-3 placeholder:opacity-60 hover:border-ink-3 focus:border-solid focus:border-ink"
          // The solid underline marks the focus. The type is as big as the horseshoe around it allows.
          style={{ lineHeight: 1.05, outline: "none", top: `${(MIDDLE.y / BOX.h) * 100}%`, fontSize: `max(16px, calc(min(100cqw, ${(BOX.w / BOX.h) * 100}cqh) * 0.235))` }}
        />
        {/* Only once there is a year to move. */}
        <button type="button" aria-label={`${label}: one year earlier`} className={clsx(step, "absolute bottom-0 left-0", year === null && "invisible")} disabled={year === min} onClick={() => nudge(-1)}>
          <Minus size={16} strokeWidth={1.5} />
        </button>
        <button type="button" aria-label={`${label}: one year later`} className={clsx(step, "absolute bottom-0 right-0", year === null && "invisible")} disabled={year === max} onClick={() => nudge(1)}>
          <Plus size={16} strokeWidth={1.5} />
        </button>
      </div>
      <p role="status" className="mt-1 h-5 text-center text-[13px] leading-5 text-bad">{outside && `Pick a year from ${min} to ${max}`}</p>
      {phone ? (
        <div role="group" aria-label="Number keys" className="mt-1 grid h-[212px] shrink-0 grid-cols-3 grid-rows-4 gap-2">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button key={d} type="button" className={key} onClick={() => press(d)}>{d}</button>
          ))}
          <button type="button" className={`${key} col-start-2`} onClick={() => press("0")}>0</button>
          <button type="button" aria-label="Delete" className={`${key} bg-transparent text-ink-2`} onClick={() => onText(text.slice(0, -1))}>
            <Delete size={22} strokeWidth={1.5} />
          </button>
        </div>
      ) : (
        <div className="mt-2">
          <Ruler min={min} max={max} value={year ?? RESTING} blank={year === null} label={`${label} ruler`} onChange={(v) => onText(String(v))} />
        </div>
      )}
    </div>
  );
}

export function YearDial({
  state, set, min, max, allTimeNote,
}: {
  /** Which leagues are counted and when each begins, for the all-time view. */
  allTimeNote: string;
  state: State;
  set: (patch: Partial<State>) => void;
  min: number;
  max: number;
}) {
  const { mode, year, to } = state;
  const clampYear = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div>
      <h2 className="mb-3 text-[15px] font-medium text-ink">Your years</h2>
      <Segmented<Mode>
        label="Era"
        value={mode}
        onChange={(m) => set({ mode: m, to: m === "custom" ? Math.max(to, year) : to })}
        options={[
          { value: "birth", label: "Since I was born" },
          { value: "all", label: "All time" },
          { value: "custom", label: "Custom years" },
        ]}
      />

      {mode === "all" ? (
        <div className="mt-6">
          <div className="display text-[72px] text-ink sm:text-[88px]">
            {min}
            <span className="text-ink-3">–</span>
            {String(max).slice(2)}
          </div>
          <p className="mt-4 max-w-[36rem] text-[14px] leading-5 text-ink-2">
            {allTimeNote}
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
            <div>
              {mode === "custom" && <div className="mb-1 text-[13px] leading-5 text-ink-2">From</div>}
              <Stepper value={year} min={min} max={mode === "custom" ? to : max} onChange={(v) => set({ year: clampYear(v) })} label={mode === "birth" ? "Birth year" : "First season"} />
            </div>
            {mode === "custom" && (
              <div>
                <div className="mb-1 text-[13px] leading-5 text-ink-2">To</div>
                <Stepper value={to} min={year} max={max} onChange={(v) => set({ to: clampYear(v) })} label="Last season" />
              </div>
            )}
          </div>
          <div className="mt-4">
            <Ruler
              min={min}
              max={max}
              value={year}
              label={mode === "birth" ? "Birth year" : "First season"}
              onChange={(v) => set(mode === "custom" ? { year: Math.min(v, to) } : { year: v })}
              end={mode === "custom" ? { value: to, label: "Last season", onChange: (v) => set({ to: Math.max(v, year) }) } : undefined}
            />
          </div>
        </div>
      )}
    </div>
  );
}
