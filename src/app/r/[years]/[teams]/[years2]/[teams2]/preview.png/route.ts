import { missing, pair } from "@/app/r/picture";
import { side } from "@/lib/side";

/** The picture for a link that holds two fans. */
export async function GET(_: Request, { params }: { params: Promise<{ years: string; teams: string; years2: string; teams2: string }> }) {
  const { years, teams, years2, teams2 } = await params;
  const a = side(`${years}/${teams}`);
  const b = a && side(`${years2}/${teams2}`);
  return a && b ? pair(a, b) : missing();
}
