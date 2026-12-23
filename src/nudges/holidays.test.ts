import assert from "node:assert/strict";
import { test } from "node:test";
import { weekdayName } from "../settings/special-hours.ts";
import { HOLIDAYS, holidaysBetween } from "./holidays.ts";

/** Every US holiday, by year, checked against the published federal calendar rules. */
const US: Record<string, string[]> = {
  "2026": ["2026-01-01", "2026-01-19", "2026-02-16", "2026-05-25", "2026-06-19", "2026-07-04", "2026-09-07", "2026-10-12", "2026-11-11", "2026-11-26", "2026-12-25"],
  "2027": ["2027-01-01", "2027-01-18", "2027-02-15", "2027-05-31", "2027-06-19", "2027-07-04", "2027-09-06", "2027-10-11", "2027-11-11", "2027-11-25", "2027-12-25"],
  "2028": ["2028-01-01", "2028-01-17", "2028-02-21", "2028-05-29", "2028-06-19", "2028-07-04", "2028-09-04", "2028-10-09", "2028-11-11", "2028-11-23", "2028-12-25"],
  "2029": ["2029-01-01", "2029-01-15", "2029-02-19", "2029-05-28", "2029-06-19", "2029-07-04", "2029-09-03", "2029-10-08", "2029-11-11", "2029-11-22", "2029-12-25"],
  "2030": ["2030-01-01", "2030-01-21", "2030-02-18", "2030-05-27", "2030-06-19", "2030-07-04", "2030-09-02", "2030-10-14", "2030-11-11", "2030-11-28", "2030-12-25"],
};
const NAMES = ["New Year's Day", "Martin Luther King Jr. Day", "Presidents' Day", "Memorial Day", "Juneteenth", "Independence Day", "Labor Day", "Columbus Day", "Veterans Day", "Thanksgiving", "Christmas Day"];

for (const [year, dates] of Object.entries(US)) {
  test(`the eleven US holidays of ${year}, in order`, () => {
    const found = holidaysBetween("US", `${year}-01-01`, `${year}-12-31`);
    assert.deepEqual(found.map((day) => day.date), dates);
    assert.deepEqual(found.map((day) => day.name), NAMES);
  });
}

test("both ends count, and a day outside does not", () => {
  assert.deepEqual(holidaysBetween("US", "2026-11-26", "2026-11-26").map((day) => day.id), ["thanksgiving"]);
  assert.deepEqual(holidaysBetween("US", "2026-11-12", "2026-11-25"), []);
});

test("a span over New Year finds both years' days", () => {
  assert.deepEqual(holidaysBetween("US", "2026-12-20", "2027-01-03").map((day) => day.date), ["2026-12-25", "2027-01-01"]);
});

test("a country with no list, or a name every object has, gives nothing", () => {
  assert.deepEqual(holidaysBetween("ZZ", "2026-01-01", "2026-12-31"), []);
  assert.deepEqual(holidaysBetween("constructor", "2026-01-01", "2026-12-31"), []);
});

test("ids are short words, each used once in a country", () => {
  for (const rules of Object.values(HOLIDAYS)) {
    assert.equal(new Set(rules.map((rule) => rule.id)).size, rules.length);
    for (const rule of rules) assert.match(rule.id, /^[a-z]+(-[a-z]+)*$/);
  }
  assert.equal(weekdayName("2026-11-26"), "Thursday");
});
