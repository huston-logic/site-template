// Build 12, "Pristine by construction": the draft route tidies an owner's words before they are checked and stored.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Edit, EditSaveData } from "./edit-mode/drafts.ts";
import { ownerKey } from "./owner-id.ts";
import { seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const json = (value: object) => JSON.stringify(value, null, 2) + "\n";
const about = json({
  path: "/about",
  title: "About",
  description: "About the shop.",
  status: "live",
  blocks: [
    { type: "hero", content: { title: "About  us ", eyebrow: "Our story" } },
    { type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }], action: { label: "Get in touch", href: "/contact" } } },
  ],
});
const business = json({ name: "Acme Pottery", phone: "555 0142", email: "hello@example.com", address: ["1 Main Street"], hours: null, hoursNote: "Closed on holidays.", social: [], listings: [], staffedLocation: false });

const site = (): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/about.json": about, "src/content/business.json": business }) });
const save = (t: UploadsEditor, page: string, pointer: string, value: unknown) => t.editor.editSave(owner, { page, pointer, value });
const edits = async (t: UploadsEditor): Promise<Edit[]> => (JSON.parse(t.kv.store.get(`editdraft:${await ownerKey(OWNER)}`)?.value ?? "{}") as { edits?: Edit[] }).edits ?? [];
const stored = async (t: UploadsEditor): Promise<unknown[]> => (await edits(t)).map((edit) => edit.value);

test("block text, document text, button labels and search words are stored tidied", async () => {
  const cases: [string, string, string, string][] = [
    ["/about", "/blocks/1/content/heading", "  Who   we\nreally are ( today )\t", "Who we really are (today)"],
    ["/about", "/blocks/1/content/action/label", "Say\r\nhello ", "Say hello"],
    ["/about", "/title", "About\n\nthe  shop", "About the shop"],
    ["settings:business", "/name", " Acme   Studio ", "Acme Studio"],
    ["settings:business", "/serviceArea", "The valley\nand the hills", "The valley and the hills"],
  ];
  for (const [page, pointer, typed, expected] of cases) {
    const t = site();
    const saved = await save(t, page, pointer, typed);
    assert.equal(saved.isError, undefined, `${pointer}: ${saved.text}`);
    assert.deepEqual(await stored(t), [expected], pointer);
  }
});

test("the address's lines are tidied, and bold marks stay", async () => {
  const t = site();
  assert.equal((await save(t, "settings:business", "/address", ["12   High\tStreet", "  Springfield "])).isError, undefined);
  assert.deepEqual(await stored(t), [["12 High Street", "Springfield"]]);
  const bold = site();
  await save(bold, "/about", "/blocks/1/content/paragraphs/0/text", "We are  **very**\nglad.");
  // A paragraph is a long text (build 13): its new line stays.
  assert.deepEqual(await stored(bold), ["We are **very**\nglad."]);
});

test("words saved as they already are stay no change, even where the site's own are untidy", async () => {
  const t = site();
  const same = await save(t, "/about", "/blocks/0/content/title", "About  us ");
  assert.equal(same.isError, undefined, same.text);
  assert.equal((same.data as EditSaveData).count, 0);
  const tidy = await save(t, "/about", "/blocks/1/content/heading", "Who  we are ");
  assert.equal((tidy.data as EditSaveData).count, 0, "only spaces were added to tidy words");
  await save(t, "/about", "/blocks/0/content/title", "Something else");
  const back = await save(t, "/about", "/blocks/0/content/title", "About  us ");
  assert.equal((back.data as EditSaveData).count, 0, "putting the site's own words back drops the change");
});

test("a line that is only spaces and line breaks is still an empty one", async () => {
  const t = site();
  const refused = await save(t, "/about", "/blocks/1/content/heading", " \n\t ");
  assert.equal(refused.isError, true);
  assert.match((refused.data as { problems: string[] }).problems[0], /can't be empty/);
});

test("a button's address is not tidied as words are", async () => {
  const t = site();
  await save(t, "/about", "/blocks/1/content/action/href", " /contact?topic=big  order ");
  const found = await stored(t);
  assert.ok(found.length === 0 || found[0] === "/contact?topic=big  order", JSON.stringify(found));
});

test("a phone number that is not one is refused in the owner's words, with nothing saved", async () => {
  const words = "That doesn't look like a phone number. Use numbers, like 555 0142.";
  for (const typed of ["call us", "12345", "555 0142 ext 2", "555\u20130142"]) {
    const t = site();
    const refused = await save(t, "settings:business", "/phone", typed);
    assert.equal(refused.isError, true, typed);
    assert.deepEqual((refused.data as { problems: string[] }).problems, [words], typed);
    assert.deepEqual(await edits(t), [], typed);
  }
  for (const typed of ["+1 (555) 014-2000", "  555   0199 "]) {
    const t = site();
    const saved = await save(t, "settings:business", "/phone", typed);
    assert.equal(saved.isError, undefined, `${typed}: ${saved.text}`);
  }
});
