// Review fixes for Edit mode build 4: the last ask keeps its layout through a hand edit, layout actions wait for a publish, the menu
// name limit, request paths never find what the prototype holds, and the try-it layer follows layout.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { movedFrom, type LayoutEntry } from "./edit-mode/layout.ts";
import { TRY_IT_SCRIPT } from "./edit-mode/try-it/script.ts";
import { EDIT_SCRIPT } from "./edit-mode/script.ts";
import { seedFiles } from "./test-support.ts";
import { MENU_LABEL_MAX } from "../../src/blocks/validate.ts";

const DESCRIPTION = "When the shop is open over the holidays, and the days it stays closed.";
const owner = { email: "owner@example.test" };

interface Body { ok?: boolean; message?: string; problems?: string[]; draft?: { count: number; lastAsk: { count: number } | null }; layout?: unknown; newPage?: unknown; proposal?: string }
const headers = async (extra: Record<string, string> = {}) => ({ "Cf-Access-Jwt-Assertion": await accessToken(), ...extra });
async function get(r: OwnerRig, path: string): Promise<{ status: number; body: Body }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { headers: await headers() }));
  return { status: response.status, body: (await response.json()) as Body };
}
async function post(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: Body }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: await headers({ origin: RIG_SITE, "content-type": "application/json" }), body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as Body };
}
const rig = (): Promise<OwnerRig> => makeOwnerRig(Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/"))), { ai: {} });

test("a hand edit keeps a structural ask's layout, so it can still be dropped", async () => {
  const r = await rig();
  const asked = await r.t.editor.layoutSave(owner, { page: "/", action: "add", after: "1", type: "faq" }, { fromAsk: true });
  assert.equal(asked.isError ?? false, false, JSON.stringify(asked));
  const edit = await post(r, "/owner/edit/draft", { page: "/", pointer: "/blocks/1/content/heading", value: "My own words" });
  assert.equal(edit.status, 200, JSON.stringify(edit.body));
  assert.deepEqual((await get(r, "/owner/edit/state?path=%2F")).body.draft?.lastAsk, { count: 1 });
  const dropped = await post(r, "/owner/edit/ask/drop", {});
  assert.equal(dropped.status, 200, JSON.stringify(dropped.body));
  assert.equal((await get(r, "/owner/edit/state?path=%2F")).body.draft?.count, 1, "only the hand edit is left");
});

test("layout actions, page saves and page drops wait while a publish is not live", async () => {
  const r = await rig();
  const made = await post(r, "/owner/edit/page", { name: "Holiday hours", title: "Holiday hours at Example Co", description: DESCRIPTION, menu: false });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const review = await post(r, "/owner/edit/review", {});
  const published = await post(r, "/owner/edit/publish", { proposal: review.body.proposal });
  assert.equal(published.status, 200, JSON.stringify(published.body));
  const wait = /Wait until your last publish is live/;
  const layout = await post(r, "/owner/edit/layout", { page: "/", action: "remove", block: "1" });
  assert.equal(layout.status, 400);
  assert.match(layout.body.message ?? "", wait);
  const page = await post(r, "/owner/edit/page", { name: "Another", title: "Another page here", description: DESCRIPTION, menu: false });
  assert.equal(page.status, 400);
  assert.match(page.body.message ?? "", wait);
  const drop = await post(r, "/owner/edit/page/drop", { path: "/holiday-hours" });
  assert.equal(drop.status, 400);
  assert.match(drop.body.message ?? "", wait);
  const viaAsk = await r.t.editor.layoutSave(owner, { page: "/", action: "remove", block: "1" }, { fromAsk: true });
  assert.equal(viaAsk.isError, true);
  assert.match(viaAsk.text, wait);
});

test("a name shown in the menu is refused over the menu limit, before anything is stored", async () => {
  const r = await rig();
  const name = "A".repeat(MENU_LABEL_MAX + 1);
  const long = await post(r, "/owner/edit/page", { name, title: "A long named page", description: DESCRIPTION, menu: true });
  assert.equal(long.status, 400);
  assert.equal(long.body.message, `A name shown in the menu can be at most ${MENU_LABEL_MAX} characters. Use a shorter name, or leave the page out of the menu.`);
  const fine = await post(r, "/owner/edit/page", { name, title: "A long named page", description: DESCRIPTION, menu: false });
  assert.equal(fine.status, 200, JSON.stringify(fine.body));
  const exact = await post(r, "/owner/edit/page", { name: "B".repeat(MENU_LABEL_MAX), title: "Another named page", description: `${DESCRIPTION} Exactly the limit.`, menu: true });
  assert.equal(exact.status, 200, JSON.stringify(exact.body));
});

test("a request path such as constructor or /__proto__ gets a normal answer", async () => {
  const r = await rig();
  await post(r, "/owner/edit/page", { name: "Holiday hours", title: "Holiday hours at Example Co", description: DESCRIPTION, menu: false });
  for (const path of ["constructor", "/constructor", "/__proto__", "__proto__", "/toString", "hasOwnProperty"]) {
    const state = await get(r, `/owner/edit/state?path=${encodeURIComponent(path)}`);
    assert.equal(state.status, 200, path);
    assert.ok(!state.body.layout && !state.body.newPage, path);
    const drop = await post(r, "/owner/edit/page/drop", { path });
    assert.equal(drop.status, 400, path);
    const layout = await post(r, "/owner/edit/layout", { page: path, action: "remove", block: "0" });
    assert.equal(layout.status, 400, path);
    const save = await post(r, "/owner/edit/draft", { page: path, pointer: "/blocks/@abcdef/content/title", value: "x" });
    assert.equal(save.status, 400, path);
  }
  assert.equal((await get(r, "/owner/edit/state?path=%2Fholiday-hours")).status, 200);
});

test("the try-it layer decides what moved with layout.ts's rule", () => {
  const found = /  function tryStaying\(order\) \{[\s\S]*?\n  \}\n/.exec(TRY_IT_SCRIPT);
  assert.ok(found);
  const staying = vm.runInNewContext(`(${found[0].replace("function tryStaying", "function")})`) as (order: number[]) => Record<string, boolean>;
  const cases = [[0, 1, 2, 3], [0, 2, 1, 3], [3, 0, 1, 2], [1, 2, 3, 0], [2, 1, 0], [0, 3, 1, 2, 4], [4, 3, 2, 1, 0], [1, 0, 3, 2], []];
  for (const order of cases) {
    const entries: LayoutEntry[] = order.map((from) => ({ from }));
    const kept = staying(order);
    const moved = new Set(order.filter((from) => !kept[from]));
    assert.deepEqual([...moved].sort(), [...movedFrom(entries)].sort(), JSON.stringify(order));
  }
});

test("the try-it count matches the Worker's: a new page counts once, and words in a removed new section do not count", () => {
  assert.ok(TRY_IT_SCRIPT.includes("(@[a-z0-9]+|\\d+)"), "an added section's words are matched by its @id");
  assert.ok(!TRY_IT_SCRIPT.includes("i > 0 && e.isNew"), "a new page's sections are not counted one by one");
  assert.ok(TRY_IT_SCRIPT.includes("return n + T.order.length;"));
});

test("the new page dialog and the try-it layer show and enforce the menu name limit and the name cap", () => {
  assert.ok(EDIT_SCRIPT.includes(`at most ${MENU_LABEL_MAX} characters`) && EDIT_SCRIPT.includes(`name.length > ${MENU_LABEL_MAX}`));
  assert.ok(TRY_IT_SCRIPT.includes(`name.trim().length > ${MENU_LABEL_MAX}`) && TRY_IT_SCRIPT.includes("name.trim().length > 60"));
});
