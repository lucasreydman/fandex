import type { Metadata } from "next";
import { Wordmark } from "@/components/ui";

export const metadata: Metadata = { title: "Nothing here | Fandex" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[960px] flex-col items-start px-4 pt-5 sm:px-8">
      <Wordmark />
      <h1 className="display mt-24 text-[44px] text-ink sm:text-[64px]">Nobody at this address</h1>
      <p className="mt-4 text-[17px] leading-6 text-ink-2">The link may have lost a piece on its way to you</p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="mt-8 flex h-14 items-center rounded-[12px] bg-ink px-8 text-[18px] font-medium text-bg transition-[transform,opacity] duration-150 active:scale-[0.98]">Get your own number</a>
    </main>
  );
}
