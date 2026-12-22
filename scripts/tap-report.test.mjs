import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { formatTable, parseLines, rows } from "./tap-report.mjs";

const SCRIPT = fileURLToPath(new URL("./tap-report.mjs", import.meta.url));

const jobs = [
  { id: "fix-words", n: 4, tier: 1, budget: 2 },
  { id: "swap-photo", n: 5, tier: 1, budget: 2 },
  { id: "add-review", n: 9, tier: 2, budget: 3 },
  { id: "add-event", n: 15, tier: 2, budget: 3 },
  { id: "hiring", n: 27, tier: 3, budget: 4 },
];
const lines = [
  JSON.stringify({ id: "fix-words", taps: 4, screens: ["Headline", "Text", "Headline"], choices: [12, 5, 3], done: true, sentence: false }),
  "",
  JSON.stringify({ id: "swap-photo", taps: 2, screens: ["Photo"], choices: [6], done: true, sentence: true }),
  JSON.stringify({ id: "add-review", taps: 0, screens: [], choices: [], done: false, why: "Reviews cannot be added." }),
  JSON.stringify({ id: "add-event", taps: 1, screens: ["Events"], choices: [4], done: false, why: "script failed: no such button" }),
].join("\n");

test("parseLines reads one result per line, skips blank and broken lines, and the last line for a job wins", () => {
  assert.equal(parseLines(lines).length, 4);
  const again = parseLines(`${lines}\n{"id":"fix-words","taps":2,"screens":[],"choices":[],"done":true}\n{"id":`);
  assert.equal(again.length, 4);
  assert.equal(again.find((r) => r.id === "fix-words").taps, 2);
  assert.deepEqual(parseLines(""), []);
});

test("the table has a row per job: taps, screens, the most choices on one screen and what happened", () => {
  const table = formatTable(jobs, parseLines(lines)).split("\n");
  assert.match(table[0], /^Job +Tier +Budget +Taps +Screens +Most choices +Result$/);
  const row = (id) => table.find((line) => line.startsWith(`4 ${id}`) || line.includes(` ${id} `));
  assert.match(row("fix-words"), /^4 fix-words +1 +2 +4 +3 +12 +over budget$/);
  assert.match(row("swap-photo"), /^5 swap-photo +1 +2 +2 +1 +6 +done; by one sentence$/);
  assert.match(row("add-review"), /^9 add-review +2 +3 +- +- +- +cannot be done: Reviews cannot be added\.$/);
  assert.match(row("add-event"), /^15 add-event +2 +3 +1 +1 +4 +script failed: no such button$/);
  assert.match(row("hiring"), /^27 hiring +3 +4 +- +- +- +not run$/);
  assert.match(table.at(-1), /^1 of 5 jobs within budget\. 1 cannot be done, 1 failed, 1 not run\.$/);
});

test("the data for --json carries the same answers", () => {
  const data = rows(jobs, parseLines(lines));
  assert.equal(data.length, 5);
  assert.deepEqual(data[0], { id: "fix-words", n: 4, tier: 1, budget: 2, taps: 4, screens: ["Headline", "Text", "Headline"], choices: [12, 5, 3], mostChoices: 12, sentence: false, result: "over budget" });
  assert.equal(data[4].result, "not run");
  assert.equal(data[4].taps, null);
});

test("without a build it says so in one line and exits 1", () => {
  const empty = mkdtempSync(join(tmpdir(), "tap-report-"));
  const ran = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", SCRIPT], { cwd: empty, encoding: "utf8" });
  assert.equal(ran.status, 1);
  assert.equal(`${ran.stdout}${ran.stderr}`.trim(), "Run npm run build first.");
});
