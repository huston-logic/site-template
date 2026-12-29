// Edit mode's sections and new pages through the real routes (design S3 to S8): add, edit, move, remove and take back, a new page with
// two sections, review, publish, live, undo, and the refusals in plain words.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { makeTestEditor, registry, seedSite } from "./test-support.ts";

const guide = JSON.stringify(
  {
    path: "/guide",
    title: "Guide",
    description: "A short guide to the shop.",
    status: "live",
    menu: { label: "Guide", order: 60, places: ["footer"] },
    blocks: [
      { type: "hero", content: { title: "The guide" } },
      { type: "prose", content: { heading: "Before you come", paragraphs: [{ text: "Bring your questions." }] } },
      { type: "faq", content: { heading: "Questions", items: [{ question: "Is there parking?", answer: "Yes, out the back." }] } },
      { type: "closing-cta", content: { heading: "See you soon", action: { label: "Get in touch", href: "/contact" } } },
    ],
  },
  null,
  2,
) + "\n";

const DESCRIPTION = "When the shop is open over the holidays, and the days it stays closed.";

interface Entry {
  key: string;
  type: string;
  title: string;
  isNew: boolean;
  removed: boolean;
  moved: boolean;
  keep: string | null;
  up: string | null;
  down: string | null;
}
interface Body {
  ok: boolean;
  message?: string;
  problems?: string[];
  count: number;
  id?: string;
  position?: number;
  total?: number;
  path?: string;
  layout: { page: string; isNew: boolean; entries: Entry[] } | null;
  newPage: { path: string; name: string; title: string; description: string; menu: boolean } | null;
  newPages: { path: string; name: string }[];
  page: { path: string; blocks: { index: number | string; type: string; fields: { pointer: string; value: unknown }[] }[] } | null;
  draft: { count: number; edits: { page: string; pointer: string }[]; published: { edits: unknown[] } | null };
  publishedDone: unknown;
  proposal: string;
  changeList: string;
  summary: string;
}

const headers = async (extra: Record<string, string> = {}) => ({ "Cf-Access-Jwt-Assertion": await accessToken(), ...extra });
const get = async (r: OwnerRig, path: string): Promise<Body> => (await r.handle(new Request(`${RIG_SITE}${path}`, { headers: await headers() }))).json() as Promise<Body>;
const stateOf = (r: OwnerRig, path: string): Promise<Body> => get(r, `/owner/edit/state?path=${encodeURIComponent(path)}`);
async function post(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: Body }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: await headers({ origin: RIG_SITE, "content-type": "application/json" }), body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as Body };
}
const layout = (r: OwnerRig, body: Record<string, unknown>) => post(r, "/owner/edit/layout", body);

async function rig(): Promise<OwnerRig> {
  const pages = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/")));
  return makeOwnerRig({ ...pages, "src/content/pages/guide.json": guide });
}
import { seedFiles } from "./test-support.ts";

