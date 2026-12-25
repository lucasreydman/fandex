import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { preview } from "@/app/r/preview";
import { Friend } from "@/components/Friend";
import { side } from "@/lib/side";

/** The whole page is made once per link, in full before it is sent, so a chat's crawler gets all of it and a bad link a real 404. */
export const ensureStatic = "navigation";
/** The build needs one example. Every other link is made when it is first opened. */
export const generateStaticParams = () => [{ years: "1990", teams: "nfl-nyj.nba-ny.mlb-nyy.nhl-nyr" }];

type Props = { params: Promise<{ years: string; teams: string }> };

const read = cache((path: string) => side(path) ?? notFound());

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { years, teams } = await params;
  const fan = read(`${years}/${teams}`);
  return preview(
    fan.path, `Luckier than ${fan.n}% of fans: ${fan.nicks}`, `${fan.who}, with the ${fan.names}. What’s yours?`,
    `${fan.who}: luckier than ${fan.n}% of fans. ${fan.names}`,
  );
}

export default async function FriendPage({ params }: Props) {
  const { years, teams } = await params;
  return <Friend side={read(`${years}/${teams}`)} />;
}
