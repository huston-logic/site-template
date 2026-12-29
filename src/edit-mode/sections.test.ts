import assert from "node:assert/strict";
import { test } from "node:test";
import { registry } from "../blocks/definitions.ts";
import { CONTACT_PATH } from "../blocks/schema.ts";
import type { AnyBlockDefinition } from "../blocks/schema.ts";
import { moveLimits, mustKeep, pathFromName, pickable, placeFor, roomLimit } from "./sections.ts";

const def = (type: string): AnyBlockDefinition => {
  const found = registry.find((d) => d.type === type);
  assert.ok(found, type);
  return found;
};
const none = new Set<string>();

test("pickable: first-position, onlyOn and notInPicker blocks are never offered", () => {
  assert.equal(pickable(def("hero"), none), false);
  assert.equal(pickable(def("post-index"), new Set(["posts"])), false);
  for (const type of ["contact-form", "form", "catalog", "quote-builder", "gift-card", "booking"]) assert.equal(pickable(def(type), new Set(["catalog", "posts"])), false, type);
  assert.equal(pickable(def("faq"), none), true);
  assert.equal(pickable(def("closing-cta"), none), true);
});

test("pickable: a list block needs a live item in its collection", () => {
  const posts = def("latest-posts");
  assert.equal(posts.collection, "posts");
  assert.equal(pickable(posts, none), false);
  assert.equal(pickable(posts, new Set(["videos"])), false);
  assert.equal(pickable(posts, new Set(["posts"])), true);
});

test("every pickable library block has a plain reason or none; notInPicker reasons are non-empty", () => {
  for (const d of registry) if (d.notInPicker !== undefined) assert.ok(d.notInPicker.trim().length > 0, d.type);
});

test("mustKeep", () => {
  const base = { page: "/about", type: "faq", index: 2, contactPath: CONTACT_PATH, catalogPath: "/shop" };
  assert.equal(mustKeep(base), null);
  assert.match(mustKeep({ ...base, index: 0, type: "hero" }) ?? "", /top of the page/);
  assert.match(mustKeep({ ...base, page: CONTACT_PATH, type: "contact-form" }) ?? "", /contact form/);
  assert.equal(mustKeep({ ...base, page: "/about", type: "contact-form" }), null);
  assert.match(mustKeep({ ...base, page: "/shop", type: "catalog" }) ?? "", /catalog/);
  assert.equal(mustKeep({ ...base, page: "/shop", type: "catalog", catalogPath: null }), null);
  assert.match(mustKeep({ ...base, page: "/blog", type: "post-index" }) ?? "", /posts/);
  assert.equal(mustKeep({ ...base, page: "/blog", type: "faq" }), null);
});

test("moveLimits: top fixed, nothing above it, closing section stays last", () => {
  const types = ["hero", "prose", "faq", "closing-cta"];
  const limits = moveLimits(types, registry);
  assert.ok(limits[0]?.up && limits[0].down);
  assert.ok(limits[1]?.up);
  assert.equal(limits[1]?.down, null);
  assert.equal(limits[2]?.up, null);
  assert.ok(limits[2]?.down, "cannot pass the closing section");
  assert.deepEqual(limits[3], { up: "This section closes the page, so it stays last.", down: "This section closes the page, so it stays last." });
  const two = moveLimits(["hero", "prose", "faq"], registry);
  assert.ok(two[2]?.down);
  assert.equal(two[2]?.up, null);
});

test("roomLimit: a section goes in while the page has room for it, and the reason names another way", () => {
  const types = ["hero", "prose", "closing-cta"];
  const kinds = new Set<string>();
  assert.equal(roomLimit(types, "faq", registry, kinds), null);
  assert.deepEqual(roomLimit(types, "closing-cta", registry, kinds), { problem: "A page takes one “Closing call to action”, and this page has it. Put it on a new page instead?", limit: "most" });
  assert.deepEqual(roomLimit(Array.from({ length: 20 }, () => "prose"), "faq", registry, kinds)?.limit, "page");
});

test("placeFor: a section stands at the nearest place it can have", () => {
  const types = ["hero", "prose", "closing-cta"];
  assert.deepEqual([0, 1, 2, 3].map((at) => placeFor(types, at, "faq", registry)), [1, 1, 2, 2]);
  assert.deepEqual([0, 2].map((at) => placeFor(["hero", "prose"], at, "closing-cta", registry)), [2, 2]);
  assert.equal(placeFor([], 0, "faq", registry), 0);
});

test("pathFromName", () => {
  assert.deepEqual(pathFromName("  Our  Story! ", none), { ok: true, path: "/our-story" });
  assert.deepEqual(pathFromName("Café Menu", none), { ok: true, path: "/cafe-menu" });
  assert.equal(pathFromName("!!!", none).ok, false);
  assert.equal(pathFromName("Files", none).ok, false);
  assert.equal(pathFromName("Our Story", new Set(["/our-story"])).ok, false);
  const long = pathFromName("a".repeat(60), none);
  assert.equal(long.ok, false);
  assert.deepEqual(pathFromName("a".repeat(39), none), { ok: true, path: `/${"a".repeat(39)}` });
  assert.equal(pathFromName("a".repeat(40), none).ok, false);
});