test("the whole flow: add, edit, move, remove and take back, a new page, review, publish, live, undo", async () => {
  const r = await rig();

  // The home page as it is: three sections, the first one kept.
  const start = await stateOf(r, "/");
  assert.deepEqual(start.layout?.entries.map((e) => e.key), ["0", "1", "2"]);
  assert.deepEqual(start.layout?.entries.map((e) => e.type), ["hero", "prose", "closing-cta"]);
  assert.match(start.layout?.entries[0].keep ?? "", /top of the page/);
  assert.equal(start.layout?.entries[1].keep, null);
  assert.equal(start.layout?.isNew, false);
  assert.equal(start.newPage, null);
  assert.deepEqual(start.newPages, []);
  assert.equal(start.draft.count, 0);

  // Add a section after the second one, change its headline, move it up.
  const added = await layout(r, { page: "/", action: "add", after: "1", type: "faq", variant: "default" });
  assert.equal(added.status, 200, JSON.stringify(added.body));
  const id = added.body.id ?? "";
  assert.match(id, /^@[a-z0-9]{6}$/);
  assert.equal(added.body.position, 3);
  assert.equal(added.body.total, 4);
  assert.equal(added.body.count, 1);
  assert.deepEqual(added.body.layout?.entries.map((e) => e.key), ["0", "1", id, "2"]);
  assert.equal(added.body.layout?.entries[2].isNew, true);

  const inState = await stateOf(r, "/");
  const newBlock = inState.page?.blocks.find((b) => b.index === id);
  assert.equal(newBlock?.type, "faq");
  assert.equal(newBlock?.fields.find((f) => f.pointer === "/heading")?.value, "A short heading that introduces the questions");

  const word = await post(r, "/owner/edit/draft", { page: "/", pointer: `/blocks/${id}/content/heading`, value: "Holiday questions" });
  assert.equal((word.body as { count: number }).count, 2);
  const moved = await layout(r, { page: "/", action: "move", block: id, direction: "up" });
  assert.equal(moved.status, 200, JSON.stringify(moved.body));
  assert.equal(moved.body.position, 2);
  assert.deepEqual(moved.body.layout?.entries.map((e) => e.key), ["0", id, "1", "2"]);
  assert.equal(moved.body.count, 2);

  // Remove another section and take it back; it counts only while removed.
  const removed = await layout(r, { page: "/", action: "remove", block: "1" });
  assert.equal(removed.body.count, 3);
  assert.equal(removed.body.layout?.entries.find((e) => e.key === "1")?.removed, true);
  const back = await layout(r, { page: "/", action: "restore", block: "1" });
  assert.equal(back.body.count, 2);

  // The guide page: two existing sections swap.
  const swap = await layout(r, { page: "/guide", action: "move", block: "2", direction: "up" });
  assert.equal(swap.status, 200, JSON.stringify(swap.body));
  assert.deepEqual(swap.body.layout?.entries.map((e) => e.key), ["0", "2", "1", "3"]);
  assert.equal(swap.body.layout?.entries.filter((e) => e.moved).length, 1);
  assert.equal(swap.body.count, 3);

  // A new page with a second section after its hero.
  const made = await post(r, "/owner/edit/page", { name: "Holiday hours", title: "Holiday hours at Example Co", description: DESCRIPTION, menu: true });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  assert.equal(made.body.path, "/holiday-hours");
  assert.equal(made.body.count, 4);
  const fresh = await stateOf(r, "/holiday-hours");
  assert.deepEqual(fresh.newPage, { path: "/holiday-hours", name: "Holiday hours", title: "Holiday hours at Example Co", description: DESCRIPTION, menu: true });
  assert.equal(fresh.layout?.isNew, true);
  assert.equal(fresh.layout?.entries.length, 1);
  assert.equal(fresh.layout?.entries[0].type, "hero");
  assert.match(fresh.layout?.entries[0].keep ?? "", /top of the page/);
  assert.equal(fresh.page?.path, "/holiday-hours");
  const heroKey = fresh.layout?.entries[0].key ?? "";
  assert.equal(fresh.page?.blocks[0].index, heroKey);
  assert.equal(fresh.page?.blocks[0].fields.find((f) => f.pointer === "/title")?.value, "Holiday hours");
  assert.deepEqual(fresh.newPages, [{ path: "/holiday-hours", name: "Holiday hours" }]);

  const second = await layout(r, { page: "/holiday-hours", action: "add", after: heroKey, type: "prose", variant: "default" });
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.equal(second.body.layout?.entries.length, 2);
  const proseId = second.body.id ?? "";
  const text = await post(r, "/owner/edit/draft", { page: "/holiday-hours", pointer: `/blocks/${proseId}/content/heading`, value: "Closed on the 25th" });
  assert.equal(text.status, 200, JSON.stringify(text.body));

  // Seen from the home page: the page list and the count.
  const home = await stateOf(r, "/");
  assert.deepEqual(home.newPages, [{ path: "/holiday-hours", name: "Holiday hours" }]);
  assert.equal(home.draft.count, 5);

  const review = await post(r, "/owner/edit/review", {});
  assert.equal(review.status, 200, JSON.stringify(review.body));
  assert.match(review.body.changeList, /Holiday questions/);
  assert.match(review.body.changeList, /Holiday hours/);
  assert.match(review.body.changeList, /Closed on the 25th/);
  assert.match(review.body.changeList, /moves from block 2 to block 3/);
  assert.match(review.body.changeList, /Adds block 2 \(Questions and answers\)/);
  assert.match(review.body.changeList, /New page \/holiday-hours/);
  assert.match(review.body.summary, /^Edit mode: 5 changes on 3 pages/);

  const published = await post(r, "/owner/edit/publish", { proposal: review.body.proposal });
  assert.equal(published.status, 200, JSON.stringify(published.body));
  const after = await stateOf(r, "/");
  assert.equal(after.draft.count, 0, "the draft's sections and new pages move out like edits");
  assert.deepEqual(after.newPages, []);
  r.t.github.merge(1);
  r.t.assets.commit = r.t.github.pulls[0].mergeCommitSha;
  const live = await stateOf(r, "/");
  assert.deepEqual(live.publishedDone, { change: 1, state: "live" });

  const main = r.t.github.filesOn("main");
  const home2 = JSON.parse(main["src/content/pages/home.json"]) as { blocks: { type: string; content: { heading?: string } }[] };
  assert.deepEqual(home2.blocks.map((b) => b.type), ["hero", "faq", "prose", "closing-cta"]);
  assert.equal(home2.blocks[1].content.heading, "Holiday questions");
  const guide2 = JSON.parse(main["src/content/pages/guide.json"]) as { blocks: { type: string }[] };
  assert.deepEqual(guide2.blocks.map((b) => b.type), ["hero", "faq", "prose", "closing-cta"]);
  const added2 = JSON.parse(main["src/content/pages/holiday-hours.json"]) as { path: string; menu: { label: string }; blocks: { type: string; content: { heading?: string; title?: string } }[] };
  assert.equal(added2.path, "/holiday-hours");
  assert.equal(added2.menu.label, "Holiday hours");
  assert.deepEqual(added2.blocks.map((b) => b.type), ["hero", "prose"]);
  assert.equal(added2.blocks[0].content.title, "Holiday hours");
  assert.equal(added2.blocks[1].content.heading, "Closed on the 25th");

  // Undo is the editor's own and reverses inserts, moves and a new page.
  const undo = await post(r, "/owner/edit/undo", {});
  assert.equal(undo.status, 200, JSON.stringify(undo.body));
  assert.equal(typeof undo.body.proposal, "string");
  assert.match(undo.body.changeList, /Removes block 2 \(Questions and answers\)/);
  assert.match(undo.body.changeList, /moves from block 3 to block 2/);
  assert.match(undo.body.changeList, /Archives \/holiday-hours/);
});

