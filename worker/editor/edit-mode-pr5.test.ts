// Edit mode build 12, PR 5, the Worker's half: a whole new list item in one request, an item added in this draft changed again, days as
// a thing the owner can change, an event with a day and no time, and reviews behind their switch.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_UPLOADS } from "../config.ts";
import { PLAN_TOOL } from "./edit-mode/ask/contract.ts";
import { buildPlanContext } from "./edit-mode/ask/plan.ts";
import { buildPrompt } from "./edit-mode/ask/prompt.ts";
import type { EditReviewData, EditStateData, ItemSaveData, LayoutSaveData } from "./edit-mode/drafts.ts";
import { accessToken, makeOwnerRig, RIG_SITE, toolReply, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles, seedSite } from "./test-support.ts";
import { JPEG, makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const json = (value: object) => JSON.stringify(value, null, 2) + "\n";
const photo = (n: number) => ({ src: "/images/team.png", alt: `A pale vase beside two pears, view ${n}` });
const files = (): Record<string, string> => ({
  "src/content/pages/help.json": json({
    path: "/help",
    title: "Help",
    description: "Answers to the questions people ask the most, and what happens after you get in touch.",
    status: "live",
    menu: { label: "Help", order: 5, places: ["header"] },
    blocks: [
      { type: "hero", content: { title: "Help" } },
      { type: "faq", content: { heading: "Questions", items: [{ question: "Question 1?", answer: "Answer 1." }, { question: "Question 2?", answer: "Answer 2." }] } },
      { type: "highlights", content: { heading: "Services", items: [1, 2].map((n) => ({ title: `Service ${n}`, body: `What service ${n} is.`, image: photo(n) })) } },
      { type: "offer", content: { heading: "Two loaves for one", endsOn: "2026-12-26" } },
      { type: "event-list", content: { heading: "Coming up", emptyText: "No events yet" } },
      { type: "testimonials", content: { heading: "Kind words" } },
      { type: "team", variant: "grid", content: { heading: "The team" } },
      { type: "offer", content: { heading: "A free coffee" } },
    ],
  }),
  "src/content/collections/events/open-evening.json": json({ status: "live", name: "Open evening", start: "2026-12-26T18:30", end: "2026-12-26T20:00", place: "At the shop", description: "Come in." }),
  "src/content/collections/testimonials/kim.json": json({ status: "live", quote: "Lovely work.", name: "Kim", order: 1 }),
  "src/content/collections/team/ann.json": json({ status: "live", name: "Ann", role: "Potter", order: 1 }),
});
const make = (reviews = false, timedAuto = false): UploadsEditor => makeUploadsEditor({ github: seedSite(files()), timedAuto, config: { reviews, uploads: { ...DEFAULT_UPLOADS, enabled: true } } });
const state = async (t: UploadsEditor, docs: string[] = []): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/help", docs);
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const problems = (result: { isError?: boolean; data: unknown }): string[] => {
  assert.equal(result.isError, true, JSON.stringify(result.data));
  return (result.data as { problems: string[] }).problems;
};
const addItem = (t: UploadsEditor, block: number, content?: unknown) => t.editor.layoutSave(owner, { page: "/help", action: "add-item", block, list: "/items", ...(content === undefined ? {} : { content }) });
const save = (t: UploadsEditor, page: string, pointer: string, value: unknown) => t.editor.editSave(owner, { page, pointer, value });
const add = (t: UploadsEditor, kind: string, values: unknown, consent?: unknown) => t.editor.itemSave(owner, { action: "add-doc", kind, values, consent });
const change = (t: UploadsEditor, key: unknown, values: unknown, consent?: unknown) => t.editor.itemSave(owner, { action: "change-doc", key, values, consent });
async function publish(t: UploadsEditor): Promise<Record<string, string>> {
  const review = await t.editor.editReview(owner);
  ok(review);
  ok(await t.editor.publish((review.data as EditReviewData).proposal, "test", owner));
  t.github.merge(t.github.pulls.length);
  return t.github.filesOn("main");
}
type Block = { content: { items: Record<string, unknown>[] } & Record<string, unknown> };
const blocksOf = (main: Record<string, string>): Block[] => (JSON.parse(main["src/content/pages/help.json"]) as { blocks: Block[] }).blocks;

// ---- A whole new item in one request ----

test("add-item with content is one change and one step, named by its first words, and publishes as it was filled in", async () => {
  const t = make();
  const added = await addItem(t, 1, { question: " Do you deliver? ", answer: "Yes, within a day." });
  ok(added);
  assert.equal((added.data as LayoutSaveData).count, 1);
  assert.equal((added.data as LayoutSaveData).id, "@1");
  let s = await state(t);
  assert.equal(s.draft.count, 1);
  assert.deepEqual(s.draft.edits, []);
  assert.equal(s.draft.changes?.[0].text, "Added question: Do you deliver?");
  assert.equal(s.history.undo, "added a question on Help");
  assert.deepEqual(s.lists?.find((list) => list.block === 1)?.added[0].fields.map((field) => field.value), ["Do you deliver?", "Yes, within a day."]);
  ok(await t.editor.editHistory(owner, "undo"));
  assert.equal((await state(t)).draft.count, 0);
  ok(await t.editor.editHistory(owner, "redo"));
  s = await state(t);
  assert.equal(s.draft.count, 1);
  assert.deepEqual(blocksOf(await publish(t))[1].content.items[2], { question: "Do you deliver?", answer: "Yes, within a day." });
});

test("a refused item stores nothing and says what is wrong in the owner's words", async () => {
  const t = make();
  assert.deepEqual(problems(await addItem(t, 1, { question: "x".repeat(150), answer: "Yes." })), ["This question is 150 letters. It fits 140."]);
  assert.deepEqual(problems(await addItem(t, 1, { question: "Do you deliver?" })), ["This line can't be empty."]);
  assert.deepEqual(problems(await addItem(t, 1, { question: "A?", answer: "B.", extra: "x" })), ["Something in this change doesn't fit. Send this to Huston Logic."]);
  assert.deepEqual(problems(await addItem(t, 1, null)), ["Something in this change doesn't fit. Send this to Huston Logic."]);
  assert.deepEqual(problems(await addItem(t, 2, { title: "Cakes", body: "Made to order." })), ["Every item here has a photo. Choose one for this item."]);
  assert.deepEqual(problems(await addItem(t, 2, { title: "Cakes", body: "Made to order.", image: { src: "upload:abcd1234", alt: "photo" } })), ["Say what the photo shows in a few words, like 'A baker shaping loaves'."]);
  const s = await state(t);
  assert.equal(s.draft.count, 0);
  assert.equal(s.history.undo, null);
});

test("a new item can bring one of the owner's uploads, or a photo the site has", async () => {
  const t = make();
  const upload = await t.editor.addUpload(JPEG, "cake.jpg");
  ok(upload);
  const id = (upload.data as { id: string }).id;
  ok(await addItem(t, 2, { title: "Cakes", body: "Made to order.", image: { src: `upload:${id}`, alt: "A tall cake with white icing" } }));
  ok(await addItem(t, 2, { title: "Rolls", body: "Baked at six.", image: photo(3) }));
  assert.equal((await state(t)).draft.count, 2);
  const items = blocksOf(await publish(t))[2].content.items;
  assert.deepEqual(items[2], { title: "Cakes", body: "Made to order.", image: { src: `/images/uploads/${id}.webp`, alt: "A tall cake with white icing" } });
  assert.deepEqual(items[3], { title: "Rolls", body: "Baked at six.", image: photo(3) });
});

test("without content an added item is still a copy of the last one, and a full list is refused first", async () => {
  const t = make();
  ok(await addItem(t, 1));
  assert.deepEqual((await state(t)).lists?.find((list) => list.block === 1)?.added[0].fields.map((field) => field.value), ["Question 2?", "Answer 2."]);
  for (let n = 4; n <= 12; n += 1) ok(await addItem(t, 1, { question: `Question ${n}?`, answer: "Yes." }));
  assert.match(problems(await addItem(t, 1, { question: "" }))[0], /^This section can show at most 12 questions\./);
});

test("each list says what a new item holds and whether it needs a photo", async () => {
  const s = await state(make());
  const [faq, services] = s.lists ?? [];
  assert.equal(faq.needsPhoto, false);
  assert.deepEqual(faq.fields, [
    { name: "question", word: "Question", kind: "text", max: 140, required: true, example: "A question a visitor might ask?" },
    { name: "answer", word: "Answer", kind: "text", max: 900, required: true, example: "A plain answer that describes itself." },
  ]);
  assert.equal(services.needsPhoto, true);
  assert.deepEqual(services.fields.map((field) => [field.name, field.kind]), [["title", "text"], ["body", "text"], ["image", "image"]]);
});

// ---- An item added in this draft, changed again ----

test("change-doc gives an added item new answers as one step, and the count stays", async () => {
  const t = make();
  ok(await add(t, "team", { name: "Bea Cole", role: "Glazer" }));
  assert.deepEqual((await state(t)).items, [{ key: "team/bea-cole", kind: "team", word: "team member", name: "Bea Cole", values: { name: "Bea Cole", role: "Glazer" } }]);
  const changed = await change(t, "team/bea-cole", { name: "Bea Coles", role: "Baker" });
  ok(changed);
  assert.deepEqual(changed.data as ItemSaveData, { count: 1, item: "team/bea-cole", word: "team member" });
  let s = await state(t);
  assert.equal(s.draft.changes?.length, 1);
  assert.equal(s.draft.changes?.[0].text, "Added team member: Bea Coles");
  assert.equal(s.history.undo, "changed team member: Bea Coles");
  ok(await t.editor.editHistory(owner, "undo"));
  s = await state(t);
  assert.deepEqual(s.items?.[0].values, { name: "Bea Cole", role: "Glazer" });
  assert.equal(s.history.undo, "added team member Bea Cole");
  ok(await t.editor.editHistory(owner, "redo"));
  assert.deepEqual(JSON.parse((await publish(t))["src/content/collections/team/bea-cole.json"]), { status: "live", name: "Bea Coles", role: "Baker", order: 2 });
});

test("change-doc is checked as adding is, the same answers change nothing, and only an unpublished item can be changed", async () => {
  const t = make();
  ok(await add(t, "team", { name: "Bea Cole", role: "Glazer" }));
  assert.deepEqual(problems(await change(t, "team/bea-cole", { name: "", role: "Glazer" })), ['Fill in "Name".']);
  ok(await change(t, "team/bea-cole", { name: "Bea Cole", role: "Glazer" }));
  assert.equal((await state(t)).history.undo, "added team member Bea Cole");
  const live = "That one is already on your site. Tap its words to change them.";
  assert.deepEqual(problems(await change(t, "team/ann", { name: "Ann", role: "Baker" })), [live]);
  ok(await t.editor.itemSave(owner, { action: "remove-doc", item: "team/ann" }));
  assert.deepEqual(problems(await change(t, "team/ann", { name: "Ann", role: "Baker" })), [live]);
  assert.deepEqual(problems(await change(t, "nonsense", {})), ["Say which item."]);
  assert.deepEqual(problems(await change(t, undefined, {})), ["Say which item."]);
  for (const kind of ["constructor", "nope"]) assert.deepEqual(problems(await add(t, kind, {})), ["That kind of item can't be added here."]);
});

// ---- Days ----

test("an offer's last day can be changed or taken out, and the change list names the day", async () => {
  const t = make();
  const pointer = "/blocks/3/content/endsOn";
  const field = (await state(t)).page?.blocks.find((block) => block.index === 3)?.fields.find((entry) => entry.pointer === "/endsOn");
  assert.deepEqual(field, { pointer: "/endsOn", kind: "date", label: "Last day", required: false, word: "Date", row: "Special offer", value: "2026-12-26" });
  ok(await save(t, "/help", pointer, "2026-01-03"));
  let s = await state(t);
  assert.equal(s.draft.changes?.[0].text, "Special offer: ends January 3");
  assert.equal(s.history.undo, "special offer on Help");
  ok(await save(t, "/help", pointer, "2027-01-02"));
  assert.equal((await state(t)).draft.changes?.[0].text, "Special offer: ends January 2, 2027");
  for (const bad of ["", "soon", "2026-02-30", "2026-12-26T18:00", 5, { day: 1 }]) assert.deepEqual(problems(await save(t, "/help", pointer, bad)), ["Pick a day."], String(bad));
  ok(await save(t, "/help", pointer, null));
  s = await state(t);
  assert.equal(s.draft.changes?.[0].text, "Special offer: no last day");
  assert.equal(s.draft.changes?.[0].note, undefined);
  assert.equal("endsOn" in blocksOf(await publish(t))[3].content, false);
});

test("an event's day takes a day alone or a day and a time, and its end is never before it", async () => {
  const t = make();
  const key = "item:events/open-evening";
  const doc = (await state(t, [key])).docs?.[0];
  assert.deepEqual(doc?.fields.filter((field) => field.word === "Date").map((field) => [field.pointer, field.kind, field.value]), [["/start", "datetime", "2026-12-26T18:30"], ["/end", "datetime", "2026-12-26T20:00"]]);
  ok(await save(t, key, "/start", "2026-12-26T17:00"));
  assert.equal((await state(t)).draft.changes?.[0].text, "Date: Saturday, December 26, 5:00 PM");
  ok(await save(t, key, "/start", "2026-12-26"));
  assert.equal((await state(t)).draft.changes?.[0].text, "Date: Saturday, December 26");
  assert.equal((await state(t)).draft.changes?.[0].was, "Saturday, December 26, 6:30 PM");
  const late = "The end can't be before the start.";
  assert.deepEqual(problems(await save(t, key, "/end", "2026-12-25T20:00")), [late]);
  for (const bad of ["", null, "2026-13-01", "2026-12-26T25:00", "2026-12-26 18:00"]) assert.deepEqual(problems(await save(t, key, "/start", bad)), ["Pick a day."], String(bad));
  assert.deepEqual(problems(await save(t, key, "/end", "2026-12-26")), ["Pick a time too."]);
  ok(await save(t, key, "/end", "2026-12-28T20:00"));
  ok(await save(t, key, "/start", "2026-12-27T09:00"));
  ok(await save(t, key, "/end", null));
  const event = JSON.parse((await publish(t))["src/content/collections/events/open-evening.json"]) as Record<string, unknown>;
  assert.equal(event.start, "2026-12-27T09:00");
  assert.equal("end" in event, false);
});

test("an event moved to another day takes its end along, as one change", async () => {
  const t = make();
  const key = "item:events/open-evening";
  // An end the owner set is the owner's: the start is judged against it.
  ok(await save(t, key, "/end", "2026-12-28T20:00"));
  assert.deepEqual(problems(await save(t, key, "/start", "2026-12-29")), ["The end can't be before the start."]);
  ok(await save(t, key, "/end", "2026-12-26T20:00"));
  ok(await save(t, key, "/start", "2027-01-08T10:00"));
  const s = await state(t);
  assert.deepEqual([s.draft.count, s.draft.changes?.map((row) => row.text)], [1, ["Date: Friday, January 8, 2027, 10:00 AM"]]);
  const event = JSON.parse((await publish(t))["src/content/collections/events/open-evening.json"]) as Record<string, unknown>;
  assert.deepEqual([event.start, event.end], ["2027-01-08T10:00", "2027-01-08T11:30"]);
});

test("an offer with no last day can be given one, and taking it back leaves none", async () => {
  const t = make();
  const pointer = "/blocks/7/content/endsOn";
  const field = async () => (await state(t)).page?.blocks.find((block) => block.index === 7)?.fields.find((entry) => entry.pointer === "/endsOn");
  assert.deepEqual([(await field())?.kind, (await field())?.value ?? null], ["date", null]);
  ok(await save(t, "/help", pointer, "2026-12-30"));
  const s = await state(t);
  assert.equal(s.draft.changes?.[0].text, "Special offer: ends December 30");
  assert.equal(s.draft.edits[0].before, null);
  ok(await save(t, "/help", pointer, null));
  assert.equal((await state(t)).draft.count, 0);
  ok(await save(t, "/help", pointer, "2026-12-30"));
  assert.equal(blocksOf(await publish(t))[7].content.endsOn, "2026-12-30");
});

test("an event is added with a name and a day, and its form opens again with what it holds", async () => {
  const t = make();
  ok(await add(t, "events", { name: "Bread fair", day: "2026-06-05", time: "", description: "" }));
  assert.deepEqual((await state(t)).items?.[0].values, { name: "Bread fair", day: "2026-06-05", time: "", end: "", place: "", description: "" });
  ok(await change(t, "events/bread-fair", { name: "Bread fair", day: "2026-06-06", time: "09:30", description: "All morning." }));
  assert.deepEqual((await state(t)).items?.[0].values, { name: "Bread fair", day: "2026-06-06", time: "09:30", end: "", place: "", description: "All morning." });
  // A plan may have given a place; the form opens with it, so changing the rest keeps it.
  ok(await add(t, "events", { name: "Tasting", start: "2026-06-07T10:00", place: "Main Street" }));
  ok(await change(t, "events/tasting", { name: "Tasting", day: "2026-06-08", place: "Main Street" }));
  const main = await publish(t);
  assert.deepEqual(JSON.parse(main["src/content/collections/events/bread-fair.json"]), { status: "live", name: "Bread fair", start: "2026-06-06T09:30", description: "All morning." });
  assert.deepEqual(JSON.parse(main["src/content/collections/events/tasting.json"]), { status: "live", name: "Tasting", place: "Main Street", start: "2026-06-08" });
});

test("a last day says what happens after it, and one that has passed says so but is not refused", async () => {
  const t = make();
  const pointer = "/blocks/3/content/endsOn";
  ok(await save(t, "/help", pointer, "2026-12-27"));
  assert.equal((await state(t)).draft.changes?.[0].note, "It shows through December 27. After that it comes down the next time you publish a change.");
  const timed = make(false, true);
  ok(await save(timed, "/help", pointer, "2026-12-27"));
  assert.equal((await state(timed)).draft.changes?.[0].note, "It shows through December 27, then comes down by itself.");
  ok(await save(t, "/help", pointer, "2025-12-31"));
  const row = (await state(t)).draft.changes?.[0];
  assert.deepEqual([row?.text, row?.note], ["Special offer: ends December 31, 2025", "That day has passed. It comes down as soon as you publish."]);
});

test("an event's day, start and end are saved together, as one step, and taken back together", async () => {
  const t = make();
  const key = "item:events/open-evening";
  const both = (value: unknown, end: unknown) => t.editor.editSave(owner, { page: key, pointer: "/start", value, end });
  assert.deepEqual(problems(await both("2027-01-08T10:00", "2027-01-08T09:00")), ["The end can't be before the start."]);
  ok(await both("2027-01-08T10:00", "2027-01-08T13:00"));
  let s = await state(t);
  assert.deepEqual(s.draft.changes?.map((row) => row.text).sort(), ["Date: Friday, January 8, 2027, 10:00 AM", "Ends: Friday, January 8, 2027, 1:00 PM"]);
  assert.equal(s.history.undo, "date on events/open-evening");
  // An end that only moved along with the start is no change of its own.
  ok(await both("2027-01-08T10:00", "2027-01-08T11:30"));
  assert.equal((await state(t)).draft.count, 1);
  ok(await both("2026-12-26T18:30", "2026-12-26T21:00"));
  s = await state(t);
  assert.deepEqual([s.draft.count, s.draft.changes?.[0].text, s.history.undo], [1, "Ends: Saturday, December 26, 9:00 PM", "date on events/open-evening"]);
  ok(await both("2027-01-08T10:00", null));
  ok(await t.editor.editRevert(owner, { page: key, pointer: "/start" }));
  assert.equal((await state(t)).draft.count, 0);
  ok(await both("2027-01-08T10:00", null));
  const event = JSON.parse((await publish(t))["src/content/collections/events/open-evening.json"]) as Record<string, unknown>;
  assert.deepEqual([event.start, "end" in event], ["2027-01-08T10:00", false]);
});

test("the event form takes an end and a place, and refuses an end with no start or before it", async () => {
  const t = make();
  const base = { name: "Pie day", day: "2026-06-05" };
  assert.deepEqual(problems(await add(t, "events", { ...base, end: "12:00" })), ["Type when it starts too."]);
  assert.deepEqual(problems(await add(t, "events", { ...base, time: "13:00", end: "12:00" })), ["The end can't be before the start."]);
  const whole = { ...base, time: "10:00", end: "12:00", place: "At the shop", description: "Slices." };
  ok(await add(t, "events", whole));
  assert.deepEqual((await state(t)).items?.[0].values, whole);
  assert.deepEqual(JSON.parse((await publish(t))["src/content/collections/events/pie-day.json"]), { status: "live", name: "Pie day", start: "2026-06-05T10:00", place: "At the shop", end: "2026-06-05T12:00", description: "Slices." });
});

test("a published review's words and name need the owner's tick; its role does not, and neither does the same text", async () => {
  for (const reviews of [false, true]) {
    const t = make(reviews);
    const page = "item:testimonials/kim";
    for (const [pointer, value] of [["/quote", "Lovely, lovely work."], ["/name", "Kim V."]]) {
      assert.deepEqual(problems(await save(t, page, pointer, value)), ["Tick the box to say these are a real customer's words."]);
      ok(await t.editor.editSave(owner, { page, pointer, value, consent: true }));
      ok(await save(t, page, pointer, value));
    }
  }
});

test("the AI is never offered a day", async () => {
  const s = await state(make());
  const blocks = s.page?.blocks ?? [];
  const prompt = buildPrompt({ ask: "Move the last day", path: "/help", block: null, blocks, draftEdits: [], voice: null });
  assert.equal(prompt.fields.some((field) => field.pointer.endsWith("/endsOn")), false);
  assert.equal(prompt.fields.some((field) => field.pointer === "/blocks/3/content/heading"), true);
  const plan = buildPlanContext({ pages: [{ path: "/help", name: "Help", isNew: false, blocks, layout: s.layout ?? null, lists: s.lists ?? [] }], draftEdits: [], uploads: null }, [], "/help");
  assert.equal([...plan.fields.values()].some((field) => field.pointer.endsWith("/endsOn")), false);
  assert.equal(plan.outline.includes("2026-12-26"), false);
});

// ---- Reviews, behind their switch ----

const OFF = "New reviews need the client's written OK first. Send this to Huston Logic.";
const review = { quote: "The best rye in town.", name: "Jo Park", role: "Regular since 2019" };

test("with the reviews switch off a review is refused as before, ticked or not", async () => {
  const t = make();
  const s = await state(t);
  assert.deepEqual(s.can, { reviews: false });
  const view = s.collections?.find((entry) => entry.kind === "testimonials");
  assert.deepEqual([view?.canAdd, view?.why, view?.fields], [false, OFF, []]);
  assert.deepEqual(problems(await add(t, "testimonials", review, true)), [OFF]);
});

test("with the switch on a review needs the tick, then goes live like any item", async () => {
  const t = make(true);
  const s = await state(t);
  assert.deepEqual(s.can, { reviews: true });
  const view = s.collections?.find((entry) => entry.kind === "testimonials");
  assert.equal(view?.canAdd, true);
  assert.deepEqual(view?.fields.map((field) => field.label), ["What they said", "Their name", "Who they are (optional)"]);
  for (const consent of [undefined, false, "true", 1]) assert.deepEqual(problems(await add(t, "testimonials", review, consent)), ["Tick the box to say these are a real customer's words."]);
  assert.deepEqual(problems(await add(t, "testimonials", { ...review, quote: "" }, true)), ['Fill in "What they said".']);
  ok(await add(t, "testimonials", review, true));
  assert.equal((await state(t)).draft.changes?.[0].text, "Added review: Jo Park");
  // The tick vouches for the words and the name: either one changed needs it again, the line about who they are does not.
  for (const values of [{ ...review, quote: "The best rye anywhere." }, { ...review, name: "Joe Park" }]) {
    for (const consent of [undefined, false, "true"]) assert.deepEqual(problems(await change(t, "testimonials/jo-park", values, consent)), ["Tick the box to say these are a real customer's words."]);
  }
  assert.equal((await state(t)).items?.[0].values.quote, review.quote);
  ok(await change(t, "testimonials/jo-park", { ...review, quote: "The best rye anywhere." }, true));
  ok(await change(t, "testimonials/jo-park", review, true));
  ok(await change(t, "testimonials/jo-park", { ...review, role: "" }));
  assert.deepEqual(JSON.parse((await publish(t))["src/content/collections/testimonials/jo-park.json"]), { status: "live", quote: review.quote, name: "Jo Park", order: 2 });
});

test("a plan never adds a review, whatever the switch says", async () => {
  const none = { field: null, text: null, upload: null, section: null, after: null, to: null, type: null, variant: null, list: null, item: null, name: null, title: null, description: null, menu: null, kind: null, start: null, place: null, role: null, url: null, body: null };
  const r: OwnerRig = await makeOwnerRig({ ...seedFiles(), ...files() }, { ai: {}, site: { reviews: true } });
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), "content-type": "application/json", origin: RIG_SITE };
  const post = async (path: string, body: unknown) => (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(body) }))).json()) as { outcome?: string; problems?: string[] };
  const said = await post("ask", { page: "/", block: null, ask: "Make over the home page for me." });
  assert.equal(said.outcome, "say-back", JSON.stringify(said));
  r.queue.push(() => toolReply(PLAN_TOOL, { steps: [{ ...none, action: "add_doc", page: null, kind: "testimonials", name: "A fan", role: "Regular", text: "Great" }, { ...none, quote: "Great", action: "add_doc", page: null, kind: "testimonials", name: "A fan" }], left_out: [] }));
  const built = await post("ask/build", {});
  assert.equal(built.outcome, "refused", JSON.stringify(built));
  assert.equal(built.problems?.length, 2);
  assert.deepEqual((await state(r.t)).items, []);
  // The same method the plan runs through, given a review by any other path that has no tick.
  assert.deepEqual(problems(await add(r.t, "testimonials", review)), ["Tick the box to say these are a real customer's words."]);
});

test("the route passes the new parts of each body on", async () => {
  const r = await makeOwnerRig({ ...seedFiles(), ...files() }, { site: { reviews: true }, strictKv: true });
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), "content-type": "application/json", origin: RIG_SITE };
  const layout = async (body: unknown) => {
    r.t.kv.resetRequest();
    const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/layout`, { method: "POST", headers, body: JSON.stringify(body) }));
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  const item = await layout({ page: "/help", action: "add-item", block: 1, list: "/items", content: { question: "Do you deliver?", answer: "Yes." } });
  assert.equal(item.status, 200, JSON.stringify(item.body));
  assert.equal((item.body.history as { undo: string }).undo, "added a question on Help");
  assert.equal((await layout({ page: "/", action: "add-doc", kind: "testimonials", values: review, consent: true })).status, 200);
  const renamed = { page: "/", action: "change-doc", key: "testimonials/jo-park", values: { ...review, name: "Jo P." } };
  assert.equal((await layout(renamed)).status, 400);
  const changed = await layout({ ...renamed, consent: true });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  assert.equal((changed.body.history as { undo: string }).undo, "changed review: Jo P.");
  assert.equal((await layout({ page: "/", action: "change-doc", key: "team/ann", values: {} })).status, 400);
});
