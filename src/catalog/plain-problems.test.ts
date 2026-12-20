import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { isKnownProblem, plainProblem, plainProblems } from "./plain-problems.ts";
import { validateCatalogLinks, validatePricing } from "./validate.ts";
import type { PricingTable } from "./schema.ts";

const good = (): Record<string, unknown> => ({
  currency: "USD",
  rounding: 5,
  spread: 0,
  note: "Prices are estimates.",
  groups: [
    { id: "metal", name: "Metal", choices: [{ id: "14k", label: "14k gold", add: 0 }, { id: "18k", label: "18k gold", multiply: 1.25 }] },
    { id: "size", name: "Size", choices: [{ id: "small", label: "Small", add: 0 }, { id: "large", label: "Large", add: 50 }] },
  ],
  perPerson: null,
  exact: {},
});
type Table = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- the cases below reach into a table to break one part of it
const table = (change: (t: Table) => void): unknown => {
  const t = good();
  change(t);
  return t;
};
const group0 = (t: Table) => t.groups[0];

// Every sentence validatePricing can write, each made by one bad table.
const PRICING_CASES: [string, unknown][] = [
  ["not an object", 5],
  ["unknown key", table((t) => void (t.bonus = 1))],
  ["missing key", table((t) => void delete t.spread)],
  ["currency", table((t) => void (t.currency = "XYZ"))],
  ["rounding", table((t) => void (t.rounding = 7))],
  ["spread", table((t) => void (t.spread = 99))],
  ["note not text", table((t) => void (t.note = 4))],
  ["note empty", table((t) => void (t.note = " "))],
  ["note long", table((t) => void (t.note = "x".repeat(200)))],
  ["note markup", table((t) => void (t.note = "<b>hi</b>"))],
  ["groups not a list", table((t) => void (t.groups = "x"))],
  ["too many groups", table((t) => void (t.groups = Array.from({ length: 7 }, (_, i) => ({ id: `g${i}`, name: "G", choices: group0(t).choices }))))],
  ["group not an object", table((t) => void (t.groups = [5]))],
  ["group unknown key", table((t) => void (group0(t).extra = 1))],
  ["group id bad", table((t) => void (group0(t).id = "Bad Id"))],
  ["group id twice", table((t) => void (t.groups[1].id = "metal"))],
  ["group name empty", table((t) => void (group0(t).name = ""))],
  ["choices not a list", table((t) => void (group0(t).choices = 1))],
  ["too few choices", table((t) => void (group0(t).choices = [group0(t).choices[0]]))],
  ["choice not an object", table((t) => void (group0(t).choices[0] = 3))],
  ["choice unknown key", table((t) => void (group0(t).choices[0].more = 1))],
  ["choice neither", table((t) => void delete group0(t).choices[0].add)],
  ["choice both", table((t) => void (group0(t).choices[0].multiply = 1))],
  ["add not whole", table((t) => void (group0(t).choices[0].add = 1.5))],
  ["multiply out of range", table((t) => void (group0(t).choices[1].multiply = 99))],
  ["perPerson not an object", table((t) => void (t.perPerson = 4))],
  ["perPerson unknown key", table((t) => void (t.perPerson = { label: "Guest", amount: 5, min: 1, max: 9, x: 1 }))],
  ["perPerson amount", table((t) => void (t.perPerson = { label: "Guest", amount: -1, min: 1, max: 9 }))],
  ["perPerson min", table((t) => void (t.perPerson = { label: "Guest", amount: 5, min: 0, max: 9 }))],
  ["perPerson max", table((t) => void (t.perPerson = { label: "Guest", amount: 5, min: 1, max: 0 }))],
  ["perPerson min above max", table((t) => void (t.perPerson = { label: "Guest", amount: 5, min: 6, max: 3 }))],
  ["exact not an object", table((t) => void (t.exact = 4))],
  ["exact bad slug", table((t) => void (t.exact = { "Bad Slug": {} }))],
  ["exact slug not an object", table((t) => void (t.exact = { ring: 4 }))],
  ["exact group not an object", table((t) => void (t.exact = { ring: { metal: 4 } }))],
  ["exact amount", table((t) => void (t.exact = { ring: { metal: { "14k": 1.5 } } }))],
  ["amounts amount", table((t) => void (t.amounts = { ring: { metal: { "14k": -3 } } }))],
];

const items = (data: Record<string, unknown>[]): { slug: string; status: string; data: Record<string, unknown> }[] => data.map((d, i) => ({ slug: ["ring", "band", "drop"][i] ?? `p${i}`, status: "live", data: d }));
const linked = (pricing: unknown, data: Record<string, unknown>[], filters = true): string[] =>
  validateCatalogLinks({ settings: filters ? { itemWord: { singular: "piece", plural: "pieces" }, filters: [{ id: "type", name: "Type", values: [{ id: "ring", label: "Ring" }] }] } : null, pricing: pricing as PricingTable, items: items(data) });

