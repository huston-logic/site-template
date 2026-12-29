import assert from "node:assert/strict";
import { test } from "node:test";
import { closedInWords, parseClosure, whichNextDay } from "./closure-sentence.ts";
import { specialHoursProblems } from "./special-hours.ts";

/** A Wednesday. */
const TODAY = "2026-12-23";
const closed = (from: string, to = from) => ({ entry: { from, to, closed: true } });
const open = (from: string, opens: string, closes: string, to = from) => ({ entry: { from, to, opens, closes } });
const which = (weekday: string, ...days: [string, { entry: unknown }][]) => ({ which: `Which ${weekday} do you mean?`, choices: days.map(([words, { entry }]) => ({ words, entry })) });
const GONE = { ask: "That date doesn't exist." };

const TABLE: [string, unknown][] = [
  ["closed friday", closed("2026-12-25")],
  ["Closed Friday.", closed("2026-12-25")],
  ["closed on friday", closed("2026-12-25")],
  ["closed this fri", closed("2026-12-25")],
  ["we're closed friday", closed("2026-12-25")],
  ["We’re closed Friday, please!", closed("2026-12-25")],
  ["please say we are closed friday", null],
  ["we are closed on december 24", closed("2026-12-24")],
  ["the shop is closed dec 24", closed("2026-12-24")],
  ["Please, the shop is closed Dec. 24th", closed("2026-12-24")],
  ["closed 12/24", closed("2026-12-24")],
  ["closed on 1/2", closed("2027-01-02")],
  ["closed today", closed("2026-12-23")],
  ["closed wednesday", closed("2026-12-23")],
  ["closed tuesday", closed("2026-12-29")],
  ["closed tomorrow", closed("2026-12-24")],
  ["closed tomorrow for the holiday", closed("2026-12-24")],
  ["closed friday for the holidays", closed("2026-12-25")],
  ["open friday 10 to 2 for the holiday", open("2026-12-25", "10:00", "14:00")],
  ["closed friday for a family wedding", closed("2026-12-25")],
  ["closed december 24 to 26", closed("2026-12-24", "2026-12-26")],
  ["closed december 24-26", closed("2026-12-24", "2026-12-26")],
  ["closed dec 24 through dec 26", closed("2026-12-24", "2026-12-26")],
  ["closed 12/24 to 12/26", closed("2026-12-24", "2026-12-26")],
  ["closed december 30 to january 2", closed("2026-12-30", "2027-01-02")],
  ["closed december 24 and 25", closed("2026-12-24", "2026-12-25")],
  ["closed monday and tuesday", closed("2026-12-28", "2026-12-29")],
  ["closed today and tomorrow", closed("2026-12-23", "2026-12-24")],
  ["closed december 22", closed("2027-12-22")],
  ["closed december 21 to 27", closed("2026-12-21", "2026-12-27")],
  ["open friday 10 to 2", open("2026-12-25", "10:00", "14:00")],
  ["open friday 10am to 2:30pm", open("2026-12-25", "10:00", "14:30")],
  ["We're open Friday from 10 a.m. to 2 p.m.", open("2026-12-25", "10:00", "14:00")],
  ["open on december 24 9-1", open("2026-12-24", "09:00", "13:00")],
  ["open december 24 to 26 10 to 2", open("2026-12-24", "10:00", "14:00", "2026-12-26")],
  ["open saturday 1 to 5", open("2026-12-26", "13:00", "17:00")],
  ["open saturday 1 to 5pm", open("2026-12-26", "13:00", "17:00")],
  ["open saturday 12 to 4", open("2026-12-26", "12:00", "16:00")],
  ["open saturday 9 to noon", open("2026-12-26", "09:00", "12:00")],
  // A date that is not on the calendar asks; nothing is guessed.
  ["closed february 30", GONE],
  ["closed 13/1", GONE],
  ["closed 11/31", GONE],
  ["closed december 30 to 32", GONE],
  // Everything below is for the ordinary ask.
  ["closed this Friday", closed("2026-12-25")],
  ["closed this Friday, December 25", closed("2026-12-25")],
  ["We are closed this Friday, December 25, for the holiday.", closed("2026-12-25")],
  ["we will be closed Friday 12/25", closed("2026-12-25")],
  ["closed Thursday, December 24 to Friday, December 25", closed("2026-12-24", "2026-12-25")],
  ["closed this Friday, December 26", null],
  ["closed Thursday, December 24 to Saturday, December 25", null],
  ["Closing at 2 pm on Christmas Eve", null],
  ["Closed-toe shoes are 20% off this Friday", null],
  ["Now taking holiday orders", null],
  ["closed December 24, 2026", closed("2026-12-24")],
  ["closed December 24, 2027", null],
  ["closed 12/24/2026", closed("2026-12-24")],
  ["closed 12/24/26", closed("2026-12-24")],
  ["closed 12/24/25", null],
  ["closed December 24 to 26, 2026", closed("2026-12-24", "2026-12-26")],
  ["closed December 24 to 26, 2027", null],
  ["closed December 30, 2026 to January 2, 2027", closed("2026-12-30", "2027-01-02")],
  ["closed December 30, 2026 to January 2, 2026", null],
  ["open Friday, January 1, 2027, 10 to 2", open("2027-01-01", "10:00", "14:00")],
  // "next Friday" is meant two ways, so it asks which; a date beside it, or a Friday today, leaves one.
  ["We are closed next Friday", which("Friday", ["Friday, December 25", closed("2026-12-25")], ["Friday, January 1", closed("2027-01-01")])],
  ["closed next tue", which("Tuesday", ["Tuesday, December 29", closed("2026-12-29")], ["Tuesday, January 5", closed("2027-01-05")])],
  ["open next friday 10 to 2", which("Friday", ["Friday, December 25", open("2026-12-25", "10:00", "14:00")], ["Friday, January 1", open("2027-01-01", "10:00", "14:00")])],
  ["closed next friday and saturday", which("Friday", ["Friday, December 25 to Saturday, December 26", closed("2026-12-25", "2026-12-26")], ["Friday, January 1 to Saturday, January 2", closed("2027-01-01", "2027-01-02")])],
  ["closed next Friday, January 1", closed("2027-01-01")],
  ["closed next wednesday", closed("2026-12-30")],
  ["open next wednesday 10 to 2", open("2026-12-30", "10:00", "14:00")],
  ["closed friday and next saturday", null],
  ["closed next friday to sunday", null],
  ["closed next friday morning", null],
  ["closed next week", null],
  ["open next friday", null],
  ["closed", null],
  ["closed for christmas", null],
  ["closed fridays", null],
  ["closed every friday", null],
  ["closed friday morning", null],
  ["closed friday at 3", null],
  ["closed friday for lunch", null],
  ["closed december 24 for 3 days", null],
  ["closed until friday", null],
  ["closed friday for early close", null],
  ["closed friday for a late opening", null],
  ["closed friday for the winter", null],
  ["closed friday for the season", null],
  ["closed friday for the summer for the holidays", null],
  ["closed friday morning for the holidays", null],
  ["closed the week of the 4th for the holiday", null],
  ["closed friday before noon", null],
  ["closed friday and monday", null],
  ["closed december 24 and january 2", null],
  ["closed monday to friday", null],
  ["closed december 26 to 24", null],
  ["closed january 5 to january 2", null],
  ["we're not closed friday", null],
  ["are we closed friday", null],
  ["closed friday and make the headline shorter", null],
  ["closed the week of the 4th", null],
  ["open friday", null],
  ["open friday 7 to 11pm", null],
  ["open friday 25 to 26", null],
  ["open friday 5pm to 3pm", null],
  ["open friday 10:75 to 2", null],
  ["open the contact page", null],
  ["make the headline shorter", null],
  ["", null],
];

