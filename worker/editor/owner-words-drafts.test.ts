// Owner words through the draft route (Edit mode build 12, section 5.3): what a save refuses, and the names a change goes by.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { SITE, makeTestEditor, registry, seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const UNFIT = "Your site's own rules didn't take that change, so nothing was changed. Try it another way, or send to a person.";
const page = {
  path: "/help",
  title: "Help",
  description: "Answers to the questions people ask most, and the steps we take, in plain words.",
  status: "live",
  blocks: [
    { type: "hero", content: { eyebrow: "Small shop", title: "Help", intro: "A short intro.", action: { label: "Book a visit", href: "/contact" } } },
    { type: "faq", content: { heading: "Questions", items: [{ question: "How much is it?", answer: "Ask us." }, { question: "How long does it take?", answer: "Two weeks." }] } },
  ],
};
const make = (): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": JSON.stringify(page, null, 2) + "\n" }) });
const save = (t: UploadsEditor, pointer: string, value: unknown) => t.editor.editSave(owner, { page: "/help", pointer, value });
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/help");
  assert.ok(result.data, result.text);
  return result.data;
};
const rows = async (t: UploadsEditor): Promise<string[]> => ((await state(t)).draft.changes ?? []).map((row) => row.text);
const refusal = async (t: UploadsEditor, pointer: string, value: unknown): Promise<string> => {
  const result = await save(t, pointer, value);
  assert.equal(result.isError, true, pointer);
  assert.deepEqual((result.data as { problems: string[] }).problems, [result.text]);
  return result.text;
};

test("words that are too long or missing are refused in the owner's words", async () => {
  const t = make();
  assert.equal(await refusal(t, "/blocks/0/content/title", "x".repeat(95)), "This headline is 95 letters. It fits 90.");
  assert.equal(await refusal(t, "/blocks/0/content/action/label", "x".repeat(41)), "This button is 41 letters. It fits 40.");
  assert.equal(await refusal(t, "/blocks/1/content/items/1/question", "x".repeat(141)), "This question is 141 letters. It fits 140.");
  assert.equal(await refusal(t, "/blocks/0/content/title", "  "), "This line can't be empty.");
  assert.equal((await state(t)).draft.count, 0);
});

test("any other refusal by the site's own checks is one plain line, and the log holds no words of the owner's", async () => {
  const t = make();
  const logged: string[] = [];
  const real = console.log;
  console.log = (...parts: unknown[]) => void logged.push(parts.map(String).join(" "));
  try {
    assert.equal(await refusal(t, "/blocks/0/content/title", "Secret <b>words</b>"), UNFIT);
    assert.equal(await refusal(t, "/blocks/0/content/intro", "Nowhere [[yet]]"), UNFIT);
  } finally {
    console.log = real;
  }
  const refused = logged.filter((line) => line.includes("editor_draft_refused"));
  assert.equal(refused.length, 2);
  assert.doesNotMatch(logged.join("\n"), /Secret|Nowhere/);
});

