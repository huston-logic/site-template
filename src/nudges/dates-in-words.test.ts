import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { datesInWords } from "./dates-in-words.ts";

const TODAY = "2026-12-22";
const dates = (text: string, today = TODAY): string[] => datesInWords(text, today).map((found) => found.date);

describe("datesInWords", () => {
  test("a month and a day, in full or three letters, with an ordinal or a year", () => {
    const table: [string, string][] = [
      ["Open house December 3", "2026-12-03"],
      ["Open house Dec 3", "2026-12-03"],
      ["Open house Dec. 3rd", "2026-12-03"],
      ["OPEN HOUSE DECEMBER 3", "2026-12-03"],
      ["Open house December 3, 2025", "2025-12-03"],
      ["Open house December 3 2027.", "2027-12-03"],
      ["Open house on Thursday, December 3!", "2026-12-03"],
      ["Open house 12/3/2026", "2026-12-03"],
      ["Sale ends Sept 30", "2026-09-30"],
      ["December 3, 6 pm to 8 pm", "2026-12-03"],
    ];
    for (const [text, date] of table) assert.deepEqual(dates(text), [date], text);
  });

  test("with no year it is the nearest occurrence, from 120 days back to 245 ahead", () => {
    assert.deepEqual(dates("March 3"), ["2027-03-03"], "March 3 read in December is next year's");
    assert.deepEqual(dates("March 3", "2026-03-04"), ["2026-03-03"]);
    assert.deepEqual(dates("August 24"), ["2026-08-24"], "120 days back");
    assert.deepEqual(dates("August 23"), ["2027-08-23"], "121 days back is next year's");
    assert.deepEqual(dates("December 30", "2027-01-05"), ["2026-12-30"]);
    assert.deepEqual(dates("January 5"), ["2027-01-05"]);
    assert.deepEqual(dates("December 22"), ["2026-12-22"]);
  });

  test("a run of days counts as its last day", () => {
    const table: [string, string, string][] = [
      ["Closed December 20 to 26", "December 20 to 26", "2026-12-26"],
      ["Closed December 24-26, 2026", "December 24-26, 2026", "2026-12-26"],
      ["Closed December 24 \u2013 January 2", "December 24 \u2013 January 2", "2027-01-02"],
      ["Closed December 24, 2026 to January 2", "December 24, 2026 to January 2", "2027-01-02"],
      ["Closed Thursday, December 24 to Saturday, December 26", "December 24 to Saturday, December 26", "2026-12-26"],
      ["Closed December 24 and 25", "December 24 and 25", "2026-12-25"],
      ["June 1 through October 31", "June 1 through October 31", "2026-10-31"],
    ];
    for (const [text, words, date] of table) assert.deepEqual(datesInWords(text, TODAY).map((found) => [found.words, found.date]), [[words, date]], text);
  });

  test("a second number that is not after the first is no run: the first day stands alone", () => {
    const table: [string, string, string][] = [
      ["Open house March 14 - 1 to 4 pm", "March 14", "2026-03-14"],
      ["June 14 - 3 bedroom home tour", "June 14", "2026-06-14"],
      ["March 14, 2026 - 1 to 4 pm", "March 14, 2026", "2026-03-14"],
      ["March 14 and 3 other days", "March 14", "2026-03-14"],
      ["March 14 - 14", "March 14", "2026-03-14"],
      ["Open house March 14 - 16", "March 14 - 16", "2026-03-16"],
    ];
    for (const [text, words, date] of table) assert.deepEqual(datesInWords(text, "2026-03-05").map((found) => [found.words, found.date]), [[words, date]], text);
  });

  test("each says whether its year is written", () => {
    const table: [string, boolean][] = [
      ["March 3", false], ["March 3 to 5", false], ["July 4 every year", false],
      ["March 3, 2026", true], ["March 3 to 5, 2026", true], ["December 24, 2026 to January 2", true], ["3/3/2026", true],
    ];
    for (const [text, hasYear] of table) assert.deepEqual(datesInWords(text, "2026-03-05").map((found) => found.hasYear), [hasYear], text);
    assert.deepEqual(datesInWords("March 3, or in full March 3, 2026", "2026-03-05"), [{ words: "March 3, 2026", date: "2026-03-03", hasYear: true }], "written both ways, the one with the year stands");
  });

  test("numbers, times, prices, phone numbers and ordinary words are not dates", () => {
    for (const text of [
      "Call 555-0142 or (555) 012-0312", "Open 10 to 2", "$12 for 3", "12/3", "3/4 inch", "24/7 service", "May 2026", "March 3:30", "March 3pm", "March 3 pm", "you may 3 times",
      "Decide 5", "Marching 12", "February 30", "April 31", "13/40/2026", "June 5,000 people", "May 10%", "1/2/20265", "8 December Street", "",
    ]) assert.deepEqual(dates(text), [], text);
  });

  test("February 29 only in a year that has one", () => {
    assert.deepEqual(dates("February 29", "2028-03-05"), ["2028-02-29"]);
    assert.deepEqual(dates("February 29", "2026-03-05"), []);
    assert.deepEqual(dates("February 29, 2027"), []);
  });

  test("two months joined by and are two dates", () => assert.deepEqual(dates("December 3 and January 4"), ["2026-12-03", "2027-01-04"]));

  test("every date, in the order written, each once", () => {
    assert.deepEqual(dates("Dec 3, 12/10/2026, then December 3 again and January 4"), ["2026-12-03", "2026-12-10", "2027-01-04"]);
  });
});
