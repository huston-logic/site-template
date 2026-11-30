import assert from "node:assert/strict";
import { test } from "node:test";
import { PAYMENT_CURRENCIES } from "../../src/payments/config.ts";
import { formatAmount, formatMoney, parseMoney, toMinor } from "./money.ts";

test("formats minor units with two decimals and grouping", () => {
  assert.equal(formatMoney(5000, "usd"), "$50.00");
  assert.equal(formatMoney(125_000, "usd"), "$1,250.00");
  assert.equal(formatMoney(1_000_000, "usd"), "$10,000.00");
  assert.equal(formatMoney(2505, "gbp"), "£25.05");
  assert.equal(formatMoney(500, "eur"), "€5.00");
});

test("every supported currency has a symbol and the minor factor is 100", () => {
  for (const currency of PAYMENT_CURRENCIES) assert.match(formatMoney(100, currency), /1\.00$/);
  assert.equal(toMinor(50), 5000);
});

test("formatAmount drops cents only from a whole amount", () => {
  assert.equal(formatAmount(5000, "usd"), "$50");
  assert.equal(formatAmount(125000, "usd"), "$1,250");
  assert.equal(formatAmount(5050, "gbp"), "£50.50");
});

test("parseMoney reads a typed amount strictly, in minor units", () => {
  assert.equal(parseMoney("249", "usd"), 24900);
  assert.equal(parseMoney("249.00", "usd"), 24900);
  assert.equal(parseMoney("249.5", "usd"), 24950);
  assert.equal(parseMoney("0.07", "usd"), 7);
  assert.equal(parseMoney("$1,249.50", "usd"), 124950);
  assert.equal(parseMoney(" $ 12 ", "usd"), 1200);
  assert.equal(parseMoney("£25.05", "gbp"), 2505);
  assert.equal(parseMoney("$25", "gbp"), 2500, "a dollar sign is always accepted");
  assert.equal(parseMoney("0", "usd"), 0);
  assert.equal(parseMoney("1000", "usd"), 100000);
});

test("parseMoney refuses anything that is not plain money", () => {
  for (const text of ["", " ", "$", "abc", "-5", "+5", "1e3", "12.345", "12.", ".5", "1,24", "1,2345", "249 dollars", "12,50", "1 000", "0x10", "NaN", "99999999999999999999"]) {
    assert.equal(parseMoney(text, "usd"), null, JSON.stringify(text));
  }
  assert.equal(parseMoney("€5", "usd"), null, "another currency's symbol is not accepted");
});
