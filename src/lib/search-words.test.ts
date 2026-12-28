import assert from "node:assert/strict";
import { test } from "node:test";
import { searchWords } from "./search-words.ts";

test("bold words that stand where a description is cut leave no stars behind", () => {
  const start = "Every one is sized for you and ";
  const text = `${start}**made to order in about three weeks**.`;
  const cut = searchWords(text, start.length + 10);
  assert.equal(cut, `${start}made to o…`);
  assert.equal(searchWords(text, 170), `${start}made to order in about three weeks.`);
});
