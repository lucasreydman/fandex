"use client";

import type { ReactNode } from "react";

function Act({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="h-8 font-medium text-ink underline decoration-line-2 underline-offset-4 transition-colors duration-150 hover:decoration-ink">
      {children}
    </button>
  );
}

/**
 * The line above a view that came from someone's link: it says so, and offers the way
 * back to the visitor's own teams, or to making some. When the visitor changes a shared
 * view into their own the line stays and says that, so nothing moves under their finger.
 */
export function LinkBar({ hasOwn, adopted, onOwn, onKeep, onLink }: { hasOwn: boolean; adopted: boolean; onOwn: () => void; onKeep: () => void; onLink: () => void }) {
  return (
    <aside aria-label="Shared view" className="flex flex-wrap items-center gap-x-3 rounded-[12px] bg-raised px-3 py-1 text-[13px] sm:gap-x-4 sm:px-4 sm:text-[14px] leading-5 text-ink-2">
      <span className="py-1.5">{adopted ? "You changed it, so this one is yours" : "You’re looking at a shared view"}</span>
      <span className="flex gap-x-3 sm:gap-x-4">
        {adopted ? (
          <Act onClick={onLink}>Back to theirs</Act>
        ) : (
          <>
            <Act onClick={onOwn}>{hasOwn ? "Back to mine" : "Make your own"}</Act>
            <Act onClick={onKeep}>Keep it</Act>
          </>
        )}
      </span>
    </aside>
  );
}
