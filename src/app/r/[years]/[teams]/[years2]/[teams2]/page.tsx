import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { preview } from "@/app/r/preview";
import { Two } from "@/components/Versus";
import { side } from "@/lib/side";
import { gap } from "@/lib/versus";

export const ensureStatic = "navigation";
export const generateStaticParams = () => [{ years: "1990", teams: "nfl-nyj.nba-ny.mlb-nyy.nhl-nyr", years2: "1985", teams2: "nfl-chi.mlb-chc" }];

const read = cache((path: string) => side(path) ?? notFound());
type Props = { params: Promise<{ years: string; teams: string; years2: string; teams2: string }> };

async function fans(params: Props["params"]) {
  const { years, teams, years2, teams2 } = await params;
  return [read(`${years}/${teams}`), read(`${years2}/${teams2}`)] as [ReturnType<typeof read>, ReturnType<typeof read>];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const both = await fans(params);
  const [a, b] = both;
  const result = gap(both, null);
  return preview(
    `${a.path}/${b.path}`, result, `Luckier than ${a.n}% of fans with the ${a.nicks}, against ${b.n}% with the ${b.nicks}. What’s yours?`,
    `${a.who}: luckier than ${a.n}% of fans. ${b.who}: luckier than ${b.n}%`,
  );
}

export default async function TwoPage({ params }: Props) {
  return <Two sides={await fans(params)} />;
}