test("refusals in plain words: the first section, nothing above it, a repeated search title, reserved names, a take back that was not removed", async () => {
  const r = await rig();
  const first = await layout(r, { page: "/", action: "remove", block: "0" });
  assert.equal(first.status, 400);
  assert.match(first.body.message ?? "", /top of the page/);
  const above = await layout(r, { page: "/", action: "move", block: "1", direction: "up" });
  assert.equal(above.status, 400);
  assert.match(above.body.message ?? "", /above the top section/);
  const closing = await layout(r, { page: "/", action: "move", block: "2", direction: "down" });
  assert.equal(closing.status, 400);
  const notRemoved = await layout(r, { page: "/", action: "restore", block: "1" });
  assert.equal(notRemoved.status, 400);
  const form = await layout(r, { page: "/", action: "add", after: "1", type: "contact-form" });
  assert.equal(form.status, 400);
  const nonsense = await layout(r, { page: "/", action: "explode" });
  assert.equal(nonsense.status, 400);
  assert.equal((await stateOf(r, "/")).draft.count, 0, "a refusal stores nothing");

  const repeat = await post(r, "/owner/edit/page", { name: "More about hours", title: "Services", description: DESCRIPTION, menu: false });
  assert.equal(repeat.status, 400);
  assert.match((repeat.body.problems ?? [repeat.body.message ?? ""]).join(" "), /Services|same|already/i);
  assert.deepEqual((await stateOf(r, "/")).newPages, []);
  for (const name of ["Blocks", "Owner", "404", "Hours", "!!!"]) {
    const bad = await post(r, "/owner/edit/page", { name, title: `Title for ${name}`, description: DESCRIPTION, menu: false });
    assert.equal(bad.status, 400, name);
  }
  assert.deepEqual((await stateOf(r, "/")).newPages, []);
});

test("at most five pages in one publish, new pages counted; a new page can be dropped with its words", async () => {
  const r = await rig();
  for (let i = 1; i <= 5; i++) {
    const made = await post(r, "/owner/edit/page", { name: `Extra page ${i}`, title: `Extra page number ${i}`, description: `${DESCRIPTION} Page ${i}.`, menu: false });
    assert.equal(made.status, 200, JSON.stringify(made.body));
  }
  const sixth = await post(r, "/owner/edit/page", { name: "Extra page six", title: "Extra page number six", description: DESCRIPTION, menu: false });
  assert.equal(sixth.status, 400);
  assert.match(sixth.body.message ?? "", /^One publish carries changes on 5 pages/);
  const home = await layout(r, { page: "/", action: "remove", block: "1" });
  assert.equal(home.status, 400, "a sixth page by a layout change is refused too");

  const state = await stateOf(r, "/extra-page-1");
  const heroKey = state.layout?.entries[0].key ?? "";
  await post(r, "/owner/edit/draft", { page: "/extra-page-1", pointer: `/blocks/${heroKey}/content/title`, value: "Changed words" });
  const dropped = await post(r, "/owner/edit/page/drop", { path: "/extra-page-1" });
  assert.equal((dropped.body as { count: number }).count, 4);
  assert.equal((await stateOf(r, "/extra-page-1")).layout, null);
  assert.equal((await post(r, "/owner/edit/page/drop", { path: "/extra-page-1" })).status, 400);
  assert.equal((await post(r, "/owner/edit/page/drop", { path: "/services" })).status, 400);
  const ok = await layout(r, { page: "/", action: "remove", block: "1" });
  assert.equal(ok.status, 200, "four new pages and the home page make five");
  const again = await post(r, "/owner/edit/page", { name: "Extra page seven", title: "Extra page number seven", description: `${DESCRIPTION} Seven.`, menu: false });
  assert.equal(again.status, 400);
});

