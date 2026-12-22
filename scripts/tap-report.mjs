// `npm run report:taps`: runs every owner job on the sample page in the demo, on a phone-sized screen, and prints how many taps,
// screens and choices each takes (design build 12, section 4.2). The jobs are tests/a11y/tap-budgets.spec.ts: this runs that
// file with TAP_REPORT set, and Playwright starts the preview server. Needs `npm run build` first. `-- --json` prints the data.
// PW_CHROME names the Chrome to use (default: /usr/bin/google-chrome when it is there); PW_PORT moves the preview server.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const RESULTS = "out-taps/results.jsonl";
const CHROME = "/usr/bin/google-chrome";

/** The results the spec appended, one JSON object a line. A later line for a job replaces an earlier one. */
export function parseLines(text) {
  const byId = new Map();
  for (const line of text.split("\n")) {
    try {
      const result = JSON.parse(line);
      if (typeof result?.id === "string") byId.set(result.id, result);
    } catch {
      // A blank or half-written line says nothing.
    }
  }
  return [...byId.values()];
}

function outcome(job, result) {
  if (!result) return "not run";
  const sentence = result.sentence ? "; by one sentence" : "";
  if (result.done) return `${result.taps > job.budget && !result.sentence ? "over budget" : "done"}${sentence}`;
  const why = result.why ?? "script failed: no change was saved";
  return `${why.startsWith("script failed") ? why : `cannot be done: ${why}`}${sentence}`;
}

/** One row per job, in the jobs' order. A job that did not run, or cannot be done, has no numbers. */
export function rows(jobs, results) {
  const byId = new Map(results.map((result) => [result.id, result]));
  return jobs.map((job) => {
    const result = byId.get(job.id);
    const counted = result && (result.done || result.taps > 0);
    return {
      id: job.id,
      n: job.n,
      tier: job.tier,
      budget: job.budget,
      taps: counted ? result.taps : null,
      screens: counted ? result.screens : null,
      choices: counted ? result.choices : null,
      mostChoices: counted && result.choices.length > 0 ? Math.max(...result.choices) : null,
      sentence: result?.sentence ?? null,
      result: outcome(job, result),
    };
  });
}

export function formatTable(jobs, results) {
  const data = rows(jobs, results);
  const table = [
    ["Job", "Tier", "Budget", "Taps", "Screens", "Most choices", "Result"],
    ...data.map((row) => [`${row.n} ${row.id}`, row.tier, row.budget, row.taps ?? "-", row.screens?.length ?? "-", row.mostChoices ?? "-", row.result].map(String)),
  ];
  const widths = table[0].map((_, column) => Math.max(...table.map((line) => line[column].length)));
  const lines = table.map((line) => line.map((cell, column) => cell.padEnd(widths[column])).join("  ").trimEnd());
  const count = (test) => data.filter((row) => test(row.result)).length;
  const rest = [
    [count((r) => r.startsWith("cannot be done")), "cannot be done"],
    [count((r) => r.startsWith("script failed")), "failed"],
    [count((r) => r === "not run"), "not run"],
  ]
    .filter(([n]) => n > 0)
    .map(([n, words]) => `${n} ${words}`);
  lines.push("", `${count((r) => r.startsWith("done"))} of ${data.length} jobs within budget.${rest.length > 0 ? ` ${rest.join(", ")}.` : ""}`);
  return lines.join("\n");
}

export async function main(argv) {
  const unknown = argv.find((arg) => arg !== "--json");
  if (unknown) throw new Error(`Unknown option ${unknown}. The only option is --json.`);
  const json = argv.includes("--json");
  if (!existsSync(join(process.cwd(), "out", "index.html"))) {
    console.error("Run npm run build first.");
    return 1;
  }
  const { JOBS } = await import("../src/edit-mode/jobs.ts");
  mkdirSync("out-taps", { recursive: true });
  rmSync(RESULTS, { force: true });
  const env = { ...process.env, TAP_REPORT: RESULTS };
  if (!env.PW_CHROME && existsSync(CHROME)) env.PW_CHROME = CHROME;
  const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
  const args = [cli, "test", "tests/a11y/tap-budgets.spec.ts", "--project", "mobile", "--trace", "off"];
  // The run's own output goes to stderr, so stdout holds only the table or the data.
  const run = spawnSync(process.execPath, args, { env, stdio: ["ignore", 2, 2] });
  const results = existsSync(RESULTS) ? parseLines(readFileSync(RESULTS, "utf8")) : [];
  if (run.status !== 0 && results.length === 0) {
    console.error("The jobs did not run: see the messages above.");
    return 1;
  }
  console.log(json ? JSON.stringify({ jobs: rows(JOBS, results) }, null, 2) : `\n${formatTable(JOBS, results)}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    },
  );
}
