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

test("an item hidden or shown again, a video's or episode's address and what changes a piece each have their own row", () => {
  const questions = (hidden: number[]) => {
    const block = faq(["A?", "B?"]);
    return { ...block, content: { ...block.content, items: block.content.items.map((item, at) => (hidden.includes(at) ? { ...item, hidden: true } : item)) } };
  };
  assert.deepEqual(texts({ pages: { "/help": page([questions([1])]) } }, { pages: { "/help": page([questions([])]) } }), ["Shows again question 2"]);
  assert.deepEqual(texts({ pages: { "/help": page([questions([])]) } }, { pages: { "/help": page([questions([0])]) } }), ["Hides question 1"]);
  const item = (key: string, now: object, then: object) => texts({ items: { [key]: { status: "live", title: "T", name: "N", ...now } } }, { items: { [key]: { status: "live", title: "T", name: "N", ...then } } });
  assert.deepEqual(item("videos/a", { url: "https://youtu.be/b" }, { url: "https://youtu.be/a" }), ["Video address: https://youtu.be/a"]);
  assert.deepEqual(item("episodes/a", { url: "https://open.spotify.com/episode/b" }, { url: "https://open.spotify.com/episode/a" }), ["Episode address: https://open.spotify.com/episode/a"]);
  assert.deepEqual(
    item("catalog/a", { price: { base: 2 }, available: false, filters: { kind: ["x"] }, options: { size: ["s"] }, photos: [] }, { price: { base: 1 }, filters: { kind: ["y"] }, options: { size: ["m"] }, photos: [{ src: "/images/a.jpg", alt: "A" }] }),
    ["Photos", "Filters", "Availability", "Price", "Options"].map((word) => `${word}: as it was before the change`),
  );
});

test("a reversal no row covers is said for its file, beside the rows of what it does cover", () => {
  const post = (title: string, date: string) => ({ items: { "posts/a": { status: "live", title, date } } });
  assert.deepEqual(texts(post("New", "2026-01-02"), post("Old", "2026-01-01")), ["Title: Old", "Post: as it was before the change"]);
  assert.deepEqual(texts(post("New", "2026-01-01"), post("Old", "2026-01-01")), ["Title: Old"]);
  const help = (title: string, anchor?: string) => ({ pages: { "/help": page([{ ...hero, ...(anchor ? { anchor } : {}), content: { title } }]) } });
  assert.deepEqual(texts(help("New", "top"), help("Old")), ["Headline: Old", "Page: as it was before the change"]);
  assert.deepEqual(texts(help("New"), help("Old")), ["Headline: Old"]);
  const facts = (phone: string, staffedLocation: boolean) => ({ settings: { business: { phone, staffedLocation } } });
  assert.deepEqual(texts(facts("555 0100", true), facts("555 0199", false)), ["Phone number: 555 0199", "Business details: as it was before the change"]);
  const off = (status: string, title: string) => ({ pages: { "/help": page([hero], { status, title }) } });
  assert.deepEqual(texts(off("archived", "New"), off("live", "Old")), ["Page back on the site: Old", "Title on Google: Old"]);
});
