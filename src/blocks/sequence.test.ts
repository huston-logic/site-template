import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { registry } from "./definitions.ts";
import type { BlockInstance } from "./schema.ts";
import { pageSequence } from "./sequence.ts";
import { regionHeading } from "./region-heading.ts";
import { bookingWords } from "../content/booking.ts";
import { giftCardWords } from "../content/gift-cards.ts";

const definitions = new Map(registry.map((def) => [def.type, def]));
const block = (type: string, more: Partial<BlockInstance> = {}): BlockInstance => ({ type, content: (definitions.get(type)?.example ?? {}) as Record<string, unknown>, ...more });
const offer = block("offer", { content: { heading: "An offer", endsOn: "2026-12-26" } });
const run = (blocks: BlockInstance[], today: string, marks: boolean, items: readonly string[] = []) =>
  pageSequence(blocks, definitions, { today, marks, endedWord: "Ended", itemsOf: () => items, headingOf: () => "" }).map((slot) =>
    "place" in slot ? { place: slot.place.anchor, file: slot.place.fileIndex } : "gone" in slot ? { gone: slot.gone.name, file: slot.gone.fileIndex, ended: slot.gone.ended } : { type: slot.shown.block.type, file: slot.shown.fileIndex, place: slot.shown.index, after: slot.shown.previous?.type },
  );

type Shows = Parameters<typeof regionHeading>[2];
const repeats = (blocks: BlockInstance[], shows: Shows = {}) =>
  pageSequence(blocks, definitions, { today: "2026-12-27", marks: false, endedWord: "Ended", itemsOf: () => [], headingOf: (one, def) => regionHeading(one, def, shows) }).map((slot) => "shown" in slot && slot.shown.repeats === true);

