// Edit mode, build 9 (F1 and F2): Undo and Redo for unpublished changes, and the change list. The browser side is tests/a11y.
import assert from "node:assert/strict";
import vm from "node:vm";
import { describe, test } from "node:test";
import { changeName, thisThing } from "../../src/edit-mode/owner-words.ts";
import { DEFAULT_UPLOADS } from "../config.ts";
import type { EditReviewData, EditStateData, HistoryData, LayoutSaveData } from "./edit-mode/drafts.ts";
import { HISTORY_CAP, trimmedHistory } from "./edit-mode/history.ts";
import { ownerKey } from "./owner-id.ts";
import { judgeSwatch } from "../../src/edit-mode/judge.ts";
import { tryItBrand } from "../../src/edit-mode/try-it-site.ts";
import { SHARED_SCRIPT } from "./edit-mode/shared.generated.ts";
import { TRY_IT_SCRIPT } from "./edit-mode/try-it/script.ts";
import { seedFiles, seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const help = page({
  path: "/help",
  title: "Help",
  description: "Answers to the questions people ask the most, and what happens after you get in touch.",
  status: "live",
  menu: { label: "Help", order: 5, places: ["header"] },
  blocks: [
    { type: "hero", content: { title: "Help", eyebrow: "Answers" } },
    { type: "faq", content: { heading: "Questions", items: [1, 2, 3].map((n) => ({ question: `Question ${n}?`, answer: `Answer ${n}.` })) } },
    { type: "steps", content: { heading: "What happens next", steps: [1, 2, 3].map((n) => ({ lead: `Step ${n}.`, body: `Do the ${n} thing.` })) } },
  ],
});
const make = (): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": help }), config: { uploads: { ...DEFAULT_UPLOADS, enabled: true } } });
const save = (t: UploadsEditor, pointer: string, value: unknown) => t.editor.editSave(owner, { page: "/help", pointer, value });
const layout = (t: UploadsEditor, body: Record<string, unknown>) => t.editor.layoutSave(owner, { page: "/help", ...body } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
const state = async (t: UploadsEditor, path = "/help"): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, path);
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const undo = (t: UploadsEditor) => t.editor.editHistory(owner, "undo");
const redo = (t: UploadsEditor) => t.editor.editHistory(owner, "redo");
const TITLE = "/blocks/0/content/title";
const words = (h: { undo: string | null; redo: string | null }) => ({ undo: h.undo, redo: h.redo });

test("every draft-changing call pushes one step with a plain label and clears redo", async () => {
  const t = make();
  assert.deepEqual(words((await state(t)).history), { undo: null, redo: null });
  ok(await save(t, TITLE, "Help, plainly"));
  assert.deepEqual(words((await state(t)).history), { undo: "headline on Help", redo: null });
  ok(await layout(t, { action: "add", after: "0", type: "prose" }));
  const added = (await state(t)).history.undo ?? "";
  assert.match(added, /^added .+ on Help$/);
  ok(await layout(t, { action: "move", block: "2", direction: "up" }));
  assert.match((await state(t)).history.undo ?? "", /^moved .+ up$/);
  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 0 }));
  assert.equal((await state(t)).history.undo, "took out the question “Question 1?” on Help");
  ok(await t.editor.pageSave(owner, { name: "Pricing", title: "Pricing", description: "What the work costs and what you get for it, in plain words and numbers.", menu: true }));
  assert.equal((await state(t)).history.undo, "new page Pricing");
  ok(await t.editor.pageDrop(owner, "/pricing"));
  assert.equal((await state(t)).history.undo, "took back new page Pricing");
  ok(await t.editor.editRevert(owner, { page: "/help", pointer: TITLE }));
  assert.equal((await state(t)).history.undo, "took back headline on Help");
  const draft = JSON.parse(t.kv.store.get(`edithist:${await ownerKey(OWNER)}`)?.value ?? "{}") as { undo: unknown[]; redo: unknown[] };
  assert.equal(draft.undo.length, 7);
  assert.equal(draft.redo.length, 0);
});

