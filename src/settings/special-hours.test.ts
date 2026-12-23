import assert from "node:assert/strict";
import { test } from "node:test";
import { closureName, closureNotice, currentSpecialHours, formatDates, formatSpecialHours, shortDate, specialHoursChanges, specialHoursLd, specialHoursProblems, specialHoursShapeProblems, withSpecialHours, type SpecialHours } from "./special-hours.ts";

const TODAY = "2026-11-20";
const closed = (from: string, to = from): SpecialHours => ({ from, to, closed: true });
const hours = (from: string, opens: string, closes: string, to = from): SpecialHours => ({ from, to, opens, closes });
const OVERLAP = (day: string) => `You already have different hours for ${day}. Change that one.`;

test("good lists pass: none, one day, a range, different hours, a label, today itself", () => {
  for (const list of [[], [closed("2026-11-26")], [closed(TODAY)], [closed("2026-12-24", "2026-12-26"), hours("2026-12-31", "09:00", "13:00")], [{ ...closed("2026-11-26"), label: "Thanksgiving" }]]) {
    assert.deepEqual(specialHoursProblems(list, TODAY), [], JSON.stringify(list));
  }
});

test("a day that is not real, a backwards range and an unknown key are refused in plain words", () => {
  assert.deepEqual(specialHoursProblems([closed("2027-02-30")], TODAY), ["Pick a real day."]);
  assert.deepEqual(specialHoursProblems([{ to: "2026-11-26", closed: true }], TODAY), ["Pick a real day."]);
  assert.deepEqual(specialHoursProblems([closed("2026-12-26", "2026-12-24")], TODAY), ["The last day is before the first day. Pick a later last day."]);
  assert.match(specialHoursProblems([{ ...closed("2026-11-26"), note: "x" }], TODAY)[0], /"note"/);
  assert.equal(specialHoursProblems("closed", TODAY).length, 1);
  assert.equal(specialHoursProblems(["closed"], TODAY).length, 1);
});

test("times: closed or both times, real ones, closing after opening", () => {
  assert.deepEqual(specialHoursProblems([hours("2026-11-26", "13:00", "09:00")], TODAY), ["Thursday closes at or before it opens. Pick a later closing time."]);
  assert.deepEqual(specialHoursProblems([hours("2026-11-26", "09:00", "09:00")], TODAY), ["Thursday closes at or before it opens. Pick a later closing time."]);
  assert.deepEqual(specialHoursProblems([hours("2026-11-26", "9am", "17:00")], TODAY), ["Thursday needs real times, like 09:00 and 17:00."]);
  for (const bad of [{ from: "2026-11-26", to: "2026-11-26" }, { from: "2026-11-26", to: "2026-11-26", closed: false }, { from: "2026-11-26", to: "2026-11-26", opens: "09:00" }, { ...closed("2026-11-26"), opens: "09:00", closes: "10:00" }]) {
    assert.deepEqual(specialHoursProblems([bad], TODAY), ["Thursday must be closed, or have an opening and a closing time."], JSON.stringify(bad));
  }
});

test("400 days ahead is allowed and one day past that is not", () => {
  assert.deepEqual(specialHoursProblems([closed("2027-12-25")], TODAY), []);
  assert.deepEqual(specialHoursProblems([closed("2027-12-26")], TODAY), ["Pick a day no more than a year ahead."]);
  assert.deepEqual(specialHoursProblems([closed("2027-12-20", "2027-12-26")], TODAY), ["Pick a day no more than a year ahead."]);
});

test("two entries may not share a day; next to each other is fine; an ended one is ignored", () => {
  assert.deepEqual(specialHoursProblems([closed("2026-12-24", "2026-12-26"), hours("2026-12-24", "09:00", "12:00")], TODAY), [OVERLAP("December 24")]);
  assert.deepEqual(specialHoursProblems([closed("2026-12-26", "2026-12-28"), closed("2026-12-24", "2026-12-26")], TODAY), [OVERLAP("December 26")]);
  assert.deepEqual(specialHoursProblems([closed("2027-01-01"), closed("2027-01-01")], TODAY), [OVERLAP("January 1, 2027")]);
  assert.deepEqual(specialHoursProblems([closed("2026-12-24"), closed("2026-12-25")], TODAY), []);
  assert.deepEqual(specialHoursProblems([closed("2026-11-10", "2026-11-19"), closed("2026-11-19")], TODAY), []);
});

test("at most 30 that have not ended, and a label of at most 40 plain letters", () => {
  const many = Array.from({ length: 30 }, (_, i) => closed(new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)));
  assert.deepEqual(specialHoursProblems(many, TODAY), []);
  assert.deepEqual(specialHoursProblems([...many, closed("2026-11-19")], TODAY), []);
  assert.match(specialHoursProblems([...many, closed("2027-02-01")], TODAY)[0], /at most 30/);
  for (const label of ["x".repeat(41), "", "<b>Hi</b>", "[[Holiday]]", "a\nb", 4]) assert.equal(specialHoursProblems([{ ...closed("2026-11-26"), label }], TODAY).length, 1, String(label));
});

