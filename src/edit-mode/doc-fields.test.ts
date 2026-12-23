import assert from "node:assert/strict";
import { test } from "node:test";
import { BUSINESS_KEY, MAX_DOC_KEYS, VOICE_KEY, docEditableFields, itemKey, parseDocKey } from "./doc-fields.ts";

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

test("a live post offers its title, summary, photo and body, with the collection's limits, and not its date", () => {
  const fields = docEditableFields("item:posts/hello", post);
  assert.deepEqual(fields.map((f) => f.pointer), ["/title", "/description", "/image", "/body"]);
  assert.deepEqual(fields[3], { pointer: "/body", kind: "body", label: "Post body", required: true, maxParts: 200, maxChars: 40000 });
  assert.deepEqual(fields[0], { pointer: "/title", kind: "text", label: "Title", max: 90, min: 1, required: true, word: "Title" });
  assert.deepEqual(fields[1], { pointer: "/description", kind: "text", label: "Summary", max: 170, min: 1, required: true, word: "Summary" });
  assert.equal(fields[2].kind, "image");
  assert.equal(fields[2].kind === "image" && fields[2].shape, "3:2");
});

test("only fields the document holds are offered: a post with no photo offers no photo", () => {
  const bare = { ...post, image: undefined };
  assert.deepEqual(docEditableFields("item:posts/hello", bare).map((f) => f.pointer), ["/title", "/description", "/body"]);
});

test("a draft or archived item, an unknown key and a document that is not an object offer nothing", () => {
  assert.deepEqual(docEditableFields("item:posts/hello", { ...post, status: "draft" }), []);
  assert.deepEqual(docEditableFields("item:posts/hello", { ...post, status: "archived" }), []);
  assert.deepEqual(docEditableFields("item:posts/hello", { title: "No status" }), []);
  assert.deepEqual(docEditableFields("item:posts/hello", { status: "live" }), []);
  assert.deepEqual(docEditableFields("settings:brand", { colors: {} }), []);
  assert.deepEqual(docEditableFields("nonsense", post), []);
  assert.deepEqual(docEditableFields("item:posts/hello", null), []);
  assert.deepEqual(docEditableFields("item:posts/hello", [post]), []);
});

test("a catalog piece offers its name and description in any state (catalog editing), other kinds only when live", () => {
  const holds = { name: "A piece", description: "Made to order.", order: 1 };
  for (const status of ["live", "draft", "archived"]) assert.deepEqual(docEditableFields("item:catalog/hello", { status, ...holds }).map((f) => f.pointer), ["/name", "/description"]);
  assert.deepEqual(docEditableFields("item:catalog/hello", { status: "live", name: "A piece" }).map((f) => f.pointer), ["/name"]);
});

test("a team member offers its name, role, bio and photo (a 4:5 image), and no photo when it has none", () => {
  const fields = docEditableFields("item:team/example", { status: "live", name: "Sam", role: "Owner", bio: "Hi.", photo, order: 1 });
  assert.deepEqual(fields.map((f) => f.pointer), ["/name", "/role", "/bio", "/photo"]);
  assert.equal(fields[3].kind === "image" && fields[3].shape, "4:5");
  assert.equal(fields[3].required, false);
  assert.deepEqual(docEditableFields("item:team/example", { status: "live", name: "Sam", role: "Owner", order: 1 }).map((f) => f.pointer), ["/name", "/role"]);
});

test("a testimonial, a video and an episode offer their words, never their address, date or order", () => {
  const quote = docEditableFields("item:testimonials/jo", { status: "live", quote: "Fast.", name: "Jo", role: "Owner", organization: "Cafe", order: 1 });
  assert.deepEqual(quote.map((f) => f.pointer), ["/quote", "/name", "/role", "/organization"]);
  assert.equal(quote[0].kind === "text" && quote[0].max, 600);
  assert.deepEqual(docEditableFields("item:videos/v", { status: "live", title: "T", url: "https://youtu.be/x", caption: "C", date: "2026-01-01" }).map((f) => f.pointer), ["/title", "/caption"]);
  assert.deepEqual(docEditableFields("item:episodes/e", { status: "live", title: "T", url: "https://open.spotify.com/episode/x", summary: "S", date: "2026-01-01" }).map((f) => f.pointer), ["/title", "/summary"]);
  assert.deepEqual(docEditableFields("item:testimonials/jo", { status: "draft", quote: "Fast.", name: "Jo" }), []);
});

test("an event offers its day, and its end when it has one, beside its words", () => {
  const event = { status: "live", name: "Open evening", start: "2026-12-26T18:30", end: "2026-12-26T20:00", place: "At the shop", description: "Come in.", link: "/contact" };
  const fields = docEditableFields("item:events/open", event);
  assert.deepEqual(fields.map((f) => f.pointer), ["/name", "/start", "/end", "/place", "/description"]);
  assert.deepEqual(fields[1], { pointer: "/start", kind: "datetime", label: "Starts", required: true, dayAlone: true, word: "Date" });
  assert.deepEqual(fields[2], { pointer: "/end", kind: "datetime", label: "Ends", required: false, word: "Date", row: "Ends" });
  assert.deepEqual(docEditableFields("item:events/open", { status: "live", name: "Fair", start: "2026-12-26" }).map((f) => f.pointer), ["/name", "/start", "/end"]);
});

test("the business details offer the name, phone, email, each address line and the hours note, not the hours or social links", () => {
  const business = { name: "Acme", phone: "555 0142", email: "hi@example.com", address: ["1 Main Street", "Springfield"], hours: null, hoursNote: "Closed on holidays.", social: [{ network: "x", url: "https://x.com/a" }], listings: [], staffedLocation: false };
  const fields = docEditableFields(BUSINESS_KEY, business);
  assert.deepEqual(fields.map((f) => f.pointer), ["/name", "/phone", "/email", "/address/0", "/address/1", "/hoursNote"]);
  const by = Object.fromEntries(fields.map((f) => [f.pointer, f]));
  assert.deepEqual(by["/phone"], { pointer: "/phone", kind: "text", label: "Phone", max: 20, min: 1, required: true, word: "Phone number" });
  assert.equal(by["/email"].required, true);
  assert.deepEqual(by["/address/1"], { pointer: "/address/1", kind: "text", label: "Address line 2", max: 80, min: 1, required: true, word: "Address", row: "Address, line 2" });
  assert.deepEqual(by["/hoursNote"], { pointer: "/hoursNote", kind: "text", label: "Hours note", max: 120, min: 1, required: false, word: "Hours note" });
});

test("a business without a note offers no note, and settings files are not 'live' items", () => {
  const fields = docEditableFields(BUSINESS_KEY, { name: "Acme", phone: "555 0142", email: "", address: [], hours: null });
  assert.deepEqual(fields.map((f) => f.pointer), ["/name", "/phone", "/email"]);
});

test("the voice settings are a document with its five text fields, every one offered even when the file leaves it out", () => {
  assert.equal(VOICE_KEY, "settings:voice");
  assert.deepEqual(parseDocKey(VOICE_KEY), { type: "settings", name: "voice" });
  const fields = docEditableFields(VOICE_KEY, { tone: "calm" });
  assert.deepEqual(fields.map((f) => [f.pointer, f.kind === "text" ? f.max : 0, f.required]), [["/tone", 60, false], ["/speaks", 300, false], ["/use", 200, false], ["/avoid", 200, false], ["/example", 240, false]]);
  assert.equal(docEditableFields(VOICE_KEY, null).length, 0);
});
