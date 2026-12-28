import assert from "node:assert/strict";
import { test } from "node:test";
import { askStepLabel, stepSentence } from "./step-words.ts";

test("F6: a step an ask made is named for what changed, never for what was typed", () => {
  assert.equal(askStepLabel(1, "headline on Home"), "headline on Home");
  assert.equal(askStepLabel(3, "headline on Home"), "3 changes you asked for");
  assert.equal(stepSentence("Undid", askStepLabel(3, "")), "Undid: 3 changes you asked for.");
  assert.equal(stepSentence("Redid", "headline on Home"), "Redid: headline on Home.");
});

test("the line has exactly one full stop, and none after a cut word", () => {
  assert.equal(stepSentence("Undid", "everywhere: Open all day → Open late in Dece…"), "Undid: everywhere: Open all day → Open late in Dece…");
  assert.equal(stepSentence("Undid", "look Calm."), "Undid: look Calm.");
  assert.equal(stepSentence("Undid", "added a question on Home"), "Undid: added a question on Home.");
  assert.equal(stepSentence("Undid", "hid headline on Home"), "Undid: hid headline on Home.");
});
