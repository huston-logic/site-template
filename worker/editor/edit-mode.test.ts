import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditSaveData, EditStateData } from "./edit-mode/drafts.ts";
import { ownerKey } from "./owner-id.ts";
import { seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const about = page({
  path: "/about",
  title: "About",
  description: "About the shop.",
  status: "live",
  menu: { label: "About", order: 5, places: ["header"] },
  blocks: [
    { type: "hero", content: { title: "About us", eyebrow: "Our story" } },
    { type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }], action: { label: "Get in touch", href: "/contact" } } },
  ],
});
const faqPage = (path: string) =>
  page({
    path,
    title: `Questions ${path}`,
    description: `Answers for ${path}.`,
    status: "live",
    blocks: [
      { type: "hero", content: { title: "Questions" } },
      { type: "faq", content: { heading: "FAQ", items: Array.from({ length: 12 }, (_, i) => ({ question: `Question ${i + 1}?`, answer: `Answer ${i + 1}.` })) } },
    ],
  });

const site = (extra: Record<string, string> = {}): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/about.json": about, ...extra }) });
const save = (t: UploadsEditor, pageName: string, pointer: string, value: unknown) => t.editor.editSave(owner, { page: pageName, pointer, value });
const state = async (t: UploadsEditor, path: string): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, path);
  assert.ok(result.data, result.text);
  return result.data;
};
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;

test("a save stores a draft with the full pointer, the first before-value and a 30 day expiry", async () => {
  const t = site();
  const saved = await save(t, "/", "/blocks/0/content/title", "A new headline");
  assert.equal(saved.isError, undefined, saved.text);
  assert.equal((saved.data as EditSaveData).count, 1);
  const key = `editdraft:${await ownerKey(OWNER)}`;
  assert.equal(t.kv.ttlOf(key), 2_592_000);
  const draft = JSON.parse(t.kv.store.get(key)?.value ?? "{}");
  assert.deepEqual(draft.edits, [{ page: "/", pointer: "/blocks/0/content/title", value: "A new headline", before: "Things done well", label: "Headline" }]);
  assert.equal(t.github.pulls.length, 0, "a save opens nothing");
  assert.deepEqual(t.kv.keysExceptBlobs().map((key) => key.split(":")[0]).sort(), ["editdraft", "edithist"], "a save stores the draft and its history, no proposal");
});

test("a second save of the same field replaces the first and keeps the first before-value; the same text as before drops the edit", async () => {
  const t = site();
  await save(t, "/", "/blocks/0/content/title", "First try");
  await save(t, "/", "/blocks/0/content/title", "Second try");
  const s = await state(t, "/");
  assert.equal(s.draft.count, 1);
  assert.deepEqual(s.draft.edits[0], { page: "/", pointer: "/blocks/0/content/title", value: "Second try", before: "Things done well", label: "Headline" });
  const back = await save(t, "/", "/blocks/0/content/title", "Things done well");
  assert.equal((back.data as EditSaveData).count, 0);
  assert.equal((await state(t, "/")).draft.count, 0);
  // The steps stay in the draft's history so Undo can bring the change back; nothing else is kept.
  assert.equal((await state(t, "/")).draft.edits.length, 0);
});

test("state lists the page's editable fields per block with their values, the draft and the latest change", async () => {
  const t = site();
  const s = await state(t, "/about");
  assert.equal(s.page?.path, "/about");
  const photo = s.page?.blocks.find((b) => b.type === "photo-text");
  assert.equal(photo?.index, 1);
  const image = photo?.fields.find((f) => f.kind === "image");
  assert.equal(image?.pointer, "/image");
  assert.deepEqual(image?.value, { src: "/images/team.png", alt: "The whole team outside the shop" });
  assert.deepEqual(photo?.fields.map((f) => f.pointer), ["/image", "/heading", "/paragraphs/0/text", "/action/label"]);
  assert.equal(photo?.fields.find((f) => f.pointer === "/heading")?.value, "Who we are");
  assert.equal(s.uploadsOn, true);
  assert.equal(s.change, null);
  assert.equal(s.undoable, false);
  assert.equal((await state(t, "/nope")).page, null);
});

