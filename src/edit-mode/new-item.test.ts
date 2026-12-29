import assert from "node:assert/strict";
import { test } from "node:test";
import { registry } from "../blocks/definitions.ts";
import type { Fields, ListField, ObjectField } from "../blocks/schema.ts";
import { blockFields } from "./fields.ts";
import { checkNewItem, needsPhoto, newItemFields } from "./new-item.ts";

type ItemList = ListField & { of: ObjectField };
const listOf = (type: string, name: string): { list: ItemList; example: unknown } => {
  const definition = registry.find((entry) => entry.type === type);
  const list = (definition?.fields as Fields)[name];
  assert.ok(list?.kind === "list" && list.of.kind === "object", `${type} ${name}`);
  return { list: list as ItemList, example: (definition?.example as Record<string, unknown>)[name] };
};
const photo = { src: "upload:abcd1234", alt: "A baker shaping loaves" };
const faq = listOf("faq", "items");
const gallery = listOf("gallery", "photos");
const ideas = listOf("highlights", "items");
const problem = (list: ItemList, word: string, content: unknown, others: unknown[] = []): string => {
  const checked = checkNewItem("", list, word, content, others);
  assert.equal(checked.ok, false, JSON.stringify(checked));
  return checked.ok ? "" : checked.problem;
};

test("what a new item holds: its words and limits, and none of the design's example words, in the definition's order", () => {
  assert.deepEqual(newItemFields("faq", faq.list, faq.example), [
    { name: "question", word: "Question", kind: "text", max: 140, format: ["bold", "italic"], required: true },
    { name: "answer", word: "Answer", kind: "text", max: 900, format: ["bold", "italic", "link", "list", "newline"], required: true },
  ]);
  assert.deepEqual(newItemFields("gallery", gallery.list, gallery.example), [
    { name: "image", word: "Photo", kind: "image", shape: gallery.list.of.fields.image.kind === "image" ? gallery.list.of.fields.image.shape : undefined, required: true },
    { name: "caption", word: "Caption", kind: "text", max: 140, format: ["bold", "italic"], required: false },
  ]);
  const prices = listOf("price-list", "items");
  assert.deepEqual(newItemFields("price-list", prices.list, prices.example).map((field) => [field.name, field.word]), [["name", "Name"], ["detail", "Description"], ["price", "Price"]]);
  const videos = listOf("video-grid", "videos");
  assert.deepEqual(newItemFields("video-grid", videos.list, videos.example)[0], { name: "url", word: "Link", kind: "text", max: 300, required: true });
});

test("a new item's words are the words its fields go by once it is on the page, in every section", () => {
  for (const definition of registry) {
    for (const [name, field] of Object.entries(definition.fields as Fields)) {
      if (field.kind !== "list" || field.of.kind !== "object" || definition.collection !== undefined) continue;
      const items = (definition.example as Record<string, unknown>)[name];
      const later = blockFields(definition.type, definition.fields, definition.example);
      for (const held of newItemFields(definition.type, field as ItemList, items)) {
        const there = later.find((entry) => entry.pointer === `/${name}/0/${held.name}`);
        if (there) assert.equal(held.word, there.word, `${definition.type} ${held.name}`);
      }
    }
  }
});

test("a filled item comes back clean: one line each, no spaces around, and nothing for what was left empty", () => {
  assert.deepEqual(checkNewItem("faq", faq.list, "Question", { question: " Do you\ndeliver? ", answer: "Yes." }, []), { ok: true, item: { question: "Do you deliver?", answer: "Yes." } });
  assert.deepEqual(checkNewItem("gallery", gallery.list, "Photo", { image: { ...photo, focus: "center" }, caption: "" }, []), { ok: true, item: { image: photo } });
  assert.deepEqual(checkNewItem("gallery", gallery.list, "Photo", { image: { ...photo, focus: "top" }, caption: null }, []), { ok: true, item: { image: { ...photo, focus: "top" } } });
});