test("the file check needs no date: it allows an ended or a far-off entry, and still refuses a broken one", () => {
  assert.deepEqual(specialHoursShapeProblems([closed("2020-01-01"), closed("2099-12-25")]), []);
  assert.equal(specialHoursShapeProblems([closed("2099-12-25", "2099-12-24")]).length, 1);
  assert.equal(specialHoursShapeProblems([closed("2099-12-25"), closed("2099-12-25")]).length, 1);
});

test("current entries: not ended, soonest first; one that ends today still counts, one that ended yesterday does not", () => {
  const list = [closed("2026-12-24"), closed("2026-11-19"), closed("2026-11-18", TODAY)];
  assert.deepEqual(currentSpecialHours(list, TODAY), [closed("2026-11-18", TODAY), closed("2026-12-24")]);
  assert.deepEqual(currentSpecialHours(undefined, TODAY), []);
  assert.deepEqual(currentSpecialHours([{ from: "soon" }, 4], TODAY), []);
});

test("the words: a day, a range, times, and the year only when it is not this one", () => {
  assert.deepEqual(formatSpecialHours(closed("2026-11-26")), { days: "Thursday, November 26", time: "closed" });
  assert.deepEqual(formatSpecialHours(closed("2026-12-24", "2026-12-26")), { days: "Thursday, December 24 to Saturday, December 26", time: "closed" });
  assert.deepEqual(formatSpecialHours(hours("2026-12-31", "09:00", "13:00"), TODAY), { days: "Thursday, December 31", time: "9 am to 1 pm" });
  assert.equal(formatDates("2026-12-30", "2027-01-02", TODAY), "Wednesday, December 30 to Saturday, January 2, 2027");
  assert.equal(formatDates("2027-01-01", "2027-01-01", TODAY), "Friday, January 1, 2027");
  assert.equal(shortDate("2026-12-26", TODAY), "December 26");
  assert.equal(shortDate("2027-01-02", TODAY), "January 2, 2027");
});

test("search data: one entry each, 00:00 to 00:00 for closed, ended ones left out", () => {
  assert.deepEqual(specialHoursLd([hours("2026-12-31", "09:00", "13:00"), closed("2026-12-24", "2026-12-26"), closed("2026-11-19")], TODAY), [
    { "@type": "OpeningHoursSpecification", validFrom: "2026-12-24", validThrough: "2026-12-26", opens: "00:00", closes: "00:00" },
    { "@type": "OpeningHoursSpecification", validFrom: "2026-12-31", validThrough: "2026-12-31", opens: "09:00", closes: "13:00" },
  ]);
  assert.deepEqual(specialHoursLd(undefined, TODAY), []);
});

test("withSpecialHours adds in order, replaces the same days and drops what has ended", () => {
  const list = [closed("2026-12-24"), closed("2026-11-19")];
  assert.deepEqual(withSpecialHours(list, closed("2026-11-26"), TODAY), [closed("2026-11-26"), closed("2026-12-24")]);
  assert.deepEqual(withSpecialHours(list, hours("2026-12-24", "09:00", "12:00"), TODAY), [hours("2026-12-24", "09:00", "12:00")]);
  assert.deepEqual(withSpecialHours(undefined, { ...closed(TODAY), label: " Staff day " }, TODAY), [{ from: TODAY, to: TODAY, label: "Staff day", closed: true }]);
  assert.equal(list.length, 2);
});

test("a closure's name, its announcement and the change list's lines", () => {
  const four = hours("2026-12-31", "09:00", "13:00");
  assert.equal(closureName(closed("2026-11-26"), TODAY), "closed Thursday, November 26");
  assert.equal(closureName(four, TODAY), "open Thursday, December 31, 9 am to 1 pm");
  assert.equal(closureNotice(closed("2026-12-24", "2026-12-26"), TODAY), "Closed Thursday, December 24 to Saturday, December 26.");
  assert.equal(closureNotice(four, TODAY), "Open Thursday, December 31, 9 am to 1 pm.");
  assert.deepEqual(specialHoursChanges([closed("2026-12-24"), closed("2026-11-01")], [closed("2026-11-26"), four], TODAY), ["Closed Thursday, November 26", "Different hours Thursday, December 31: 9 am to 1 pm", "Took off the different hours for Thursday, December 24"]);
  assert.deepEqual(specialHoursChanges([closed("2026-12-24")], [hours("2026-12-24", "09:00", "12:00")], TODAY), ["Different hours Thursday, December 24: 9 am to 12 pm"]);
  assert.deepEqual(specialHoursChanges(undefined, [], TODAY), []);
});