test("a pointer that is not an editable field, or a value of the wrong shape, is refused in plain words", async () => {
  const t = site();
  for (const [pointer, value] of [
    ["/blocks/1/content/action/label/href", "/somewhere"],
    ["/blocks/1/content/action", { label: "x", href: "/contact" }],
    ["/blocks/0/content/nothing", "x"],
    ["/blocks/7/content/title", "x"],
    ["/menu", "x"],
    ["/path", "/else"],
    ["/blocks/0/content/title", 5],
    ["/blocks/1/content/image", "just text"],
    ["/blocks/1/content/image", { src: "/images/other.png", alt: "x" }],
    ["/blocks/1/content/image", { src: "upload:abcd1234", alt: "x", extra: 1 }],
    ["/blocks/1/content/image", { src: "upload:abcd1234", alt: "x", focus: "diagonal" }],
    ["/blocks/1/content/image", { src: "upload:abcd1234", alt: 4 }],
  ] as const) {
    const result = await save(t, "/about", pointer, value);
    assert.equal(result.isError, true, `${pointer} ${JSON.stringify(value)}`);
    assert.ok(problems(result).length > 0, result.text);
  }
  assert.equal((await save(t, "/missing", "/blocks/0/content/title", "x")).isError, true);
  assert.equal((await state(t, "/about")).draft.count, 0, "refusals store nothing");
});

test("the editor's own rules still apply: over the limit, an HTML tag, an added placeholder", async () => {
  const t = site();
  const long = await save(t, "/", "/blocks/0/content/title", "x".repeat(200));
  assert.equal(long.isError, true);
  assert.equal(long.text, "This headline is 200 letters. It fits 90.");
  const tag = await save(t, "/", "/blocks/0/content/title", "Hello <b>there</b>");
  assert.equal(tag.isError, true);
  assert.equal(tag.text, "Your site's own rules didn't take that change, so nothing was changed. Try it another way, or send to a person.");
  const placeholder = await save(t, "/", "/blocks/0/content/title", "Hello [[name]]");
  assert.equal(placeholder.isError, true);
  assert.equal(placeholder.text, "Your site's own rules didn't take that change, so nothing was changed. Try it another way, or send to a person.");
  assert.equal((await state(t, "/")).draft.count, 0);
});

test("an image edit keeps its photo or takes an upload; a centered focus on a photo with none is no change", async () => {
  const t = site();
  const same = await save(t, "/about", "/blocks/1/content/image", { src: "/images/team.png", alt: "The whole team outside the shop", focus: "center" });
  assert.equal((same.data as EditSaveData).count, 0);
  const alt = await save(t, "/about", "/blocks/1/content/image", { src: "/images/team.png", alt: "The team on the shop steps", focus: "top" });
  assert.equal((alt.data as EditSaveData).count, 1, alt.text);
  const edit = (await state(t, "/about")).draft.edits[0];
  assert.deepEqual(edit.value, { src: "/images/team.png", alt: "The team on the shop steps", focus: "top" });
  assert.deepEqual(edit.before, { src: "/images/team.png", alt: "The whole team outside the shop" });
});

test("at most 40 edits and 5 pages", async () => {
  const t = site({ "src/content/pages/faq-one.json": faqPage("/faq-one"), "src/content/pages/faq-two.json": faqPage("/faq-two") });
  let n = 0;
  for (const path of ["/faq-one", "/faq-two"]) {
    for (let i = 0; i < 12 && n < 40; i += 1) {
      for (const field of ["question", "answer"]) {
        if (n >= 40) break;
        const result = await save(t, path, `/blocks/1/content/items/${i}/${field}`, `Changed ${field} ${i}`);
        assert.equal(result.isError, undefined, result.text);
        n += 1;
      }
    }
  }
  assert.equal((await state(t, "/faq-two")).draft.count, 40);
  const extra = await save(t, "/faq-two", "/blocks/0/content/title", "One too many");
  assert.equal(extra.isError, true);
  assert.match(extra.text, /40/);
  assert.equal((await state(t, "/")).draft.count, 40, "the refused save left the draft alone");

  const u = site();
  const pages = ["/", "/contact", "/services", "/careers", "/hours", "/about"];
  for (const path of pages.slice(0, 5)) assert.equal((await save(u, path, "/blocks/0/content/title", `Title for ${path}`)).isError, undefined, path);
  const sixth = await save(u, pages[5], "/blocks/0/content/title", "A sixth page");
  assert.equal(sixth.isError, true);
  assert.match(sixth.text, /5 pages/);
});