test("a new item's words carry the marks its field takes, and no other", () => {
  const answer = "We make:\n- **sourdough**\n- *rye*\n\nSee [our prices](/services).";
  assert.deepEqual(checkNewItem("faq", faq.list, "Question", { question: "Do you *bake*?", answer: ` ${answer}\r\n` }, []), { ok: true, item: { question: "Do you *bake*?", answer } });
  assert.equal(problem(faq.list, "Question", { question: "See [this](/services)?", answer: "Yes." }), "This line can't hold a link. Use plain words here.");
  assert.match(problem(faq.list, "Question", { question: "Why?", answer: "See [our prices](javascript:x)." }), /^That link can't be used/);
  // The limit counts what a visitor reads: neither the marks nor a link's address.
  const long = `[${"a".repeat(890)}](/services/${"b".repeat(100)})`;
  assert.equal(checkNewItem("faq", faq.list, "Question", { question: "Why?", answer: long }, []).ok, true);
  const prices = listOf("price-list", "items");
  assert.equal(problem(prices.list, "Item", { name: "**Loaf**", price: "$6" }), "This line can't hold bold words. Use plain words here.");
});

test("what is wrong is named by the owner's word", () => {
  assert.equal(problem(faq.list, "Question", { question: "x".repeat(150), answer: "Yes." }), "This question is 150 letters. It fits 140.");
  assert.equal(problem(faq.list, "Question", { question: "Do you deliver?" }), "This line can't be empty.");
  assert.equal(problem(faq.list, "Question", { question: "  ", answer: "Yes." }), "This line can't be empty.");
  assert.equal(problem(faq.list, "Question", { question: 5, answer: "Yes." }), "This question only takes words.");
  for (const content of [null, "words", ["a"], { question: "A?", answer: "B.", extra: 1 }, { question: "A?", answer: "B.", hidden: true }]) assert.match(problem(faq.list, "Question", content), /^Your site's own rules didn't take that change/);
});

test("a photo needs a real description, a known place and one of the parts to keep", () => {
  const say = "Say what the photo shows in a few words, like 'A baker shaping loaves'.";
  for (const alt of [undefined, "", "photo", "IMG_2041.jpg", 5]) assert.equal(problem(gallery.list, "Photo", { image: { src: photo.src, alt } }), say, String(alt));
  assert.equal(problem(gallery.list, "Photo", { image: { ...photo, alt: "a b ".repeat(60) } }), "This description is 239 letters. It fits 200.");
  for (const src of ["https://example.com/a.jpg", "upload:nope", "/images/../x.jpg", undefined]) assert.equal(problem(gallery.list, "Photo", { image: { ...photo, src } }), "Choose a photo from your uploads.", String(src));
  assert.match(problem(gallery.list, "Photo", { image: { ...photo, focus: "middle" } }), /^Choose which part of the photo to keep/);
  assert.equal(problem(gallery.list, "Photo", { caption: "A tray of rolls" }), "Choose a photo first.");
});

test("a list whose items all have a photo needs one, and a list with none takes none", () => {
  const words = { title: "Wedding cakes", body: "Made to order." };
  const withPhotos = [{ ...words, image: photo }, { ...words, image: photo }];
  assert.equal(needsPhoto(ideas.list, withPhotos), true);
  assert.equal(needsPhoto(ideas.list, [words, words]), false);
  assert.equal(needsPhoto(gallery.list, [{ image: photo }]), false, "a gallery's photo is simply required");
  assert.equal(problem(ideas.list, "Item", words, withPhotos), "Every item here has a photo. Choose one for this item.");
  assert.equal(problem(ideas.list, "Item", { ...words, image: photo }, [words]), "The other items here have no photo, so this one can't have one.");
  assert.deepEqual(checkNewItem("highlights", ideas.list, "Item", { ...words, image: photo }, withPhotos), { ok: true, item: { ...words, image: photo } });
});

test("a day, and a video's address", () => {
  const list: ItemList = { kind: "list", label: "Closings", min: 1, max: 4, of: { kind: "object", label: "Closing", fields: { day: { kind: "date", label: "Day" }, until: { kind: "date", label: "Until", required: false } } } };
  assert.deepEqual(newItemFields("", list, undefined), [{ name: "day", word: "Date", kind: "date", required: true }, { name: "until", word: "Date", kind: "date", required: false }]);
  assert.deepEqual(checkNewItem("", list, "Item", { day: "2026-12-26" }, []), { ok: true, item: { day: "2026-12-26" } });
  for (const day of ["", "2026-02-30", "soon", 5]) assert.equal(problem(list, "Item", { day }), "Pick a day.", String(day));
  const videos = listOf("video-grid", "videos").list;
  assert.equal(checkNewItem("video-grid", videos, "Video", { url: "https://vimeo.com/76979871", title: "A tour" }, []).ok, true);
  assert.match(problem(videos, "Video", { url: "https://example.com/v", title: "A tour" }), /^That address isn't one this site can play\./);
});
