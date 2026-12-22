import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { registry } from "./definitions.ts";
import { validateContent } from "./validate.ts";
import type { Context } from "./validate.ts";

const ctx: Context = { repo: { imageExists: () => true, fileExists: () => true }, pages: null };
const find = () => registry.find((entry) => entry.type === "hiring");
const problems = (content: unknown): string[] => {
  const def = find();
  assert.ok(def, "we're hiring is registered");
  return validateContent(def, content, "page.json", ctx);
};
const jobs = (n: number) => Array.from({ length: n }, () => ({ title: "A job" }));

describe("the we're hiring section", () => {
  it("takes its own example, and one job with no line and no button", () => {
    assert.deepEqual(problems(find()?.example), []);
    assert.deepEqual(problems({ heading: "We're hiring", jobs: jobs(1) }), []);
  });
  it("holds one to ten jobs, each with a name", () => {
    assert.deepEqual(problems({ heading: "We're hiring", jobs: jobs(10) }), []);
    assert.ok(problems({ heading: "We're hiring", jobs: jobs(11) }).some((p) => p.includes("10")));
    assert.ok(problems({ heading: "We're hiring", jobs: [] }).length > 0);
    assert.ok(problems({ heading: "We're hiring", jobs: [{ detail: "A line" }] }).some((p) => p.includes("title")));
  });
});
