/**
 * The address of a logo near the size it is drawn at. The league feeds hand out artwork at 500px and
 * up, as much as half a megabyte for an 18px mark. Each host offers smaller copies in its own way, and
 * a host with none keeps its full-size address. A few fixed sizes, so one download serves many places.
 */
export function sized(url: string, size: number): string {
  const small = size <= 24;
  if (url.startsWith("https://a.espncdn.com/i/")) {
    const px = small ? 80 : size <= 40 ? 120 : 160;
    return `https://a.espncdn.com/combiner/i?img=${new URL(url).pathname}&w=${px}&h=${px}`;
  }
  // Stored here as /small, 200px. /tiny is 100px.
  if (/^https:\/\/r2\.thesportsdb\.com\/.*\/small$/.test(url) && size <= 40) return url.replace(/small$/, "tiny");
  // Its only small copies are 50px, and its one JPEG has none.
  if (/^https:\/\/assets\.leaguestat\.com\/pwhl\/logos\/\d+\.png$/.test(url) && small) return url.replace("/logos/", "/logos/50x50/");
  return url;
}