test("a call that changes nothing, or is refused, pushes no step", async () => {
  const t = make();
  ok(await save(t, TITLE, "Help"));
  assert.equal(t.kv.keysExceptBlobs().length, 0, "the same words as the page: no edit, no draft");
  const refused = await save(t, TITLE, "x".repeat(400));
  assert.equal(refused.isError, true);
  assert.deepEqual(words((await state(t)).history), { undo: null, redo: null });
  assert.equal((await undo(t)).isError, true);
});

test("undo restores the draft exactly and redo brings it back, in order", async () => {
  const t = make();
  ok(await save(t, TITLE, "First"));
  ok(await save(t, "/blocks/0/content/eyebrow", "Second"));
  ok(await layout(t, { action: "remove", block: "2" }));
  const full = await state(t);
  assert.equal(full.draft.count, 3);

  const first = await undo(t);
  ok(first);
  assert.equal((first.data as HistoryData).count, 2);
  assert.match((first.data as HistoryData).label, /^removed .+ from Help$/);
  let s = await state(t);
  assert.equal(s.draft.count, 2);
  assert.deepEqual(words(s.history), { undo: "small heading on Help", redo: first.data ? (first.data as HistoryData).label : null });
  assert.equal(s.layout?.entries.some((entry) => entry.removed), false);

  ok(await undo(t));
  ok(await undo(t));
  s = await state(t);
  assert.equal(s.draft.count, 0);
  assert.equal(s.draft.edits.length, 0);
  assert.equal(s.history.undo, null);
  assert.ok(s.history.redo);
  assert.equal((await undo(t)).isError, true);

  ok(await redo(t));
  ok(await redo(t));
  ok(await redo(t));
  s = await state(t);
  assert.deepEqual(s.draft, full.draft);
  assert.equal(s.history.redo, null);
  assert.equal((await redo(t)).isError, true);
});

test("a new change after an undo clears redo", async () => {
  const t = make();
  ok(await save(t, TITLE, "First"));
  ok(await save(t, TITLE, "Second"));
  ok(await undo(t));
  assert.equal((await state(t)).history.redo, "headline on Help");
  ok(await save(t, "/blocks/0/content/eyebrow", "Other"));
  assert.equal((await state(t)).history.redo, null);
  assert.equal((await redo(t)).isError, true);
});

test("a look, a brand change and the business facts are steps too, in their own words", async () => {
  const t = make();
  ok(await t.editor.editSave(owner, { page: "settings:brand", pointer: "/colors/brand", value: "#1f6b3a" }));
  assert.equal((await state(t)).history.undo, "your brand color");
  ok(await t.editor.editSave(owner, { page: "settings:business", pointer: "/phone", value: "555 0100" }));
  assert.equal((await state(t)).history.undo, "your business details");
  ok(await undo(t));
  ok(await undo(t));
  assert.equal((await state(t)).draft.count, 0);
});

test("an ask is one step, whatever it changes, named for what it changed and never for its words", async () => {
  const t = make();
  const result = await t.editor.editApplyAsk(
    owner,
    "/help",
    [
      { pointer: TITLE, value: "Friendly help" },
      { pointer: "/blocks/0/content/eyebrow", value: "Ask us anything" },
    ],
  );
  ok(result);
  const s = await state(t);
  assert.equal(s.draft.count, 2);
  assert.equal(s.history.undo, "2 changes you asked for");
  ok(await undo(t));
  const after = await state(t);
  assert.equal(after.draft.count, 0, "both changes go in one undo");
  assert.equal(after.draft.lastAsk, null);
  ok(await redo(t));
  const again = await state(t);
  assert.equal(again.draft.count, 2);
  assert.equal(again.draft.lastAsk?.count, 2, "Take back the AI's last change still has its record after a redo");
});

