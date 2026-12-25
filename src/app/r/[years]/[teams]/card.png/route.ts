import { missing, tall } from "@/app/r/picture";
import { side } from "@/lib/side";

/** The tall picture behind "Save picture". The only address that takes custom scoring, as a query. */
export async function GET(request: Request, { params }: { params: Promise<{ years: string; teams: string }> }) {
  const { years, teams } = await params;
  const query = new URL(request.url).searchParams;
  query.delete("v");
  const fan = side(`${years}/${teams}`, query);
  return fan ? tall(fan, query.size > 0) : missing();
}
