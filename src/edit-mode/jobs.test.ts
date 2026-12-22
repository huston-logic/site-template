import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { JOBS, type Job } from "./jobs.ts";

test("there are 33 jobs, numbered 1 to 33 in order, each with its own kebab-case id", () => {
  assert.equal(JOBS.length, 33);
  assert.deepEqual(JOBS.map((job) => job.n), Array.from({ length: 33 }, (_, i) => i + 1));
  assert.equal(new Set(JOBS.map((job) => job.id)).size, 33);
  for (const job of JOBS) assert.match(job.id, /^[a-z]+(-[a-z]+)*$/, job.id);
});

test("tiers are 1 (jobs 1 to 7), 2 (8 to 18) and 3 (19 to 33), with budgets of 2, 3 and 4 taps", () => {
  const tierOf = (job: Job): 1 | 2 | 3 => (job.n <= 7 ? 1 : job.n <= 18 ? 2 : 3);
  for (const job of JOBS) {
    assert.equal(job.tier, tierOf(job), job.id);
    assert.equal(job.budget, job.tier + 1, job.id);
  }
});

test("each job says it in the owner's words, with no editor words", () => {
  for (const job of JOBS) {
    assert.ok(job.words.trim().length > 0, job.id);
    assert.doesNotMatch(job.words, /\b(sections?|blocks?|fields?|sheets?|tiles?)\b/i, job.id);
  }
});

test("the file imports nothing, so the editor, the Worker and the tests can all read it", () => {
  const source = readFileSync(fileURLToPath(new URL("./jobs.ts", import.meta.url)), "utf8");
  assert.doesNotMatch(source, /^\s*(import|export .* from)\b/m);
});
