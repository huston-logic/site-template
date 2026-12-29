import assert from "node:assert/strict";
import { test } from "node:test";
import { applyOperations } from "./operations.ts";
import {
  applyLayoutAction,
  countChanges,
  editIsLive,
  entryViews,
  foldedContent,
  isNatural,
  movedFrom,
  naturalEntries,
  newBlockPointer,
  newId,
  pageOperations,
  pagesOf,
  structuralOperations,
  type LayoutContext,
  type LayoutEntry,
} from "./edit-mode/layout.ts";
import { registry } from "./test-support.ts";

const live = (n: number): LayoutEntry[] => naturalEntries(n);
const nw = (id: string, extra: Partial<{ removed: true; type: string }> = {}): LayoutEntry => ({ id, type: extra.type ?? "prose", content: { heading: `new ${id}`, paragraphs: [{ text: "x" }] }, ...(extra.removed ? { removed: true as const } : {}) });

/** Runs the operations on a page of `n` labelled blocks and returns the labels in order. */
function labels(n: number, entries: LayoutEntry[], edits: { page: string; pointer: string; value: unknown }[] = []): string[] {
  const blocks = Array.from({ length: n }, (_, i) => ({ type: "prose", content: { heading: `old ${i}` } }));
  const ops = pageOperations("/p", entries, edits);
  const done = applyOperations(new Map([["/p", { path: "/p", title: "t", description: "d", status: "live", blocks }]]), ops);
  assert.equal(done.ok, true, JSON.stringify(done));
  if (!done.ok) return [];
  return ((done.after.get("/p") as { blocks: { content: { heading: string } }[] }).blocks).map((block) => block.content.heading);
}
const expected = (n: number, entries: LayoutEntry[]): string[] =>
  entries.filter((entry) => entry.removed !== true).map((entry) => ("id" in entry ? `new ${entry.id}` : `old ${entry.from}`));

test("a page whose sections only moved: one move for one moved section", () => {
  const entries: LayoutEntry[] = [{ from: 1 }, { from: 2 }, { from: 3 }, { from: 0 }];
  assert.deepEqual(pageOperations("/p", entries, []), [{ op: "move_block", page: "/p", from: 1, to: 4 }]);
  assert.deepEqual(labels(4, entries), expected(4, entries));
});

test("move, remove and add on one page: removes first (highest first), then moves, then inserts", () => {
  const entries: LayoutEntry[] = [{ from: 0 }, nw("aaaaaa"), { from: 3 }, { from: 1, removed: true }, { from: 2 }, { from: 4, removed: true }, nw("bbbbbb")];
  const ops = pageOperations("/p", entries, []);
  assert.deepEqual(ops.slice(0, 2), [{ op: "remove_block", page: "/p", block: 5 }, { op: "remove_block", page: "/p", block: 2 }]);
  assert.equal(ops.filter((op) => (op as { op: string }).op === "insert_block").length, 2);
  assert.deepEqual(labels(5, entries), expected(5, entries));
});

test("a section taken back sits where it was and makes no operation; all-removed new sections make none either", () => {
  assert.deepEqual(pageOperations("/p", [{ from: 0 }, nw("aaaaaa", { removed: true }), { from: 1 }], []), []);
  assert.deepEqual(pageOperations("/p", [{ from: 0 }, { from: 1 }], []), []);
  assert.equal(isNatural([{ from: 0 }, { from: 1 }]), true);
  assert.equal(isNatural([{ from: 0 }, { from: 1, removed: true }]), false);
  assert.equal(isNatural([{ from: 1 }, { from: 0 }]), false);
  assert.equal(isNatural([{ from: 0 }, nw("aaaaaa")]), false);
});

