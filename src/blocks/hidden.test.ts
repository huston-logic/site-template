import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { entryName, hiddenLists, withoutHidden } from "./hidden.ts";
import type { Fields } from "./schema.ts";
import { validateFields } from "./validate.ts";
import type { Context } from "./validate.ts";

const ctx: Context = { repo: { imageExists: () => true, fileExists: () => true }, pages: null };

describe("hidden entries", () => {
  const content = { heading: "Steps", items: [{ title: "One" }, { title: "Two", hidden: true }, { title: "Three" }] };

  it("are left out of the content a block gets", () => {
    assert.deepEqual(withoutHidden(content), { heading: "Steps", items: [{ title: "One" }, { title: "Three" }] });
  });
  it("leave content with nothing hidden as the very same object", () => {
    const plain = { items: [{ title: "One" }] };
    assert.equal(withoutHidden(plain), plain);
  });
  it("are listed with their place in the file and their words", () => {
    assert.deepEqual(hiddenLists(content), [{ p: "/items", h: [{ i: 1, l: "Two" }] }]);
    assert.deepEqual(hiddenLists({ items: [{ title: "One" }] }), []);
  });
  it("are named by their first words, cut", () => {
    assert.equal(entryName({ title: "x".repeat(60), hidden: true }).length, 40);
    assert.equal(entryName({ hidden: true }), "");
  });
});

describe("hidden in the content check", () => {
  const fields: Fields = {
    items: { kind: "list", label: "Steps", min: 2, max: 5, of: { kind: "object", label: "Step", fields: { title: { kind: "text", label: "Title", max: 40 } } } },
  };
  const run = (value: unknown) => validateFields(fields, value, "page.json", ctx);

  it("accepts hidden: true on an entry", () => {
    assert.deepEqual(run({ items: [{ title: "A" }, { title: "B" }, { title: "C", hidden: true }] }), []);
  });
  it("refuses hidden with any other value", () => {
    assert.ok(run({ items: [{ title: "A" }, { title: "B", hidden: false }] }).some((p) => p.includes("hidden")));
  });
  it("counts the minimum on the entries that are not hidden", () => {
    assert.ok(run({ items: [{ title: "A" }, { title: "B", hidden: true }] }).some((p) => p.includes("at least 2")));
  });
  it("still refuses any other unknown key", () => {
    assert.ok(run({ items: [{ title: "A" }, { title: "B", color: "red" }] }).some((p) => p.includes("color")));
  });
});
