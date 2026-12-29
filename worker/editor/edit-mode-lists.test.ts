import { CANT } from "../../src/edit-mode/limits.ts";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { DEFAULT_UPLOADS } from "../config.ts";
import { resetAccessKeyCache } from "./access.ts";
import type { EditReviewData, EditStateData, LayoutSaveData } from "./edit-mode/drafts.ts";
import { handleOwner, type OAuthHelpersLike, type OwnerContext } from "./owner-routes.ts";
import type { ThemeColors } from "./owner-page.ts";
import { makeTestEditor, seedSite } from "./test-support.ts";
import { JPEG, makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const item = (n: number) => ({ question: `Question ${n}?`, answer: `Answer ${n}.` });
const step = (n: number) => ({ lead: `Step ${n}.`, body: `Do the ${n} thing.` });
const helpFile = (extra: { faq?: number; steps?: number } = {}) =>
  page({
    path: "/help",
    title: "Help",
    description: "Answers to the questions people ask the most, and what happens after you get in touch.",
    status: "live",
    menu: { label: "Help", order: 5, places: ["header"] },
    blocks: [
      { type: "hero", content: { title: "Help" } },
      { type: "faq", content: { heading: "Questions", items: Array.from({ length: extra.faq ?? 3 }, (_, i) => item(i + 1)) } },
      { type: "steps", content: { heading: "What happens next", steps: Array.from({ length: extra.steps ?? 3 }, (_, i) => step(i + 1)) } },
    ],
  });

const make = (file = helpFile()): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": file }), config: { uploads: { ...DEFAULT_UPLOADS, enabled: true } } });
const layout = (t: UploadsEditor, body: Record<string, unknown>) => t.editor.layoutSave(owner, { page: "/help", ...body } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/help");
  assert.ok(result.data, result.text);
  return result.data;
};
const save = (t: UploadsEditor, pointer: string, value: unknown) => t.editor.editSave(owner, { page: "/help", pointer, value });
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const faqList = (s: EditStateData) => s.lists?.find((entry) => entry.block === 1);

/** Reviews, publishes and returns the page file as it is on main afterwards. */
async function publish(t: UploadsEditor): Promise<{ blocks: { type: string; content: Record<string, unknown> }[] }> {
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  const data = review.data as EditReviewData;
  const published = await t.editor.publish(data.proposal, "test", owner);
  assert.equal(published.isError, undefined, published.text);
  t.github.merge(t.github.pulls.length);
  return JSON.parse(t.github.filesOn("main")["src/content/pages/help.json"]) as { blocks: { type: string; content: Record<string, unknown> }[] };
}

test("the state answer lists each list of objects in the live page's sections, with its limits", async () => {
  const s = await state(make());
  const line = ["bold", "italic"] as const;
  const long = ["bold", "italic", "link", "list", "newline"] as const;
  const question = [
    { name: "question", word: "Question", kind: "text" as const, max: 140, format: line, required: true },
    { name: "answer", word: "Answer", kind: "text" as const, max: 900, format: long, required: true },
  ];
  const oneStep = [
    { name: "lead", word: "Name", kind: "text" as const, max: 80, format: line, required: true },
    { name: "body", word: "Description", kind: "text" as const, max: 400, format: long, required: true },
  ];
  // The rows of buttons are lists too (edit-mode-buttons.test.ts).
  assert.deepEqual(s.lists?.filter((entry) => !entry.row), [
    { block: 1, pointer: "/items", label: "Questions", itemLabel: "Question", itemWord: "Question", min: 1, max: 12, live: 3, removed: [], refs: [0, 1, 2], moved: false, hidden: [], fileHidden: [], added: [], canAdd: true, canRemove: true, needsPhoto: false, fields: question },
    { block: 2, pointer: "/steps", label: "Steps", itemLabel: "Step", itemWord: "Step", min: 2, max: 6, live: 3, removed: [], refs: [0, 1, 2], moved: false, hidden: [], fileHidden: [], added: [], canAdd: true, canRemove: true, needsPhoto: false, fields: oneStep },
  ]);
  assert.deepEqual((await t0().editor.editState(owner, "/nope")).data?.lists, []);
  assert.equal((await t0().editor.editState(owner, null)).data?.lists, undefined, "a status answer never reads the site");
});
const t0 = () => make();

test("add an item, edit its words, review and publish: insert_item with the folded words", async () => {
  const t = make();
  const added = await layout(t, { action: "add-item", block: 1, list: "/items" });
  ok(added);
  const data = added.data as LayoutSaveData;
  assert.equal(data.id, "@1");
  assert.equal(data.count, 1);
  assert.equal(data.list?.added.length, 1);
  assert.equal(data.layout.entries.length, 3);

  let s = await state(t);
  const view = faqList(s);
  assert.deepEqual(view?.added, [
    {
      id: 1,
      fields: [
        { pointer: "/blocks/1/content/items/@1/question", kind: "text", label: "Questions 4: Question", word: "Question", row: "Question 4", max: 140, min: 1, required: true, format: ["bold", "italic"], value: "Question 3?" },
        { pointer: "/blocks/1/content/items/@1/answer", kind: "text", label: "Questions 4: Answer", word: "Answer", row: "Question 4, answer", max: 900, min: 1, required: true, format: ["bold", "italic", "link", "list", "newline"], value: "Answer 3." },
      ],
    },
  ]);
  assert.equal(s.page?.blocks.find((block) => block.index === 1)?.fields.length, 7, "the live fields stay as they were");

  ok(await save(t, "/blocks/1/content/items/@1/question", "Do you deliver?"));
  ok(await save(t, "/blocks/1/content/items/@1/answer", "Yes, within a day."));
  s = await state(t);
  assert.equal(s.draft.count, 3, "one added item and two edits");
  assert.equal(faqList(s)?.added[0].fields[0].value, "Do you deliver?", "an added item's fields show its words with the draft applied");

  const review = await t.editor.editReview(owner);
  ok(review);
  assert.match((review.data as EditReviewData).changeList, /Do you deliver\?/);
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.items, [item(1), item(2), item(3), { question: "Do you deliver?", answer: "Yes, within a day." }]);
});

