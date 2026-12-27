import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { registry } from "./definitions.ts";
import type { BlockInstance } from "./schema.ts";
import { pageSequence } from "./sequence.ts";

const definitions = new Map(registry.map((def) => [def.type, def]));
const block = (type: string, more: Partial<BlockInstance> = {}): BlockInstance => ({ type, content: (definitions.get(type)?.example ?? {}) as Record<string, unknown>, ...more });
const offer = block("offer", { content: { heading: "An offer", endsOn: "2026-12-26" } });
const run = (blocks: BlockInstance[], today: string, marks: boolean, items: readonly string[] = []) =>
  pageSequence(blocks, definitions, { today, marks, endedWord: "Ended", itemsOf: () => items }).map((slot) =>
    "gone" in slot ? { gone: slot.gone.name, file: slot.gone.fileIndex, ended: slot.gone.ended } : { type: slot.shown.block.type, file: slot.shown.fileIndex, place: slot.shown.index, after: slot.shown.previous?.type },
  );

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
    const repeats = (blocks: BlockInstance[]) =>
      pageSequence(blocks, definitions, { today: "2026-12-27", marks: false, endedWord: "Ended", itemsOf: () => [] }).map((slot) => "shown" in slot && slot.shown.repeats === true);
    assert.deepEqual(repeats([block("hero", { content: { title: "Our work" } }), heading("What we do"), heading("our  **Work**"), heading("What we do")]), [false, false, true, true]);
    assert.deepEqual(repeats([heading("What we do", { hidden: true }), heading("What we do")]), [false], "a hidden one is not on the page");
    assert.deepEqual(repeats([block("faq", { content: {} }), block("faq", { content: {} })]), [false, false], "no heading, no name to repeat");
    assert.deepEqual(repeats([heading({ line1: "Two", line2: "parts" }), heading("Two parts")]), [false, true]);
  });
  it("every section takes its name from labelId, so two with one heading are never two regions with one name", () => {
    const blocks = fileURLToPath(new URL("..", import.meta.url));
    const files = ["blocks/library", "site-blocks"].flatMap((folder) => readdirSync(`${blocks}${folder}`, { recursive: true }).map((name) => `${folder}/${String(name)}`)).filter((name) => name.endsWith(".tsx"));
    const wrong = files.filter((name) => /<section\b[^>]*aria-labelledby=\{headingId\}/.test(readFileSync(`${blocks}${name}`, "utf8")));
    assert.deepEqual(wrong, [], "write aria-labelledby={labelId} on the block's own <section> (BlockProps, src/blocks/types.ts)");
  });
});
