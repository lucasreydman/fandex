"use client";

import clsx from "clsx";
import { Share } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/** Phones and tablets have a share sheet people use. On a desktop a copied link is handier. */
const onPhone = () => typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
const cancelled = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/** A word under a button, over whatever is there, so that saying it never moves the page. */
function Bubble({ align, children }: { align: "left" | "right"; children: ReactNode }) {
  return (
    <span className={clsx("absolute top-full z-20 mt-2 block w-max max-w-[min(340px,calc(100vw-64px))] rounded-[10px] border border-line-2 bg-card p-3 text-left text-[13px] font-normal leading-5 text-ink shadow-[var(--shadow)]", align === "right" ? "right-0" : "left-0")}>
      {children}
    </span>
  );
}

/** Sends a sentence and a link: through the phone's own share sheet, or else by copying both. */
export function ShareButton({ text, path, align = "right", wide = false, className, children }: {
  text: string;
  path: string;
  align?: "left" | "right";
  /** The full width of a phone. */
  wide?: boolean;
  className: string;
  children: ReactNode;
}) {
  const [said, setSaid] = useState<"copied" | "blocked" | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (said === "copied") {
      const t = setTimeout(() => setSaid(null), 2400);
      return () => clearTimeout(t);
    }
    if (said !== "blocked") return;
    field.current?.select();
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setSaid(null);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", away); };
  }, [said]);

  const share = async () => {
    const url = window.location.origin + path;
    if (onPhone()) {
      try { return await navigator.share({ text, url }); } catch (e) { if (cancelled(e)) return; }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setSaid("copied");
    } catch { setSaid("blocked"); }
  };

  return (
    <span ref={box} className={clsx("relative inline-flex", wide && "max-sm:w-full")}>
      <button type="button" onClick={share} className={className}>{children}</button>
      <span role="status">
        {said === "copied" && <Bubble align={align}>Message and link copied</Bubble>}
      </span>
      {said === "blocked" && (
        <Bubble align={align}>
          Copy this link to share it
          {/* 16px, or an iPhone zooms in on it. */}
          <input ref={field} readOnly aria-label="Link to copy" value={window.location.origin + path} onFocus={(e) => e.currentTarget.select()} className="mt-2 block h-10 w-[300px] max-w-full rounded-[8px] border border-line-2 bg-bg px-3 text-[16px] text-ink" />
        </Bubble>
      )}
    </span>
  );
}

export { Share as ShareIcon };
