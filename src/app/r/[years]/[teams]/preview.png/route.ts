import { missing, wide } from "@/app/r/picture";
import { side } from "@/lib/side";

/** The picture a chat shows for a shared result. */
export async function GET(_: Request, { params }: { params: Promise<{ years: string; teams: string }> }) {
  const { years, teams } = await params;
  const fan = side(`${years}/${teams}`);
  return fan ? wide(fan) : missing();
}
