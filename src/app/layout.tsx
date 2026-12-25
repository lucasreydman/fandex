import type { Metadata, Viewport } from "next";
import { Gabarito } from "next/font/google";
import { BOOT_SCRIPT } from "@/lib/boot";
import "./globals.css";

const gabarito = Gabarito({ subsets: ["latin"], variable: "--font-gabarito", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://thefandex.vercel.app"),
  title: "Fandex: how lucky a sports fan are you?",
  description:
    "Pick your teams and the year you were born, and see how many fans had it worse. Every NFL, NBA, MLB and NHL season since 1903, plus MLS, the WNBA, NWSL, PWHL and CFL.",
  openGraph: {
    title: "How lucky a sports fan are you?",
    description: "Pick your teams and the year you were born, and see how many fans had it worse",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#dfe6ea" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1a21" },
  ],
};

// Runs before first paint so the saved or system theme never flashes, nor the wrong fan.
const themeScript = `try{var t=localStorage.getItem("fandex:theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={gabarito.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
