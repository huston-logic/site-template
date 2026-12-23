// Where each row of Your changes leads (src/edit-mode/shows-where.ts), over the editor's fakes: a page and what to outline there, or one
// line that says it shows on no page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { AI_READS, EVERY_PAGE_NOTE, GOOGLE_READS, NO_PAGE } from "../../src/edit-mode/shows-where.ts";
import type { ChangeRow } from "./edit-mode/history.ts";
import { makeOwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const OWNER = { email: "owner@example.test" };
const open = { opens: "09:00", closes: "17:00" };
const HOURS = { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open, saturday: "closed", sunday: "closed" };
const business = { name: "Ridgeline", phone: "555 0142", email: "", address: ["1 Example Street"], hours: HOURS, social: [], listings: [], staffedLocation: false };
const file = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const page = (path: string, order: number, blocks: unknown[]): string => file({ path, title: `Page ${order} at the shop`, description: `The Page ${order} page of the shop, with everything in one place.`, status: "live", menu: { label: `Page ${order}`, order, places: ["header"] }, blocks: [{ type: "hero", content: { title: "Hello" } }, ...blocks] });
const details = { type: "business-details", content: { heading: "Find us" } };
const events = { type: "event-list", content: { heading: "Coming up", emptyText: "Nothing yet" } };
/** The seeded site's own pages, without the one that shows the business details. */
const SEEDS = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/") && !path.endsWith("/hours.json")));
const FILES = {
  ...SEEDS,
  "src/content/pages/first.json": page("/first", 1, []),
  "src/content/pages/visit.json": page("/visit", 2, [details, events]),
  "src/content/pages/later.json": page("/later", 3, [details]),
  "src/content/business.json": file(business),
  "src/content/collections/events/fair.json": file({ status: "live", name: "Fair", start: "2026-06-01T10:00", place: "The shop", description: "Come and see the shop." }),
};
const NOW = "2026-03-10T18:00:00.000Z";

async function rowsAfter(files: Record<string, string>, change: (editor: Awaited<ReturnType<typeof makeOwnerRig>>["t"]["editor"]) => Promise<{ isError?: boolean; text: string }>): Promise<ChangeRow[]> {
  const { t } = await makeOwnerRig(files, { now: NOW });
  const done = await change(t.editor);
  assert.ok(!done.isError, done.text);
  const state = await t.editor.editState(OWNER, "/first");
  return state.data?.draft.changes ?? [];
}
const lead = ({ href, near, target, note }: ChangeRow) => ({ href, near, target, note });

test("each kind of change says where it shows", async () => {
  const set = (target: string, pointer: string, value: unknown) => rowsAfter(FILES, (editor) => editor.editSave(OWNER, { page: target, pointer, value }));
  const cases: [string, string, unknown, ReturnType<typeof lead>][] = [
    ["/later", "/blocks/0/content/title", "Hello again", { href: "/later", near: "section:0", target: "/blocks/0/content/title", note: undefined }],
    ["/later", "/title", "Another title for Google", { href: null, near: undefined, target: "/title", note: GOOGLE_READS }],
    ["/later", "/menu/label", "Afterwards", { href: "/later", near: "menu", target: "/menu/label", note: undefined }],
    ["settings:business", "/phone", "555 0199", { href: "/", near: "footer", target: "settings:business/phone", note: undefined }],
    ["settings:business", "/address/0", "2 Example Street", { href: "/visit", near: "section:1", target: "settings:business/address/0", note: undefined }],
    ["settings:business", "/hours", { ...HOURS, saturday: open }, { href: "/visit", near: "section:1", target: "settings:business/hours", note: undefined }],
    ["settings:business", "/specialHours", [{ from: "2026-03-20", to: "2026-03-20", closed: true }], { href: "/visit", near: "section:1", target: "settings:business/specialHours", note: undefined }],
    ["settings:business", "/serviceArea", "The whole county", { href: null, near: undefined, target: "settings:business/serviceArea", note: AI_READS }],
    ["settings:notice", "/text", "Closed on Monday.", { href: "/", near: undefined, target: "settings:notice/text", note: undefined }],
    ["settings:voice", "/tone", "Plain and warm", { href: null, near: undefined, target: "settings:voice/tone", note: AI_READS }],
    ["settings:brand", "/colors/brand", "#7a2e12", { href: null, near: undefined, target: "settings:brand/colors/brand", note: EVERY_PAGE_NOTE }],
    ["item:events/fair", "/name", "Spring fair", { href: "/visit", near: "section:2", target: "item:events/fair/name", note: undefined }],
  ];
  for (const [target, pointer, value, expected] of cases) {
    const rows = await set(target, pointer, value);
    assert.equal(rows.length, 1, `${target}${pointer}`);
    assert.deepEqual(lead(rows[0]), expected, `${target}${pointer}`);
  }
});

test("sections, items and new pages lead to their place", async () => {
  const removed = await rowsAfter(FILES, (editor) => editor.layoutSave(OWNER, { page: "/visit", action: "remove", block: "1" }));
  assert.deepEqual(lead(removed[0]), { href: "/visit", near: undefined, target: "section:1", note: undefined });
  const out = await rowsAfter(FILES, (editor) => editor.itemSave(OWNER, { action: "remove-doc", item: "events/fair" }));
  assert.deepEqual(lead(out[0]), { href: "/visit", near: "section:2", target: "item:events/fair", note: undefined });
  const made = await rowsAfter(FILES, (editor) => editor.pageSave(OWNER, { name: "Classes", title: "Classes at the shop", description: "The classes the shop holds, with dates and prices.", menu: false }));
  assert.deepEqual(lead(made[0]), { href: "/classes", near: "page", target: null, note: undefined });
});

test("the draft decides what shows: with the first list taken out the next page is meant, and with none it is shown on no page", async () => {
  const both = await rowsAfter(FILES, async (editor) => {
    await editor.layoutSave(OWNER, { page: "/visit", action: "remove", block: "1" });
    return editor.editSave(OWNER, { page: "settings:business", pointer: "/address/0", value: "2 Example Street" });
  });
  assert.equal(both.find((row) => row.target === "settings:business/address/0")?.href, "/later");
  const bare = Object.fromEntries(Object.entries(FILES).filter(([path]) => !/(?:visit|later)\.json$/.test(path)));
  const none = await rowsAfter(bare, (editor) => editor.editSave(OWNER, { page: "item:events/fair", pointer: "/name", value: "Spring fair" }));
  assert.deepEqual(lead(none[0]), { href: null, near: undefined, target: "item:events/fair/name", note: NO_PAGE });
});

test("a day off that no page's hours show leads to the announcement that says it", async () => {
  const rows = await rowsAfter({ ...FILES, "src/content/business.json": file({ ...business, hours: null }) }, (editor) => editor.saveClosure(OWNER, { entry: { from: "2026-03-20", to: "2026-03-20", closed: true }, announce: null }));
  assert.equal(rows.length, 1);
  assert.deepEqual(lead(rows[0]), { href: "/", near: undefined, target: "settings:notice/text", note: undefined });
});
