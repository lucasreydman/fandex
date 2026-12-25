import { missing, tall } from "@/app/r/picture";
import { side } from "@/lib/side";

/** The tall picture behind "Save picture". */
export async function GET(_: Request, { params }: { params: Promise<{ years: string; teams: string }> }) {
  const { years, teams } = await params;
  const fan = side(`${years}/${teams}`);
  return fan ? tall(fan) : missing();
}
