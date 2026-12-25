import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

/** The few pieces every shared page is made of. */
export const BIG = "flex h-14 items-center justify-center gap-2 rounded-[12px] bg-ink px-8 text-[18px] font-medium text-bg transition-[transform,opacity] duration-150 active:scale-[0.98] max-sm:w-full";
export const QUIET = "font-medium text-ink underline decoration-line-2 underline-offset-4 transition-colors duration-150 hover:decoration-ink";

export function Go({ href, children }: { href: string; children: ReactNode }) {
  // A plain link: the page it leads to reads its address and this browser's teams as it loads.
  return <a href={href} className={BIG}>{children} <ArrowRight size={20} strokeWidth={1.5} /></a>;
}

export function Quiet({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className={QUIET}>{children}</a>;
}

export function Percent({ n, className, sign }: { n: number; className: string; sign: string }) {
  return <span className={clsx("display text-ink", className)} style={{ lineHeight: 0.86 }}>{n}<span className={clsx("text-ink-3", sign)}>%</span></span>;
}
