import assert from "node:assert/strict";
import { test } from "node:test";
import { tryItDocs } from "./try-it-docs.ts";

const photo = { src: "/images/a.jpg", alt: "A table by a window" };
const both = { blockTypes: new Set(["team", "business-details"]) };
const business = { name: "Acme", phone: "555 0142", email: "", address: ["1 Main Street", "  ", "Springfield"], hours: null, hoursNote: "Closed on holidays.", social: [], listings: [], staffedLocation: false };

test("holds only live items and the values a visitor can already see", () => {
  const docs = tryItDocs(
    [
      { kind: "posts", slug: "out", data: { status: "live", title: "Out now", description: "Read me.", image: photo } },
      { kind: "posts", slug: "later", data: { status: "draft", title: "Not yet", description: "Soon." } },
      { kind: "posts", slug: "old", data: { status: "archived", title: "Gone", description: "Old." } },
      { kind: "team", slug: "sam", data: { status: "live", name: "Sam", role: "Owner", photo } },
      { kind: "team", slug: "no-photo", data: { status: "live", name: "Pat", role: "Helper" } },
    ],
    business,
    both,
  );
  assert.deepEqual(docs.map((d) => d.key), ["item:posts/out", "item:team/sam", "item:team/no-photo", "settings:business"]);
  assert.deepEqual(docs[0].fields.map((f) => [f.pointer, f.value]), [["/title", "Out now"], ["/description", "Read me."], ["/image", photo]]);
  assert.deepEqual(docs[1].fields.map((f) => f.pointer), ["/name", "/role", "/photo"]);
  assert.ok(!JSON.stringify(docs).includes("Not yet") && !JSON.stringify(docs).includes("Gone"));
});

test("a post carries its body under its own key, apart from the fields tapped on the page", () => {
  const body = [{ type: "paragraph", text: "Words." }];
  const [doc] = tryItDocs([{ kind: "posts", slug: "out", data: { status: "live", title: "Out now", description: "Read me.", body } }], null, both);
  assert.deepEqual(doc.fields.map((f) => f.pointer), ["/title", "/description"]);
  assert.deepEqual(doc.body, { pointer: "/body", kind: "body", label: "Post body", required: true, maxParts: 200, maxChars: 40000, value: body });
});

test("the business entry leaves out an empty email and a blank address line, and keeps the line's place in the file", () => {
  const [details] = tryItDocs([], business, both);
  assert.equal(details.key, "settings:business");
  assert.deepEqual(details.fields.map((f) => f.pointer), ["/name", "/phone", "/address/0", "/address/2", "/hoursNote"]);
  assert.equal(details.fields.find((f) => f.pointer === "/hoursNote")?.required, false);
});

test("nothing to show gives an empty list", () => {
  assert.deepEqual(tryItDocs([], null, both), []);
  assert.deepEqual(tryItDocs([], { phone: "", email: "", address: [] }, both), []);
  assert.deepEqual(tryItDocs([{ kind: "videos", slug: "x", data: { status: "live", title: "A video" } }], null, both), [], "no video list on a live page");
});

test("team members and the address and hours note are left out until a live page shows them", () => {
  const team = [{ kind: "team", slug: "sam", data: { status: "live", name: "Sam", role: "Owner", photo } }];
  const docs = tryItDocs(team, business, { blockTypes: new Set(["hero"]) });
  assert.deepEqual(docs.map((d) => d.key), ["settings:business"]);
  assert.deepEqual(docs[0].fields.map((f) => f.pointer), ["/name", "/phone"]);
  assert.ok(!JSON.stringify(docs).includes("Main Street") && !JSON.stringify(docs).includes("holidays"));
});

test("testimonials, videos and episodes are offered only where their own block is on a live page", () => {
  const items = [
    { kind: "testimonials", slug: "jo", data: { status: "live", quote: "Fast.", name: "Jo" } },
    { kind: "videos", slug: "v", data: { status: "live", title: "A video", caption: "About it" } },
    { kind: "episodes", slug: "e", data: { status: "live", title: "An episode" } },
  ];
  assert.deepEqual(tryItDocs(items, null, { blockTypes: new Set(["hero"]) }), []);
  const docs = tryItDocs(items, null, { blockTypes: new Set(["testimonials", "video-list", "episode-list"]) });
  assert.deepEqual(docs.map((d) => [d.key, d.fields.map((f) => f.pointer)]), [["item:testimonials/jo", ["/quote", "/name"]], ["item:videos/v", ["/title", "/caption"]], ["item:episodes/e", ["/title"]]]);
});

test("catalog pieces are never served as documents: the example catalog has its own file", () => {
  const docs = tryItDocs([{ kind: "catalog", slug: "ring", data: { status: "live", name: "A ring", description: "Made to order.", order: 1 } }], null, both);
  assert.deepEqual(docs, []);
});
