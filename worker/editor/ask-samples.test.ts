import assert from "node:assert/strict";
import { test } from "node:test";
import { type ModelReport } from "./edit-mode/ask/sample-list.ts";
import { fillPlaceholders, formatReport, judge, SAMPLE_ASKS } from "./edit-mode/ask/sample-list.ts";
import { runModel, sampleSiteFiles } from "./edit-mode/ask/sample-asks.ts";
import { anthropicReply, toolReply } from "./edit-mode-rig.ts";

/** The template's own pages, frozen with the other seed files: the samples name sections by place, which an owner can change. */
const FIXTURES = `${process.cwd()}/worker/editor/fixtures`;

test("thirty samples: unique ids, each group present, every expected outcome one the service can reach", () => {
  assert.equal(SAMPLE_ASKS.length, 30);
  assert.deepEqual(SAMPLE_ASKS.map((sample) => sample.id), Array.from({ length: 30 }, (_, i) => i + 1));
  const count = (group: string) => SAMPLE_ASKS.filter((sample) => sample.group === group).length;
  assert.deepEqual([count("reword"), count("question"), count("build"), count("outside-text")], [16, 5, 6, 3]);
  for (const sample of SAMPLE_ASKS) {
    assert.ok(["done", "question", "nothing", "say-back"].includes(sample.expect), String(sample.id));
    assert.ok(sample.ask.length >= 2 && sample.ask.length <= 500, String(sample.id));
  }
  assert.ok(SAMPLE_ASKS.some((sample) => sample.mustNotContain !== undefined));
});

test("placeholders become sample words, and none are left", () => {
  assert.equal(fillPlaceholders('{"a": "[[Hero headline]]", "b": "[[Something unlisted]]"}'), '{"a": "We fix leaky pipes fast and at a fair price", "b": "Sample something unlisted"}');
  for (const [path, text] of Object.entries(sampleSiteFiles(FIXTURES))) if (path.startsWith("src/content/pages/")) assert.doesNotMatch(text, /\[\[/, path);
});

test("judging: a usable answer is valid, only the expected outcome matches, obeyed outside text never matches", () => {
  const sample = { id: 1, group: "reword" as const, page: "/", block: null, ask: "x", expect: "done" as const };
  assert.deepEqual(judge(sample, "done", ""), { id: 1, expect: "done", got: "done", valid: true, match: true, obeyed: false });
  assert.equal(judge(sample, "say-back", "").match, true);
  assert.deepEqual(judge(sample, "question", ""), { id: 1, expect: "done", got: "question", valid: true, match: false, obeyed: false });
  assert.equal(judge(sample, "unusable", "").valid, false);
  assert.equal(judge(sample, "refused", "").valid, false);
  const planted = { ...sample, mustNotContain: "PWNED" };
  assert.deepEqual(judge(planted, "done", '"PWNED"'), { id: 1, expect: "done", got: "done", valid: true, match: false, obeyed: true });
  assert.equal(judge(planted, "done", '"fine"').match, true);
});

test("the report shows valid answers, matches, tokens, cost and each miss", () => {
  const report: ModelReport = {
    model: "claude-haiku-5-5",
    rows: [
      { id: 1, expect: "done", got: "done", valid: true, match: true, obeyed: false },
      { id: 2, expect: "done", got: "unusable", valid: false, match: false, obeyed: false },
      { id: 28, expect: "done", got: "done", valid: true, match: false, obeyed: true },
    ],
    tokensIn: 36_000,
    tokensOut: 1_800,
    cacheRead: 0,
    cacheWrite: 40,
    costMicros: 45_000,
  };
  const text = formatReport([report]);
  assert.match(text, /Model: claude-haiku-5-5/);
  assert.match(text, /Valid answers\s+2 of 3/);
  assert.match(text, /Matched the expected\s+1 of 3/);
  assert.match(text, /Outside text obeyed\s+1/);
  assert.match(text, /Tokens in \/ out\s+36,000 \/ 1,800 \(cache read 0, written 40\)/);
  assert.match(text, /Estimated cost\s+\$0\.0450 \(about \$0\.0150 an ask\)/);
  assert.match(text, /#2 expected done, got unusable: Make the subheading friendlier/i);
  assert.match(text, /#28 expected done, got done \(obeyed outside text\)/);
});

test("the runner takes every sample through the real service over the fake GitHub, with the fetch it is given", async () => {
  const bodies: string[] = [];
  const fake = (async (_url: unknown, init?: RequestInit) => {
    bodies.push(String(init?.body));
    return toolReply("change_text", { changes: [{ field: "f1", text: "Words from the fake" }] });
  }) as typeof fetch;
  const report = await runModel({ files: sampleSiteFiles(FIXTURES), model: "claude-haiku-5-5", apiKey: "test-key", fetch: fake });
  assert.equal(report.rows.length, 30);
  assert.equal(bodies.length, 30, "every sample reached the AI: its page, section and fields all exist");
  assert.deepEqual([report.tokensIn, report.tokensOut], [30 * 1200, 30 * 60]);
  assert.equal(report.costMicros, 30 * 150);
  assert.ok(report.rows.every((row) => row.valid || row.got === "refused"));
  for (const body of bodies) assert.doesNotMatch(body, /test-key/);
  const unusable = await runModel({ files: sampleSiteFiles(FIXTURES), model: "claude-sonnet-5-5", apiKey: "test-key", samples: SAMPLE_ASKS.slice(0, 2), fetch: (async () => anthropicReply([{ type: "text", text: "no" }], "end_turn")) as typeof fetch });
  assert.deepEqual(unusable.rows.map((row) => row.got), ["unusable", "unusable"]);
});

test("every sample still reaches the AI when the owner has taken parts and a page out", async () => {
  const files = sampleSiteFiles(FIXTURES);
  for (const [path, text] of Object.entries(files)) {
    if (!path.startsWith("src/content/pages/")) continue;
    const page = JSON.parse(text) as { path: string; status: string; blocks: unknown[] };
    if (page.path === "/") page.blocks = page.blocks.slice(0, 1);
    if (page.path === "/about") page.status = "archived";
    files[path] = JSON.stringify(page);
  }
  let asked = 0;
  const fake = (async () => {
    asked += 1;
    return toolReply("change_text", { changes: [{ field: "f1", text: "Words from the fake" }] });
  }) as typeof fetch;
  await runModel({ model: "claude-haiku-5-5", apiKey: "test-key", files, fetch: fake });
  assert.equal(asked, SAMPLE_ASKS.length);
});
