import assert from "node:assert/strict";
import { test } from "node:test";
import { validateAnswers } from "./provision/answers.mjs";

const BASE = { repo: "demo-site", domain: "demo.example", businessName: "Demo Co", ownerEmails: ["owner@demo.example"] };
const problemsOf = (extra) => validateAnswers({ ...BASE, ...extra }).problems;

test("pipelineUrl must be exactly an https origin: no path, query, credentials or http", () => {
  const pipeline = (pipelineUrl) => problemsOf({ destination: "pipeline", pipelineUrl });
  assert.deepEqual(pipeline("https://pipeline.demo.example"), []);
  assert.deepEqual(pipeline("https://pipeline.demo.example:8443"), []);
  for (const bad of ["https://pipeline.demo.example/", "https://pipeline.demo.example/intake", "https://user:pw@pipeline.demo.example", "https://user@pipeline.demo.example", "http://pipeline.demo.example", "https://pipeline.demo.example?x=1", "https://Pipeline.Demo.example", "pipeline.demo.example"]) {
    assert.ok(pipeline(bad).some((p) => /pipelineUrl/.test(p)), bad);
  }
});

test("schedulerUrl: https, no credentials, no Apps Script host, no token-like query", () => {
  assert.deepEqual(problemsOf({ schedulerUrl: "https://cal.example.com/acme/intro?month=2026-12" }), []);
  for (const bad of [
    "http://cal.example.com/x",
    "https://user:pw@cal.example.com/x",
    "https://user@cal.example.com/x",
    "https://script.google.com/macros/s/abc/exec",
    "https://script.googleusercontent.com/macros/echo",
    "https://cal.example.com/x?token=abc",
    "https://cal.example.com/x?api_key=abc",
    "https://cal.example.com/x?client_secret=abc",
    "https://cal.example.com/x?sig=abc",
    "https://cal.example.com/x?auth=abc",
    "https://cal.example.com/x y",
    "not a url",
  ]) {
    assert.ok(problemsOf({ schedulerUrl: bad }).some((p) => /schedulerUrl/.test(p)), bad);
  }
});

test("businessName: no pipe, backtick or line break, at most 120 characters", () => {
  assert.deepEqual(problemsOf({ businessName: "Smith & Sons, Plumbing" }), []);
  assert.deepEqual(problemsOf({ businessName: "x".repeat(120) }), []);
  for (const bad of ["A | B", "A `B`", "A\nB", "A\rB", "x".repeat(121)]) {
    assert.ok(problemsOf({ businessName: bad }).some((p) => /businessName/.test(p)), JSON.stringify(bad));
  }
});

test("a value that starts like a well-known key is refused as a secret", () => {
  for (const v of ["sk-ant-abc", "sk_live_abc", "sk_test_abc", "rk_live_abc", "rk_test_abc", "re_abc123", "ghp_abc", "github_pat_abc", "whsec_abc", "xoxb-abc"]) {
    const r = validateAnswers({ ...BASE, businessName: v });
    assert.equal(r.answers, null, v);
    assert.ok(r.problems.some((p) => /looks like a secret/.test(p)), v);
    assert.equal(r.problems.join("\n").includes(v), false, "the value is never repeated");
  }
  assert.equal(validateAnswers({ ...BASE, ownerEmails: ["sk-abc@demo.example"] }).answers, null);
  assert.deepEqual(problemsOf({ businessName: "Reed Co" }), []);
});

test("Edit mode defaults to on, and an answers file can turn it off", () => {
  assert.equal(validateAnswers({ ...BASE }).answers.editMode, true);
  assert.equal(validateAnswers({ ...BASE, editMode: false }).answers.editMode, false);
});

test("the ask box needs Edit mode when the site has the editor", () => {
  assert.ok(problemsOf({ editor: true, editMode: false, ai: true }).some((p) => p.startsWith("ai needs editMode")));
  assert.deepEqual(problemsOf({ editor: true, editMode: true, ai: true }), []);
  assert.deepEqual(problemsOf({ editor: false, editMode: false, ai: true }), []);
});
