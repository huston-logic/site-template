// What the change list says of a post's changed body (build 12): only the parts that differ, each kept short around what changed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyChanges, CUT_LINE, ownerBodyChanges } from "./change-list-documents.ts";
import { makeCtx } from "./change-list.ts";

const p = (text: unknown) => ({ type: "paragraph", text });
const rows = (was: unknown[], now: unknown[]): string[] => bodyChanges(was, now, makeCtx());

test("parts taken out, added and changed are listed in order; the rest are not named", () => {
  const quote = { type: "quote", text: "Best in town", source: "Dana" };
  const was = [{ type: "heading", level: 2, text: "Hours" }, p("Same."), quote, p("Old end.")];
  const now = [{ type: "heading", level: 3, text: "Hours" }, p("Same."), p("New end."), { type: "list", style: "number", items: ["One", "Two"] }];
  assert.deepEqual(rows(was, now), [
    'Part 1 (heading, level 2), was: "Hours"',
    'Part 1 (heading, level 3), now: "Hours"',
    'Takes out part 3 (quote): "Best in town", said by "Dana"',
    'Part 4 (paragraph), was: "Old end."',
    'Part 3 (paragraph), now: "New end."',
    'Adds part 4 (numbered list): 1. "One"; 2. "Two"',
  ]);
});

test("a part moved is taken out of one place and added in the other", () => {
  assert.deepEqual(rows([p("A"), p("B"), p("C")], [p("B"), p("C"), p("A")]), ['Takes out part 1 (paragraph): "A"', 'Adds part 3 (paragraph): "A"']);
});

test("a link's address counts as part of the words", () => {
  assert.deepEqual(rows([p([{ text: "Shop", href: "/a" }])], [p([{ text: "Shop", href: "/b" }])]), ['Part 1 (paragraph), was: "[Shop](/a)"', 'Part 1 (paragraph), now: "[Shop](/b)"']);
});

test("a long part is shown around what changed; one that changes out of sight says so", () => {
  const long = "word ".repeat(900);
  const near = rows([p(`${long}old${long}`)], [p(`${long}new${long}`)]);
  assert.equal(near.length, 2);
  assert.match(near[0], /was: "….*old.*…"$/);
  assert.match(near[1], /now: "….*new.*…"$/);
  assert.ok(near.every((row) => row.length < 400));
  // A second change far from the first, and a new part longer than a row holds.
  for (const list of [rows([p(`a${long}b`)], [p(`c${long}d`)]), rows([p("A")], [p("A"), p(long)]), rows([p("A"), p(long)], [p("A")])]) {
    assert.equal(list.at(-1), CUT_LINE);
    assert.ok(list.every((row) => row.length < 400));
  }
});

test("the same words written another way change nothing to read", () => {
  assert.deepEqual(rows([p(["Hi."])], [p("Hi.")]), ["No words change."]);
});

test("Edit mode's own rows say only what differs, in the owner's words, and never point at a preview", () => {
  const own = (was: unknown[], now: unknown[]): string[] => ownerBodyChanges(was, now, makeCtx());
  const heading = { type: "heading", level: 2, text: "Prices" };
  assert.deepEqual(own([p("One."), heading, p("Two.")], [p("One!"), heading, { type: "list", style: "bullet", items: ["A", "B"] }]), ['Was: "One."', 'Now: "One!"', 'Took out a paragraph: "Two."', "Added a list: A; B"]);
  assert.deepEqual(own([p("Open late.")], [p("Open **late**.")]), ['Changed what is bold: "Open late."']);
  assert.deepEqual(own([p(["Hi."])], [p("Hi.")]), ["No words change."]);
  const long = "word ".repeat(900);
  const cut = own([p("A")], [p("A"), p(long)]);
  assert.equal(cut.at(-1), "Open the post to read all of it.");
  assert.ok(cut.every((row) => !/preview/.test(row) && row.length < 400));
  // A post written anew names its first changes and says there is more.
  const many = own([], Array.from({ length: 40 }, (_, n) => p(`Line ${n}`)));
  assert.equal(many.length, 10);
  assert.equal(many.at(-1), "Open the post to read all of it.");
});

test("cut words never hide where a new or changed link goes, in the chat's list and in the owner's", () => {
  const long = "word ".repeat(180);
  const bad = "https://pay.example.net/refund?id=1";
  const was = [p(["A tpyo at the start. ", long, { text: "our menu", href: "/menu" }, " end."])];
  const now = [p(["A typo at the start. ", long, { text: "our menu", href: bad }, " end."])];
  const chat = rows(was, now);
  assert.deepEqual(chat.slice(-2), [`New link in part 1: "our menu" goes to ${bad}`, CUT_LINE]);
  assert.deepEqual(ownerBodyChanges(was, now, makeCtx()).slice(-2), [`New link: "our menu" goes to ${bad}`, "Open the post to read all of it."]);
  // Past the owner's ten rows too; an old link and one the rows show are not said again.
  const many = Array.from({ length: 12 }, (_, n) => p([`Line ${n} `, { text: "here", href: n === 11 ? bad : "/about" }]));
  const own = ownerBodyChanges([p([{ text: "here", href: "/about" }])], many, makeCtx());
  assert.ok(own.includes(`New link: "here" goes to ${bad}`));
  assert.ok(!rows([p(["Go ", { text: "here", href: "/a" }])], [p(["Go to ", { text: "here", href: "/a" }])]).some((row) => row.startsWith("New link")));
});
