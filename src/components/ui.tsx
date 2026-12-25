"use client";

import clsx from "clsx";
import { motion } from "motion/react";
import { createContext, useContext, useId, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { contrast } from "@/lib/color";
import { LEAGUE_MARK } from "@/lib/leagues";
import { sized } from "@/lib/logo";
import { BLOCKS, PITCH_BOX, PITCH_LINES } from "@/lib/shoe";
import type { League, Team } from "@/lib/types";

export const EASE = [0.22, 1, 0.36, 1] as const;
/** Null in the page as sent, before the browser has said which it is. */
export const ThemeContext = createContext<"light" | "dark" | null>(null);

/** One picture from a league feed, small copy first and the full-size address if that one fails. */
function Picture({ src, size, className }: { src: string; size: number; className?: string }) {
  const [full, setFull] = useState(false);
  return (
    // Logos are served by the league data provider; plain img keeps them out of the image optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      // A copy that failed before the app was running reports nothing later, so look once on arrival.
      ref={(el) => { if (el?.complete && el.currentSrc && !el.naturalWidth) setFull(true); }}
      src={full ? src : sized(src, size)}
      onError={() => setFull(true)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={clsx("shrink-0 object-contain", className)}
      style={{ width: size, height: size }}
    />
  );
}

/**
 * Artwork that comes in a light and a dark version. Until the theme is known both are in the page and
 * the stylesheet hides one, and a hidden lazy image is never downloaded.
 */
function Themed({ light, dark, size, className, lightClass }: { light: string; dark: string; size: number; className?: string; lightClass?: string }) {
  const theme = useContext(ThemeContext);
  if (light === dark && !lightClass) return <Picture key={light} src={light} size={size} className={className} />;
  return (
    <>
      {theme !== "dark" && <Picture key={`l${light}`} src={light} size={size} className={clsx(className, lightClass, !theme && "dark:hidden")} />}
      {theme !== "light" && <Picture key={`d${dark}`} src={dark} size={size} className={clsx(className, !theme && "hidden dark:block")} />}
    </>
  );
}

export function Logo({ team, size = 24, className }: { team: Team; size?: number; className?: string }) {
  // No artwork in the feed for this club: a plain monogram in its place.
  if (!team.logo) {
    return (
      <span
        aria-hidden
        className={clsx("num grid shrink-0 place-items-center rounded-full font-medium", className)}
        style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.3)), background: team.color, color: contrast(team.color, "#ffffff") >= 4.5 ? "#ffffff" : "#16130f" }}
      >
        {team.abbr.slice(0, 3)}
      </span>
    );
  }
  return <Themed light={team.logo} dark={team.logoDark ?? team.logo} size={size} className={className} />;
}

/** A league's own mark. Renders nothing for leagues without one, so the name beside it carries on alone. */
export function LeagueMark({ league, size = 16, onInk = false, className }: { league: League; size?: number; onInk?: boolean; className?: string }) {
  const mark = LEAGUE_MARK[league];
  if (!mark) return null;
  // White artwork is drawn in ink on a light surface.
  const ink = mark.white ? "brightness-0" : undefined;
  // On an ink-filled chip the surface is the opposite of the page, so the other artwork reads.
  if (onInk) return <InkMark mark={mark} size={size} className={className} ink={ink} />;
  return <Themed light={mark.light} dark={mark.dark} size={size} className={className} lightClass={ink} />;
}

/** Ink chips live in dialogs, which only open once the theme is known. */
function InkMark({ mark, size, className, ink }: { mark: { light: string; dark: string }; size: number; className?: string; ink?: string }) {
  const dark = useContext(ThemeContext) !== "dark";
  const src = dark ? mark.dark : mark.light;
  return <Picture key={src} src={src} size={size} className={clsx(className, !dark && ink)} />;
}

/** League mark and name together, for tabs, filters and chips. */
export function LeagueLabel({ league, onInk = false }: { league: League; onInk?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <LeagueMark league={league} size={16} onInk={onInk} />
      {league}
    </span>
  );
}

