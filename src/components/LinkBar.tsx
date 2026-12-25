"use client";

/**
 * The line above a view that came from someone's link: it says so, and offers the way
 * back to the visitor's own teams, or to making some.
 */
export function LinkBar({ hasOwn, onOwn, onKeep }: { hasOwn: boolean; onOwn: () => void; onKeep: () => void }) {
  const link = "h-8 font-medium text-ink underline decoration-line-2 underline-offset-4 transition-colors duration-150 hover:decoration-ink";
  return (
    <aside aria-label="Shared view" className="flex flex-wrap items-center gap-x-4 rounded-[12px] bg-raised px-4 py-1 text-[14px] leading-5 text-ink-2">
      <span className="py-1.5">You’re looking at a shared view</span>
      <span className="flex gap-x-4">
        <button type="button" className={link} onClick={onOwn}>{hasOwn ? "Back to mine" : "Make your own"}</button>
        <button type="button" className={link} onClick={onKeep}>Keep this one</button>
      </span>
    </aside>
  );
}
