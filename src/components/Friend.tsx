"use client";

import { useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { savedPath } from "@/lib/share";
import type { Side } from "@/lib/side";
import { stored } from "@/lib/state";
import { Go, Percent } from "./bits";
import { Detail } from "./Detail";

/** One fan's result in the words of the card, and the one thing to do next. */
function Result({ side, children }: { side: Side; children: ReactNode }) {
  return (
    <section aria-label="The result" className="rounded-[16px] border border-line bg-card p-6 md:p-10">
      <h1 className="text-[20px] font-medium leading-7 text-ink">{side.who}</h1>
      <p className="mt-1 max-w-[44rem] text-pretty text-[15px] leading-[22px] text-ink-2">{side.names}</p>
      <div className="mt-6 grid gap-x-16 md:grid-cols-[auto_minmax(0,1fr)] md:items-end">
        <p className="flex flex-col text-[17px] leading-6 text-ink">
          Luckier than
          <Percent n={side.n} className="my-3 text-[128px] md:text-[176px]" sign="text-[50px] md:text-[68px]" />
          of fans
        </p>
        <div className="mt-4 md:mt-0">
          <h2 className="text-[28px] font-medium leading-8 text-ink">{side.title}</h2>
          <p className="mt-1 text-[15px] leading-[22px] text-ink-2">{side.line}</p>
          <div className="mt-6 flex">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** A friend's result, and the way to the visitor's own. Nothing is ever saved. */
export function Friend({ side }: { side: Side }) {
  const [same, setSame] = useState(false);
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSame(savedPath(stored())?.path === side.path);
    delete document.documentElement.dataset.boot;
  }, [side.path]);
  return (
    <>
      <Result side={side}>
        {same ? <Go href="/">This one is yours</Go> : <Go href={`/?vs=${side.path}`}>What’s yours?</Go>}
      </Result>
      <Detail side={side} title={side.who} alone />
    </>
  );
}