test("an item added with a photo-less list keeps the copy exactly when its words are not edited", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 2, list: "/steps" }));
  const file = await publish(t);
  assert.deepEqual(file.blocks[2].content.steps, [step(1), step(2), step(3), step(3)]);
});

test("remove and take back an item; a removal publishes as remove_item", async () => {
  const t = make();
  const removed = await layout(t, { action: "remove-item", block: 1, list: "/items", index: 0 });
  ok(removed);
  assert.deepEqual(faqList(await state(t))?.removed, [0]);
  assert.equal((removed.data as LayoutSaveData).count, 1);

  const back = await layout(t, { action: "restore-item", block: 1, list: "/items", index: 0 });
  ok(back);
  assert.equal((back.data as LayoutSaveData).count, 0);
  assert.deepEqual(faqList(await state(t))?.removed, []);

  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 0 }));
  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 2 }));
  const again = await layout(t, { action: "remove-item", block: 1, list: "/items", index: 2 });
  assert.equal(again.isError, true);
  assert.match(problems(again)[0], /already taken out/);
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.items, [item(2)]);
});

test("words changed in a removed item are not published or counted, and come back with the item", async () => {
  const t = make();
  ok(await save(t, "/blocks/1/content/items/0/question", "A new first question?"));
  assert.equal((await state(t)).draft.count, 1);
  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 0 }));
  assert.equal((await state(t)).draft.count, 1, "the removal counts, the words in it do not");
  ok(await layout(t, { action: "restore-item", block: 1, list: "/items", index: 0 }));
  assert.equal((await state(t)).draft.count, 1);
  const file = await publish(t);
  assert.equal((file.blocks[1].content.items as { question: string }[])[0].question, "A new first question?");
});

test("an added item can be removed again, which drops its words", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  ok(await save(t, "/blocks/1/content/items/@1/question", "A question?"));
  const dropped = await layout(t, { action: "remove-item", block: 1, list: "/items", index: "@1" });
  ok(dropped);
  const s = await state(t);
  assert.equal(s.draft.count, 0);
  assert.deepEqual(s.draft.edits, []);
  assert.deepEqual(faqList(s)?.added, []);
  assert.equal((await t.editor.editReview(owner)).isError, true, "nothing is left to review");
});

