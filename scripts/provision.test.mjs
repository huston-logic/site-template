import assert from "node:assert/strict";
import { test } from "node:test";
import { formatReport, parseArgs, resolveAnswers } from "./provision.mjs";

test("--site alone is a dry run", () => {
  const a = parseArgs(["--site", "acme-site"]);
  assert.equal(a.site, "acme-site");
  assert.equal(a.apply, false);
  assert.equal(a.help, false);
  assert.equal(a.org, "huston-logic");
});

test("every option is read", () => {
  const a = parseArgs(["--site", "acme-site", "--apply", "--answers", "a.json", "--dir", "../x", "--org", "acme-org"]);
  assert.deepEqual({ ...a }, { site: "acme-site", apply: true, check: null, answers: "a.json", dir: "../x", org: "acme-org", help: false });
});

test("--check takes a folder", () => {
  const a = parseArgs(["--check", "../hustonlogic"]);
  assert.equal(a.check, "../hustonlogic");
  assert.equal(a.help, false);
});

test("--check with --apply is an error", () => {
  assert.throws(() => parseArgs(["--check", "../x", "--apply"]), /--check only reads/);
});

test("--check with --site is an error", () => {
  assert.throws(() => parseArgs(["--check", "../x", "--site", "y"]), /either --check or --site/);
});

test("no --site and no --check prints usage", () => {
  assert.equal(parseArgs([]).help, true);
  assert.equal(parseArgs(["--apply"]).help, true);
  assert.equal(parseArgs(["--help"]).help, true);
});

test("an unknown option, a missing value or a bad name is an error", () => {
  assert.throws(() => parseArgs(["--site", "x", "--frobnicate"]), /Unknown option --frobnicate/);
  assert.throws(() => parseArgs(["--site"]), /--site needs a value/);
  assert.throws(() => parseArgs(["--site", "--apply"]), /--site needs a value/);
  assert.throws(() => parseArgs(["--site", "Bad_Name"]), /lowercase/);
});

test("the report numbers what is left for you", () => {
  const text = formatReport({ done: [], already: ["Repo x"], wouldDo: ["Create y"], leftForYou: [{ text: "Add the zone", doc: "docs/HOSTING.md" }, { text: "Turn on R2", doc: "docs/EDITING.md (c)" }] }, { mode: "dry", repo: "huston-logic/x" });
  assert.match(text, /DRY RUN\. Nothing was changed/);
  assert.match(text, /1\. Add the zone \(docs\/HOSTING\.md\)/);
  assert.match(text, /2\. Turn on R2/);
  assert.match(text, /Would do\n {2}- Create y/);
});

test("saved answers that are not valid JSON give a fixed message that does not quote the file", async () => {
  const canary = "SECRET-CANARY-123";
  const io = { readFile: () => `{ not json ${canary}`, log() {} };
  await assert.rejects(
    resolveAnswers({ args: { site: "acme-site", answers: null }, io, root: "/r" }),
    (error) => /saved answers in out-provision\/acme-site\/answers\.json are not valid JSON/.test(error.message) && !error.message.includes(canary),
  );
});

test("the dry-run banner says where the answers were saved, when they were", () => {
  const empty = { done: [], already: [], wouldDo: [], leftForYou: [] };
  const saved = formatReport(empty, { mode: "dry", repo: "huston-logic/x", answersSaved: "out-provision/x/answers.json" });
  assert.match(saved, /DRY RUN\. Nothing was changed on GitHub, Cloudflare or the site folder\. Your answers were saved in out-provision\/x\/answers\.json/);
  const notSaved = formatReport(empty, { mode: "dry", repo: "huston-logic/x" });
  assert.equal(notSaved.includes("saved"), false);
});
