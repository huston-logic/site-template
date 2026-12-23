import assert from "node:assert/strict";
import { test } from "node:test";
import { closedOffer } from "./day-off.ts";

const TODAY = "2026-12-22";
const open = { opens: "09:00", closes: "17:00" };
const hours = { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open, saturday: open, sunday: "closed" };
const friday = { from: "2026-12-25", to: "2026-12-25", closed: true };

test("closed words offer the day off, asked in plain words", () => {
  for (const words of ["closed this Friday", "closed this Friday, December 25", "We are closed this Friday, December 25, for the holiday.", "Closed Friday. Happy holidays!", "Happy holidays! We are closed this Friday, December 25."]) {
    assert.deepEqual(closedOffer(words, { hours, specialHours: [] }, TODAY), { entry: friday, question: "Show Friday, December 25 as closed in your hours too?", done: "Friday, December 25 now shows as closed in your hours." }, words);
  }
  assert.equal(closedOffer("Closed December 24 to 26.", { hours, specialHours: [] }, TODAY)?.done, "Thursday, December 24 to Saturday, December 26 now show as closed in your hours.");
  assert.equal(closedOffer("Closed December 24 to 26.", { hours, specialHours: [] }, TODAY)?.question, "Show Thursday, December 24 to Saturday, December 26 as closed in your hours too?");
});

test("no offer: other words, a day that is already off or has hours of its own, and a site with no hours", () => {
  for (const words of ["Closing at 2 pm on Christmas Eve", "Closed-toe shoes are 20% off this Friday", "closed this Friday, December 26", "Open Friday 10 to 2", "closed February 30", "Closed Friday. Closed Monday.", ""]) assert.equal(closedOffer(words, { hours, specialHours: [] }, TODAY), null, words);
  assert.equal(closedOffer("closed Friday", { hours: null, specialHours: [] }, TODAY), null);
  assert.equal(closedOffer("closed Friday", { hours, specialHours: [{ from: "2026-12-24", to: "2026-12-26", closed: true }] }, TODAY), null);
  assert.equal(closedOffer("closed Friday", { hours, specialHours: [{ from: "2026-12-25", to: "2026-12-25", ...open }] }, TODAY), null);
  assert.equal(closedOffer("closed Sunday", { hours, specialHours: [] }, TODAY), null, "Sunday is closed every week");
});