test("Take back the AI's last change and a look's take-back still work, and are steps that can be undone", async () => {
  const t = make();
  ok(await save(t, "/blocks/0/content/eyebrow", "By hand"));
  ok(await t.editor.editApplyAsk(owner, "/help", [{ pointer: TITLE, value: "Asked" }]));
  assert.equal((await state(t)).draft.count, 2);
  ok(await t.editor.editDropAsk(owner));
  assert.equal((await state(t)).draft.count, 1);
  assert.equal((await state(t)).history.undo, "took back the AI's last change");
  ok(await undo(t));
  assert.equal((await state(t)).draft.count, 2);
});

test("history keeps at most 40 steps each way; the oldest drops", async () => {
  const t = make();
  for (let i = 1; i <= HISTORY_CAP + 5; i++) ok(await save(t, TITLE, `Headline ${i}`));
  const key = `edithist:${await ownerKey(OWNER)}`;
  const stored = JSON.parse(t.kv.store.get(key)?.value ?? "{}") as { undo: { snapshot: { edits: { value: string }[] } }[]; redo: unknown[] };
  assert.equal(stored.undo.length, HISTORY_CAP);
  for (let i = 0; i < HISTORY_CAP; i++) ok(await undo(t));
  assert.equal((await undo(t)).isError, true);
  assert.equal((await state(t)).history.redo !== null, true);
  const redone = JSON.parse(t.kv.store.get(key)?.value ?? "{}") as { redo: unknown[] };
  assert.equal(redone.redo.length, HISTORY_CAP);
});

test("publishing and Discard (all) clear the history", async () => {
  const t = make();
  ok(await save(t, TITLE, "One"));
  ok(await save(t, "/blocks/0/content/eyebrow", "Two"));
  ok(await undo(t));
  assert.ok((await state(t)).history.redo);
  ok(await t.editor.editDiscard(owner));
  assert.deepEqual(words((await state(t)).history), { undo: null, redo: null });
  assert.equal(t.kv.keysExceptBlobs().length, 0);

  ok(await save(t, TITLE, "Three"));
  const review = await t.editor.editReview(owner);
  ok(review);
  const data = review.data as EditReviewData;
  const published = await t.editor.publish(data.proposal, "test", owner);
  ok(published);
  await t.editor.editPublished(owner, data.proposal, 1);
  assert.deepEqual(words((await state(t)).history), { undo: null, redo: null });
});

test("a step is refused, and the history cleared, when the page moved on under it", async () => {
  const t = make();
  ok(await save(t, TITLE, "Mine"));
  ok(await save(t, "/blocks/0/content/eyebrow", "Mine too"));
  // The page changes on main (another device, or a chat change) while the draft waits.
  t.github.commitToMain({ "src/content/pages/help.json": help.replace('"title": "Help",\n        "eyebrow"', '"title": "Changed elsewhere",\n        "eyebrow"') });
  const refused = await undo(t);
  assert.equal(refused.isError, true);
  assert.equal(refused.text, "That step can't be undone now: the page changed since.");
  assert.deepEqual(words((await state(t)).history), { undo: null, redo: null });
});

/** A key is put at most once per call: Workers KV allows one write a second per key, and a second put fails with a 429 in production. */
const putsOnce = (t: UploadsEditor): void => {
  const seen = new Set<string>();
  for (const { key } of t.kv.puts) {
    assert.equal(seen.has(key), false, `${key} was put twice in one call`);
    seen.add(key);
  }
};

