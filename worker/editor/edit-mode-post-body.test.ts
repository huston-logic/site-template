// A post's body in Edit mode (build 12, spec 7.4): `/body` on a live post, changed whole through the draft route's own path, and the
// bigger request only that change and a new post may send.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { BodyPart } from "../../src/blocks/schema.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { blogFiles } from "./test-support.ts";

const POST = "item:posts/sample";
const FILE = "src/content/collections/posts/sample.json";
const quote: BodyPart = { type: "quote", text: "Best bread in town", source: "A regular" };
const body: BodyPart[] = [{ type: "heading", level: 2, text: "Old heading" }, { type: "paragraph", text: ["Old words."] }, quote];
const post = (parts: unknown = body): string => JSON.stringify({ status: "live", title: "A sample post", description: "What it is about.", date: "2026-03-27", body: parts }, null, 2) + "\n";
const rigWith = (files: Record<string, string> = {}): Promise<OwnerRig> => makeOwnerRig({ ...blogFiles(), "src/content/pages/home.json": HOME, "src/content/pages/about.json": ABOUT, "src/content/pages/contact.json": CONTACT, [FILE]: post(), ...files }, { strictKv: true });

const page = (path: string, title: string, extra: object[] = []): string => JSON.stringify({ path, title, description: `The words that describe ${title}.`, status: "live", ...(path === "/" ? {} : { menu: { label: title, order: 5, places: ["header"] } }), blocks: [{ type: "hero", content: { title } }, ...extra] }) + "\n";
const HOME = page("/", "Home");
const ABOUT = page("/about", "About");
const CONTACT = page("/contact", "Contact", [{ type: "contact-form", content: { heading: "Book a call", body: "Pick a time that suits you.", buttonLabel: "Book a time", unsetNote: "Booking is not set up yet." } }]);

