"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { plain, savedPath, scoredLike } from "@/lib/share";
import type { Side } from "@/lib/side";
import { stored } from "@/lib/state";
import type { Team } from "@/lib/types";
import { gap, label, rows, theFan } from "@/lib/versus";
import type { Mine } from "@/lib/versus";
import { BIG, Go, Percent, Quiet } from "./bits";
import { Detail } from "./Detail";
import { ShareButton, ShareIcon } from "./Share";
import { Logo } from "./ui";

/** Two fans side by side. Before the visitor's own is worked out, its half is a quiet blank of the same size. */
export function Pair({ sides, mine, scoring = "With custom scoring", children }: {
  sides: [Side | null, Side];
  mine: Mine;
  /** What to say under a number that was worked out with changed scoring. */
  scoring?: string;
  children?: ReactNode;
}) {
  const [a, b] = sides;
  const both = a ? ([a, b] as [Side, Side]) : null;
  // On a phone more than five marks take a second line, kept free on both sides so the numbers stay level.
  const many = sides.some((s) => s && s.teams.length > 5);
  const table = rows([a ?? b, b]);
  return (
    <section aria-label="Two fans side by side" className="rounded-[16px] border border-line bg-card p-5 md:p-10">
      <h1 className="min-h-7 text-balance text-[20px] font-medium leading-7 text-ink md:min-h-8 md:text-[24px] md:leading-8">{both && gap(both, mine)}</h1>
      <div className="mt-5 grid grid-cols-2 gap-x-6 md:gap-x-16">
        {sides.map((s, i) => (
          <div key={i} className="min-w-0">
            <div className="text-[17px] font-medium leading-6 text-ink">{s ? label(i as 0 | 1, mine) : <>&nbsp;</>}</div>
            <div className="min-h-5 text-[13px] leading-5 text-ink-2">{s?.years.replace(/^./, (c) => c.toUpperCase())}</div>
            <div role="img" aria-label={s?.names} className={clsx("mt-2 flex min-h-6 flex-wrap content-start gap-1", many && "max-md:min-h-[52px]")}>{s?.teams.map(({ team }) => <Logo key={team.key} team={team as Team} size={24} />)}</div>
            <p className="mt-3 flex flex-col text-[15px] leading-[22px] text-ink">
              Luckier than
              {s ? <Percent n={s.n} className="my-2 text-[84px] md:text-[128px]" sign="text-[34px] md:text-[50px]" /> : <span className="my-2 h-[72px] w-24 rounded-[8px] bg-raised md:h-[110px] md:w-40" />}
              of fans
            </p>
            {sides.some((x) => x?.custom) && <p className="min-h-5 text-[13px] leading-5 text-ink-2">{s?.custom && scoring}</p>}
            <p className="mt-2 min-h-6 text-[17px] font-medium leading-6 text-ink max-sm:min-h-12">{s?.title}</p>
          </div>
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 md:gap-x-16">
        {table.map(({ name, values, better }) => (
          <Fragment key={name}>
            <dt className="col-span-2 border-t border-line pt-2 text-[13px] leading-5 text-ink-2">{name}</dt>
            {values.map((v, i) => {
              const won = both && better === i;
              return (
                <dd key={i} className={clsx("display flex h-10 items-center gap-2 pb-1 text-[28px]", won ? "text-good" : "text-ink")}>
                  {both || i ? v : ""}
                  {won && <><Check size={18} strokeWidth={2} aria-hidden /><span className="sr-only">better</span></>}
                </dd>
              );
            })}
          </Fragment>
        ))}
      </dl>
      <p className="border-t border-line pt-3 text-[13px] leading-5 text-ink-2">Each fan is measured against fans of the same leagues, over their own years</p>
      <div className="mt-5 flex min-h-14 flex-wrap items-center gap-x-6 gap-y-3">{children}</div>
    </section>
  );
}

export function SendBack({ mine, theirs, path }: { mine: Side; theirs: Side; path: string }) {
  return (
    <ShareButton wide align="left" path={path} text={`I’m luckier than ${mine.n}% of fans, you’re luckier than ${theirs.n}%`} className={BIG}>
      <ShareIcon size={20} strokeWidth={1.5} /> Send it back
    </ShareButton>
  );
}

/** For a third fan who has teams here: their own number, and the way to compare it with either of the two. */
function Third({ sides, own }: { sides: [Side, Side]; own: string }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let gone = false;
    import("@/lib/side").then((m) => { if (!gone) setN(m.side(scoredLike(own, sides[0].path))?.n ?? null); }).catch(() => { /* the two buttons work without it */ });
    return () => { gone = true; };
  }, [own, sides]);
  return (
    <div className="w-full">
      <p className="min-h-6 text-[17px] font-medium leading-6 text-ink">{n !== null && `You’re luckier than ${n}% of fans`}</p>
      <p className="mt-1 text-[15px] leading-[22px] text-ink-2">Put yours next to</p>
      <div className="mt-3 flex flex-wrap gap-3">
        {sides.map((s, i) => <Go key={i} href={`/r/${s.path}`}>{theFan(sides, i as 0 | 1)}</Go>)}
      </div>
    </div>
  );
}

/** A link that holds two fans. Neither is called "you" unless this browser's own teams are one of them. */
export function Two({ sides }: { sides: [Side, Side] }) {
  const [mine, setMine] = useState<Mine>(null);
  /** The visitor's own fan, when they have saved one. */
  const [own, setOwn] = useState<string | null>(null);
  const [a, b] = sides;
  useLayoutEffect(() => {
    const own = savedPath(stored())?.path;
    /* eslint-disable react-hooks/set-state-in-effect */
    setOwn(own ?? null);
    setMine(own === plain(a.path) ? 0 : own === plain(b.path) ? 1 : null);
    /* eslint-enable react-hooks/set-state-in-effect */
    delete document.documentElement.dataset.boot;
  }, [a.path, b.path]);
  return (
    <>
      <Pair sides={sides} mine={mine}>
        {mine === null ? (own ? <Third sides={sides} own={own} /> : <Go href={`/?vs=${a.path}/${b.path}`}>What’s yours?</Go>) : (
          <>
            <SendBack mine={sides[mine]} theirs={sides[1 - mine]} path={`/r/${a.path}/${b.path}`} />
            <Quiet href="/">See your full card</Quiet>
          </>
        )}
      </Pair>
      {/* The visitor's own come first. */}
      {(mine === 1 ? [1, 0] : [0, 1]).map((i) => <Detail key={i} side={sides[i]} title={mine === i ? "Your teams" : mine === null ? sides[i].who : "Their teams"} alone={false} yours={mine === i} />)}
    </>
  );
}