test("every call writes each KV key once: the draft and its history", async () => {
  const t = make();
  const calls: (() => Promise<{ isError?: boolean; text: string }>)[] = [
    () => save(t, TITLE, "One"),
    () => layout(t, { action: "add", after: "0", type: "prose" }),
    () => layout(t, { action: "remove-item", block: 1, list: "/items", index: 0 }),
    () => t.editor.pageSave(owner, { name: "Pricing", title: "Pricing", description: "What the work costs and what you get for it, in plain words and numbers.", menu: true }),
    () => t.editor.pageDrop(owner, "/pricing"),
    () => t.editor.editApplyAsk(owner, "/help", [{ pointer: "/blocks/0/content/eyebrow", value: "Asked" }]),
    () => t.editor.editDropAsk(owner),
    () => undo(t),
    () => redo(t),
    () => t.editor.editRevert(owner, { page: "/help", pointer: TITLE }),
  ];
  for (const call of calls) {
    t.kv.puts.length = 0;
    ok(await call());
    putsOnce(t);
    assert.ok(t.kv.puts.some((put) => put.key.startsWith("editdraft:")), "the draft was saved");
  }
});

test("the steps live under their own key, and a state read leaves them alone", async () => {
  const t = make();
  ok(await save(t, TITLE, "One"));
  const hist = `edithist:${await ownerKey(OWNER)}`;
  const draftKey = `editdraft:${await ownerKey(OWNER)}`;
  assert.ok(t.kv.store.has(hist));
  const stored = JSON.parse(t.kv.store.get(draftKey)?.value ?? "{}") as Record<string, unknown>;
  assert.equal("history" in stored, false, "the draft holds no steps");
  assert.deepEqual((stored.top as { undo: { label: string } }).undo.label, "headline on Help");
  assert.equal(t.kv.store.get(hist)?.ttl, t.kv.store.get(draftKey)?.ttl, "the same 30-day expiry");
  const reads: string[] = [];
  const get = t.kv.get.bind(t.kv);
  t.kv.get = async (key: string, type?: "json" | "text") => {
    reads.push(key);
    return get(key, type);
  };
  await state(t);
  assert.equal(reads.includes(hist), false, "a state read does not read the history");
  assert.equal(words((await state(t)).history).undo, "headline on Help");
});

test("the stored history drops its oldest steps while it is over 1 MB", async () => {
  const step = { label: "x", page: "/", at: "2026-01-01T00:00:00.000Z", snapshot: { edits: ["y".repeat(200_000)] } };
  const kept = trimmedHistory({ undo: [step, step, step, step, step, step], redo: [step] }, 1_000_000);
  assert.ok(JSON.stringify(kept).length <= 1_000_000);
  assert.ok(kept.undo.length < 6 && kept.undo.length > 0);
  assert.equal(kept.redo.length, 1, "the undo side drops first");
});

test("a button only takes the step it showed: another step on top is refused with the fresh words", async () => {
  const t = make();
  ok(await save(t, TITLE, "One"));
  const shownAt = (await state(t)).history.undoAt;
  assert.ok(shownAt);
  ok(await save(t, "/blocks/0/content/eyebrow", "Two"));
  const refused = await t.editor.editHistory(owner, "undo", shownAt);
  assert.equal(refused.isError, true);
  assert.equal(refused.text, "Your changes moved on in another window. Here they are now.");
  assert.equal((await state(t)).draft.count, 2, "nothing was undone");
  const nowAt = (await state(t)).history.undoAt;
  assert.notEqual(nowAt, shownAt);
  ok(await t.editor.editHistory(owner, "undo", nowAt));
  assert.equal((await state(t)).draft.count, 1);
  const redoAt = (await state(t)).history.redoAt;
  assert.ok(redoAt);
  assert.equal((await t.editor.editHistory(owner, "redo", "2000-01-01T00:00:00.000Z")).isError, true);
  ok(await t.editor.editHistory(owner, "redo", redoAt));
});

test("a step names the page by its menu name once the site was read, and by its path words otherwise", async () => {
  const t = makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": help.replace('"label": "Help"', '"label": "Questions"') }), config: { uploads: { ...DEFAULT_UPLOADS, enabled: true } } });
  ok(await save(t, TITLE, "Plain"));
  assert.equal((await state(t)).history.undo, "headline on Questions");
  ok(await layout(t, { action: "add", after: "0", type: "prose" }));
  assert.match((await state(t)).history.undo ?? "", /^added .+ on Questions$/);
});