test("an item cannot be added past the list's most, or taken out below its fewest", async () => {
  const t = make(helpFile({ faq: 12, steps: 2 }));
  const full = await layout(t, { action: "add-item", block: 1, list: "/items" });
  assert.equal(full.isError, true);
  assert.equal(problems(full)[0], "This part holds 12 questions, and it is full.");
  assert.equal(faqList(await state(t))?.canAdd, false);

  const least = await layout(t, { action: "remove-item", block: 2, list: "/steps", index: 0 });
  assert.equal(least.isError, true);
  assert.equal(problems(least)[0], "This part needs at least 2 steps, so this one can't be taken out. Change it instead, add another first, or hide the whole part.");
  assert.equal((await state(t)).lists?.find((entry) => entry.block === 2)?.canRemove, false);

  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 0 }));
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  const taken = await layout(t, { action: "restore-item", block: 1, list: "/items", index: 0 });
  assert.equal(taken.isError, true);
  assert.match(problems(taken)[0], /holds 12 questions, and it is full/);
  assert.equal((await state(t)).draft.count, 2);
});

test("a list's most counts items added and taken out in the draft", async () => {
  const t = make(helpFile({ steps: 5 }));
  ok(await layout(t, { action: "add-item", block: 2, list: "/steps" }));
  assert.equal((await layout(t, { action: "add-item", block: 2, list: "/steps" })).isError, true);
  ok(await layout(t, { action: "remove-item", block: 2, list: "/steps", index: 0 }));
  ok(await layout(t, { action: "add-item", block: 2, list: "/steps" }));
});

test("refusals for lists that are not there", async () => {
  const t = make();
  for (const body of [
    { action: "add-item", block: 0, list: "/items" },
    { action: "add-item", block: 9, list: "/items" },
    { action: "add-item", block: 1, list: "/paragraphs" },
    { action: "add-item", block: 1, list: "/heading" },
  ]) {
    const result = await layout(t, body);
    assert.equal(result.isError, true, JSON.stringify(body));
    assert.equal(problems(result)[0], CANT.list);
  }
  assert.equal(problems(await layout(t, { action: "add-item", block: "1", list: "/items" }))[0], "Say which page, which section and which list.");
  assert.equal(problems(await layout(t, { action: "remove-item", block: 1, list: "/items" }))[0], "Say which item to take out.");
  assert.equal(problems(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 7 }))[0], "That item isn't on this page any more. Reload the page and try again.");
  assert.equal(problems(await layout(t, { action: "restore-item", block: 1, list: "/items", index: 0 }))[0], "That question isn't taken out.");
  assert.equal(problems(await layout(t, { action: "remove-item", page: "/nowhere", block: 1, list: "/items", index: 0 }))[0], CANT.list);
  assert.equal((await state(t)).draft.count, 0);
});

test("an added item's words are checked: an emptied required line, a long line and a field that is not there", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  assert.equal((await save(t, "/blocks/1/content/items/@1/question", "")).isError, true);
  assert.deepEqual(problems(await save(t, "/blocks/1/content/items/@1/question", "x".repeat(141))), ["This question is 141 letters. It fits 140."]);
  assert.equal((await save(t, "/blocks/1/content/items/@1/nothing", "x")).isError, true);
  assert.equal((await save(t, "/blocks/1/content/items/@2/question", "x")).isError, true, "no such added item");
  assert.equal((await save(t, "/blocks/1/content/items/@1", "x")).isError, true);
  assert.equal((await state(t)).draft.count, 1);
});

test("the editor's own build still judges the list: a repeated page title is not the problem here, a too-long item is refused", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  const long = await save(t, "/blocks/1/content/items/@1/answer", "y".repeat(901));
  assert.equal(long.isError, true);
});