test("a page that changed since the layout started is refused with a plain way out; discard clears everything", async () => {
  const r = await rig();
  assert.equal((await layout(r, { page: "/guide", action: "remove", block: "2" })).status, 200);
  const changed = JSON.parse(r.t.github.filesOn("main")["src/content/pages/guide.json"]) as { blocks: unknown[] };
  changed.blocks.splice(1, 1);
  r.t.github.commitToMain({ "src/content/pages/guide.json": JSON.stringify(changed, null, 2) + "\n" });
  const late = await layout(r, { page: "/guide", action: "restore", block: "2" });
  assert.equal(late.status, 400);
  assert.match(late.body.message ?? "", /tap Discard all changes, and start again/);
  const review = await post(r, "/owner/edit/review", {});
  assert.equal(review.status, 400);
  assert.match(review.body.message ?? "", /tap Discard all changes, and start again/);
  assert.equal((await post(r, "/owner/edit/discard", {})).status, 200);
  const clean = await stateOf(r, "/guide");
  assert.equal(clean.draft.count, 0);
  assert.equal(clean.layout?.entries.length, 3);
  assert.equal((await layout(r, { page: "/guide", action: "remove", block: "1" })).status, 200);
});

test("a fixed brand site works the same way", async () => {
  const r = await rig();
  r.t.config.fixedBrand = true;
  const added = await layout(r, { page: "/", action: "add", after: "1", type: "faq", variant: "default" });
  assert.equal(added.status, 200, JSON.stringify(added.body));
  const made = await post(r, "/owner/edit/page", { name: "Brand new", title: "A brand new page", description: DESCRIPTION, menu: false });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const review = await post(r, "/owner/edit/review", {});
  assert.equal(review.status, 200, JSON.stringify(review.body));
});

test("a site's own block is offered and can be added", async () => {
  const siteBlock = {
    type: "site-note",
    title: "Site note",
    description: "A short note.",
    source: "site" as const,
    fields: { heading: { kind: "text" as const, label: "Heading", max: 80 } },
    variants: [{ name: "default", description: "Plain." }],
    placement: { position: "any" as const, maxPerPage: 1, rhythm: "section" as const },
    motion: { entrance: "default" as const },
    example: { heading: "A note for visitors" },
  };
  const t = makeTestEditor({ github: seedSite(), deps: { registry: [...registry, siteBlock] } });
  const choices = await t.editor.editSections();
  assert.ok(Array.isArray(choices.data) && choices.data.some((c) => c.type === "site-note"));
  assert.ok(Array.isArray(choices.data) && !choices.data.some((c) => c.type === "contact-form" || c.type === "hero"));
  const done = await t.editor.layoutSave({ email: "owner@example.test" }, { page: "/", action: "add", after: "1", type: "site-note" });
  assert.equal(done.isError ?? false, false, JSON.stringify(done));
});

test("words typed in a section that is then removed stay in the draft but are not counted or published; taking it back brings them back", async () => {
  const r = await rig();
  const edit = await post(r, "/owner/edit/draft", { page: "/guide", pointer: "/blocks/1/content/heading", value: "Words I will lose" });
  assert.equal(edit.body.count, 1);
  const removed = await layout(r, { page: "/guide", action: "remove", block: "1" });
  assert.equal(removed.body.count, 1, "the removal counts, the lost words do not");
  assert.equal((await stateOf(r, "/guide")).draft.edits.length, 1);
  const review = await post(r, "/owner/edit/review", {});
  assert.equal(review.status, 200, JSON.stringify(review.body));
  assert.doesNotMatch(review.body.changeList, /Words I will lose/);
  assert.match(review.body.changeList, /Removes block 2/);
  const back = await layout(r, { page: "/guide", action: "restore", block: "1" });
  assert.equal(back.body.count, 1);
  const again = await post(r, "/owner/edit/review", {});
  assert.match(again.body.changeList, /Words I will lose/);
});