test("the rules an owner meets most are answered in their words, before the build", async () => {
  const other = { ...page, path: "/prices", title: "What it costs", description: "What the work costs and what you get for it, in plain words and numbers." };
  const t = makeUploadsEditor({
    github: seedSite({
      "src/content/pages/help.json": JSON.stringify({ ...page, blocks: [...page.blocks, { type: "photo-text", content: { image: { src: "/images/a.jpg", alt: "The shop front" }, heading: "Us", paragraphs: [{ text: "Hello." }] } }] }, null, 2) + "\n",
      "src/content/pages/prices.json": JSON.stringify(other, null, 2) + "\n",
      "public/images/a.jpg": "x",
      "src/content/business.json": JSON.stringify({ name: "Acme", phone: "555 0142", email: "hi@example.com", address: [], hours: null, social: [], listings: [], staffedLocation: false }) + "\n",
    }),
  });
  const said = async (target: string, pointer: string, value: unknown): Promise<string> => {
    const result = await t.editor.editSave(owner, { page: target, pointer, value });
    assert.equal(result.isError, true, `${pointer} ${JSON.stringify(value)}`);
    return result.text;
  };
  const button = "A button should say what it does, like 'Book a visit'.";
  for (const words of ["Click here", "read more", "Learn more \u00bb", "Here."]) assert.equal(await said("/help", "/blocks/0/content/action/label", words), button, words);
  const photo = "Say what the photo shows in a few words, like 'A baker shaping loaves'.";
  for (const alt of ["", "  ", "photo", "IMG_2041", "team.jpg", "ab"]) assert.equal(await said("/help", "/blocks/2/content/image", { src: "/images/a.jpg", alt }), photo, alt);
  for (const phone of ["call me", "12"]) assert.equal(await said("settings:business", "/phone", phone), "That doesn't look like a phone number. Use numbers, like 555 0142.", phone);
  for (const email of ["me at example.com", "me@example"]) assert.equal(await said("settings:business", "/email", email), "That doesn't look like an email address.", email);
  for (const href of ["/nowhere", "/nowhere#top", "/Not A Page"]) assert.equal(await said("/help", "/blocks/0/content/action/href", href), "That page isn't on your site. Pick one of your pages.", href);
  for (const href of ["our order page", "example", "menu.pdf", "javascript:alert(1)", "data:text/html,x", "//example.com", "ftp://example.com", "https://example.com/a b", "https://example.com/a\u0001b", "example.com/a\nb", "exa\u0007mple.com"]) assert.equal(await said("/help", "/blocks/0/content/action/href", href), "Type a web address that starts with https://", href);
  assert.equal(await said("/help", "/title", other.title.toUpperCase()), "Another page already uses this. Give this page its own.");
  assert.equal(await said("/help", "/description", other.description), "Another page already uses this. Give this page its own.");
  assert.equal((await state(t)).draft.count, 0);
  for (const href of ["https://example.com/a", "@booking"]) assert.equal((await save(t, "/blocks/0/content/action/href", href)).isError, undefined, href);
});

test("a button may point at a page the draft is making", async () => {
  const t = make();
  const made = await t.editor.pageSave(owner, { name: "Prices", title: "Prices", description: "What the work costs and what you get for it, in plain words and numbers.", menu: false });
  assert.equal(made.isError, undefined, made.text);
  assert.equal((await save(t, "/blocks/0/content/action/href", "/prices")).isError, undefined);
});

test("a row whose words changed carries the old ones, cut at 120 letters", async () => {
  const t = make();
  const long = "word ".repeat(60).trim();
  await save(t, "/blocks/0/content/intro", long);
  await save(t, "/blocks/0/content/title", "Fresh bread daily");
  const was = ((await state(t)).draft.changes ?? []).map((row) => row.was);
  assert.deepEqual(was, ["Help", "A short intro."]);
});

test("Undo last change shows what it takes back in the owner's rows, with the words that are there now", async () => {
  const t = make();
  const publish = async (): Promise<void> => {
    const review = await t.editor.editReview(owner);
    const proposal = (review.data as { proposal: string }).proposal;
    assert.equal((await t.editor.publish(proposal, "Yes.", owner)).isError, undefined);
    await t.editor.editPublished(owner, proposal, t.github.pulls.length);
    t.github.merge(t.github.pulls.length);
  };
  await save(t, "/blocks/0/content/title", "Fresh bread daily");
  await save(t, "/blocks/0/content/intro", "New intro.");
  await save(t, "/blocks/0/content/action/href", "/");
  await save(t, "/blocks/1/content/items/1/question", "How long?");
  await publish();
  const undo = await t.editor.undo(1, owner, { rows: true });
  assert.equal(undo.isError, undefined, undo.text);
  const changes = (undo.data as { changes: { text: string; where: string; was?: string }[] }).changes;
  assert.deepEqual(changes.map((row) => [row.text, row.where, row.was]), [
    ["Headline: Help", "Help", "Fresh bread daily"],
    ["Paragraph: A short intro.", "Help", "New intro."],
    ["Button “Book a visit” goes to Contact", "Help", "Home"],
    ["Question 2: How long does it take?", "Help", "How long?"],
  ]);
  assert.doesNotMatch(JSON.stringify(changes), /Introduction|Questions 2|button text/);
  assert.equal("changes" in ((await t.editor.undo(1, owner)).data as object), false, "the chat's answer is as it was");
});

test("a too-long item of an ask is refused in the same words", async () => {
  const result = await make().editor.editApplyAsk(owner, "/help", [{ pointer: "/blocks/0/content/title", value: "x".repeat(95) }]);
  assert.equal(result.text, "This headline is 95 letters. It fits 90.");
});

