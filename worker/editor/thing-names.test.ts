import assert from "node:assert/strict";
import { test } from "node:test";
import { byItsPlace, called, entryCalled, onIt, partNames, whichOf } from "../../src/edit-mode/thing-names.ts";

test("a name is the first words a visitor reads, and a photo's description only what it shows", () => {
  const image = { kind: "image", value: { src: "/images/a.webp", alt: "A made-up jug" } };
  assert.deepEqual(onIt([image, { kind: "text", value: " " }, { kind: "text", value: "**Fresh** buns." }]), { words: "Fresh buns.", shows: "A made-up jug" });
  assert.deepEqual(onIt([image]), { words: "", shows: "A made-up jug" });
  assert.equal(called("Fresh buns."), "“Fresh buns”");
  assert.equal(called("And so on..."), "“And so on...”", "only one full stop is a full stop");
  assert.equal(byItsPlace("Photo", 3, "“Our counter”", "A made-up jug"), "photo 3 in “Our counter” (“A made-up jug”)");
  assert.equal(byItsPlace("Photo", 3, "", ""), "photo 3");
});

test("of several with the same words each says which it is, and a copy that it is one while the first is there", () => {
  const names = (all: [string, boolean][]) => whichOf(all.map(([words, copy]) => ({ words, copy }))).map((which, at) => entryCalled("Photo", all[at][0], which));
  assert.deepEqual(names([["Buns.", false], ["Tarts", false], ["buns", true]]), ["the first photo “Buns”", "the photo “Tarts”", "the second photo “buns” (the copy)"]);
  assert.deepEqual(names([["Buns", false], ["Buns", true], ["Buns", true]]), ["the first photo “Buns”", "the second photo “Buns” (a copy)", "the third photo “Buns” (a copy)"]);
  assert.deepEqual(names([["Buns", true], ["Buns", true]]), ["the first photo “Buns”", "the second photo “Buns”"], "two new ones with the same words are no copies of something on the site");
});

test("a part that is taken out is not mixed up with the one that is still there", () => {
  const part = (key: string, removed: boolean, copyOf?: string) => ({ key, heading: "Cakes", title: "Text", removed, ...(copyOf === undefined ? {} : { copyOf }) });
  assert.deepEqual([...partNames([part("1", false), part("@a", true, "1")])], []);
  assert.deepEqual([...partNames([part("1", false), part("@a", false, "1")]).values()], ["the first “Cakes”", "the second “Cakes” (the copy)"]);
});
