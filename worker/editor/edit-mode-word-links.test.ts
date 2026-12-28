// Build 13, the taps joined: a link inside words goes to the same places a button does, a section's address made with it and an owner's PDF
// put on the site with it included, at the draft's level.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { NEW_SPOT } from "../../src/edit-mode/spots.ts";
import { resetAccessKeyCache } from "./access.ts";
import type { EditReviewData, EditSaveData, EditStateData } from "./edit-mode/drafts.ts";
import { seedSite } from "./test-support.ts";
import { JPEG, makeUploadsEditor, OWNER, pdfBytes, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
beforeEach(() => resetAccessKeyCache());

const ANSWER = "/blocks/1/content/items/0/answer";
const PAGE = "src/content/pages/help.json";
const help = `${JSON.stringify(
  {
    path: "/help",
    title: "Help",
    description: "Answers to the questions people ask the most, and what happens after you get in touch.",
    status: "live",
    menu: { label: "Help", order: 5, places: ["header"] },
    blocks: [
      { type: "hero", content: { title: "Help" } },
      { type: "faq", content: { heading: "Questions we hear", items: [{ question: "Question one?", answer: "Answer one." }] } },
      { type: "closing-cta", content: { heading: "Ready?", action: { label: "Get in touch", href: "/help" } } },
    ],
  },
  null,
  2,
)}\n`;

const make = (config: Record<string, unknown> = {}): UploadsEditor => makeUploadsEditor({ github: seedSite({ [PAGE]: help }), config });
const save = (t: UploadsEditor, value: unknown, more: Record<string, unknown> = {}) => t.editor.editSave(owner, { page: "/help", pointer: ANSWER, value, ...more });
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/help");
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const said = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
async function publish(t: UploadsEditor) {
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  const published = await t.editor.publish((review.data as EditReviewData).proposal, "test", owner);
  assert.equal(published.isError, undefined, published.text);
  t.github.merge(t.github.pulls.length);
  return JSON.parse(t.github.filesOn("main")[PAGE]) as { blocks: { anchor?: string; content: { items?: { answer: string }[] } }[] };
}

const toSection = { spot: { page: "/help", block: 2 } };
const waiting = `See [how to start](/help#${NEW_SPOT}) today.`;

test("a link in words to a section gives that section its address in the same change, and the answer holds the words as kept", async () => {
  const t = make();
  const saved = await save(t, waiting, toSection);
  ok(saved);
  assert.equal((saved.data as EditSaveData).value, "See [how to start](/help#ready) today.");
  const now = await state(t);
  assert.equal(now.draft.count, 1, "the address is no change of its own");
  assert.equal(now.draft.changes?.length, 1);
  const file = await publish(t);
  assert.equal(file.blocks[2].anchor, "ready");
  assert.equal(file.blocks[1].content.items?.[0].answer, "See [how to start](/help#ready) today.");
});

test("the section's address goes when no link points at it any more", async () => {
  const t = make();
  ok(await save(t, waiting, toSection));
  // Another word is changed: the link still goes there, so the address stays.
  ok(await save(t, "See [how to start](/help#ready) tomorrow."));
  assert.equal((await publish(t)).blocks[2].anchor, "ready");
  const again = make();
  ok(await save(again, waiting, toSection));
  ok(await save(again, "See how to start today."));
  const file = await publish(again);
  assert.equal(file.blocks[2].anchor, undefined);
});

test("a place a link in words cannot go is refused in the owner's words, as a button's is", async () => {
  const t = make({ bookingLink: false });
  for (const [href, says] of [
    ["/nowhere", "That page isn't on your site. Pick one of your pages."],
    ["/help#gone", "That spot isn't on that page any more."],
    [`/help#${NEW_SPOT}`, "That spot isn't on that page any more."],
    ["tel:123", "That doesn't look like a phone number. Use numbers, like 555 0142."],
    ["@booking", "Your site has no booking link yet."],
    ["/?try-it", "The demo isn't turned on for this site."],
    ["/files/not-here.pdf", "That file isn't on your site."],
    ["upload:zzzzzzzz", "That file isn't in your files any more."],
  ]) {
    assert.deepEqual(said(await save(t, `See [the prices](${href}) today.`)), [says], href);
  }
  assert.deepEqual(said(await save(t, waiting, { spot: { page: "/help", block: 9 } })), ["That spot isn't on that page any more."]);
  assert.equal((await state(t)).draft.count, 0);
});

test("an owner's PDF a link in words goes to is put on the site with the change, and is counted and shown as used", async () => {
  const t = make();
  const added = await t.store.add(pdfBytes(), "Price list.pdf");
  assert.ok(added.ok, JSON.stringify(added));
  const id = added.upload.id;
  ok(await save(t, `Read [the price list](upload:${id}) first.`));
  const now = await state(t);
  assert.equal(now.files?.held, 1);
  assert.deepEqual(now.uploads?.find((upload) => upload.id === id)?.usedOn, ["Help"]);
  const answer = (await publish(t)).blocks[1].content.items?.[0].answer ?? "";
  const href = /\]\((\/files\/price-list-[a-z0-9]+\.pdf)\)/.exec(answer)?.[1];
  assert.ok(href, answer);
  assert.ok(Object.keys(t.github.filesOn("main")).includes(`public${href}`));
  // A photo is no place to go.
  const photo = await t.store.add(JPEG, "Shop.jpg");
  assert.ok(photo.ok);
  assert.deepEqual(said(await save(t, `Read [the price list](upload:${photo.upload.id}) first.`)), ["That's a photo. A button can open a PDF."]);
});
