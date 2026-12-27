// A published change that is stopped before it goes live (build 13, 4.4): nothing the owner did is lost, the page keeps showing
// it, words and photos can still be changed, and it comes back into the draft when the change is taken back. Every request here
// is one "request" of the strict KV fake: a second write to one key in it throws, as Workers KV can.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditReviewData, EditStateData } from "./edit-mode/drafts.ts";
import { makeTestEditor, seedSite, type TestEditor } from "./test-support.ts";
import { STOPPED_TOLD, STOPPED_UNTOLD, TAKEN_BACK, TAKEN_BACK_OWN, WAITING_LINE } from "./words.ts";
import type { StoppedChange } from "./stopped-watch.ts";

const owner = { email: "owner@example.test" };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const help = page({
  path: "/help",
  title: "Help",
  description: "Answers to the questions people ask the most, and what happens after you get in touch.",
  status: "live",
  menu: { label: "Help", order: 5, places: ["header"] },
  blocks: [
    { type: "hero", content: { title: "Help" } },
    { type: "faq", content: { heading: "Questions", items: [{ question: "Question 1?", answer: "Answer 1." }] } },
    { type: "prose", content: { heading: "Also", paragraphs: [{ text: "Ring the bell." }] } },
  ],
});

interface Rig extends TestEditor {
  sent: StoppedChange[];
  /** What the next send answers. */
  mail: { ok: boolean };
}

function rig(files: Record<string, string> = {}): Rig {
  const sent: StoppedChange[] = [];
  const mail = { ok: true };
  const t = makeTestEditor({
    github: seedSite({ "src/content/pages/help.json": help, ...files }),
    deps: {
      notify: async (stopped) => {
        sent.push(stopped);
        return mail.ok;
      },
    },
  });
  t.kv.strict = true;
  return { ...t, sent, mail };
}

/** One request: the strict KV counts writes from here. */
async function request<T>(t: TestEditor, work: () => Promise<T>): Promise<T> {
  t.kv.resetRequest();
  return work();
}
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const state = async (t: TestEditor, path: string | null = "/"): Promise<EditStateData> => {
  const result = await request(t, () => t.editor.editState(owner, path));
  assert.ok(result.data, result.text);
  return result.data;
};
const edit = async (t: TestEditor, target: string, pointer: string, value: unknown): Promise<void> => ok(await request(t, () => t.editor.editSave(owner, { page: target, pointer, value })));
const layout = async (t: TestEditor, body: Record<string, unknown>) => request(t, () => t.editor.layoutSave(owner, body as unknown as Parameters<TestEditor["editor"]["layoutSave"]>[1]));
const TITLE = "/blocks/0/content/title";

/** Words on Home, a moved section on Home and an added list item on Help, then reviewed and published as change 1. */
async function publishAll(t: Rig): Promise<EditStateData["draft"]> {
  await edit(t, "/", TITLE, "A headline I typed");
  await edit(t, "/services", TITLE, "Words of my own.");
  ok(await layout(t, { page: "/help", action: "move", block: "2", direction: "up" }));
  ok(await layout(t, { page: "/help", action: "add-item", block: 1, list: "/items" }));
  const before = (await state(t)).draft;
  await publish(t);
  return before;
}

async function publish(t: TestEditor): Promise<number> {
  const review = await request(t, () => t.editor.editReview(owner));
  ok(review);
  const proposal = (review.data as EditReviewData).proposal;
  const published = await request(t, async () => {
    const result = await t.editor.publish(proposal, "Yes", owner);
    const change = (result.data as { change?: number }).change;
    if (change !== undefined) await t.editor.editPublished(owner, proposal, change);
    return result;
  });
  ok(published);
  return (published.data as { change: number }).change;
}

const fail = (t: TestEditor, number = 1) =>
  t.github.setChecks(t.github.pulls[number - 1].headSha, [{ name: "a11y", status: "completed", conclusion: "failure", url: "https://github.com/fake/fake/runs/7" }]);

const withdraw = async (t: TestEditor, number = 1): Promise<void> => {
  const proposed = await request(t, () => t.editor.undo(number, owner));
  ok(proposed);
  ok(await request(t, () => t.editor.publish((proposed.data as { proposal_id: string }).proposal_id, "Yes", owner)));
};

/** The draft as a set of facts that do not depend on the time it was made. */
const facts = (s: EditStateData) => ({
  count: s.draft.count,
  edits: s.draft.edits.map((e) => [e.page, e.pointer, e.value, e.before]),
  rows: (s.draft.changes ?? []).map((row) => row.text).sort(),
});

test("a stopped change keeps what was published: the page keeps showing it and the owner is told in the owner's words", async () => {
  const t = rig();
  await publishAll(t);
  fail(t);
  const s = await state(t);
  assert.equal(s.change?.state, "stuck");
  assert.equal(s.change?.line, STOPPED_TOLD);
  assert.equal(s.change?.waiting, WAITING_LINE);
  assert.equal(s.publishedDone, null, "a stopped change is not done with");
  assert.equal(s.draft.published?.change, 1);
  assert.ok(s.draft.published?.edits.some((e) => e.value === "Words of my own."), "the changed words stay on the page");
  assert.equal((await state(t)).draft.published?.change, 1, "and on the next look too");
});