type Answer = Record<string, unknown> & { ok: boolean; message?: string; problems?: string[]; count?: number; history?: { undo: string | null } };
async function send(rig: OwnerRig, path: string, sent: unknown): Promise<{ status: number; body: Answer }> {
  const response = await rig.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(sent) }));
  return { status: response.status, body: (await response.json()) as Answer };
}
async function state(rig: OwnerRig): Promise<EditStateData> {
  const response = await rig.handle(new Request(`${RIG_SITE}/owner/edit/state?path=/blog/sample&docs=${POST}`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
  return (await response.json()) as EditStateData;
}
const save = (rig: OwnerRig, value: unknown) => send(rig, "/owner/edit/draft", { page: POST, pointer: "/body", value });
const next: BodyPart[] = [{ type: "heading", level: 2, text: "New heading" }, { type: "paragraph", text: ["See ", { text: "the about page", href: "/about" }, "."] }, { type: "list", style: "number", items: ["One", "Two"] }, quote];

test("the state answer carries a live post's body under its own key, apart from the fields tapped on the page", async () => {
  const doc = (await state(await rigWith())).docs?.[0];
  assert.deepEqual(doc?.fields.map((field) => field.pointer), ["/title", "/description"]);
  assert.deepEqual(doc?.body, { pointer: "/body", kind: "body", label: "Post body", required: true, maxParts: 200, maxChars: 40000, value: body });
});

test("a body is saved whole as one change, with one plain row and one Undo step, and published as one set with the quote untouched", async () => {
  const rig = await rigWith();
  const saved = await save(rig, next);
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.count, 1);
  assert.equal(saved.body.history?.undo, "post body of your post “A sample post”");
  const now = await state(rig);
  assert.deepEqual(now.draft.edits, [{ page: POST, pointer: "/body", value: next, before: body, label: "Post body" }]);
  assert.deepEqual(now.draft.changes?.map((row) => [row.text, row.where, row.back]), [["Post body changed", "Your post “A sample post”", { route: "revert", body: { page: POST, pointer: "/body" } }]]);
  const review = await send(rig, "/owner/edit/review", {});
  assert.equal(review.status, 200, JSON.stringify(review.body));
  assert.match(String(review.body.changeList), /Part 1 \(heading, level 2\), was: "Old heading"\n    Part 1 \(heading, level 2\), now: "New heading"/);
  assert.equal((await send(rig, "/owner/edit/publish", { proposal: review.body.proposal })).status, 200);
  rig.t.github.merge(1);
  const file = JSON.parse(rig.t.github.filesOn("main")[FILE] ?? "{}") as { body: BodyPart[]; title: string };
  assert.deepEqual(file.body, next);
  assert.equal(file.title, "A sample post");
});

test("Undo and Take back put the old body back, and the same words written another way are no change", async () => {
  const rig = await rigWith();
  await save(rig, next);
  assert.equal((await send(rig, "/owner/edit/history", { action: "undo" })).body.count, 0);
  await save(rig, next);
  assert.equal((await send(rig, "/owner/edit/revert", { page: POST, pointer: "/body" })).body.count, 0);
  const same = await save(rig, [body[0], { type: "paragraph", text: "Old words." }, quote]);
  assert.equal(same.status, 200);
  assert.equal(same.body.count, 0);
});

test("a body that breaks the rules is refused in the owner's words and nothing is saved", async () => {
  const rig = await rigWith();
  const cases: [unknown, string][] = [
    [[], "A post needs some words."],
    [null, "A post needs some words."],
    ["words", "A post needs some words."],
    [[{ type: "heading", level: 2, text: "" }, body[1]], "A heading can't be empty."],
    [[body[1], { type: "list", style: "bullet", items: [] }], "A list needs at least one line."],
    [[...Array.from({ length: 8 }, () => ({ type: "paragraph", text: "x".repeat(5000) })), { type: "paragraph", text: "x".repeat(1200) }], "This post is too long: it has 41,200 letters and fits 40,000."],
  ];
  for (const [value, words] of cases) {
    const refused = await save(rig, value);
    assert.equal(refused.status, 400, words);
    assert.deepEqual(refused.body.problems, [words]);
  }
  // The collection's own rules judge the rest: a page that is not there, a script link, HTML, a photo that is no file, a part that is not one.
  const paragraph = (text: unknown) => [{ type: "paragraph", text }];
  for (const value of [paragraph([{ text: "Our menu", href: "/nowhere" }]), paragraph([{ text: "Our menu", href: "javascript:alert(1)" }]), paragraph("<b>Hi</b>"), [{ type: "photo", image: { src: "/images/none.jpg", alt: "A loaf on a board" } }], [body[1], { type: "video", url: "x" }], [body[1], null], [body[1], { type: "paragraph", text: [null, "x"] }]]) {
    assert.equal((await save(rig, value)).status, 400, JSON.stringify(value));
  }
  assert.equal((await state(rig)).draft.count, 0);
});

test("only a live post has a body to change", async () => {
  const rig = await rigWith({ [FILE]: post().replace('"live"', '"draft"') });
  assert.equal((await save(rig, next)).status, 400);
  assert.equal((await send(rig, "/owner/edit/draft", { page: "/", pointer: "/body", value: next })).status, 400);
  assert.equal((await send(rig, "/owner/edit/draft", { page: "item:team/example", pointer: "/body", value: next })).status, 400);
});

test("a body changed on the site since the edit stops the next save, as any other edit does", async () => {
  const rig = await rigWith();
  await save(rig, next);
  rig.t.github.commitToMain({ [FILE]: post([{ type: "paragraph", text: "Changed by chat." }]) });
  const stale = await send(rig, "/owner/edit/draft", { page: POST, pointer: "/title", value: "Another title" });
  assert.equal(stale.status, 400);
  assert.match(String(stale.body.problems?.[0]), /"Post body" of your post “A sample post” has changed since you edited it/);
});

test("a body may be up to 64 KB; every other change still stops at 16 KB", async () => {
  const rig = await rigWith();
  const long: BodyPart[] = Array.from({ length: 8 }, () => ({ type: "paragraph", text: "word ".repeat(990).trim() }));
  assert.ok(JSON.stringify(long).length > 32 * 1024);
  assert.equal((await save(rig, long)).status, 200);
  const big = "word ".repeat(4000);
  for (const [path, sent] of [
    ["/owner/edit/draft", { page: POST, pointer: "/title", value: big }],
    ["/owner/edit/draft", { page: "/", pointer: "/body", value: big }],
    ["/owner/edit/draft", { targets: [{ page: POST, pointer: "/body" }], pointer: "/body", value: big }],
    ["/owner/edit/layout", { action: "add-doc", kind: "team", values: { name: big } }],
    ["/owner/edit/layout", { page: "/", action: "remove", block: big }],
    ["/owner/edit/page", { name: big }],
  ] as const) {
    assert.equal((await send(rig, path, sent)).status, 413, JSON.stringify(sent).slice(0, 80));
  }
  assert.equal((await save(rig, [{ type: "paragraph", text: "x".repeat(65 * 1024) }])).status, 413);
});

test("a new post takes its whole body and a photo at once, as one change", async () => {
  const rig = await rigWith();
  const image = { src: "/images/team.png", alt: "The team outside the shop", focus: "top" };
  const add = (values: Record<string, unknown>) => send(rig, "/owner/edit/layout", { action: "add-doc", kind: "posts", values: { title: "Holiday hours", description: "When we are open.", ...values } });
  assert.deepEqual((await add({ body: [] })).body.problems, ["A post needs some words."]);
  assert.equal((await add({ body: next, image: { src: "/images/none.png", alt: "The team outside the shop" } })).status, 400);
  const long: BodyPart[] = Array.from({ length: 6 }, () => ({ type: "paragraph", text: "word ".repeat(990).trim() }));
  const made = await add({ body: [...next, ...long], image });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  assert.equal(made.body.count, 1);
  const review = await send(rig, "/owner/edit/review", {});
  await send(rig, "/owner/edit/publish", { proposal: review.body.proposal });
  rig.t.github.merge(1);
  const file = JSON.parse(rig.t.github.filesOn("main")["src/content/collections/posts/holiday-hours.json"] ?? "{}") as Record<string, unknown>;
  assert.deepEqual(file.body, [...next, ...long]);
  assert.deepEqual(file.image, image);
  assert.equal(file.status, "live");
});

/** A body of 40,000 letters: 40 different paragraphs. */
const LONGEST: BodyPart[] = Array.from({ length: 40 }, (_, n) => ({ type: "paragraph", text: `Paragraph ${n + 1}. ${"steady words ".repeat(100)}`.slice(0, 1000).replace(/ $/, ".") }));

test("one typo fixed deep in a 40,000-letter post publishes with a short list that shows the typo", async () => {
  assert.equal(LONGEST.reduce((sum, part) => sum + (part.type === "paragraph" ? part.text.length : 0), 0), 40_000);
  const typo = LONGEST.map((part, at): BodyPart => (at === 20 && part.type === "paragraph" ? { type: "paragraph", text: `${String(part.text).slice(0, 700)}wrods${String(part.text).slice(705)}` } : part));
  const rig = await rigWith({ [FILE]: post(typo) });
  rig.t.kv.strict = false;
  assert.equal((await save(rig, LONGEST)).status, 200);
  const review = await send(rig, "/owner/edit/review", {});
  const list = String(review.body.changeList);
  assert.ok(list.length < 1500, String(list.length));
  assert.match(list, /Part 21 \(paragraph\), was: "….*wrods.*…"\n    Part 21 \(paragraph\), now: "…/);
  assert.equal(list.match(/Part \d+/g)?.length, 2);
  assert.doesNotMatch(list, /cut short/, "everything that changed is in sight");
  assert.equal((await send(rig, "/owner/edit/publish", { proposal: review.body.proposal })).status, 200);
  const pull = await rig.t.github.getPull(1);
  assert.ok(pull && pull.body.length < 3000 && pull.body.includes("wrods"));
});

test("the post screen's Save keeps the title, the summary and the body as one Undo step, all or none", async () => {
  const rig = await rigWith();
  const whole = (post: Record<string, unknown>, value: unknown = next) => send(rig, "/owner/edit/draft", { page: POST, pointer: "/body", value, post });
  const bad = await whole({ title: "x".repeat(91), description: "New summary." });
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body.problems, ["This title is 91 letters. It fits 90."]);
  assert.equal((await state(rig)).draft.count, 0);
  const saved = await whole({ title: "A better title", description: "New summary." });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.count, 3);
  assert.equal(saved.body.history?.undo, "your post A better title");
  assert.equal((await send(rig, "/owner/edit/history", { action: "undo" })).body.count, 0);
  // What did not change is no change.
  assert.equal((await whole({ title: "A sample post", description: "What it is about." })).body.count, 1);
  assert.equal((await send(rig, "/owner/edit/draft", { page: "item:team/sam", pointer: "/body", value: next, post: { title: "A" } })).status, 400);
});