test("every permutation of four sections with removes and inserts lands in the draft order (random cases)", () => {
  let seed = 7;
  const rand = (n: number): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  for (let round = 0; round < 400; round++) {
    const n = 1 + rand(7);
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = rand(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const entries: LayoutEntry[] = order.map((from) => (rand(4) === 0 ? { from, removed: true as const } : { from }));
    let extra = 0;
    for (let k = rand(4); k > 0; k--) entries.splice(rand(entries.length + 1), 0, nw(`n${String(extra++).padStart(5, "0")}`, rand(3) === 0 ? { removed: true } : {}));
    assert.deepEqual(labels(n, entries), expected(n, entries), JSON.stringify(entries));
  }
});

test("moved sections are the ones out of order; counting follows the contract", () => {
  const entries: LayoutEntry[] = [{ from: 0 }, { from: 2 }, { from: 1 }, { from: 3, removed: true }, nw("aaaaaa"), nw("bbbbbb", { removed: true })];
  assert.equal(movedFrom(entries).size, 1);
  const edits = [
    { page: "/p", pointer: "/blocks/0/content/heading", value: "a" },
    { page: "/p", pointer: "/blocks/3/content/heading", value: "removed block" },
    { page: "/p", pointer: "/blocks/@aaaaaa/content/heading", value: "h" },
    { page: "/p", pointer: "/blocks/@bbbbbb/content/heading", value: "removed new" },
    { page: "settings:business", pointer: "/phone", value: "1" },
  ];
  assert.equal(editIsLive(edits[1], { "/p": entries }), false);
  assert.equal(editIsLive(edits[3], { "/p": entries }), false);
  // 3 live edits + 1 added + 1 removed + 1 moved + 1 new page
  assert.equal(countChanges(edits, { "/p": entries }, { "/new": { name: "New", title: "t", description: "d", menu: false } }), 3 + 1 + 1 + 1 + 1);
});

test("a new section's words are folded into its inserted block; an emptied optional line is a deleted key", () => {
  const entry = { id: "aaaaaa", type: "hero", content: { title: "Example", eyebrow: "Small line", intro: "More" } };
  const edits = [
    { page: "/p", pointer: "/blocks/@aaaaaa/content/title", value: "Mine" },
    { page: "/p", pointer: "/blocks/@aaaaaa/content/eyebrow", value: "" },
    { page: "/q", pointer: "/blocks/@aaaaaa/content/intro", value: "other page" },
  ];
  assert.deepEqual(foldedContent(entry, "/p", edits), { title: "Mine", intro: "More" });
  assert.deepEqual(entry.content, { title: "Example", eyebrow: "Small line", intro: "More" }, "the stored example is not changed");
  assert.deepEqual(newBlockPointer("/blocks/@abc123/content/items/0/title"), { id: "abc123", field: "/items/0/title" });
  assert.equal(newBlockPointer("/blocks/3/content/title"), null);
});

test("new pages come last as add_page with their sections and a menu entry only when asked", () => {
  const entries: LayoutEntry[] = [nw("aaaaaa", { type: "hero" }), nw("bbbbbb"), nw("cccccc", { removed: true })];
  const ops = structuralOperations(
    { "/new": entries, "/old": [{ from: 1 }, { from: 0 }] },
    { "/new": { name: "Holiday hours", title: "Holiday hours", description: "d", menu: true }, "/plain": { name: "Plain", title: "p", description: "d", menu: false } },
    [{ page: "/new", pointer: "/blocks/@bbbbbb/content/heading", value: "Hello" }],
    50,
  ) as { op: string; page: { path: string; menu?: unknown; blocks: { content: { heading?: string } }[] } | string }[];
  assert.deepEqual(ops.map((op) => op.op), ["move_block", "add_page", "add_page"]);
  const added = ops[1].page as { path: string; menu?: unknown; blocks: { content: { heading?: string } }[]; status: string };
  assert.equal(added.path, "/new");
  assert.equal(added.status, "live");
  assert.deepEqual(added.menu, { label: "Holiday hours", order: 50, places: ["header", "footer"] });
  assert.equal(added.blocks.length, 2);
  assert.equal(added.blocks[1].content.heading, "Hello");
  assert.equal("menu" in (ops[2].page as object), false);
  assert.deepEqual([...pagesOf(ops)].sort(), ["/new", "/old", "/plain"]);
});

test("new ids are six lowercase letters or digits and differ", () => {
  const ids = new Set(Array.from({ length: 200 }, newId));
  assert.equal(ids.size, 200);
  for (const id of ids) assert.match(id, /^[a-z0-9]{6}$/);
});

const ctx = (liveTypes: string[], extra: Partial<LayoutContext> = {}): LayoutContext => ({
  page: "/about",
  registry,
  liveKinds: new Set(),
  contactPath: "/contact",
  catalogPath: null,
  liveTypes,
  liveVariants: liveTypes.map(() => "default"),
  ...extra,
});

test("actions: add, move, remove and take back, with the keep and move reasons in plain words", () => {
  const c = ctx(["hero", "prose", "faq", "closing-cta"]);
  const natural = live(4);
  // The page has its one FAQ already, and the page's own check takes no second.
  assert.equal(applyLayoutAction(natural, { action: "add", after: "1", type: "faq" }, c).ok, false);
  const added = applyLayoutAction(natural, { action: "add", after: "1", type: "steps" }, c);
  assert.ok(added.ok);
  if (!added.ok) return;
  assert.equal(added.entries.length, 5);
  assert.equal(added.position, 3);
  assert.equal(added.total, 5);
  assert.match(added.id ?? "", /^@[a-z0-9]{6}$/);

  const refuseTop = applyLayoutAction(natural, { action: "remove", block: "0" }, c);
  assert.equal(refuseTop.ok, false);
  const up = applyLayoutAction(natural, { action: "move", block: "1", direction: "up" }, c);
  assert.equal(up.ok, false);
  const closing = applyLayoutAction(natural, { action: "move", block: "3", direction: "up" }, c);
  assert.deepEqual(closing, { ok: false, problem: "This section closes the page, so it stays last.", limit: "stays" });
  const down = applyLayoutAction(natural, { action: "move", block: "2", direction: "down" }, c);
  assert.equal(down.ok, false);
  const swap = applyLayoutAction(natural, { action: "move", block: "1", direction: "down" }, c);
  assert.ok(swap.ok);
  if (swap.ok) assert.deepEqual(swap.entries, [{ from: 0 }, { from: 2 }, { from: 1 }, { from: 3 }]);

  const removed = applyLayoutAction(natural, { action: "remove", block: "2" }, c);
  assert.ok(removed.ok);
  if (!removed.ok) return;
  assert.deepEqual(removed.entries[2], { from: 2, removed: true });
  const again = applyLayoutAction(removed.entries, { action: "move", block: "2", direction: "up" }, c);
  assert.equal(again.ok, false);
  const back = applyLayoutAction(removed.entries, { action: "restore", block: "2" }, c);
  assert.ok(back.ok);
  if (back.ok) assert.equal(isNatural(back.entries), true);
  assert.equal(applyLayoutAction(natural, { action: "restore", block: "2" }, c).ok, false);
  assert.equal(applyLayoutAction(natural, { action: "remove", block: "9" }, c).ok, false);
});

test("actions: a section the picker does not offer, an unknown design and a list block without items are refused", () => {
  const c = ctx(["hero", "prose"]);
  for (const type of ["hero", "contact-form", "nothing", "post-list"]) assert.equal(applyLayoutAction(live(2), { action: "add", after: "1", type }, c).ok, false, type);
  assert.equal(applyLayoutAction(live(2), { action: "add", after: "1", type: "prose", variant: "nope" }, c).ok, false);
  assert.equal(applyLayoutAction(live(2), { action: "add", after: "1", type: "prose" }, c).ok, true);
});

test("entry views: keep, up and down reasons over the sections that are not removed, and the removed one is folded", () => {
  const c = ctx(["hero", "prose", "faq", "closing-cta"], { page: "/contact", liveTypes: ["hero", "contact-form", "faq", "closing-cta"] });
  const entries: LayoutEntry[] = [{ from: 0 }, { from: 1 }, { from: 2, removed: true }, { from: 3 }];
  const views = entryViews(entries, c);
  assert.equal(views.length, 4);
  assert.match(views[0].keep ?? "", /top of the page/);
  assert.match(views[1].keep ?? "", /contact form/);
  assert.equal(views[1].up !== null, true, "nothing goes above the top section");
  assert.equal(views[2].removed, true);
  assert.equal(views[2].keep, null);
  assert.equal(views[3].down !== null, true);
  assert.equal(views[3].title, "Closing call to action");
});
