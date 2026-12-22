// The pull request a publish opens: GitHub refuses a body over 65,536 characters, so a change list that is too long is cut (build 12).
import assert from "node:assert/strict";
import { test } from "node:test";
import { PULL_BODY_MAX, pullBody } from "./pull-body.ts";

const NOTE = "This list was shortened to fit. The full change is on this pull request's page, under Files changed.";
const said = "Yes, publish it.";

test("a list that fits goes in whole, with nothing said about its length", () => {
  const body = pullBody({ id: "p0000001", changeList: "Page / (\"Home\"):\n  Title:" }, said);
  assert.ok(body.includes("```text\nPage / (\"Home\"):\n  Title:\n```"));
  assert.ok(body.includes("> Yes, publish it."));
  assert.ok(!body.includes(NOTE));
});

test("a list past the cap is cut at a whole row, says so, and stays under GitHub's limit in UTF-16 code units", () => {
  assert.equal(PULL_BODY_MAX, 60_000);
  // Each pair is one letter to a reader and two code units to GitHub; an @ grows by one when it is defused.
  const row = (n: number): string => `  Row ${n}: \u{1F35E}\u{1F35E} @here`;
  const rows = Array.from({ length: 6000 }, (_, n) => row(n));
  const body = pullBody({ id: "p0000001", changeList: rows.join("\n") }, said);
  assert.ok(body.length <= PULL_BODY_MAX, String(body.length));
  assert.ok(body.length > PULL_BODY_MAX - 100, "no more is cut than needed");
  assert.ok(body.endsWith(`\n\`\`\`\n\n${NOTE}`));
  const kept = body.slice(body.indexOf("text\n") + 5, body.lastIndexOf("\n```")).split("\n");
  assert.deepEqual(kept.map((line) => line.replace("@\u200b", "@")), rows.slice(0, kept.length));
});

test("the longest yes and the longest fence still fit, and a single row that is too long is left out", () => {
  const body = pullBody({ id: "p0000001", changeList: `First row\n${"`".repeat(20_000)}\n${"x".repeat(70_000)}` }, "@\n".repeat(250));
  assert.ok(body.length <= PULL_BODY_MAX, String(body.length));
  assert.ok(body.includes("First row"));
  assert.ok(!body.includes("xxx"));
  assert.ok(body.endsWith(NOTE));
});

test("exactly the cap is not cut", () => {
  const frame = pullBody({ id: "p", changeList: "" }, said).length;
  const fits = pullBody({ id: "p", changeList: "x".repeat(PULL_BODY_MAX - frame) }, said);
  assert.equal(fits.length, PULL_BODY_MAX);
  assert.ok(!fits.includes(NOTE));
});
