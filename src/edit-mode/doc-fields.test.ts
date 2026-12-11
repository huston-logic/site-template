import assert from "node:assert/strict";
import { test } from "node:test";
import { BUSINESS_KEY, MAX_DOC_KEYS, docEditableFields, itemKey, parseDocKey } from "./doc-fields.ts";

const photo = { src: "/images/a.jpg", alt: "A table by a window" };
const post = { status: "live", title: "Hello", description: "A short summary.", date: "2026-03-27", image: photo, body: [{ type: "paragraph", text: ["Body text."] }] };

test("parseDocKey reads item and settings keys and refuses everything else", () => {
  assert.deepEqual(parseDocKey("item:posts/hello-world"), { type: "item", kind: "posts", slug: "hello-world" });
  assert.deepEqual(parseDocKey("item:team/example"), { type: "item", kind: "team", slug: "example" });
  assert.deepEqual(parseDocKey("settings:business"), { type: "settings", name: "business" });
  for (const bad of ["item:nope/x", "item:posts/", "item:posts/Bad Slug", "item:posts/a/b", "settings:brand", "settings:", "posts/x", "", "/about", 5, null, undefined]) {
    assert.equal(parseDocKey(bad), null, String(bad));
  }
  assert.equal(itemKey("posts", "x"), "item:posts/x");
  assert.ok(MAX_DOC_KEYS >= 10);
});

test("a live post offers its title, summary and photo, with the collection's limits, and not its body or date", () => {
  const fields = docEditableFields("item:posts/hello", post);
  assert.deepEqual(fields.map((f) => f.pointer), ["/title", "/description", "/image"]);
  assert.deepEqual(fields[0], { pointer: "/title", kind: "text", label: "Title", max: 90, min: 1, required: true });
  assert.deepEqual(fields[1], { pointer: "/description", kind: "text", label: "Summary", max: 170, min: 1, required: true });
  assert.equal(fields[2].kind, "image");
  assert.equal(fields[2].kind === "image" && fields[2].shape, "3:2");
});

test("only fields the document holds are offered: a post with no photo offers no photo", () => {
  const bare = { ...post, image: undefined };
  assert.deepEqual(docEditableFields("item:posts/hello", bare).map((f) => f.pointer), ["/title", "/description"]);
});

test("a draft or archived item, an unknown key and a document that is not an object offer nothing", () => {
  assert.deepEqual(docEditableFields("item:posts/hello", { ...post, status: "draft" }), []);
  assert.deepEqual(docEditableFields("item:posts/hello", { ...post, status: "archived" }), []);
  assert.deepEqual(docEditableFields("item:posts/hello", { title: "No status" }), []);
  assert.deepEqual(docEditableFields("item:videos/hello", { status: "live", title: "A video" }), []);
  assert.deepEqual(docEditableFields("item:catalog/hello", { status: "live", name: "A piece" }), []);
  assert.deepEqual(docEditableFields("settings:brand", { colors: {} }), []);
  assert.deepEqual(docEditableFields("nonsense", post), []);
  assert.deepEqual(docEditableFields("item:posts/hello", null), []);
  assert.deepEqual(docEditableFields("item:posts/hello", [post]), []);
});

test("a team member offers only the photo, as a 4:5 image", () => {
  const fields = docEditableFields("item:team/example", { status: "live", name: "Sam", role: "Owner", bio: "Hi.", photo, order: 1 });
  assert.deepEqual(fields.map((f) => f.pointer), ["/photo"]);
  assert.equal(fields[0].kind === "image" && fields[0].shape, "4:5");
  assert.equal(fields[0].required, false);
  assert.deepEqual(docEditableFields("item:team/example", { status: "live", name: "Sam", role: "Owner", order: 1 }), []);
});

test("the business details offer phone, email, each address line and the hours note, not the name, hours or social links", () => {
  const business = { name: "Acme", phone: "555 0142", email: "hi@example.com", address: ["1 Main Street", "Springfield"], hours: null, hoursNote: "Closed on holidays.", social: [{ network: "x", url: "https://x.com/a" }], listings: [], staffedLocation: false };
  const fields = docEditableFields(BUSINESS_KEY, business);
  assert.deepEqual(fields.map((f) => f.pointer), ["/phone", "/email", "/address/0", "/address/1", "/hoursNote"]);
  const by = Object.fromEntries(fields.map((f) => [f.pointer, f]));
  assert.deepEqual(by["/phone"], { pointer: "/phone", kind: "text", label: "Phone", max: 20, min: 1, required: true });
  assert.equal(by["/email"].required, true);
  assert.deepEqual(by["/address/1"], { pointer: "/address/1", kind: "text", label: "Address line 2", max: 80, min: 1, required: true });
  assert.deepEqual(by["/hoursNote"], { pointer: "/hoursNote", kind: "text", label: "Hours note", max: 120, min: 1, required: false });
});

test("a business without a note offers no note, and settings files are not 'live' items", () => {
  const fields = docEditableFields(BUSINESS_KEY, { name: "Acme", phone: "555 0142", email: "", address: [], hours: null });
  assert.deepEqual(fields.map((f) => f.pointer), ["/phone", "/email"]);
});