test("a title is tidied as it is saved; the body keeps its parts, its own spaces and its lines apart", async () => {
  const rig = await rigWith();
  const typed: BodyPart[] = [{ type: "heading", level: 2, text: "What is new" }, { type: "paragraph", text: "First line, with  two spaces ( here )." }, { type: "paragraph", text: ["Second line, ", { text: "a link", href: "/about" }, " and **bold** words."] }, { type: "list", style: "bullet", items: ["One", "Two"] }];
  const saved = await send(rig, "/owner/edit/draft", { page: POST, pointer: "/body", value: typed, post: { title: "  A  better\ntitle ", description: "New  summary." } });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const now = await state(rig);
  const value = (pointer: string): unknown => now.draft.edits.find((edit) => edit.pointer === pointer)?.value;
  assert.deepEqual([value("/title"), value("/description")], ["A better title", "New summary."]);
  assert.deepEqual(value("/body"), typed);
  const made = await send(rig, "/owner/edit/layout", { action: "add-doc", kind: "posts", page: "/blog", values: { title: "Summer loaves", description: "What we bake.", body: typed } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  assert.deepEqual((await state(rig)).items?.[0].post?.body, typed);
});

test("before publishing, a post the owner wrote gets no line about its words, and its row says where each link goes", async () => {
  const rig = await rigWith();
  const made = await send(rig, "/owner/edit/layout", { action: "add-doc", kind: "posts", page: "/blog", values: { title: "Summer loaves", description: "What we bake.", body: next, image: { src: "/images/team.png", alt: "The bakers at the big table" } } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  assert.deepEqual((await send(rig, "/owner/edit/looks", { links: [] })).body.words, []);
  assert.deepEqual((await state(rig)).draft.changes?.map((row) => [row.text, row.parts]), [["New post: Summer loaves", ['New link: "the about page" goes to /about']]]);
});

test("a new post is changed again whole, its photo and all, and its answers carry its body and photo", async () => {
  const rig = await rigWith();
  const image = { src: "/images/team.png", alt: "The bakers at the big table" };
  const made = await send(rig, "/owner/edit/layout", { action: "add-doc", kind: "posts", page: "/blog", values: { title: "Summer loaves", description: "What we bake.", body: next, image } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const now = await state(rig);
  assert.deepEqual(now.draft.changes?.map((row) => row.text), ["New post: Summer loaves"]);
  assert.deepEqual(now.items?.[0].post, { body: next, image });
  const key = now.items?.[0].key;
  const changed = await send(rig, "/owner/edit/layout", { action: "change-doc", key, page: "/blog", values: { title: "Summer loaves", description: "What we bake.", body: [...next, ...Array.from({ length: 4 }, () => ({ type: "paragraph", text: "é".repeat(4500) }))], image: null } });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  const after = (await state(rig)).items?.[0].post;
  assert.equal(after?.image, null);
  assert.equal((after?.body as unknown[]).length, next.length + 4);
});

test("a post like another, a page that is not there and a photo with no real words are refused in the owner's words, never with a file's name", async () => {
  const rig = await rigWith();
  const add = (values: Record<string, unknown>) => send(rig, "/owner/edit/layout", { action: "add-doc", kind: "posts", page: "/blog", values: { title: "Summer loaves", description: "What we bake.", body: next, ...values } });
  const says = async (values: Record<string, unknown>, words: string): Promise<void> => {
    const refused = await add(values);
    assert.equal(refused.status, 400);
    assert.deepEqual(refused.body.problems, [words]);
    if (values.image !== undefined) return;
    const live = await send(rig, "/owner/edit/draft", { page: POST, pointer: "/body", value: values.body ?? next, post: { title: values.title ?? "Its own title", description: values.description ?? "Its own summary." } });
    assert.deepEqual(live.body.problems, [words]);
  };
  await says({ title: "About" }, "Another page already has this title. Give this post its own.");
  await says({ description: "The words that describe About." }, "Another page already has this summary. Give this post its own.");
  await says({ body: [{ type: "paragraph", text: [{ text: "Here", href: "/nowhere" }] }] }, "That page isn't on your site. Pick one of your pages.");
  await says({ image: { src: "/images/team.png", alt: "photo" } }, "Say what the photo shows in a few words, like 'A baker shaping loaves'.");
  assert.equal((await state(rig)).draft.count, 0);
  assert.equal((await add({})).status, 200);
  assert.deepEqual((await add({ description: "Something else." })).body.problems, ["Another page already has this title. Give this post its own."]);
});