for (const [sentence, wanted] of TABLE) {
  test(`"${sentence}"`, () => {
    const got = parseClosure(sentence, TODAY);
    assert.deepEqual(got, wanted);
    const entries = got === null ? [] : "entry" in got ? [got.entry] : "choices" in got ? got.choices.map(({ entry }) => entry) : [];
    for (const entry of entries) assert.deepEqual(specialHoursProblems([entry], TODAY), []);
  });
}

test("a day already past this year means next year, on the last day of a year too", () => {
  assert.deepEqual(parseClosure("closed january 1", "2026-12-31"), closed("2027-01-01"));
  assert.deepEqual(parseClosure("closed december 31", "2026-12-31"), closed("2026-12-31"));
  assert.deepEqual(parseClosure("closed feb 29", "2027-12-01"), closed("2028-02-29"));
  assert.deepEqual(parseClosure("closed feb 29", "2026-12-23"), GONE);
});

test("a run across New Year that is under way started last year; one still ahead starts this year", () => {
  assert.deepEqual(parseClosure("closed dec 30 to jan 2", "2027-01-01"), closed("2026-12-30", "2027-01-02"));
  assert.deepEqual(parseClosure("closed dec 30 to jan 2", "2027-01-02"), closed("2026-12-30", "2027-01-02"));
  assert.deepEqual(parseClosure("closed dec 30 to jan 2", "2026-12-31"), closed("2026-12-30", "2027-01-02"));
  assert.deepEqual(parseClosure("closed dec 30 to jan 2", "2027-01-03"), closed("2027-12-30", "2028-01-02"));
});