test("the state gives each field its word beside the definition's label", async () => {
  const fields = (await state(make())).page?.blocks.flatMap((block) => block.fields) ?? [];
  const at = (label: string) => fields.find((field) => field.label === label);
  assert.equal(at("Small line above the headline")?.word, "Small heading");
  assert.equal(at("Button: button text")?.word, "Button");
  assert.deepEqual([at("Questions 2: Question")?.word, at("Questions 2: Question")?.row], ["Question", "Question 2"]);
});

test("change rows, Undo and Take back name a thing by its word", async () => {
  const t = make();
  await save(t, "/blocks/0/content/title", "Fresh bread daily");
  assert.equal((await state(t)).history.undo, "headline on Help");
  await save(t, "/blocks/1/content/items/1/question", "How long?");
  assert.equal((await state(t)).history.undo, "question 2 on Help");
  await save(t, "/blocks/1/content/items/1/answer", "A week.");
  await save(t, "/blocks/0/content/action/href", "/");
  assert.deepEqual(await rows(t), ["Button “Book a visit” goes to Home", "How long does it take? Answer: A week.", "How long does it take? Question: How long?", "Headline: Fresh bread daily"]);
  await t.editor.editRevert(owner, { page: "/help", pointer: "/blocks/0/content/title" });
  assert.equal((await state(t)).history.undo, "took back headline on Help");
});

test("a photo's row says what changed about it: its description, the part it shows, or the photo", async () => {
  const photo = { src: "/images/a.jpg", alt: "The shop front" };
  const withPhoto = { ...page, blocks: [...page.blocks, { type: "gallery", content: { heading: "Work", photos: [{ image: photo, caption: "One" }, { image: { ...photo, alt: "The back room" } }] } }] };
  const t = makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": JSON.stringify(withPhoto, null, 2) + "\n", "public/images/a.jpg": "x" }) });
  const at = "/blocks/2/content/photos/0/image";
  assert.equal((await save(t, at, { ...photo, alt: "The shop front in the morning" })).isError, undefined);
  assert.deepEqual(await rows(t), ["One, photo description: The shop front in the morning"]);
  assert.equal((await save(t, at, { ...photo, focus: "top" })).isError, undefined);
  assert.deepEqual(await rows(t), ["One, photo: shows another part"]);
  assert.equal(await refusal(t, at, { src: "/images/b.jpg", alt: "Another" }), "This photo can stay as it is, or be one from your uploads.");
});