/** The title mark: a nail hole for a championship, and a nail that never went in for a final that was lost. */
export function TitleMark({ size = 10, hollow = false, className }: { size?: number; hollow?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden className={clsx("shrink-0", className)}>
      {hollow ? <circle cx="5" cy="5" r="2.3" fill="currentColor" /> : <circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" strokeWidth="2.2" />}
    </svg>
  );
}

/** The logo: a lucky horseshoe that is also a stadium seen from above. */
export function Mark({ size, className }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="12 4 176 192" aria-hidden className={clsx("shrink-0", className)}>
      <path d={BLOCKS} fill="currentColor" fillRule="evenodd" />
      <rect {...PITCH_BOX} fill="var(--good)" />
      <path d={PITCH_LINES} fill="none" stroke="var(--card)" strokeWidth="4" />
      <circle cx="100" cy="98" r="10" fill="none" stroke="var(--card)" strokeWidth="4" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-ink">
      <Mark size={32} />
      <span className="text-[24px] font-black leading-none tracking-[-0.02em]">Fandex</span>
    </span>
  );
}

export function Segmented<T extends string>({
  value, onChange, options, label, size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  size?: "sm" | "md";
}) {
  const id = useId();
  // One Tab stop for the whole row; the arrow keys, Home and End move along it.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = options.findIndex((o) => o.value === value);
    const n = options.length;
    const to = { ArrowRight: (at + 1) % n, ArrowDown: (at + 1) % n, ArrowLeft: (Math.max(at, 0) + n - 1) % n, ArrowUp: (Math.max(at, 0) + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[to]?.focus();
    onChange(options[to].value);
  };
  const reachable = options.some((o) => o.value === value) ? value : options[0]?.value;
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="inline-flex max-w-full overflow-x-auto rounded-[10px] bg-raised p-1 [scrollbar-width:none]">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            tabIndex={o.value === reachable ? 0 : -1}
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={clsx(
              "relative shrink-0 rounded-[6px] px-3 font-medium transition-colors duration-150",
              size === "sm" ? "h-7 text-[13px]" : "h-8 text-[14px]",
              active ? "text-ink" : "text-ink-2 hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-[6px] bg-card shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-line"
                transition={{ duration: 0.3, ease: EASE }}
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * A row of toggles where several can be on at once. An empty selection means all of
 * them: from there the first click narrows to that one, and further clicks add or remove.
 */
export function MultiToggle<T extends string>({
  values, onChange, options, label, allLabel = "All",
}: {
  values: T[];
  onChange: (v: T[]) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  allLabel?: string;
}) {
  const toggle = (v: T) => {
    const next = values.includes(v) ? values.filter((x) => x !== v) : options.map((o) => o.value).filter((x) => x === v || values.includes(x));
    // Every one switched on by hand is the same as All.
    onChange(next.length === options.length ? [] : next);
  };
  const item = (active: boolean) => clsx(
    "h-7 shrink-0 rounded-[6px] px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150",
    active ? "bg-card text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-line" : "text-ink-2 hover:text-ink",
  );
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[10px] bg-raised p-1 [scrollbar-width:none]">
      <button type="button" aria-pressed={!values.length} onClick={() => onChange([])} className={item(!values.length)}>{allLabel}</button>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={values.includes(o.value)} onClick={() => toggle(o.value)} className={item(values.includes(o.value))}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex items-center gap-2 text-left text-[14px] text-ink-2 transition-colors duration-150 hover:text-ink"
    >
      <span
        className={clsx(
          "relative h-5 w-8 shrink-0 rounded-[10px] transition-colors duration-150",
          checked ? "bg-ink" : "bg-line-2",
        )}
      >
        <span
          className={clsx(
            "absolute left-0.5 top-0.5 size-4 rounded-full bg-card transition-transform duration-150 ease-out",
            checked && "translate-x-3",
          )}
        />
      </span>
      {label}
    </button>
  );
}

export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-[10px] text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-raised hover:text-ink active:scale-[0.97]"
    >
      {children}
    </button>
  );
}

/** Batting-average style: .575, 1.000 */
export function pct(v: number): string {
  if (!Number.isFinite(v)) return "–";
  const s = v.toFixed(3);
  return v >= 1 ? s : s.replace(/^0/, "");
}

export function signed(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return "–";
  const s = Math.abs(v).toFixed(digits);
  return `${v < 0 ? "−" : "+"}${s}`;
}

/** The plain word for a season's standing, matching the legend: a full standard deviation clear of the league either way. */
export function rating(z: number): string {
  return z >= 1 ? " · great season" : z <= -1 ? " · awful season" : "";
}

export function record(w: number, l: number, t = 0): string {
  return t ? `${w}-${l}-${t}` : `${w}-${l}`;
}
