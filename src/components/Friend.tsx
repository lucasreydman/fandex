"use client";

import { useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { plain, savedPath, scoredLike, theirs } from "@/lib/share";
import type { Side } from "@/lib/side";
import { stored } from "@/lib/state";
import type { Team } from "@/lib/types";
import { Go, Percent, QUIET, Quiet } from "./bits";
import { Detail } from "./Detail";
import { Logo } from "./ui";
import { Pair, SendBack } from "./Versus";

/** One fan's result in the words of the card, and the one thing to do next. */
function Result({ side, who, yours, children }: { side: Side; who: string; yours: boolean; children: ReactNode }) {
  return (
    <section aria-label="The result" className="rounded-[16px] border border-line bg-card p-6 md:p-10">
      <h1 className="text-[20px] font-medium leading-7 text-ink">{who}</h1>
      <div aria-hidden className="mt-3 flex flex-wrap gap-1">{side.teams.map(({ team }) => <Logo key={team.key} team={team as Team} size={28} />)}</div>
      <p className="mt-2 max-w-[44rem] text-pretty text-[15px] leading-[22px] text-ink-2">{side.names}</p>
      <div className="mt-6 grid gap-x-16 md:grid-cols-[auto_minmax(0,1fr)] md:items-end">
        <p className="flex flex-col text-[17px] leading-6 text-ink">
          Luckier than
          <Percent n={side.n} className="my-3 text-[128px] md:text-[176px]" sign="text-[50px] md:text-[68px]" />
          of fans
        </p>
        <div className="mt-4 md:mt-0">
          <h2 className="text-[28px] font-medium leading-8 text-ink">{side.title}</h2>
          <p className="mt-1 text-[15px] leading-[22px] text-ink-2">{yours ? side.line : theirs(side.line)}</p>
          {side.custom && <p className="mt-1 text-[13px] leading-5 text-ink-2">With {yours ? "your" : "their"} own scoring</p>}
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** Saves the result as the visitor's own, for a fan who opens their link on another phone or computer. */
function ThisIsMe({ path }: { path: string }) {
  const keep = () => import("@/lib/side").then((m) => window.location.assign(m.keep(path))).catch(() => { /* it did not load: another tap tries again */ });
  return <button type="button" onClick={keep} className={`${QUIET} h-11 max-sm:w-full`}>This is me</button>;
}

/**
 * A friend's result. Someone with no teams here sees it alone, with the way to their own. Someone
 * who has teams sees the two together: lib/boot.ts marks the page before first paint, so theirs
 * stands in its place from the start and only the visitor's half fills in. Both are scored the way the link says. Nothing is saved unless they say it is them.
 */
export function Friend({ side }: { side: Side }) {
  // Undefined until this browser's teams are known, null when there are none to compare.
  const [mine, setMine] = useState<Side | null | undefined>(undefined);
  const [saved, setSaved] = useState({ teams: false, custom: false, same: false });

  useLayoutEffect(() => {
    const own = savedPath(stored());
    /* eslint-disable react-hooks/set-state-in-effect */
    const same = own?.path === plain(side.path);
    setSaved({ teams: !!own, custom: !!own?.custom, same });
    if (!own || same) return setMine(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    let gone = false;
    import("@/lib/side").then((m) => m.side(scoredLike(own.path, side.path))).catch(() => null).then((s) => { if (!gone) setMine(s); });
    return () => { gone = true; };
  }, [side.path]);
  useLayoutEffect(() => {
    if (mine !== undefined) delete document.documentElement.dataset.boot;
  }, [mine]);

  const who = saved.same ? `You, ${side.years}` : side.who;
  const alone = (
    <Result side={side} who={who} yours={saved.same}>
      {saved.teams ? <Go href="/">See your full card</Go> : <><Go href={`/?vs=${side.path}`}>What’s yours?</Go><ThisIsMe path={side.path} /></>}
    </Result>
  );
  return (
    <>
      {mine === undefined && <div className="boot-card" aria-hidden><Pair sides={[null, side]} mine={0} scoring="With their scoring" /></div>}
      {mine ? (
        <Pair sides={[mine, side]} mine={0} scoring="With their scoring">
          <SendBack mine={mine} theirs={side} path={`/r/${mine.path}/${side.path}`} />
          <Quiet href="/">See your full card</Quiet>
          {(side.custom || saved.custom) && <p className="w-full text-[13px] leading-5 text-ink-2">{side.custom ? "They changed the scoring, so both numbers use theirs. Your own card can show a different one" : "Both use the standard scoring, not the one you set"}</p>}
        </Pair>
      ) : <div className={mine === undefined ? "boot-page" : undefined}>{alone}</div>}
      {mine && <Detail side={mine} title="Your teams" alone={false} yours />}
      {/* Out of sight along with the rest until it is known whether the visitor's own teams go above it. */}
      <div className={mine === undefined ? "boot-page" : undefined}><Detail side={side} title={mine ? "Their teams" : who} alone={!mine} yours={saved.same} /></div>
    </>
  );
}
