import type { Metadata } from "next";
import { DATA_DAY } from "@/lib/side";

/** What a chat shows for a link: a title, a line and the picture. */
export function preview(path: string, title: string, description: string, alt: string): Metadata {
  const images = [{ url: `/r/${path}/preview.png?v=${DATA_DAY}`, width: 1200, height: 630, alt, type: "image/png" }];
  return {
    title: `${title} | Fandex`, description,
    alternates: { canonical: `/r/${path}` },
    openGraph: { title, description, images, type: "website", url: `/r/${path}`, siteName: "Fandex" },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
