import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { searchWords } from "./search-words.ts";

test("bold words that stand where a description is cut leave no stars behind", () => {
  const start = "Every one is sized for you and ";
  const text = `${start}**made to order in about three weeks**.`;
  const cut = searchWords(text, start.length + 10);
  assert.equal(cut, `${start}made to o…`);
  assert.equal(searchWords(text, 170), `${start}made to order in about three weeks.`);
});

// The pages cannot be loaded here (they need Next), so their source is read: a piece's description reaches the metadata only this way.
test("both pages of a catalog piece cut its description only after the marks are gone", () => {
  for (const page of ["../app/(site)/[...path]/page.tsx", "../app/(site)/blocks/catalog/[slug]/page.tsx"]) {
    const source = readFileSync(new URL(page, import.meta.url), "utf8");
    assert.match(source, /pageMetadata\(\{ title: view\.name, description: searchWords\(view\.description, 170\),/, page);
    assert.equal(source.split("view.description").length, 2, `${page}: the description is used once`);
  }
});
