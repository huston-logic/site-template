import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { BodyPart } from "../blocks/schema.ts";
import { validateItems } from "../collections/validate.ts";
import { bodyFromNodes, bodyProblems, nodesFromBody, sameBody, type BodyNode } from "./post-body.ts";

const quote: BodyPart = { type: "quote", text: "Best bread in **town**", source: "A regular" };
const photo: BodyPart = { type: "photo", image: { src: "/images/a.jpg", alt: "A loaf on a board", focus: "top" }, caption: "Fresh today" };

const nodes: BodyNode[] = [
  { kind: "h", runs: [[{ text: "What changed" }]] },
  { kind: "p", runs: [[{ text: "We bake " }, { text: "twice", bold: true }, { text: " a day. See " }, { text: "the menu", href: "/menu" }, { text: "." }]] },
  { kind: "ul", runs: [[{ text: "Rye" }], [{ text: "Bold ", bold: true }, { text: "and a " }, { text: "link", href: "https://example.com/a" }]] },
  { kind: "ol", runs: [[{ text: "First" }], [{ text: "Second" }]] },
];
const body: BodyPart[] = [
  { type: "heading", level: 2, text: "What changed" },
  { type: "paragraph", text: ["We bake **twice** a day. See ", { text: "the menu", href: "/menu" }, "."] },
  { type: "list", style: "bullet", items: ["Rye", ["**Bold **and a ", { text: "link", href: "https://example.com/a" }]] },
  { type: "list", style: "number", items: ["First", "Second"] },
];

test("headings, paragraphs with bold and links, and lists become the parts the site already has, and come back the same", () => {
  assert.deepEqual(bodyFromNodes(nodes), body);
  assert.deepEqual(nodesFromBody(body), nodes);
  assert.deepEqual(nodesFromBody(bodyFromNodes(nodes)), nodes);
});

test("a quote and a photo are fixed rows with a plain name, and survive byte for byte wherever they are moved", () => {
  const old = nodesFromBody([body[0], quote, photo]);
  assert.deepEqual(old.slice(1).map((node) => (node.kind === "fixed" ? node.label : "")), ["A quote", "A photo"]);
  assert.equal(JSON.stringify(bodyFromNodes([old[2], old[0], old[1]])), JSON.stringify([photo, body[0], quote]));
});

test("a smaller heading keeps its level", () => {
  const small: BodyPart[] = [{ type: "heading", level: 3, text: "A detail" }];
  assert.deepEqual(nodesFromBody(small), [{ kind: "h", level: 3, runs: [[{ text: "A detail" }]] }]);
  assert.deepEqual(bodyFromNodes(nodesFromBody(small)), small);
});

test("bold inside a link, a [[placeholder]] and stray asterisks are kept as they are written", () => {
  const odd: BodyPart[] = [
    { type: "paragraph", text: [{ text: "Our **new** menu", href: "/menu" }, " and [[a price]]"] },
    { type: "paragraph", text: "Open 5 * 7, ** not bold" },
  ];
  assert.deepEqual(nodesFromBody(odd)[0], { kind: "p", runs: [[{ text: "Our ", href: "/menu" }, { text: "new", bold: true, href: "/menu" }, { text: " menu", href: "/menu" }, { text: " and [[a price]]" }]] });
  assert.deepEqual(bodyFromNodes(nodesFromBody(odd)), odd);
});

test("the template's own example post survives opening and saving", () => {
  const post = JSON.parse(readFileSync("worker/editor/fixtures/src/content/collections/posts/example.json", "utf8")) as { body: BodyPart[] };
  assert.deepEqual(bodyFromNodes(nodesFromBody(post.body)), post.body);
});

test("runs side by side with one look are joined, empty paragraphs and list lines are dropped, and a line break is a space", () => {
  assert.deepEqual(
    bodyFromNodes([
      { kind: "p", runs: [[{ text: "One" }, { text: "" }, { text: " two\nthree" }, { text: "a", bold: true }, { text: "b", bold: true }]] },
      { kind: "p", runs: [[{ text: "  " }]] },
      { kind: "p", runs: [] },
      { kind: "ul", runs: [[{ text: "Kept" }], [{ text: " " }], []] },
    ]),
    [{ type: "paragraph", text: "One two three**ab**" }, { type: "list", style: "bullet", items: ["Kept"] }],
  );
});