test("while a change is stopped words still save, adding and moving wait, and a second publish waits with the same words", async () => {
  const t = rig();
  await publishAll(t);
  fail(t);
  await state(t);
  await edit(t, "/services", TITLE, "Better words.");
  const moved = await layout(t, { page: "/help", action: "move", block: "1", direction: "down" });
  assert.deepEqual((moved.data as { problems: string[] }).problems, [WAITING_LINE]);
  const added = await layout(t, { page: "/help", action: "add-item", block: 1, list: "/items" });
  assert.deepEqual((added.data as { problems: string[] }).problems, [WAITING_LINE]);
  const review = await request(t, () => t.editor.editReview(owner));
  ok(review);
  const second = await request(t, () => t.editor.publish((review.data as EditReviewData).proposal, "Yes", owner));
  assert.equal(second.isError, true);
  assert.equal(second.text, WAITING_LINE);
});

test("when no email could be sent the owner is not told that anyone was, and only the watch tries again", async () => {
  const t = rig();
  t.mail.ok = false;
  await publishAll(t);
  fail(t);
  assert.equal((await state(t)).change?.line, STOPPED_UNTOLD);
  assert.equal((await state(t)).change?.line, STOPPED_UNTOLD);
  assert.equal(t.sent.length, 1, "a look by the owner does not send again");
  t.mail.ok = true;
  await request(t, () => t.editor.watchChange());
  assert.equal(t.sent.length, 2);
  assert.equal((await state(t)).change?.line, STOPPED_TOLD);
  await request(t, () => t.editor.watchChange());
  assert.equal(t.sent.length, 2, "once it is sent, it is not sent again");
});

test("withdrawing brings every change back into the draft, and frees publishing", async () => {
  const t = rig();
  const before = await publishAll(t);
  fail(t);
  await state(t);
  await withdraw(t);
  const s = await state(t);
  assert.deepEqual(s.publishedDone, { change: 1, state: "stopped", line: TAKEN_BACK_OWN, restored: true });
  assert.equal(s.draft.published, null);
  assert.deepEqual(facts(s), facts({ ...s, draft: before }));
  assert.equal(t.sent.length, 1, "the stop was told once; the owner's own withdrawal tells nobody");
  assert.equal(await publish(t), 2, "publishing is free again");
  assert.match(t.github.filesOn(t.github.pulls[1].headSha)["src/content/pages/help.json"], /Question 1\?[\s\S]*Question 1\?/, "the added item is in the new change");
});

test("a newer edit of the same thing wins over the one that comes back, and the two lists stay one draft", async () => {
  const t = rig();
  await publishAll(t);
  fail(t);
  await state(t);
  await edit(t, "/services", TITLE, "Newer words.");
  await withdraw(t);
  const s = await state(t);
  const words = s.draft.edits.filter((e) => e.page === "/services" && e.pointer === TITLE);
  assert.equal(words.length, 1);
  assert.equal(words[0].value, "Newer words.");
  assert.notEqual(words[0].before, "Words of my own.", "compared with what is live, not with the change that never was");
  ok(await request(t, () => t.editor.editReview(owner)));
});

test("a change Huston Logic closes comes back into the draft, says so, and is told once", async () => {
  const t = rig();
  const before = await publishAll(t);
  t.github.close(1);
  const s = await state(t);
  assert.deepEqual(s.publishedDone, { change: 1, state: "stopped", line: TAKEN_BACK, restored: true });
  assert.deepEqual(facts(s), facts({ ...s, draft: before }));
  assert.equal(t.sent.length, 1);
  assert.deepEqual(t.sent[0].reasons, ["closed by someone"]);
  await state(t);
  await request(t, () => t.editor.watchChange());
  assert.equal(t.sent.length, 1);
});

test("what was kept for a change is dropped when the change is live", async () => {
  const t = rig();
  await publishAll(t);
  assert.equal(t.kv.keysExceptBlobs().filter((key) => key.startsWith("editpending:")).length, 1);
  t.github.merge(1);
  t.assets.commit = t.github.pulls[0].mergeCommitSha;
  const s = await state(t);
  assert.deepEqual(s.publishedDone, { change: 1, state: "live" });
  assert.equal(t.kv.keysExceptBlobs().some((key) => key.startsWith("editpending:")), false);
  assert.equal(t.sent.length, 0);
});

test("a change that was stopped and then passes goes live like any other", async () => {
  const t = rig();
  await publishAll(t);
  fail(t);
  await state(t);
  t.github.setChecks(t.github.pulls[0].headSha, [{ name: "a11y", status: "in_progress", conclusion: null }]);
  const again = await state(t);
  assert.equal(again.change?.state, "checking");
  assert.equal(again.change?.line, undefined);
  t.github.merge(1);
  t.assets.commit = t.github.pulls[0].mergeCommitSha;
  assert.deepEqual((await state(t)).publishedDone, { change: 1, state: "live" });
});

