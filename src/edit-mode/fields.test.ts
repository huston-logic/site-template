import assert from "node:assert/strict";
import { test } from "node:test";
import { registry } from "../blocks/definitions.ts";
import type { Fields } from "../blocks/schema.ts";
import { editableFields, isAskable, valueAt } from "./fields.ts";

test("every registered block's example lists fields whose pointers resolve to the right kind of value", () => {
  for (const def of registry) {
    const fields = editableFields(def.fields as Fields, def.example);
    for (const f of fields) {
      const value = valueAt(def.example, f.pointer);
      if (f.kind === "date" && !f.required && value === undefined) continue;
      if (f.kind !== "image") assert.equal(typeof value, "string", `${def.type} ${f.pointer}`);
      else assert.equal(typeof (value as { src?: unknown }).src, "string", `${def.type} ${f.pointer}`);
      assert.ok(f.label.length > 0, `${def.type} ${f.pointer} has a label`);
    }
  }
});

test("text, button labels and images inside lists and objects, with limits and labels", () => {
  const fields: Fields = {
    heading: { kind: "text", label: "Heading", max: 80 },
    note: { kind: "text", label: "Note", max: 40, required: false },
    action: { kind: "action", label: "Button", labelMax: 30, required: false },
    href: { kind: "link", label: "Link" },
    items: { kind: "list", label: "Idea", min: 1, max: 4, of: { kind: "object", label: "Idea", fields: { title: { kind: "text", label: "Title", max: 60, min: 2 }, image: { kind: "image", label: "Photo", shape: "4:3", required: false } } } },
  };
  const content = { heading: "Hi", action: { label: "Go now", href: "/contact" }, href: "/x", items: [{ title: "One", image: { src: "/images/a.jpg", alt: "A cat on a mat" } }, { title: "Two" }] };
  assert.deepEqual(editableFields(fields, content), [
    { pointer: "/heading", kind: "text", label: "Heading", max: 80, min: 1, required: true, format: ["bold", "accent"] },
    { pointer: "/action/label", kind: "text", label: "Button: button text", max: 30, min: 1, required: true, ownButton: "optional" },
    { pointer: "/items/0/title", kind: "text", label: "Idea 1: Title", max: 60, min: 2, required: true, format: ["bold", "accent"] },
    { pointer: "/items/0/image", kind: "image", label: "Idea 1: Photo", shape: "4:3", required: false, altMax: 200 },
    { pointer: "/items/1/title", kind: "text", label: "Idea 2: Title", max: 60, min: 2, required: true, format: ["bold", "accent"] },
  ]);
});

test("each preset's marks, and the preset a field gets when its definition names none", () => {
  const text = (extra: object = {}) => ({ kind: "text" as const, label: "Words", max: 40, ...extra });
  const fields: Fields = { heading: text(), headline: text(), title: text(), eyebrow: text(), buttonLabel: text(), price: text({ format: "none" }), answer: text({ format: "paragraph" }) };
  const content = Object.fromEntries(Object.keys(fields).map((name) => [name, "x"]));
  assert.deepEqual(
    editableFields(fields, content).map((found) => [found.pointer.slice(1), found.kind === "text" ? found.format : null]),
    [
      ["heading", ["bold", "accent"]],
      ["headline", ["bold", "accent"]],
      ["title", ["bold", "accent"]],
      ["eyebrow", ["bold", "italic"]],
      ["buttonLabel", undefined],
      ["price", undefined],
      ["answer", ["bold", "italic", "link", "list", "newline"]],
    ],
  );
});

test("a day is offered where the content holds one, a section's own optional day also where it holds none, and an ask is never offered it", () => {
  const fields: Fields = {
    endsOn: { kind: "date", label: "Last day", required: false },
    other: { kind: "date", label: "Other", required: false },
    start: { kind: "datetime", label: "Starts", dayAlone: true },
    end: { kind: "datetime", label: "Ends" },
    items: { kind: "list", label: "Closings", min: 0, max: 4, of: { kind: "object", label: "Closing", fields: { day: { kind: "date", label: "Day" } } } },
  };
  const found = editableFields(fields, { endsOn: "2026-12-26", start: "2026-12-26", end: "2026-12-26T18:00", items: [{ day: "2026-12-25" }] });
  assert.deepEqual(found, [
    { pointer: "/endsOn", kind: "date", label: "Last day", required: false },
    { pointer: "/other", kind: "date", label: "Other", required: false },
    { pointer: "/start", kind: "datetime", label: "Starts", required: true, dayAlone: true },
    { pointer: "/end", kind: "datetime", label: "Ends", required: true },
    { pointer: "/items/0/day", kind: "date", label: "Closings 1: Day", required: true },
  ]);
  assert.equal(found.some(isAskable), false);
});

test("a text field with editInPlace false is left out at the top level, in an object and in a list, and its neighbours stay", () => {
  const fields: Fields = {
    heading: { kind: "text", label: "Heading", max: 80 },
    label: { kind: "text", label: "Label for screen readers", max: 40, editInPlace: false },
    box: { kind: "object", label: "Box", fields: { title: { kind: "text", label: "Title", max: 30 }, id: { kind: "text", label: "Id", max: 30, editInPlace: false } } },
    items: { kind: "list", label: "Item", min: 1, max: 4, of: { kind: "object", label: "Item", fields: { name: { kind: "text", label: "Name", max: 30 }, slug: { kind: "text", label: "Slug", max: 30, editInPlace: false } } } },
  };
  const content = { heading: "Hi", label: "Hidden", box: { title: "T", id: "x" }, items: [{ name: "A", slug: "a" }] };
  assert.deepEqual(editableFields(fields, content).map((f) => f.pointer), ["/heading", "/box/title", "/items/0/name"]);
});

test("valueAt follows RFC 6901 and never reaches inherited properties", () => {
  const doc = { a: [{ "b/c": 1, "d~e": 2 }] };
  assert.equal(valueAt(doc, "/a/0/b~1c"), 1);
  assert.equal(valueAt(doc, "/a/0/d~0e"), 2);
  assert.equal(valueAt(doc, "/a/01"), undefined);
  assert.equal(valueAt(doc, "/a/0/constructor"), undefined);
  assert.equal(valueAt(doc, "a"), undefined);
});