/** Whole announcements, read as of Tuesday, December 22. */
const ANNOUNCEMENTS: [string, { from: string; to: string } | null][] = [
  ["Closed Friday. Happy holidays!", { from: "2026-12-25", to: "2026-12-25" }],
  ["Happy holidays! We are closed this Friday, December 25.", { from: "2026-12-25", to: "2026-12-25" }],
  ["We are closed this Friday, December 25, for the holiday.", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed Dec. 25. See you Saturday!", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed Thurs. and Friday", { from: "2026-12-24", to: "2026-12-25" }],
  ["Closed Friday. We are closed this Friday, December 25.", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed Friday. Open Saturday 10 to 2.", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed Friday. Closed Monday.", null],
  ["Closed Friday. Open Friday 10 to 2.", null],
  ["Closed Friday, December 25. Closed Friday, January 1, 2027.", null],
  ["Closed Friday, January 1, 2027.", { from: "2027-01-01", to: "2027-01-01" }],
  ["Closed Friday, January 1, 2027. Happy new year!", { from: "2027-01-01", to: "2027-01-01" }],
  ["Closed Friday, January 1, 2026.", null],
  ["Christmas Eve we close at 2 p.m. Closed Friday.", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed Friday\u2026 See you Saturday!", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed December 24 to 26. Open December 26 from noon.", null],
  ["Closed December 24 to 26. We open again Saturday at noon!", null],
  ["Closed December 24 to 26. Open from noon on the 26th.", null],
  ["Closed December 24 to 26. Open again Monday!", { from: "2026-12-24", to: "2026-12-26" }],
  ["Closed Friday. Open again Monday!", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed Friday. We're open to ideas!", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed Friday\nHappy holidays", { from: "2026-12-25", to: "2026-12-25" }],
  ["Closed Friday? No, we are open!", null],
  ["Closed Fri. at noon", null],
  ["Closed Fri. December 25 at noon", null],
  ["Closing at 2 pm on Christmas Eve. Happy holidays!", null],
  ["Closed-toe shoes are 20% off this Friday. Come by!", null],
  ["Happy holidays! Now taking orders.", null],
  ["", null],
];
for (const [words, days] of ANNOUNCEMENTS) {
  test(`in an announcement: ${JSON.stringify(words)}`, () => assert.deepEqual(closedInWords(words, "2026-12-22"), days === null ? null : { ...days, closed: true }));
}

test("a longer ask that says \"next Friday\" and got one of its two readings is asked which", () => {
  const both = { question: "Which Friday do you mean?", choices: ["Friday, December 25", "Friday, January 1"] };
  const long = "we're closed next Friday, and hide the hiring part";
  assert.deepEqual(whichNextDay(long, "2026-12-25", TODAY), both);
  assert.deepEqual(whichNextDay(long, "2027-01-01", TODAY), both);
  // The answer names a date, so it is not asked again.
  assert.equal(whichNextDay(`${long}\nFriday, January 1`, "2027-01-01", TODAY), null);
  assert.equal(whichNextDay("closed next Friday, January 1, and hide the hiring part", "2027-01-01", TODAY), null);
  // Another day, a plain weekday, and a Friday today are read one way.
  assert.equal(whichNextDay(long, "2026-12-26", TODAY), null);
  assert.equal(whichNextDay("closed this Friday, and hide the hiring part", "2026-12-25", TODAY), null);
  assert.equal(whichNextDay(long, "2027-01-01", "2026-12-25"), null);
  assert.equal(whichNextDay("we're closed next week for a few days", "2026-12-29", TODAY), null);
});