test("lists of a section the layout removed are not published, and come back when the section does", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 0 }));
  assert.equal((await state(t)).draft.count, 2);

  ok(await layout(t, { action: "remove", block: "1" }));
  const s = await state(t);
  assert.equal(s.draft.count, 1, "only the section's removal counts");
  assert.equal(faqList(s), undefined);
  const refused = await layout(t, { action: "add-item", block: 1, list: "/items" });
  assert.equal(refused.isError, true);
  assert.equal(problems(refused)[0], "Take that section back first.");

  ok(await layout(t, { action: "restore", block: "1" }));
  assert.equal((await state(t)).draft.count, 2);
  assert.deepEqual(faqList(await state(t))?.removed, [0]);

  ok(await layout(t, { action: "remove", block: "1" }));
  const file = await publish(t);
  assert.deepEqual(file.blocks.map((block) => block.type), ["hero", "steps"]);
});

test("list changes use original indexes while sections move, are removed or added around them", async () => {
  const t = make();
  ok(await layout(t, { action: "remove-item", block: 2, list: "/steps", index: 0 }));
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  ok(await save(t, "/blocks/1/content/items/@1/question", "Last question?"));
  ok(await layout(t, { action: "move", block: "2", direction: "up" }));
  const file = await publish(t);
  assert.deepEqual(file.blocks.map((block) => block.type), ["hero", "steps", "faq"]);
  assert.deepEqual(file.blocks[1].content.steps, [step(2), step(3)]);
  assert.equal((file.blocks[2].content.items as { question: string }[]).at(-1)?.question, "Last question?");
});

test("the draft is stale once the live list changes", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  t.github.commitToMain({ "src/content/pages/help.json": helpFile({ faq: 4 }) });
  const next = await layout(t, { action: "add-item", block: 2, list: "/steps" });
  assert.equal(next.isError, true);
  assert.match(problems(next)[0], /A list on \/help has changed since you started changing it/);
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, true);
  assert.match(review.text, /has changed since you started/);
  ok(await t.editor.editDiscard(owner));
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
});

test("revert and discard clear list drafts and their words", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  ok(await save(t, "/blocks/1/content/items/@1/question", "Mine?"));
  ok(await t.editor.editRevert(owner, { page: "/help", pointer: "/blocks/1/content/items/@1/question" }));
  assert.equal((await state(t)).draft.count, 1, "the words go, the item stays");
  ok(await layout(t, { action: "remove-item", block: 2, list: "/steps", index: 1 }));
  assert.equal((await state(t)).draft.count, 2);
  ok(await t.editor.editDiscard(owner));
  const s = await state(t);
  assert.equal(s.draft.count, 0);
  assert.deepEqual(s.lists?.flatMap((entry) => [...entry.removed, ...entry.added]), []);
  assert.equal((await t.editor.editReview(owner)).isError, true);
});

test("each item taken out counts as one change", async () => {
  const t = make(helpFile({ faq: 1, steps: 6 }));
  for (let i = 0; i < 4; i++) ok(await layout(t, { action: "remove-item", block: 2, list: "/steps", index: i }));
  assert.equal((await state(t)).draft.count, 4);
  const file = await publish(t);
  assert.deepEqual(file.blocks[2].content.steps, [step(5), step(6)]);
});

test("a published list change is held while it goes live: no more list actions until then", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  const review = await t.editor.editReview(owner);
  ok(review);
  const published = await t.editor.publish((review.data as EditReviewData).proposal, "test", owner);
  ok(published);
  await t.editor.editPublished(owner, (review.data as EditReviewData).proposal, 1);
  const s = await state(t);
  assert.equal(s.draft.count, 0);
  assert.equal(s.lists?.every((entry) => !entry.canAdd && !entry.canRemove), true);
  assert.equal((await layout(t, { action: "add-item", block: 1, list: "/items" })).isError, true);
});