test("the change list: newest first, plain words, the page, and a take-back request per row that works", async () => {
  const t = make();
  ok(await save(t, TITLE, "Fresh help"));
  ok(await layout(t, { action: "add", after: "0", type: "prose" }));
  ok(await layout(t, { action: "remove", block: "2" }));
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  ok(await t.editor.pageSave(owner, { name: "Pricing", title: "Pricing", description: "What the work costs and what you get for it, in plain words and numbers.", menu: false }));
  const s = await state(t);
  const rows = s.draft.changes ?? [];
  assert.equal(rows.length, s.draft.count);
  assert.equal(rows[0].text, "New page: Pricing", "the newest first");
  assert.equal(rows.at(-1)?.text, "Headline: Fresh help");
  assert.equal(rows.at(-1)?.where, "Help");
  assert.equal(rows.at(-1)?.href, "/help");
  assert.equal(rows.at(-1)?.target, TITLE);
  assert.ok(rows.every((row) => row.back !== null), "every row can be taken back");
  assert.match(rows.map((row) => row.text).join("|"), /Removed this part of the page: \u201c/);

  // Take back each row through the route it names; each is one step and the count goes down one at a time.
  let left = s.draft.count;
  for (const row of rows) {
    const back = row.back;
    assert.ok(back);
    const result =
      back.route === "revert"
        ? await t.editor.editRevert(owner, back.body as { page: string; pointer: string })
        : back.route === "page/drop"
          ? await t.editor.pageDrop(owner, back.body.path)
          : await t.editor.layoutSave(owner, back.body as unknown as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
    ok(result);
    left -= 1;
    assert.equal((await state(t)).draft.count, left, row.text);
  }
  assert.equal(left, 0);
  assert.equal((await state(t)).draft.changes?.length, 0);
  // Each take-back was a step; undoing them all restores the first state.
  for (let i = 0; i < rows.length; i++) ok(await undo(t));
  assert.equal((await state(t)).draft.count, s.draft.count);
});

test("a moved section's row puts it back where it was", async () => {
  const t = make();
  ok(await layout(t, { action: "move", block: "2", direction: "up" }));
  const rows = (await state(t)).draft.changes ?? [];
  const moved = rows.find((row) => row.text.startsWith("Moved this part of the page"));
  assert.ok(moved?.back);
  ok(await layout(t, moved.back.body));
  assert.equal((await state(t)).draft.count, 0);
});

test("the history route's answer carries the new labels, and layoutSave data is unchanged for the browser", async () => {
  const t = make();
  const saved = await layout(t, { action: "add", after: "0", type: "prose" });
  ok(saved);
  assert.ok((saved.data as LayoutSaveData).layout);
  const done = await undo(t);
  assert.deepEqual(words((done.data as HistoryData).history), { undo: null, redo: (done.data as HistoryData).label });
});

describe("the demo keeps the same history in the tab", () => {
  const brandFile = JSON.parse(seedFiles({})["src/content/brand.json"]) as Record<string, unknown>;
  const file = tryItBrand(brandFile as Parameters<typeof tryItBrand>[0], false);
  assert.ok(file);

  /** The try-it layer run on its own, with every name it takes from the editor's script stubbed (as the looks tests do). */
  function layer() {
    const stub = (): unknown => new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => "" : stub()), set: () => true, apply: () => stub() });
    const memory = new Map<string, string>();
    const sandbox: Record<string, unknown> = {
      BOOT: { tryIt: { ai: false, turnstileSiteKey: null } },
      pagePath: "/",
      changeName,
      thisThing,
      same: (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b),
      plural: (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`,
      window: { HLJudge: { judge: judgeSwatch } },
      sessionStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) },
      location: { href: "https://example.test/?try-it", pathname: "/", search: "?try-it" },
      fetch: async (url: string) => (String(url) === "/_try-it/brand.json" ? { ok: true, json: async () => file } : { ok: false, json: async () => null }),
      console,
    };
    const context = vm.createContext(sandbox);
    for (let tries = 0; tries < 200; tries++) {
      try {
        vm.runInContext(`${SHARED_SCRIPT}\n${TRY_IT_SCRIPT}`, context);
        return context as Record<string, (...args: unknown[]) => unknown> & Record<string, unknown>;
      } catch (caught) {
        const named = /^(\w+) is not defined$/.exec(String((caught as { message?: unknown }).message));
        if (!named) throw caught;
        sandbox[named[1]] = stub();
      }
    }
    throw new Error("the try-it layer needed too many stubs");
  }
  type Layer = ReturnType<typeof layer>;
  const post = async (ctx: Layer, name: string, body: unknown): Promise<Record<string, unknown>> => JSON.parse(JSON.stringify(await (ctx.api as (m: string, u: string, b: unknown) => Promise<unknown>)("POST", `/owner/edit/${name}`, body))) as Record<string, unknown>;
  const labels = (ctx: Layer) => (ctx.tryLabels as () => { undo: string | null; redo: string | null })();
  const rows = (ctx: Layer) => (ctx.tryRows as () => { id: string; text: string; back: { route: string; body: unknown } | null }[])();

  test("steps, labels, undo, redo, the cap and the list", async () => {
    const ctx = layer();
    const tried = await post(ctx, "draft", { page: "settings:brand", pointer: "/look", value: "classic:#1f6b3a:#9a3412" });
    assert.equal(tried.ok, true);
    const { undoAt, ...said } = tried.history as Record<string, unknown>;
    assert.deepEqual(said, { undo: "look Classic in forest green", redo: null });
    assert.equal(typeof undoAt, "string", "the step the button would take, as the Worker says it");
    const hand = await post(ctx, "draft", { page: "settings:brand", pointer: "/fonts/display", value: "manrope" });
    assert.equal(hand.ok, true);
    assert.match(labels(ctx).undo ?? "", /^your .*font$/);
    const before = rows(ctx).length;
    assert.ok(before >= 2, "the look's edits, and the hand font");
    const hand1 = rows(ctx).find((row) => /Headings font: manrope$/.test(row.text));
    assert.ok(hand1);

    const back = hand1.back;
    assert.ok(back);
    assert.equal((await post(ctx, back.route, back.body)).ok, true);
    assert.match(labels(ctx).undo ?? "", /^took back .*font$/);
    assert.equal(rows(ctx).length, before - 1);

    const undone = await post(ctx, "history", { action: "undo" });
    assert.equal(undone.ok, true);
    assert.match(String(undone.label), /^took back .*font$/);
    assert.equal(rows(ctx).length, before);
    assert.match(labels(ctx).redo ?? "", /^took back .*font$/);
    assert.equal((await post(ctx, "history", { action: "redo" })).ok, true);
    assert.equal(rows(ctx).length, before - 1);
    assert.equal(labels(ctx).redo, null);
    assert.equal((await post(ctx, "history", { action: "redo" })).ok, false);

    // A new change clears redo.
    await post(ctx, "history", { action: "undo" });
    assert.ok(labels(ctx).redo);
    await post(ctx, "draft", { page: "settings:brand", pointer: "/fonts/display", value: "outfit" });
    assert.equal(labels(ctx).redo, null);

    // The cap: 40 steps.
    for (let i = 0; i < 45; i++) await post(ctx, "draft", { page: "settings:brand", pointer: "/fonts/display", value: i % 2 === 0 ? "outfit" : "manrope" });
    let undos = 0;
    while (((await post(ctx, "history", { action: "undo" })) as { ok: boolean }).ok) undos += 1;
    assert.equal(undos, 40);
  });
});
