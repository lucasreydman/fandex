// One JSON request, retried with a growing wait. The error says what the feed
// answered in words that can be shown to a person; the address goes to the log.

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A feed that takes calls and never answers would use up the whole run, one long wait at a
// time. After this many silences in a row a host is not asked again until the next run.
const SILENCES = 3;
const silent = new Map();

export async function getJson(url, tries = 5, { timeout = 25000 } = {}) {
  const { host } = new URL(url);
  let last = "does not answer in time";
  for (let i = 0; i < tries && (silent.get(host) ?? 0) < SILENCES; i++) {
    let wait = 600 * 2 ** i + Math.random() * 300;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { accept: "application/json" } });
      const body = res.ok ? await res.json() : null;
      silent.delete(host);
      if (res.ok) return body;
      last = `answers HTTP ${res.status}`;
      if (res.status === 429) wait = Math.max(4000 * 2 ** i, Math.min(Number(res.headers.get("retry-after")) || 0, 60) * 1000);
      else if (res.status >= 400 && res.status < 500 && i >= 1) break; // a refusal will not change its mind
    } catch (e) {
      if (e?.name === "TimeoutError") silent.set(host, (silent.get(host) ?? 0) + 1);
      last = e?.name === "TimeoutError" ? "does not answer in time" : e instanceof SyntaxError ? "answers with something that is not data" : "cannot be reached";
    }
    if (i < tries - 1) await sleep(wait);
  }
  console.error(`request failed: ${url} ${last}`);
  throw new Error(`the feed at ${host} ${last}`);
}
