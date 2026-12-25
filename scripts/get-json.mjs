// One JSON request, retried with a growing wait. The error says what the feed
// answered in words that can be shown to a person; the address goes to the log.

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getJson(url, tries = 5) {
  let last;
  for (let i = 0; i < tries; i++) {
    let wait = 600 * 2 ** i + Math.random() * 300;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(25000), headers: { accept: "application/json" } });
      if (res.ok) return await res.json();
      last = `answers HTTP ${res.status}`;
      if (res.status === 429) wait = Math.max(4000 * 2 ** i, Math.min(Number(res.headers.get("retry-after")) || 0, 60) * 1000);
      else if (res.status >= 400 && res.status < 500 && i >= 1) break; // a refusal will not change its mind
    } catch (e) {
      last = e?.name === "TimeoutError" ? "does not answer in time" : e instanceof SyntaxError ? "answers with something that is not data" : "cannot be reached";
    }
    if (i < tries - 1) await sleep(wait);
  }
  console.error(`request failed: ${url} ${last}`);
  throw new Error(`the feed at ${new URL(url).host} ${last}`);
}
