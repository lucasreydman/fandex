// Keeps one GitHub issue per league that needs a person: opened when a problem
// appears, edited while it changes, closed when it is gone.
//
// Usage: node scripts/tell-owner.mjs <problems.json> [--issues <open-issues.json>] [--send]
// Without --send it only prints what it would do and never goes near the network.
// With --send it needs GITHUB_TOKEN and GITHUB_REPOSITORY, which the workflow has.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BOT = "github-actions[bot]";
const marker = (league) => `<!-- fandex-data:${league} -->`;
// Text from a feed must not mention anyone or carry markup.
const tidy = (s) => String(s).replace(/[@<>`[\]]/g, "").slice(0, 300);

export function bodyOf({ league, lines }) {
  return [
    marker(league),
    ...lines.map((l) => `- ${tidy(l)}`),
    "",
    "The site keeps showing the last good copy it has. This issue closes by itself once the problem is gone.",
  ].join("\n");
}

/** What to do, given the problems found and the issues that are open now. */
export function plan({ problems, unsure = [] }, issues) {
  // The repo is public, so only issues this job opened itself count.
  const ours = issues.filter((i) => i.user?.login === BOT && !i.pull_request);
  const leagueOf = (i) => /<!-- fandex-data:(\w+) -->/.exec(i.body ?? "")?.[1];
  const steps = [];
  for (const p of problems) {
    const [title, body] = [tidy(p.title), bodyOf(p)];
    const [open, ...extra] = ours.filter((i) => leagueOf(i) === p.league).sort((a, b) => a.number - b.number);
    if (!open) steps.push({ do: "open", title, body });
    else if (open.title !== title || open.body.replace(/\r\n/g, "\n") !== body) steps.push({ do: "edit", number: open.number, title, body });
    for (const i of extra) steps.push({ do: "close", number: i.number, title: i.title });
  }
  for (const i of ours) {
    const league = leagueOf(i);
    if (!league || problems.some((p) => p.league === league)) continue;
    if (unsure.includes("all") || unsure.includes(league)) continue; // we could not check, so leave it be
    steps.push({ do: "close", number: i.number, title: i.title });
  }
  return steps;
}

async function github(method, url, body) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${url}`, {
    method,
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "refresh-data" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status} to ${method} ${url}`);
  return res.json();
}

async function openIssues() {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = await github("GET", `/issues?state=open&per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

async function main() {
  const [file, ...flags] = process.argv.slice(2);
  const send = flags.includes("--send");
  const found = JSON.parse(await readFile(file, "utf8"));
  const issues = send ? await openIssues() : flags.includes("--issues") ? JSON.parse(await readFile(flags[flags.indexOf("--issues") + 1], "utf8")) : [];
  const steps = plan(found, issues);
  if (!steps.length) console.log("nothing to tell");
  for (const s of steps) {
    console.log(`${send ? "" : "would "}${s.do} ${s.number ? `#${s.number} ` : ""}"${s.title}"`);
    if (!send) { if (s.body) console.log(s.body.replace(/^/gm, "    ")); continue; }
    if (s.do === "open") await github("POST", "/issues", { title: s.title, body: s.body });
    if (s.do === "edit") await github("PATCH", `/issues/${s.number}`, { title: s.title, body: s.body });
    if (s.do === "close") await github("PATCH", `/issues/${s.number}`, { state: "closed", state_reason: "completed" });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
