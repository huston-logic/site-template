import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { cardPrice, itemView } from "../components/hl/catalog-data.ts";
import { shownPrice, shownPriceOf } from "./shown-price.ts";
import type { PriceItem, PricingTable } from "./schema.ts";

const table: PricingTable = {
  currency: "USD",
  rounding: 1,
  spread: 0,
  note: "Prices are estimates.",
  groups: [{ id: "metal", name: "Metal", choices: [{ id: "14k", label: "14k gold", add: 0 }, { id: "18k", label: "18k gold", multiply: 1.25 }] }],
  perPerson: null,
  exact: {},
  amounts: {},
};
const item = (over: Partial<PriceItem> = {}): PriceItem => ({ price: { low: 1200, high: 1800 }, options: ["metal"], perPerson: false, ...over });

describe("shownPrice", () => {
  test("a range reads as low to high", () => assert.equal(shownPrice(item(), table, "ring"), "$1,200 to $1,800"));
  test("a single figure reads as About", () => assert.equal(shownPrice(item({ price: { low: 2100, high: 2100 } }), table, "ring"), "About $2,100"));
  test("a price on request says so and is not an estimate", () => {
    assert.deepEqual(shownPriceOf(item({ price: "ask" }), table, "ring"), { text: "Price on request", isEstimate: false });
  });
  test("it follows the first choice's per-piece amount", () => {
    const amounts = { ring: { metal: { "14k": 300, "18k": 700 } } };
    assert.equal(shownPrice(item(), { ...table, amounts }, "ring"), "$1,500 to $2,100");
  });
  test("the card's price is the same text", () => {
    const view = itemView({ kind: "catalog", slug: "ring", status: "live", data: { name: "Ring", description: "A ring.", photos: [], price: { low: 1200, high: 1800 }, options: ["metal"], order: 1 } });
    assert.deepEqual(cardPrice(view, table), { text: shownPrice(item(), table, "ring"), isEstimate: true });
  });
});
