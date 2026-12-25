import { Wordmark } from "@/components/ui";

export default function SharedLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <header className="border-b border-line bg-bg">
        <div className="mx-auto flex h-14 max-w-[960px] items-center px-4 sm:px-8">
          {/* A plain link, so the first page reads this browser's teams as it loads. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" aria-label="Fandex, home"><Wordmark /></a>
        </div>
      </header>
      <main className="mx-auto max-w-[960px] px-4 pb-24 pt-4 sm:px-8 sm:pt-8">{children}</main>
    </>
  );
}
