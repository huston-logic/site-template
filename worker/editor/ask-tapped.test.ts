import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { EDIT_SCRIPT } from "./edit-mode/script.ts";

/** The line's own functions, cut from the editor's script and run over stubs. */
function line(ctx: unknown): { block: number | null; tapped: string | null } {
  const source = (name: string): string => new RegExp(`\\n  function ${name}\\([\\s\\S]*?\\n  }`).exec(EDIT_SCRIPT)![0];
  const code = source("lineAim");
  return vm.runInNewContext(`var LINE_WHOLE = "whole", PART = "part", pagePath = "/", line = { chip: {} }, tour = null;
    function blockOf(key) { return key; } function lineChipPaint() {} function lineKeep() {}
    ${code}
    lineAim(ctx); ({ block: line.chip.on ? line.chip.block : null, tapped: line.chip.tapped });`, { ctx }) as { block: number | null; tapped: string | null };
}

const at = (target: string, full: string, sectionKey: number | null = null) => ({ kind: "text", heading: "Headline", sectionKey, slot: { target, full } });
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

test("an ask says which words were tapped: a section's field, and a document's (a post's title, the phone number)", () => {
  assert.deepEqual(plain(line(at("/", "/blocks/0/content/title", 0))), { block: 0, tapped: "/blocks/0/content/title" });
  assert.deepEqual(plain(line(at("item:posts/a-post", "item:posts/a-post/title", 2))), { block: null, tapped: "item:posts/a-post/title" });
  assert.deepEqual(plain(line(at("settings:business", "settings:business/phone"))), { block: null, tapped: "settings:business/phone" });
});

test("a tap on the page itself says nothing was tapped", () => {
  assert.deepEqual(plain(line({ kind: "page", sectionKey: null, slot: null })), { block: null, tapped: null });
});