const faqPage = (path: string, title: string) =>
  page({
    path,
    title,
    description: `Everything about ${title}, in one place, for the people who ask about it most often.`,
    status: "live",
    blocks: [
      { type: "hero", content: { title } },
      { type: "faq", content: { heading: "Questions", items: Array.from({ length: 12 }, (_, i) => ({ question: `Question ${i + 1}?`, answer: `Answer ${i + 1}.` })) } },
    ],
  });
const answers = async (t: TestEditor, path: string, count: number): Promise<void> => {
  for (let i = 0; i < count; i++) await edit(t, path, `/blocks/1/content/items/${i}/answer`, `A new answer, number ${i + 1}.`);
  for (let i = 0; i < count; i++) await edit(t, path, `/blocks/1/content/items/${i}/question`, `A new question ${i + 1}?`);
};

test("changes put back on top of newer ones can be too many for one publish: the line says what to tap, and tapping it works", async () => {
  const t = rig({ "src/content/pages/one.json": faqPage("/one", "One"), "src/content/pages/two.json": faqPage("/two", "Two") });
  await answers(t, "/one", 12);
  ok(await layout(t, { page: "/help", action: "move", block: "2", direction: "up" }));
  await publish(t);
  fail(t);
  await state(t);
  await answers(t, "/two", 10);
  await withdraw(t);
  const s = await state(t);
  assert.equal(s.draft.count, 45, "nothing is left out");
  const refused = await request(t, () => t.editor.editReview(owner));
  assert.deepEqual((refused.data as { problems: string[] }).problems, ["One publish holds at most 40 changes. Open Your changes, tap Take back on a few, tap Publish, then make those again."]);
  // Each Take back is accepted while the draft is still over, and Publish works once enough are taken.
  const rows = (await state(t, "/two")).draft.changes ?? [];
  // The moved section's row goes through the layout route, which also lets a smaller draft through.
  const moved = rows.find((row) => row.back?.route === "layout");
  ok(await layout(t, moved?.back?.body as Record<string, unknown>));
  for (const row of rows.filter((row) => row.back?.route === "revert").slice(0, 4)) ok(await request(t, () => t.editor.editRevert(owner, row.back?.body as { page: string; pointer: string })));
  assert.equal(await publish(t), 2);
});

test("changes put back on more than five pages say the same way out", async () => {
  const pages = Object.fromEntries(["a", "b", "c", "d", "e", "f"].map((n) => [`src/content/pages/page-${n}.json`, faqPage(`/page-${n}`, `Page ${n}`)]));
  const t = rig(pages);
  for (const n of ["a", "b", "c"]) await edit(t, `/page-${n}`, TITLE, `New title ${n}`);
  await publish(t);
  fail(t);
  await state(t);
  for (const n of ["d", "e", "f"]) await edit(t, `/page-${n}`, TITLE, `New title ${n}`);
  await withdraw(t);
  await state(t);
  const refused = await request(t, () => t.editor.editReview(owner));
  assert.deepEqual((refused.data as { problems: string[] }).problems, ["One publish can change at most 5 pages. Open Your changes, tap Take back on the changes for one page, tap Publish, then make those again."]);
  ok(await request(t, () => t.editor.editRevert(owner, { page: "/page-f", pointer: TITLE })));
  assert.equal(await publish(t), 2);
});

const noticeFile = (text: string, endsOn?: string) => ({ "src/content/notice.json": page({ text, ...(endsOn ? { endsOn } : {}) }) });
const announce = async (t: TestEditor, text: string, endsOn: string): Promise<void> => ok(await request(t, () => t.editor.editSave(owner, { page: "settings:notice", pointer: "/text", value: text, endsOn })));
/** Review works and the announcement that publishes is the owner's newest words and day. */
async function publishesNotice(t: Rig, text: string, endsOn: string): Promise<void> {
  const number = await publish(t);
  const file = JSON.parse(t.github.filesOn(t.github.pulls[number - 1].headSha)["src/content/notice.json"]) as { text: string; endsOn?: string };
  assert.deepEqual([file.text, file.endsOn], [text, endsOn]);
}

test("the announcement's last day changed while a change is stopped, then put back: the newer day publishes, with no 'changed since'", async () => {
  const t = rig(noticeFile("Old words.", "2026-03-01"));
  await announce(t, "Closed for a week.", "2026-04-01");
  await publish(t);
  fail(t);
  await state(t);
  await announce(t, "Closed for two weeks.", "2026-05-01");
  await withdraw(t);
  await state(t);
  await publishesNotice(t, "Closed for two weeks.", "2026-05-01");
});

test("an announcement taken down in the stopped change, a new one with its own last day written meanwhile: the same", async () => {
  const t = rig(noticeFile("Old words.", "2026-03-01"));
  await edit(t, "settings:notice", "/text", "");
  await publish(t);
  fail(t);
  await state(t);
  await announce(t, "Open late on Friday.", "2026-05-01");
  await withdraw(t);
  await state(t, null);
  await publishesNotice(t, "Open late on Friday.", "2026-05-01");
});