test("a text that moved since it was edited names the field and says to discard", async () => {
  const t = site();
  await save(t, "/", "/blocks/0/content/title", "My headline");
  const chat = await t.editor.propose({ summary: "Change the headline", operations: [{ op: "set", page: "/", pointer: "/blocks/0/content/title", value: "Chat headline" }] }, owner);
  assert.equal(chat.isError, undefined, chat.text);
  await t.editor.publish(String((chat.data as { proposal_id: string }).proposal_id), "Yes.", owner);
  t.github.merge(1);
  const next = await save(t, "/", "/blocks/0/content/intro", "Another change");
  assert.equal(next.isError, true);
  assert.match(next.text, /"Headline" on Home has changed/);
  assert.match(next.text, /Discard/);
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, true);
  assert.match(review.text, /Discard/);
});

test("review stores an ordinary proposal naming each change; a later save discards it", async () => {
  const t = site();
  await save(t, "/", "/blocks/0/content/title", "A new headline");
  await save(t, "/about", "/blocks/1/content/heading", "Meet the team");
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  const data = review.data as { proposal: string; changeList: string; summary: string };
  assert.equal(data.summary, "Edit mode: 2 changes on 2 pages");
  assert.match(data.changeList, /A new headline/);
  assert.match(data.changeList, /Meet the team/);
  const waiting = await t.editor.waiting();
  assert.deepEqual(waiting.data.map((p) => p.id), [data.proposal], "it shows on the owner page too");
  assert.equal((await state(t, "/")).draft.review, data.proposal);

  await save(t, "/", "/blocks/0/content/intro", "More words");
  assert.equal((await t.editor.waiting()).data.length, 0, "a save drops the stale proposal");
  assert.equal((await state(t, "/")).draft.review, null);
});

test("revert removes one edit; discard deletes the draft and its reviewed proposal", async () => {
  const t = site();
  await save(t, "/", "/blocks/0/content/title", "A new headline");
  await save(t, "/", "/blocks/0/content/intro", "More words");
  const reverted = await t.editor.editRevert(owner, { page: "/", pointer: "/blocks/0/content/title" });
  assert.equal((reverted.data as EditSaveData).count, 1);
  await t.editor.editReview(owner);
  assert.equal((await t.editor.waiting()).data.length, 1);
  await t.editor.editDiscard(owner);
  assert.equal((await t.editor.waiting()).data.length, 0);
  assert.equal(t.kv.keysExceptBlobs().length, 0);
  assert.equal((await t.editor.editReview(owner)).isError, true);
});

test("a draft is per owner", async () => {
  const t = site();
  await save(t, "/", "/blocks/0/content/title", "Mine");
  const other = await t.editor.editState({ email: "second@example.test" }, "/");
  assert.equal(other.data?.draft.count, 0);
});

test("Edit mode works on a fixed-brand site for text", async () => {
  const t = makeUploadsEditor({ github: seedSite({ "src/content/pages/about.json": about }), config: { fixedBrand: true } });
  assert.equal((await save(t, "/", "/blocks/0/content/title", "Fixed brand headline")).isError, undefined);
  assert.equal((await t.editor.editReview(owner)).isError, undefined);
});

function counted(github: ReturnType<typeof seedSite>): { github: ReturnType<typeof seedSite>; calls: Record<string, number> } {
  const calls: Record<string, number> = {};
  const proxy = new Proxy(github, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function" || typeof prop !== "string") return value;
      return (...args: unknown[]) => {
        calls[prop] = (calls[prop] ?? 0) + 1;
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  return { github: proxy, calls };
}

test("a status poll reads no tree or file; a save reads the site once", async () => {
  const { github, calls } = counted(seedSite({ "src/content/pages/about.json": about }));
  const t = makeUploadsEditor({ github });
  await save(t, "/", "/blocks/0/content/title", "Counting");
  assert.equal(calls.headOfMain, 1, "one read of the site per save");
  assert.equal(calls.tree, 1);
  for (const key of Object.keys(calls)) calls[key] = 0;
  const status = await t.editor.editState(owner, null);
  assert.equal(status.data?.draft.count, 1);
  assert.equal(status.data?.page, undefined, "a status answer has no page");
  assert.equal(calls.headOfMain ?? 0, 0);
  assert.equal(calls.tree ?? 0, 0);
  assert.equal(calls.fileAt ?? 0, 0);
  assert.equal(calls.blob ?? 0, 0);
  assert.ok((calls.listPulls ?? 0) <= 1, "one list of changes");
  assert.equal(calls.checkRuns ?? 0, 0, "no changes yet, so no check reads");
});
