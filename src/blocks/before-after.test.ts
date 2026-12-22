import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { registry } from "./definitions.ts";
import { validateContent } from "./validate.ts";
import type { Context } from "./validate.ts";

const ctx: Context = { repo: { imageExists: () => true, fileExists: () => true }, pages: null };
const find = () => registry.find((entry) => entry.type === "before-after");
const example = (): Record<string, unknown> & { pairs: Record<string, unknown>[] } => ({ ...(find()?.example as { pairs: Record<string, unknown>[] }) });
const problems = (content: unknown): string[] => {
  const def = find();
  assert.ok(def, "before and after is registered");
  return validateContent(def, content, "page.json", ctx);
};

describe("the before and after section", () => {
  it("takes its own example, and a pair with no caption", () => {
    assert.deepEqual(problems(example()), []);
    const { before, after } = example().pairs[0] ?? {};
    assert.deepEqual(problems({ ...example(), pairs: [{ before, after }] }), []);
  });
  it("needs both photos of a pair, each with a description", () => {
    const { before, after } = example().pairs[0] ?? {};
    assert.ok(problems({ ...example(), pairs: [{ before }] }).some((p) => p.includes("after")));
    assert.ok(problems({ ...example(), pairs: [{ after }] }).some((p) => p.includes("before")));
    assert.ok(problems({ ...example(), pairs: [{ before: { ...(before as object), alt: "photo" }, after }] }).length > 0);
  });
  it("holds one to six pairs", () => {
    const pair = example().pairs[0];
    assert.ok(problems({ ...example(), pairs: [] }).length > 0);
    assert.deepEqual(problems({ ...example(), pairs: Array.from({ length: 6 }, () => pair) }), []);
    assert.ok(problems({ ...example(), pairs: Array.from({ length: 7 }, () => pair) }).some((p) => p.includes("6")));
  });
});
