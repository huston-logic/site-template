import assert from "node:assert/strict";
import { test } from "node:test";
import { bigChange, formatPrice, newPrice, parsePrice, readTyped, withCents } from "./price.ts";

test("a price is read as the words around one number", () => {
  const table: [string, string, number, string, 0 | 2, boolean][] = [
    ["$45", "$", 45, "", 0, false],
    ["$ 45", "$ ", 45, "", 0, false],
    ["45", "", 45, "", 0, false],
    ["$1,200", "$", 1200, "", 0, true],
    ["$1200", "$", 1200, "", 0, false],
    ["$1,250.00", "$", 1250, "", 2, true],
    ["$1,250,000", "$", 1250000, "", 0, true],
    ["from $750", "from $", 750, "", 0, false],
    ["Starting at $1,250", "Starting at $", 1250, "", 0, true],
    ["$12.50 each", "$", 12.5, " each", 2, false],
    ["$45/hour", "$", 45, "/hour", 0, false],
    ["45 €", "", 45, " €", 0, false],
    ["45€", "", 45, "€", 0, false],
    ["€ 9.99", "€ ", 9.99, "", 2, false],
    ["£30 per person", "£", 30, " per person", 0, false],
    ["0.50 €", "", 0.5, " €", 2, false],
    ["12.50 € each", "", 12.5, " € each", 2, false],
    ["US$45", "US$", 45, "", 0, false],
    ["$00", "$", 0, "", 0, false],
    ["$00.00", "$", 0, "", 2, false],
    ["from $00", "from $", 0, "", 0, false],
    ["$2026", "$", 2026, "", 0, false],
    ["Cut - $45", "Cut - $", 45, "", 0, false],
    ["45 each", "", 45, " each", 0, false],
  ];
  for (const [text, before, number, after, decimals, grouped] of table) assert.deepEqual(parsePrice(text), { before, number, after, decimals, grouped }, text);
});

test("anything that is not one price is null", () => {
  for (const text of ["$45 to $60", "$45-60", "", "Call us", "Free", "20%", "20 %", "20 percent off", "9 am", "9am", "5 p.m.", "9:30", "2026", "1999", "555 0142", "(555) 010-0199", "5550142", "+15550142", "$5k", "-$5", "-5", "$1,20", "$12.5", "$1.200", "$12.505", "$.50", ".50 €", ".50 each", ".50", ",50 €", "A4", "1st", "24/7", "$45 €", "$ each 45", "3 for $10"]) {
    assert.equal(parsePrice(text), null, text);
  }
});

test("a new number keeps the sign and its side, the words, the grouping and the decimals", () => {
  const table: [string, number, string][] = [
    ["$45", 50, "$50"],
    ["$45", 47.5, "$47.50"],
    ["$45", 1200, "$1200"],
    ["$1,200", 900, "$900"],
    ["$1,200", 1350, "$1,350"],
    ["$1,200", 1234567, "$1,234,567"],
    ["$1,200", 1350.5, "$1,350.50"],
    ["$45.00", 50, "$50.00"],
    ["from $750", 800, "from $800"],
    ["$12.50 each", 13, "$13.00 each"],
    ["45 €", 50, "50 €"],
    ["$00", 45, "$45"],
    ["$45", 19.999, "$20"],
    ["$45", 0.1 + 0.2, "$0.30"],
  ];
  for (const [was, now, wanted] of table) {
    const parts = parsePrice(was);
    assert.ok(parts, was);
    assert.equal(formatPrice(parts, now), wanted, `${was} to ${now}`);
  }
  for (const text of ["$45", "$1,200", "$12.50 each", "45 €", "from $750", "$1200"]) {
    const parts = parsePrice(text);
    assert.ok(parts);
    assert.equal(formatPrice(parts, parts.number), text, "the same number gives the same words");
  }
});

test("what an owner types in the number box", () => {
  const good: [string, number][] = [["12", 12], [" 12 ", 12], ["12.5", 12.5], ["12.50", 12.5], ["1,200", 1200], ["1,200.50", 1200.5], ["$12", 12], ["$ 12", 12], ["12 €", 12], ["0.50", 0.5], [".5", 0.5], ["12.", 12], ["9999999", 9999999], ["9,999,999", 9999999]];
  for (const [typed, number] of good) assert.equal(readTyped(typed), number, typed);
  for (const typed of ["", " ", ".", "$", "abc", "twelve", "12 dollars", "0", "0.00", "-5", "10000000", "9999999.50", "1,20", "12,50", "1 200", "12.505", "12-15", "1e3", "$12 €"]) assert.equal(readTyped(typed), null, typed);
});

test("a big change is more than half up or down, and never from nothing", () => {
  const table: [number, number, boolean][] = [[45, 450, true], [45, 67.5, false], [45, 67.51, true], [45, 22.5, false], [45, 22.49, true], [45, 45, false], [0, 450, false], [100, 0, true]];
  for (const [was, now, wanted] of table) assert.equal(bigChange(was, now), wanted, `${was} to ${now}`);
});

test("a new price takes what the owner types, with the list's sign put in only where they typed none", () => {
  const dollar = { before: "$", after: "" };
  for (const [typed, kept] of [["3.75", "$3.75"], ["6", "$6"], ["1,200", "$1,200"], ["from 45", "from $45"], ["45 each", "$45 each"], ["$4 each", "$4 each"], [" from  $45 ", "from $45"], ["Ask us", "Ask us"], ["4 to 6", "4 to 6"]]) assert.equal(newPrice(typed, dollar), kept, typed);
  assert.equal(newPrice("45", { before: "", after: " \u20ac" }), "45 \u20ac");
  assert.equal(newPrice("45", { before: "", after: "" }), "45");
  // Half a cent amount is filled in only where the list writes two decimals.
  for (const [typed, kept] of [["6.5", "$6.50"], ["$6.5", "$6.50"], ["from 6.5 each", "from $6.50 each"], ["6.25", "$6.25"], ["6", "$6"], ["Ask us", "Ask us"]]) assert.equal(newPrice(typed, dollar, true), kept, typed);
  assert.equal(newPrice("6.5", dollar), "$6.5");
  assert.deepEqual(["$7.50", "from $45.00", "$45", "7.5", "$1 to $2.50"].map(withCents), [true, true, false, false, false]);
});
