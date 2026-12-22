import assert from "node:assert/strict";
import { test } from "node:test";
import { LINES, fitWarning } from "./fit.ts";

test("the lines each kind allows, on a phone and on a wide screen", () => {
  assert.deepEqual(LINES, {
    Headline: { phone: 4, wide: 3 },
    "Small heading": { phone: 2, wide: 1 },
    Button: { phone: 2, wide: 1 },
    Name: { phone: 2, wide: 2 },
    Role: { phone: 2, wide: 2 },
    Price: { phone: 2, wide: 2 },
    Date: { phone: 2, wide: 2 },
    Title: { phone: 2, wide: 2 },
  });
});

test("past its lines: one sentence, with the kind and the count", () => {
  assert.equal(fitWarning("Headline", "phone", { lines: 5, overflow: false }), "This headline runs to 5 lines on a phone. Shorter reads better.");
  assert.equal(fitWarning("Headline", "wide", { lines: 4, overflow: false }), "This headline runs to 4 lines on a wide screen. Shorter reads better.");
  assert.equal(fitWarning("Small heading", "wide", { lines: 2, overflow: false }), "This small heading runs to 2 lines on a wide screen. Shorter reads better.");
});

test("within its lines there is nothing to say", () => {
  for (const [kind, limit] of Object.entries(LINES)) {
    for (const at of ["phone", "wide"] as const) {
      assert.equal(fitWarning(kind, at, { lines: limit[at], overflow: false }), null, `${kind} ${at}`);
      assert.notEqual(fitWarning(kind, at, { lines: limit[at] + 1, overflow: false }), null, `${kind} ${at}`);
    }
  }
});

test("a kind with no limit never warns for lines, only for running past its box", () => {
  for (const word of ["Paragraph", "Intro", "constructor", "toString"]) assert.equal(fitWarning(word, "phone", { lines: 40, overflow: false }), null, word);
  assert.equal(fitWarning("Paragraph", "wide", { lines: 1, overflow: true }), "This paragraph's words don't fit on a wide screen.");
});

test("words that run past their box say so first", () => {
  assert.equal(fitWarning("Button", "phone", { lines: 1, overflow: true }), "This button's words don't fit on a phone.");
  assert.equal(fitWarning("Button", "wide", { lines: 3, overflow: true }), "This button's words don't fit on a wide screen.");
});