test("the ask box still works on a page with list drafts", async () => {
  const t = make();
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 1 }));
  const applied = await t.editor.editApplyAsk(owner, "/help", [{ pointer: "/blocks/1/content/heading", value: "Your questions" }]);
  ok(applied);
  assert.equal((applied.data as { count: number }).count, 3);
  const bad = await t.editor.editApplyAsk(owner, "/help", [{ pointer: "/blocks/1/content/items/@9/question", value: "x" }]);
  assert.equal(bad.isError, true);
  const s = await state(t);
  assert.equal(s.draft.lastAsk?.count, 1);
  ok(await t.editor.editDropAsk(owner));
  assert.equal((await state(t)).draft.count, 2);
});

test("uploads in the state answer: the inbox newest first with id, name, kind and whether it is on the site; null while uploads are off", async () => {
  const t = make();
  assert.deepEqual((await state(t)).uploads, []);
  const first = await t.editor.addUpload(JPEG, "shop front.jpg");
  const second = await t.editor.addUpload(JPEG, "the team.jpg");
  assert.equal(first.isError, undefined, first.text);
  assert.equal(second.isError, undefined, second.text);
  t.now.value = new Date(t.now.value.getTime() + 60_000);
  const s = await state(t);
  assert.equal(s.uploads?.length, 2);
  for (const upload of s.uploads ?? []) {
    assert.deepEqual(Object.keys(upload).sort(), ["height", "id", "kind", "name", "onSite", "usedOn", "width"]);
    assert.deepEqual(upload.usedOn, []);
    assert.equal(upload.kind, "photo");
    assert.equal(upload.onSite, false);
  }
  assert.deepEqual(new Set((s.uploads ?? []).map((upload) => upload.name)), new Set(["shop front", "the team"]));
  assert.equal((await t.editor.editState(owner, null)).data?.uploads, undefined, "a status answer is unchanged");

  const off = makeTestEditor({ github: seedSite({ "src/content/pages/help.json": helpFile() }) });
  assert.equal((await off.editor.editState(owner, "/help")).data?.uploads, null);
});

// ---- Through the route ----

