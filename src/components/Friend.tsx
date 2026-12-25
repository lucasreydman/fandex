"use client";

import { useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { plain, savedPath, scoredLike } from "@/lib/share";
import type { Side } from "@/lib/side";
import { stored } from "@/lib/state";
import type { Team } from "@/lib/types";
import { Go, Percent, Quiet } from "./bits";
import { Detail } from "./Detail";
import { Logo } from "./ui";
import { Pair, SendBack } from "./Versus";

/** One fan's result in the words of the card, and the one thing to do next. */
function Result({ side, children }: { side: Side; children: ReactNode }) {
  return (
    <section aria-label="The result" className="rounded-[16px] border border-line bg-card p-6 md:p-10">
      <h1 className="text-[20px] font-medium leading-7 text-ink">{side.who}</h1>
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
          <p className="mt-1 text-[15px] leading-[22px] text-ink-2">{side.line}</p>
          {side.custom && <p className="mt-1 text-[13px] leading-5 text-ink-2">With their own scoring</p>}
          <div className="mt-6 flex">{children}</div>
        </div>
      </div>
    </section>
  );
}

/**
 * A friend's result. Someone with no teams here sees it alone, with the way to their own. Someone
 * who has teams sees the two together: lib/boot.ts marks the page before first paint, so theirs
 * stands in its place from the start and only the visitor's half fills in. Both are scored the way the link says. Nothing is ever saved.
 */
export function Friend({ side }: { side: Side }) {
  // Undefined until this browser's teams are known, null when there are none to compare.
  const [mine, setMine] = useState<Side | null | undefined>(undefined);
  const [saved, setSaved] = useState({ teams: false, custom: false });

  useLayoutEffect(() => {
    const own = savedPath(stored());
    /* eslint-disable react-hooks/set-state-in-effect */
    setSaved({ teams: !!own, custom: !!own?.custom });
    if (!own || own.path === plain(side.path)) return setMine(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    let gone = false;
    import("@/lib/side").then((m) => m.side(scoredLike(own.path, side.path))).catch(() => null).then((s) => { if (!gone) setMine(s); });
    return () => { gone = true; };
  }, [side.path]);
  useLayoutEffect(() => {
    if (mine !== undefined) delete document.documentElement.dataset.boot;
  }, [mine]);

  const alone = (
    <Result side={side}>
      {saved.teams ? <Go href="/">See your full card</Go> : <Go href={`/?vs=${side.path}`}>What’s yours?</Go>}
    </Result>
  );
  return (
    <>
      {mine === undefined && <div className="boot-card" aria-hidden><Pair sides={[null, side]} mine={0} /></div>}
      {mine ? (
        <Pair sides={[mine, side]} mine={0}>
          <SendBack mine={mine} theirs={side} path={`/r/${mine.path}/${side.path}`} />
          <Quiet href="/">See your full card</Quiet>
          {saved.custom && !side.custom && <p className="w-full text-[13px] leading-5 text-ink-2">Both use the standard scoring, not the one you set</p>}
        </Pair>
      ) : <div className={mine === undefined ? "boot-page" : undefined}>{alone}</div>}
      <Detail side={side} title={side.who} alone={!mine} />
      {mine && <Detail side={mine} title="Your teams" alone={false} />}
    </>
  );
}
