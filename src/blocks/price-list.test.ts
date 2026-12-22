import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { registry } from "./definitions.ts";
import { validateContent } from "./validate.ts";
import type { Context } from "./validate.ts";

const ctx: Context = { repo: { imageExists: () => true, fileExists: () => true }, pages: null };
const problems = (content: unknown): string[] => {
  const def = registry.find((entry) => entry.type === "price-list");
  assert.ok(def, "the price list is registered");
  return validateContent(def, content, "page.json", ctx);
};
const example = (): Record<string, unknown> => ({ ...(registry.find((entry) => entry.type === "price-list")?.example as Record<string, unknown>) });

describe("the price list section", () => {
  it("takes its own example", () => {
    assert.deepEqual(problems(example()), []);
  });
  it("needs a price on every item, and takes an item with no line under its name", () => {
    assert.ok(problems({ ...example(), items: [{ name: "A thing" }] }).some((p) => p.includes("price")));
    assert.deepEqual(problems({ ...example(), items: [{ name: "A thing", price: "$12" }] }), []);
  });
  it("holds at most 30 items and at least one", () => {
    const items = (n: number) => Array.from({ length: n }, () => ({ name: "A thing", price: "$12" }));
    assert.deepEqual(problems({ ...example(), items: items(30) }), []);
    assert.ok(problems({ ...example(), items: items(31) }).some((p) => p.includes("30")));
    assert.ok(problems({ ...example(), items: [] }).length > 0);
  });
});