describe("the sections a page is built from", () => {
  const page = [block("hero"), offer, block("faq")];

  it("shows an offer on its last day, in its place", () => {
    assert.deepEqual(run(page, "2026-12-26", false), [
      { type: "hero", file: 0, place: 0, after: undefined },
      { type: "offer", file: 1, place: 1, after: "hero" },
      { type: "faq", file: 2, place: 2, after: "offer" },
    ]);
  });
  it("leaves out an ended offer, and the next section keeps its page-file index", () => {
    assert.deepEqual(run(page, "2026-12-27", false), [
      { type: "hero", file: 0, place: 0, after: undefined },
      { type: "faq", file: 2, place: 1, after: "hero" },
    ]);
  });
  it("leaves the stand-in only in a build with marks, and it takes no place on the page", () => {
    assert.deepEqual(run(page, "2026-12-27", true), [
      { type: "hero", file: 0, place: 0, after: undefined },
      { gone: "Ended December 26: Special offer", file: 1, ended: "2026-12-26" },
      { type: "faq", file: 2, place: 1, after: "hero" },
    ]);
  });
  it("keeps the address of a section that is out by itself, so a link already made to it still lands there, and none for a hidden one", () => {
    const sale = { ...offer, anchor: "spring-sale" };
    assert.deepEqual(run([block("hero"), sale, block("faq")], "2026-12-27", false).slice(1), [{ place: "spring-sale", file: 1 }, { type: "faq", file: 2, place: 1, after: "hero" }]);
    assert.deepEqual(run([block("hero"), sale], "2026-12-27", true).slice(1), [{ place: "spring-sale", file: 1 }, { gone: "Ended December 26: Special offer", file: 1, ended: "2026-12-26" }]);
    assert.deepEqual(run([block("hero"), block("team", { anchor: "who-we-are" })], "2026-12-27", false)[1], { place: "who-we-are", file: 1 });
    assert.equal(run([block("hero"), { ...sale, hidden: true }], "2026-12-27", false).length, 1);
    assert.equal(run([block("hero"), sale], "2026-12-26", false).some((slot) => slot.place === "spring-sale"), false, "it shows, so its own element has the address");
  });
  it("treats a hidden section the same way, named by its title", () => {
    const hidden = [block("hero"), block("faq", { hidden: true })];
    assert.deepEqual(run(hidden, "2026-12-27", false).length, 1);
    assert.deepEqual(run(hidden, "2026-12-27", true)[1], { gone: "Questions and answers", file: 1, ended: undefined });
  });
  it("leaves out a list with no items, with no stand-in, unless it shows its own empty text", () => {
    const lists = [block("hero"), block("team"), block("event-list"), block("post-index")];
    assert.deepEqual(run(lists, "2026-12-27", true).map((slot) => slot.type), ["hero", "event-list", "post-index"]);
    assert.deepEqual(run(lists, "2026-12-27", true, ["one"]).map((slot) => slot.type), ["hero", "team", "event-list", "post-index"]);
  });
  it("marks a section whose heading a section above it already has, as a screen reader hears them", () => {
    const heading = (words: unknown, more: Partial<BlockInstance> = {}) => block("faq", { content: { heading: words }, ...more });
    assert.deepEqual(repeats([block("hero", { content: { title: "Our work" } }), heading("What we do"), heading("our  **Work**"), heading("What we do")]), [false, false, true, true]);
    // An accent, like bold, is no part of a name: two regions with one name fail the page scan, and with it the owner's publish.
    assert.deepEqual(repeats([heading("What ==we== do"), heading("What we do"), heading("==What we do==")]), [false, true, true]);
    assert.deepEqual(repeats([heading("What we do", { hidden: true }), heading("What we do")]), [false], "a hidden one is not on the page");
    assert.deepEqual(repeats([block("faq", { content: {} }), block("faq", { content: {} })]), [false, false], "no heading, no name to repeat");
    assert.deepEqual(repeats([heading({ line1: "Two", line2: "parts" }), heading("Two parts")]), [false, true]);
  });
  it("counts only a heading the page shows as a section's name: a closed booking or gift card section shows the closed words instead", () => {
    const visit = (type: string) => block(type, { content: { heading: "Book a visit" } });
    const open = { bookingOpen: true, giftCardsOpen: true };
    for (const type of ["booking", "gift-card"]) {
      const closed = type === "booking" ? { bookingOpen: false } : { giftCardsOpen: false };
      const words = type === "booking" ? bookingWords.closed.heading : giftCardWords.closedHeading;
      assert.deepEqual(repeats([visit(type), visit("offer")], closed), [false, false], `${type}: closed, so its own heading is not on the page`);
      assert.deepEqual(repeats([visit(type), visit("offer")], {}), [false, false], `${type}: draws nothing at all`);
      assert.deepEqual(repeats([visit(type), visit("offer")], open), [false, true], `${type}: open, so it is`);
      assert.deepEqual(repeats([visit(type), block(type, { content: { heading: "Another" } })], closed), [false, true], `${type}: two closed ones show the same words`);
      assert.deepEqual(repeats([visit(type), block("offer", { content: { heading: words } })], closed), [false, true]);
    }
  });
  it("counts no empty heading, no form that draws nothing and no title of a block that is no region", () => {
    const form = block("form", { content: { form: "gone", heading: "Write to me" } });
    assert.deepEqual(repeats([form, block("faq", { content: { heading: "Write to me" } })], { formDraws: () => false }), [false, false]);
    assert.deepEqual(repeats([form, block("faq", { content: { heading: "Write to me" } })], { formDraws: () => true }), [false, true]);
    assert.deepEqual(repeats([block("form", { content: { form: "a", heading: " " } }), block("form", { content: { form: "a", heading: "" } })], { formDraws: () => true }), [false, false]);
    assert.deepEqual(repeats([block("video", { content: { title: "Our shop" } }), block("faq", { content: { heading: "Our shop" } }), block("video", { content: { title: "Our shop" } })]), [false, false, false]);
  });
  it("a block with a heading field and no named section says so in its definition", () => {
    const folder = fileURLToPath(new URL("library/", import.meta.url));
    for (const type of readdirSync(folder)) {
      const def = definitions.get(type);
      const component = readdirSync(`${folder}${type}`).find((name) => name.endsWith("Block.tsx"));
      if (!def || !component || !["heading", "title", "headline"].some((name) => name in def.fields)) continue;
      const named = /labelId/.test(readFileSync(`${folder}${type}/${component}`, "utf8"));
      assert.equal(def.noRegion === true, !named, `${type}: set noRegion: true in its definition.ts exactly when its component gives no <section> the name labelId`);
    }
  });
  it("every section takes its name from labelId, so two with one heading are never two regions with one name", () => {
    const blocks = fileURLToPath(new URL("..", import.meta.url));
    const files = ["blocks/library", "site-blocks"].flatMap((folder) => readdirSync(`${blocks}${folder}`, { recursive: true }).map((name) => `${folder}/${String(name)}`)).filter((name) => name.endsWith(".tsx"));
    const wrong = files.filter((name) => /<section\b[^>]*aria-labelledby=\{headingId\}/.test(readFileSync(`${blocks}${name}`, "utf8")));
    assert.deepEqual(wrong, [], "write aria-labelledby={labelId} on the block's own <section> (BlockProps, src/blocks/types.ts)");
  });
});