const TEAM = "example-team.cloudflareaccess.com";
const AUD = "aud-tag-0123456789abcdef";
const SITE = "https://example.test";
const THEME: ThemeColors = { white: "#ffffff", ink: "#1c1917", ink2: "#44403c", silver: "#f5f5f4", silver2: "#e7e5e4", green: "#1e4fa3", greenDeep: "#173b7a", rust: "#9a3412", line: "#d6d3d1", tint: "#e8eefa" };
const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) } as const;
const b64json = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const pair = (await crypto.subtle.generateKey(RS256, true, ["sign", "verify"])) as CryptoKeyPair;
const jwk = { ...((await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey), kid: "k1", use: "sig", alg: "RS256" };
const accessFetch = (async () => Response.json({ keys: [jwk] })) as typeof fetch;
async function token(email: string): Promise<string> {
  const head = b64json({ alg: "RS256", typ: "JWT", kid: "k1" });
  const now = Date.now() / 1000;
  const body = b64json({ iss: `https://${TEAM}`, aud: [AUD], email, nbf: now - 10, exp: now + 600 });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${Buffer.from(sig).toString("base64url")}`;
}
beforeEach(() => resetAccessKeyCache());

test("POST /owner/edit/layout takes the item actions and the state route answers lists and uploads", async () => {
  const t = makeUploadsEditor({
    github: seedSite({ "src/content/pages/help.json": helpFile() }),
    config: { access: { teamDomain: TEAM, aud: AUD }, uploads: { ...DEFAULT_UPLOADS, enabled: true }, editMode: true },
  });
  const ctx: OwnerContext = { editor: t.editor, config: t.config, oauth: {} as OAuthHelpersLike, theme: THEME, fetch: accessFetch };
  const call = async (path: string, body?: unknown) => {
    const headers = { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), ...(body === undefined ? {} : { origin: SITE, "content-type": "application/json" }) };
    const response = await handleOwner(new Request(`${SITE}${path}`, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) }), ctx);
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  const added = await call("/owner/edit/layout", { page: "/help", action: "add-item", block: 1, list: "/items" });
  assert.equal(added.status, 200);
  assert.equal(added.body.ok, true);
  assert.equal(added.body.id, "@1");
  assert.equal(added.body.count, 1);
  const refused = await call("/owner/edit/layout", { page: "/help", action: "remove-item", block: 2, list: "/steps", index: "@4" });
  assert.equal(refused.status, 400);
  assert.equal(refused.body.message, "That item isn't on this page any more. Reload the page and try again.");
  const read = await call("/owner/edit/state?path=%2Fhelp");
  assert.equal(read.status, 200);
  assert.equal((read.body.lists as { pointer: string; added: unknown[] }[]).find((entry) => entry.pointer === "/items")?.added.length, 1);
  assert.deepEqual(read.body.uploads, []);
  const status = await call("/owner/edit/status");
  assert.equal("lists" in status.body, false);
  assert.equal("uploads" in status.body, false);
  const draft = await call("/owner/edit/draft", { page: "/help", pointer: "/blocks/1/content/items/@1/answer", value: "Typed." });
  assert.deepEqual({ ...draft.body, history: words(draft.body.history) }, { ok: true, count: 2, history: { undo: "question 4, answer on Help", redo: null } });
});

const words = (h: unknown): { undo: unknown; redo: unknown } => ({ undo: (h as { undo: unknown }).undo, redo: (h as { redo: unknown }).redo });

test("POST /owner/edit/history undoes and redoes, answers the new labels, and the state carries them with the change rows", async () => {
  const t = makeUploadsEditor({
    github: seedSite({ "src/content/pages/help.json": helpFile() }),
    config: { access: { teamDomain: TEAM, aud: AUD }, uploads: { ...DEFAULT_UPLOADS, enabled: true }, editMode: true },
  });
  const ctx: OwnerContext = { editor: t.editor, config: t.config, oauth: {} as OAuthHelpersLike, theme: THEME, fetch: accessFetch };
  const call = async (path: string, body?: unknown) => {
    const headers = { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), ...(body === undefined ? {} : { origin: SITE, "content-type": "application/json" }) };
    const response = await handleOwner(new Request(`${SITE}${path}`, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) }), ctx);
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  const nothing = await call("/owner/edit/history", { action: "undo" });
  assert.equal(nothing.status, 400);
  assert.equal(nothing.body.message, "There is nothing to undo.");
  assert.equal((await call("/owner/edit/history", { action: "sideways" })).status, 400);
  assert.equal((await call("/owner/edit/history")).status, 405);

  const saved = await call("/owner/edit/draft", { page: "/help", pointer: "/blocks/0/content/title", value: "Plain help" });
  assert.deepEqual(words(saved.body.history), { undo: "headline on Help", redo: null });
  const undone = await call("/owner/edit/history", { action: "undo" });
  assert.equal(undone.status, 200);
  assert.equal(undone.body.count, 0);
  assert.equal(undone.body.label, "headline on Help");
  assert.deepEqual(words(undone.body.history), { undo: null, redo: "headline on Help" });
  const state = await call("/owner/edit/state?path=%2Fhelp");
  assert.deepEqual(words(state.body.history), { undo: null, redo: "headline on Help" });
  const redone = await call("/owner/edit/history", { action: "redo" });
  assert.equal(redone.body.count, 1);
  const stale = await call("/owner/edit/history", { action: "undo", expect: "2000-01-01T00:00:00.000Z" });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.moved, true);
  assert.equal(stale.body.message, "Your changes moved on in another window. Here they are now.");
  assert.equal((stale.body.history as { undo: unknown }).undo, "headline on Help");
  const again = await call("/owner/edit/state?path=%2Fhelp");
  const rows = (again.body.draft as { changes: { text: string; where: string; href: string }[] }).changes;
  assert.deepEqual(rows.map((row) => [row.text, row.where, row.href]), [["Headline: Plain help", "Help", "/help"]]);
  const light = await call("/owner/edit/status");
  assert.equal("changes" in (light.body.draft as object), false, "the light status answer carries no rows");
  assert.deepEqual(words(light.body.history), { undo: "headline on Help", redo: null });

  // The review answer carries the same rows for the Review dialog.
  const review = await call("/owner/edit/review", {});
  assert.equal(((review.body.changes as { text: string }[])[0]).text, "Headline: Plain help");
});
