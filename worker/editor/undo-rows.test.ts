import assert from "node:assert/strict";
import { test } from "node:test";
import { registry } from "../../src/blocks/definitions.ts";
import { undoRows } from "./edit-mode/undo-rows.ts";

const faq = (questions: string[]) => ({ type: "faq", content: { heading: "Questions", items: questions.map((question) => ({ question, answer: "Yes." })) } });
const page = (blocks: unknown[], more: Record<string, unknown> = {}) => ({ path: "/help", title: "Help", description: "Answers.", status: "live", blocks, ...more });
const hero = { type: "hero", content: { title: "Hello" } };
const sides = (more: Partial<Record<"pages" | "items" | "settings" | "forms", Record<string, unknown>>>) => {
  const map = (key: "pages" | "items" | "settings" | "forms") => new Map(Object.entries(more[key] ?? {}));
  return { pages: map("pages"), items: map("items"), settings: map("settings"), forms: map("forms") };
};
const texts = (now: Parameters<typeof sides>[0], then: Parameters<typeof sides>[0]) => undoRows(sides(now), sides(then), registry).map((row) => row.text);

test("sections, their order, their items and a hide are named by their section and item words", () => {
  const prose = { type: "prose", content: { heading: "About", paragraphs: [{ text: "One." }] } };
  assert.deepEqual(texts({ pages: { "/help": page([hero, faq(["A?", "B?"])]) } }, { pages: { "/help": page([hero, faq(["A?"])]) } }), ["Takes out 1 question"]);
  assert.deepEqual(texts({ pages: { "/help": page([hero]) } }, { pages: { "/help": page([hero, prose]) } }), ["Puts back this part of the page: \u201cAbout\u201d"]);
  assert.deepEqual(texts({ pages: { "/help": page([hero, prose, faq(["A?"])]) } }, { pages: { "/help": page([hero, faq(["A?"]), prose]) } }), ["Sections: back in the order they had"]);
  assert.match(texts({ pages: { "/help": page([hero, { ...prose, hidden: true }]) } }, { pages: { "/help": page([hero, prose]) } })[0] ?? "", /^Shows again this part of the page: \u201cAbout\u201d$/);
});

test("a page, an item, the business facts, the brand and a form each say what comes back; nothing goes unsaid", () => {
  assert.deepEqual(texts({ pages: { "/new": page([hero], { path: "/new", title: "Prices" }) } }, { pages: { "/new": page([hero], { path: "/new", title: "Prices", status: "archived" }) } }), ["Page taken off the site: Prices"]);
  assert.deepEqual(texts({ items: { "team/ann": { status: "archived", name: "Ann" } } }, { items: { "team/ann": { status: "live", name: "Ann" } } }), ["Team member back on the site: Ann"]);
  assert.deepEqual(texts({ items: { "team/ann": { status: "live", name: "Ann", role: "Owner" } } }, { items: { "team/ann": { status: "live", name: "Ann", role: "Baker" } } }), ["Role: Baker"]);
  assert.deepEqual(texts({ items: { "posts/a": { status: "live", title: "A", date: "2026-01-02" } } }, { items: { "posts/a": { status: "live", title: "A", date: "2026-01-01" } } }), ["Post: as it was before the change"]);
  assert.deepEqual(texts({ settings: { business: { phone: "555 0100", hours: null } } }, { settings: { business: { phone: "555 0199", hours: { monday: null } } } }), ["Phone number: 555 0199", "Opening hours: as it was"]);
  assert.deepEqual(texts({ settings: { brand: { a: 1 } } }, { settings: { brand: { a: 2 } } }), ["Colors, fonts or logo: as it was before the change"]);
  assert.deepEqual(texts({ forms: { quote: { a: 1 } } }, { forms: { quote: { a: 2 } } }), ["Form: as it was before the change"]);
});