test("the problems, in the owner's words", () => {
  assert.deepEqual(bodyProblems(body), []);
  assert.deepEqual(bodyProblems([photo]), [], "a post of one photo is one the site takes");
  const none = ["A post needs some words."];
  for (const empty of [[], null, "words", [{ type: "paragraph", text: "  " }], bodyFromNodes([{ kind: "p", runs: [[]] }])]) assert.deepEqual(bodyProblems(empty), none, JSON.stringify(empty));
  assert.deepEqual(bodyProblems(bodyFromNodes([{ kind: "h", runs: [[{ text: " " }]] }, nodes[1]])), ["A heading can't be empty."]);
  assert.deepEqual(bodyProblems(bodyFromNodes([nodes[1], { kind: "ul", runs: [[{ text: "" }]] }, { kind: "ol", runs: [] }])), ["A list needs at least one line."], "each sentence once");
});

test("the length is counted as the site's own check counts it: 40,000 letters fit, one more does not", () => {
  const long = (extra: number): BodyPart[] => [quote, photo, { type: "list", style: "bullet", items: [["Go to ", { text: "the menu", href: "/menu" }]] }, ...Array.from({ length: 8 }, (): BodyPart => ({ type: "paragraph", text: "x".repeat(4900) })), { type: "paragraph", text: "x".repeat(extra) }];
  const used = 22 + 9 + 17 + 11 + 14 + 8 * 4900;
  const site = (parts: BodyPart[]) => validateItems([{ kind: "posts", slug: "x", data: { status: "live", title: "T", description: "D", date: "2026-01-01", body: parts } }], { repo: { imageExists: () => true, fileExists: () => true }, pages: null });
  assert.deepEqual(bodyProblems(long(40_000 - used)), []);
  assert.deepEqual(site(long(40_000 - used)), []);
  assert.deepEqual(bodyProblems(long(40_001 - used)), ["This post is too long: it has 40,001 letters and fits 40,000."]);
  assert.equal(site(long(40_001 - used)).length, 1);
  assert.deepEqual(bodyProblems([...Array.from({ length: 8 }, () => ({ type: "paragraph", text: "x".repeat(5000) })), { type: "paragraph", text: "x".repeat(1200) }]), ["This post is too long: it has 41,200 letters and fits 40,000."]);
});

test("two ways of writing the same words are the same body", () => {
  assert.equal(sameBody([{ type: "paragraph", text: ["Words."] }], [{ type: "paragraph", text: "Words." }]), true);
  assert.equal(sameBody(body, bodyFromNodes(nodes)), true);
  assert.equal(sameBody(body, body.slice(1)), false);
  assert.equal(sameBody([photo], [{ ...photo, caption: "Other" }]), false);
});

test("each limit of the site's own check has a sentence in the owner's words, at the same number", () => {
  const site = (parts: BodyPart[]) => validateItems([{ kind: "posts", slug: "x", data: { status: "live", title: "T", description: "D", date: "2026-01-01", body: parts } }], { repo: { imageExists: () => true, fileExists: () => true }, pages: null });
  const p = (n: number): BodyPart => ({ type: "paragraph", text: "x".repeat(n) });
  const cases: [BodyPart[], BodyPart[], string][] = [
    [[{ type: "heading", level: 2, text: "x".repeat(120) }, p(1)], [{ type: "heading", level: 2, text: "x".repeat(121) }, p(1)], "A heading can have at most 120 letters. One has 121."],
    [[p(5000)], [p(5001)], "One paragraph has 5,001 letters and fits 5,000. Press Enter to break it up."],
    [[{ type: "list", style: "bullet", items: ["x".repeat(500)] }], [{ type: "list", style: "bullet", items: ["x".repeat(501)] }], "One line of a list has 501 letters and fits 500."],
    [[{ type: "list", style: "bullet", items: Array.from({ length: 30 }, () => "x") }], [{ type: "list", style: "bullet", items: Array.from({ length: 31 }, () => "x") }], "A list can have at most 30 lines. One has 31."],
    [Array.from({ length: 200 }, () => p(1)), Array.from({ length: 201 }, () => p(1)), "This post has 201 paragraphs, headings and lists. It fits 200."],
  ];
  for (const [fits, over, words] of cases) {
    assert.deepEqual([bodyProblems(fits), site(fits)], [[], []], words);
    assert.deepEqual(bodyProblems(over), [words]);
    assert.ok(site(over).length > 0, words);
  }
});
