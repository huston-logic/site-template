import assert from "node:assert/strict";
import { test } from "node:test";
import { LOGO_WORDS, fillLogoWords, logoProblem } from "./logo-rules.ts";

test("a logo that fits has no problem", () => {
  assert.equal(logoProblem(600, 200), null);
  assert.equal(logoProblem(160, 80), null);
  assert.equal(logoProblem(480, 80), null);
});

test("the first failing rule gives its filled sentence", () => {
  assert.equal(logoProblem(159, 100), fillLogoWords(LOGO_WORDS.tooSmall, 159, 100));
  assert.equal(logoProblem(200, 79), fillLogoWords(LOGO_WORDS.tooSmall, 200, 79));
  assert.equal(logoProblem(200, 300), fillLogoWords(LOGO_WORDS.tooTall, 200, 300));
  assert.equal(logoProblem(1000, 100), fillLogoWords(LOGO_WORDS.tooWide, 1000, 100));
  assert.match(logoProblem(100, 50) ?? "", /100 by 50 pixels/);
});
