import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { creditsFromLines, isFreeFee, resolveFacts, speakerFor } from "./facts.ts";

const file = JSON.parse(readFileSync(new URL("../content/handoff.json", import.meta.url), "utf8"));

test("the template defaults resolve with nothing missing", () => {
  const facts = resolveFacts(file);
  assert.deepEqual(facts.missing, []);
  assert.equal(facts.draft, false);
  assert.equal(facts.planName, "Standard");
  assert.equal(facts.priceText, "$17 a month");
  assert.equal(facts.credits, 100);
  assert.equal(facts.fromName, "Grant Huston");
  assert.equal(facts.both.length, 2);
  assert.equal(facts.note, "Requests to Huston Logic are quoted one at a time.");
});

test("the Plus plan has 300 credits", () => {
  const facts = resolveFacts({ ...file, plan: "plus" });
  assert.equal(facts.credits, 300);
  assert.equal(facts.priceText, "$39 a month");
  assert.equal(facts.draft, false);
});

test("a fee override replaces the price", () => {
  const facts = resolveFacts({ ...file, fee: "No charge" });
  assert.equal(facts.priceText, "No charge");
  assert.equal(facts.feeOverride, true);
});

test("a blank value is listed by name and makes a draft", () => {
  const blank = resolveFacts({ ...file, plan: "", from: { name: "", business: null } });
  assert.equal(blank.draft, true);
  assert.ok(blank.missing.includes("Which plan the client is on"));
  assert.ok(blank.missing.includes("Who the guide comes from (name)"));
  assert.ok(blank.missing.includes("Who the guide comes from (business)"));
});

test("a blank price is missing unless a fee stands in for it", () => {
  const plans = { standard: { ...file.plans.standard, price: "" } };
  assert.ok(resolveFacts({ ...file, plans }).missing.includes("The plan's price (or a fee to show instead)"));
  assert.equal(resolveFacts({ ...file, plans, fee: "Free for now" }).draft, false);
});

test("an unknown plan, and junk input, never throw", () => {
  assert.ok(resolveFacts({ ...file, plan: "gold" }).missing[0]?.includes("gold"));
  assert.equal(resolveFacts(null).draft, true);
  assert.equal(resolveFacts("nope").draft, true);
});

test("credits read from the lines", () => {
  assert.equal(creditsFromLines(["Hosting", "1,000 AI credits a month"]), 1000);
  assert.equal(creditsFromLines(["Hosting"]), null);
});

test("a free fee is read from explicit words only", () => {
  for (const fee of ["No charge", "no charge.", "NO CHARGE", "Free", "Free for now", "No cost", "Complimentary", "$0", "$0 a month", "Included"]) assert.equal(isFreeFee(fee), true, fee);
  for (const fee of ["", null, "$17 a month", "Half price", "$5", "Charged separately"]) assert.equal(isFreeFee(fee), false, String(fee));
  assert.equal(resolveFacts({ ...file, fee: "No charge" }).free, true);
  assert.equal(resolveFacts(file).free, false);
});

test("the speaker comes from how the site speaks", () => {
  assert.equal(speakerFor("Speak as we. Warm and plain."), "we");
  assert.equal(speakerFor("In the business's own voice, plain words"), "we");
  assert.equal(speakerFor("Our clients come first"), "we");
  assert.equal(speakerFor("First person, one person talking: I and my"), "I");
  assert.equal(speakerFor("Speaks as one person"), "I");
  assert.equal(speakerFor("Say I, never we"), "I");
  assert.equal(speakerFor("Short sentences. Plain words. No hype."), "neutral");
  assert.equal(speakerFor(""), "neutral");
  assert.equal(speakerFor(null), "neutral");
  assert.equal(speakerFor("we and I"), "neutral");
});