// Every sentence validateCatalogLinks can write.
const LINK_CASES: [string, string[]][] = [
  ["unknown filter", linked(good(), [{ filters: { nope: ["a"] }, options: ["metal"] }])],
  ["unknown filter value", linked(good(), [{ filters: { type: ["zzz"] }, options: ["metal"] }])],
  ["unknown option group", linked(good(), [{ options: ["gone"] }])],
  ["per person without a fee", linked(good(), [{ perPerson: true }])],
  ["exact for a piece that is not there", linked(table((t) => void (t.exact = { ghost: { metal: { "14k": 5 } } })), [{ options: ["metal"] }])],
  ["exact for two groups", linked(table((t) => void (t.exact = { ring: { metal: { "14k": 5 }, size: { small: 5 } } })), [{ options: ["metal", "size"] }])],
  ["exact for a group not in the table", linked(table((t) => void (t.exact = { ring: { gone: { a: 5 } } })), [{ options: ["metal"] }])],
  ["exact for a group the piece does not use", linked(table((t) => void (t.exact = { ring: { metal: { "14k": 5 } } })), [{ options: ["size"] }])],
  ["exact for a choice not in the group", linked(table((t) => void (t.exact = { ring: { metal: { nope: 5 } } })), [{ options: ["metal"] }])],
  ["amounts for a piece that is not there", linked(table((t) => void (t.amounts = { ghost: { metal: { "14k": 5 } } })), [{ options: ["metal"] }])],
  ["amounts for a group not in the table", linked(table((t) => void (t.amounts = { ring: { gone: { a: 5 } } })), [{ options: ["metal"] }])],
  ["amounts for a group the piece does not use", linked(table((t) => void (t.amounts = { ring: { metal: { "14k": 5 } } })), [{ options: ["size"] }])],
  ["amounts for a choice not in the group", linked(table((t) => void (t.amounts = { ring: { metal: { "14k": 5, nope: 5 } } })), [{ options: ["metal"] }])],
  ["both exact and amounts", linked(table((t) => void ((t.exact = { ring: { metal: { "14k": 5 } } }), (t.amounts = { ring: { metal: { "14k": 5 } } }))), [{ options: ["metal"] }])],
  ["no amount for the first choice", linked(table((t) => void (t.amounts = { ring: { metal: { "18k": 5 } } })), [{ options: ["metal"] }])],
];

const names = { pieces: { ring: "Oval halo ring" }, groups: { metal: "Metal" }, choices: { "14k": "14k gold", "18k": "18k gold", large: "Large" } };

describe("plainProblem", () => {
  const sentences = [...PRICING_CASES.flatMap(([, data]) => validatePricing(data)), ...LINK_CASES.flatMap(([, found]) => found)];

  test("every case produces a sentence", () => {
    for (const [name, data] of PRICING_CASES) assert.ok(validatePricing(data).length > 0, `${name}: the table should be refused`);
    for (const [name, found] of LINK_CASES) assert.ok(found.length > 0, `${name}: the link check should say something`);
  });

  test("every sentence the validators write is one the plain words know, with no file path and no key in quotes", () => {
    for (const sentence of sentences) {
      assert.ok(isKnownProblem(sentence), `no plain words for: ${sentence}`);
      const plain = plainProblem(sentence, names);
      assert.doesNotMatch(plain, /src\/|\.json|\.ts\b|"/, `${sentence} -> ${plain}`);
      assert.match(plain, /^[A-Z0-9$-]/, plain);
      assert.match(plain, /[.!?]$/, plain);
    }
  });

  test("the validator's sentences are all listed above (a new sentence in validate.ts needs plain words and a case here)", () => {
    const source = readFileSync(new URL("./validate.ts", import.meta.url), "utf8");
    const from = source.slice(source.indexOf("export function validatePricing"));
    const pushes = from.match(/out\.push\(/g)?.length ?? 0;
    // validatePricing, checkPriceMap and validateCatalogLinks; the shared helpers (checkText, checkKeys, checkId) are covered by the cases above.
    assert.equal(pushes, 38, "a sentence was added to or taken out of the pricing and link checks: write its plain words in plain-problems.ts, add a case here, then update this number");
  });

  test("a missing first amount names the piece and the choice", () => {
    const found = linked(table((t) => void (t.amounts = { ring: { metal: { "18k": 5 } } })), [{ options: ["metal"] }]);
    assert.equal(plainProblem(found[0], names), "Oval halo ring's card shows 14k gold first, so it needs an amount for it. Add one.");
    assert.equal(plainProblem(found[0]), "Ring's card shows 14k first, so it needs an amount for it. Add one.");
  });

  test("both kinds of price, and the ranges and limits, are plain", () => {
    const both = linked(table((t) => void ((t.exact = { ring: { metal: { "14k": 5 } } }), (t.amounts = { ring: { metal: { "14k": 5 } } }))), [{ options: ["metal"] }]);
    assert.equal(plainProblem(both[0], names), "Oval halo ring has both an exact price and an added amount for Metal. Keep one of them.");
    assert.equal(plainProblem('src/content/pricing.json: "amounts" "ring" "metal" "14k" must be a whole amount from 0 to 10000000.', names), "The amount for Oval halo ring with 14k gold must be a whole amount from $0 to $10,000,000.");
    assert.equal(plainProblem("src/content/collections/catalog/ring.json: Price needs a whole \"low\" and \"high\" from 0 to 10 million."), "A price must be from $0 to $10,000,000.");
    assert.equal(plainProblem("src/content/collections/catalog/ring.json: Price has a low of 900 above its high of 800."), "The low price can't be above the high price.");
    assert.equal(plainProblem('src/content/pricing.json: "spread" must be a whole percent from 0 to 50.'), "The spread must be a whole percent from 0 to 50.");
  });

  test("a sentence it does not know loses its file names and quotes and keeps the rest", () => {
    assert.equal(plainProblem('src/content/pricing.json: "taxRate" must be a number from 0 to 1.'), "TaxRate must be a number from 0 to 1.");
    assert.equal(plainProblem("src/cart/prices.ts: the cart cannot hold a piece that is not available."), "The cart cannot hold a piece that is not available.");
    assert.equal(plainProblem("Nothing to say here."), "Nothing to say here.");
  });

  test("the same sentence is only said once", () => {
    const one = 'src/content/pricing.json: "spread" must be a whole percent from 0 to 50.';
    assert.deepEqual(plainProblems([one, one]), ["The spread must be a whole percent from 0 to 50."]);
  });
});