test("list changes name the item and show its first words", async () => {
  const t = make();
  const list = (more: { action: string; index?: number; direction?: string }) => t.editor.layoutSave(owner, { page: "/help", block: 1, list: "/items", ...more } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
  await list({ action: "add-item" });
  assert.equal((await state(t)).history.undo, "added a question on Help");
  await list({ action: "move-item", index: 1, direction: "up" });
  assert.equal((await state(t)).history.undo, "moved the first question “How long does it take?” up on Help");
  await list({ action: "remove-item", index: 0 });
  assert.equal((await state(t)).history.undo, "took out the question “How much is it?” on Help");
  assert.deepEqual(await rows(t), ["Took out question 1: How much is it?", "Added question: How long does it take?"], "what is left stands in its own order");
});

test("a list's new order has its own row while what is left stands out of order", async () => {
  const items = ["One?", "Two?", "Three?"].map((question) => ({ question, answer: "Yes." }));
  const three = { ...page, blocks: [page.blocks[0], { type: "faq", content: { heading: "Questions", items } }] };
  const t = makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": JSON.stringify(three, null, 2) + "\n" }) });
  const list = (more: { action: string; index: number; direction?: string }) => t.editor.layoutSave(owner, { page: "/help", block: 1, list: "/items", ...more } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
  await list({ action: "move-item", index: 1, direction: "up" });
  assert.deepEqual(await rows(t), ["Reordered the questions"]);
  await list({ action: "remove-item", index: 2 });
  assert.deepEqual(await rows(t), ["Took out question 3: Three?", "Reordered the questions"]);
});

test("the everywhere places are named by their words", async () => {
  const t = make();
  await save(t, "/blocks/1/content/heading", "Two weeks.");
  const same = await t.editor.editSame(owner, { page: "/help", pointer: "/blocks/0/content/title", value: "Two weeks." });
  assert.deepEqual((same.data as { places: { label: string }[] }).places.map((place) => place.label), ["Headline", "Question 2, answer"]);
});

test("a menu name that says nothing is refused in the owner's words", { skip: SITE.fixedMenu }, async () => {
  const t = makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": JSON.stringify({ ...page, menu: { label: "Help", order: 97, places: ["header"] } }, null, 2) + "\n" }) });
  assert.equal(await refusal(t, "/menu/label", "More"), "A menu name like \u201cMore\u201d doesn't say where it goes. Use the page's own name.");
  assert.equal((await save(t, "/menu/label", "Questions")).isError, undefined);
});

test("a change that would leave a button leading to a part that is not there names the page the button is on", async () => {
  const link = (label: string, href: string) => ({ type: "hero", content: { title: "Hello", action: { label, href } } });
  const other = { path: "/hours", title: "Hours", description: "When we are open, day by day, and how to reach us.", status: "live", menu: { label: "Opening hours", order: 90, places: ["footer"] }, blocks: [link("How it works", "/help#answers")] };
  const linked = { ...page, blocks: [page.blocks[0], { ...page.blocks[1], anchor: "answers" }] };
  const site = (more: Record<string, unknown>): UploadsEditor =>
    makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": JSON.stringify(linked), ...Object.fromEntries(Object.entries(more).map(([name, data]) => [`src/content/pages/${name}.json`, JSON.stringify(data)])) }) });
  const out = async (t: UploadsEditor) => t.editor.layoutSave(owner, { page: "/help", action: "remove", block: "1" });

  const one = await out(site({ hours: other }));
  assert.equal(one.text, "This would leave a link on the page \u201cOpening hours\u201d leading nowhere. Change that link first.");
  const two = await out(site({ hours: other, prices: { ...other, path: "/prices", title: "Prices", description: "What things cost here, in plain numbers and words.", menu: undefined } }));
  assert.equal(two.text, "This would leave links on the pages \u201cOpening hours\u201d and \u201cPrices\u201d leading nowhere. Change those links first.");
  // An archived page is not on the site: its link neither blocks the change nor is named.
  const old = { ...other, path: "/old", title: "Old", description: "A page we no longer show, kept in case we want it back.", menu: undefined, status: "archived" };
  assert.equal((await out(site({ hours: other, old }))).text, one.text);
  assert.notEqual((await out(site({ old }))).isError, true);
  // A link set to a part that is not there reads the same, and so does a review once a changed link is taken back.
  const t = site({ hours: { ...other, blocks: [link("Call us", "/help")] } });
  assert.notEqual((await out(t)).isError, true);
  const set = await t.editor.editSave(owner, { page: "/hours", pointer: "/blocks/0/content/action/href", value: "/help#answers" });
  assert.equal(set.text, one.text);
  const back = site({ hours: other });
  const href = { page: "/hours", pointer: "/blocks/0/content/action/href" };
  assert.notEqual((await back.editor.editSave(owner, { ...href, value: "/help" })).isError, true);
  assert.notEqual((await out(back)).isError, true);
  await back.editor.editRevert(owner, href);
  assert.equal((await back.editor.editReview(owner)).text, one.text);
  // With no link to it, the same part comes out.
  assert.notEqual((await out(site({}))).isError, true);
});

test("a part whose address is its section's own is named too, and a link only Huston Logic can change is sent to them", async () => {
  const fixed = registry.find((def) => def.fixedAnchor !== undefined && def.placement.position !== "first");
  assert.ok(fixed?.fixedAnchor);
  const linked = { ...page, blocks: [page.blocks[0], { type: fixed.type, content: fixed.example }] };
  const other = { ...page, path: "/hours", title: "Hours", description: "When we are open, day by day, and how to reach us.", blocks: [{ type: "hero", content: { title: "Hello", action: { label: "How it works", href: `/help#${fixed.fixedAnchor}` } } }] };
  const files = { "src/content/pages/help.json": JSON.stringify(linked), "src/content/pages/hours.json": JSON.stringify(other) };
  const out = (t: UploadsEditor) => t.editor.layoutSave(owner, { page: "/help", action: "remove", block: "1" });
  assert.equal((await out(makeUploadsEditor({ github: seedSite(files) }))).text, "This would leave a link on the page \u201cHours\u201d leading nowhere. Change that link first.");
  const thanks = makeTestEditor({ github: seedSite(files), deps: { thanksLinks: [{ where: 'contact.ts, thanks page "after" link', href: `/help#${fixed.fixedAnchor}` }] } });
  assert.equal((await thanks.editor.layoutSave(owner, { page: "/help", action: "remove", block: "1" })).text, "This would leave links on your site leading nowhere. Send to a person.");
});
