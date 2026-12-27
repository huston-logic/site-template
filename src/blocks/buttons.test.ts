// A section's own row of buttons (design docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md, 5.4): every library
// section says it takes one or why not, the field is added in one place, and the content check judges it like any button.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { editableFields } from "../edit-mode/fields.ts";
import { ownerNames } from "../edit-mode/owner-words.ts";
import { rowLook } from "./action-look.ts";
import { libraryBlocks } from "./definitions.ts";
import { defineBlock, type AnyBlockDefinition } from "./schema.ts";
import { validateContent, validateRegistry } from "./validate.ts";

const repo = { imageExists: () => true, fileExists: () => true };
const ctx = { repo, pages: null };
const of = (type: string): AnyBlockDefinition => libraryBlocks.find((def) => def.type === type)!;
const problems = (type: string, extra: Record<string, unknown>) => validateContent(of(type), { ...(of(type).example as object), ...extra }, "home.json, block 2", ctx);
const button = (label: string, href = "/contact") => ({ action: { label, href } });

const NO_ROW = ["booking", "catalog", "contact-form", "form", "gift-card", "legal-sections", "post-index", "quote-builder"];
const OWN_BUTTON = ["closing-cta", "hero", "hiring", "latest-posts", "offer", "photo-text"];

describe("what each library section says about buttons", () => {
  it("says a row, or a real reason for none", () => {
    for (const def of libraryBlocks) {
      if (def.buttons === "row") continue;
      assert.ok(typeof def.buttons === "object" && def.buttons.none.trim().length >= 20, def.type);
    }
    assert.deepEqual(libraryBlocks.filter((def) => def.buttons !== "row").map((def) => def.type).sort(), NO_ROW);
  });

  it("takes two buttons, or one where the section has its own", () => {
    for (const def of libraryBlocks) {
      const row = def.fields.buttons;
      if (def.buttons !== "row") {
        assert.equal(row, undefined, def.type);
        continue;
      }
      assert.ok(row?.kind === "list" && row.of.kind === "object", def.type);
      assert.deepEqual([row.min, row.max, row.required], [0, OWN_BUTTON.includes(def.type) ? 1 : 2, false], def.type);
      const action = row.of.fields.action;
      assert.ok(action?.kind === "action" && action.labelMax === 40, def.type);
    }
  });

  it("is checked in the registry for the library, and only reported for a site's own section", () => {
    const plain = { ...of("faq"), buttons: undefined, fields: { heading: of("faq").fields.heading! }, example: { heading: "Questions" } } as AnyBlockDefinition;
    assert.ok(validateRegistry([plain]).some((line) => line.startsWith('block "faq": say whether it takes a row of buttons')));
    assert.deepEqual(validateRegistry([{ ...plain, source: "site" }]), []);
    assert.ok(validateRegistry([{ ...plain, buttons: { none: "No." } }]).some((line) => line.includes("at least 20 characters")));
    // A field of the section's own that happens to be called "buttons" is never mistaken for the row.
    const clash = defineBlock({ ...of("prose"), fields: { buttons: { kind: "text", label: "Buttons", max: 10 } }, buttons: "row", example: { buttons: undefined } });
    assert.ok(validateRegistry([clash]).some((line) => line.includes('already has a field called "buttons"')));
  });

  it("gives a site's own section the same field with one line", () => {
    const site = defineBlock({ ...of("faq"), type: "mine", source: "site", fields: { heading: { kind: "text", label: "Heading", max: 90 } }, buttons: "row", example: { heading: "Mine", buttons: [button("Ask a question")] } });
    assert.deepEqual(validateRegistry([site]), []);
  });
});

describe("the content check on a row", () => {
  it("accepts no row, an empty one and two good buttons", () => {
    assert.deepEqual(problems("faq", { buttons: undefined }).filter((line) => line.includes("buttons")), []);
    assert.deepEqual(problems("faq", { buttons: [] }), []);
    assert.deepEqual(problems("faq", { buttons: [button("Ask a question"), { action: { label: "Call us", href: "tel:+15550100199", style: "link" } }] }), []);
    assert.deepEqual(problems("faq", { buttons: [{ ...button("Ask a question"), hidden: true }] }), []);
  });

  it("refuses more than the section takes", () => {
    const three = [button("Ask a question"), button("Book a time"), button("See our work")];
    assert.deepEqual(problems("faq", { buttons: three }), ['home.json, block 2: "buttons" has 3 entries; this block takes at most 2.']);
    assert.deepEqual(problems("hero", { buttons: three.slice(0, 2) }), ['home.json, block 2: "buttons" has 2 entries; this block takes at most 1.']);
  });

  it("refuses a row on a section that takes none, in plain words", () => {
    assert.deepEqual(problems("legal-sections", { buttons: [button("Ask a question")] }), ['home.json, block 2: "buttons": this section takes no buttons of its own. Take the list out.']);
  });

  it("judges each button like any other", () => {
    assert.ok(problems("faq", { buttons: [button("Learn more")] }).some((line) => line.includes("does not say where the link goes")));
    assert.ok(problems("faq", { buttons: [button("Ask a question", "javascript:alert(1)")] }).some((line) => line.includes("never allowed")));
    assert.ok(problems("faq", { buttons: [button("x".repeat(41))] }).some((line) => line.includes("at most 40")));
    assert.ok(problems("faq", { buttons: [{}] }).some((line) => line.includes('"action" is required')));
  });
});

describe("a row in Edit mode and on the page", () => {
  it("offers each button's words to be typed", () => {
    const fields = editableFields(of("faq").fields, { ...(of("faq").example as object), buttons: [button("Ask a question"), button("Book a time")] });
    assert.deepEqual(fields.filter((f) => f.pointer.startsWith("/buttons")).map((f) => f.pointer), ["/buttons/0/action/label", "/buttons/1/action/label"]);
  });

  it("names a button a button in every section, never by the section's own items", () => {
    const content = { ...(of("faq").example as object), buttons: [button("Ask a question")] };
    const offered = editableFields(of("faq").fields, content).find((f) => f.pointer === "/buttons/0/action/label")!;
    assert.deepEqual(ownerNames(offered, of("faq").fields, { type: "faq" }, "Ask a question"), { word: "Button", row: "Button 1" });
  });

  it("draws the first button on a section filled and the next as a link", () => {
    assert.deepEqual([rowLook(0), rowLook(1), rowLook(2)], ["button", "link", "link"]);
  });
});
