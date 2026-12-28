import assert from "node:assert/strict";
import { test } from "node:test";
import { duplicateSeoProblems } from "./validate.ts";

test("two titles that differ only in their marks are the same title, as a search engine reads them", () => {
  const entry = (file: string, title: string) => ({ file, title, description: `About ${file}` });
  assert.equal(duplicateSeoProblems([entry("a", "Our **prices**")], [entry("b", "Our prices")]).length, 1);
  assert.equal(duplicateSeoProblems([entry("a", "Our prices")], [entry("b", "Our hours")]).length, 0);
});
