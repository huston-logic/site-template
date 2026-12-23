// Edit mode, build 8 (looks): the Worker's look draft and the demo's in-tab one. The browser side is tests/a11y.
import assert from "node:assert/strict";
import vm from "node:vm";
import { describe, test } from "node:test";
import { changeName, thisThing } from "../../src/edit-mode/owner-words.ts";
import { failingPairs } from "../../src/brand/contrast-pairs.ts";
import { BRAND_FIXED_MESSAGE } from "../../src/settings/brand-fixed.ts";
import { judgeSwatch } from "../../src/edit-mode/judge.ts";
import { tryItBrand } from "../../src/edit-mode/try-it-site.ts";
import { BRAND_TARGET, operationsFor, type EditReviewData, type EditStateData } from "./edit-mode/drafts.ts";
import { SHARED_SCRIPT } from "./edit-mode/shared.generated.ts";
import { TRY_IT_SCRIPT } from "./edit-mode/try-it/script.ts";
import { EDIT_SCRIPT } from "./edit-mode/script.ts";
import { lookColorWord } from "../../src/edit-mode/looks.ts";
import { seedFiles, seedSite } from "./test-support.ts";
import { OWNER, makeUploadsEditor, type UploadsEditor } from "./uploads-test-support.ts";

/** A tab answer without the Undo and Redo words (build 9), which these tests do not look at. */
const bare = (answer: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(answer).filter(([key]) => key !== "history"));

const owner = { email: OWNER };
const CLASSIC = "classic:#1f6b3a:#9a3412";
const FRIENDLY = "friendly:#1f6b3a:#b91c1c";
const brandFile = JSON.parse(seedFiles({})["src/content/brand.json"]) as Record<string, unknown> & { approved: { brand: string[]; accent: string[] } };

type Config = NonNullable<Parameters<typeof makeUploadsEditor>[0]>;
const make = (options: Config = {}, brand: unknown = brandFile): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/brand.json": JSON.stringify(brand, null, 2) + "\n" }), ...options });
const save = (t: UploadsEditor, pointer: string, value: unknown) => t.editor.editSave(owner, { page: BRAND_TARGET, pointer, value });
const takeBack = (t: UploadsEditor) => t.editor.editRevert(owner, { page: BRAND_TARGET, pointer: "/look" });
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/");
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;

test("trying a look is one change, and its operations are set_brand_color and set_font only for the fields that differ", async () => {
  const t = make();
  const saved = await save(t, "/look", CLASSIC);
  ok(saved);
  assert.equal((saved.data as { count: number }).count, 1);
  const s = await state(t);
  assert.equal(s.draft.count, 1);
  assert.deepEqual(s.brand?.look, { id: CLASSIC, name: "Classic in forest green" });
  assert.equal(s.brand?.palette.green, "#1f6b3a");
  assert.deepEqual(s.brand?.fonts, { display: "fraunces", body: "source-sans-3", accent: "fraunces" });
  // The accent color is already the published one, so it is no edit.
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [
    { op: "set_brand_color", role: "brand", value: "#1f6b3a" },
    { op: "set_font", role: "display", font: "fraunces" },
    { op: "set_font", role: "body", font: "source-sans-3" },
    { op: "set_font", role: "accent", font: "fraunces" },
  ]);
  assert.equal(s.brand?.looks?.now.id, "now");
  assert.equal(s.brand?.looks?.now.colors.brand, "#1f6b3a");
  assert.ok(!s.brand?.looks?.offers.some((l) => l.id === CLASSIC), "the look being tried is now, not an offer");
});

test("take it back restores the earlier state with no edits and no look", async () => {
  const t = make();
  ok(await save(t, "/look", CLASSIC));
  const back = await takeBack(t);
  ok(back);
  assert.equal((back.data as { count: number }).count, 0);
  const s = await state(t);
  assert.equal(s.draft.count, 0);
  assert.equal(s.draft.edits.length, 0);
  assert.equal(s.brand?.look, null);
  assert.equal(s.brand?.fonts.display, "outfit");
  assert.equal(s.brand?.palette.green, "#1e4fa3");
});

test("try A, then B, then take it back: A is on; take it back again: nothing", async () => {
  const t = make();
  ok(await save(t, "/look", CLASSIC));
  const second = (await state(t)).brand?.looks?.offers[1];
  assert.ok(second);
  ok(await save(t, "/look", second.id));
  const b = await state(t);
  assert.equal(b.brand?.look?.id, second.id);
  assert.equal(b.draft.count, 1);
  assert.equal(b.brand?.fonts.display, second.fonts.display);
  assert.equal(b.brand?.palette.rust, second.colors.accent);
  ok(await takeBack(t));
  const a = await state(t);
  assert.equal(a.brand?.look?.id, CLASSIC);
  assert.equal(a.draft.count, 1);
  assert.equal(a.brand?.fonts.display, "fraunces");
  assert.equal(a.brand?.palette.rust, "#9a3412");
  ok(await takeBack(t));
  const none = await state(t);
  assert.equal(none.draft.count, 0);
  assert.equal(none.brand?.look, null);
});

test("the offers hold still while a look is tried: the same looks, without the one on the page", async () => {
  const t = make();
  const first = (await state(t)).brand?.looks?.offers.map((l) => l.id) ?? [];
  assert.equal(first.length, 4);
  assert.ok(first.includes(CLASSIC));
  ok(await save(t, "/look", CLASSIC));
  const after = (await state(t)).brand?.looks?.offers.map((l) => l.id) ?? [];
  assert.equal(after.length, 4);
  assert.ok(!after.includes(CLASSIC));
  for (const id of first.filter((id) => id !== CLASSIC)) assert.ok(after.includes(id), `${id} is still offered`);
  ok(await takeBack(t));
  assert.deepEqual((await state(t)).brand?.looks?.offers.map((l) => l.id), first);
});

test("a hand edit of a color or font ends the look: each edit counts on its own", async () => {
  const t = make();
  ok(await save(t, "/look", CLASSIC));
  ok(await save(t, "/colors/accent", "#b91c1c"));
  const s = await state(t);
  assert.equal(s.brand?.look, null);
  assert.equal(s.draft.edits.length, 5);
  assert.equal(s.draft.count, 5);
  // Nothing left to take back.
  ok(await takeBack(t));
  assert.equal((await state(t)).draft.count, 5);
});

test("a look that is not offered, and a look already on, are refused in words; a fixed brand refuses with the one message", async () => {
  const t = make();
  const gone = await save(t, "/look", "classic:#123456:#9a3412");
  assert.equal(gone.isError, true);
  assert.deepEqual(problems(gone), ["That look isn't offered any more. Pick another."]);
  assert.equal((await save(t, "/look", 7)).isError, true);
  assert.equal((await save(t, "/look", "now")).isError, true);
  ok(await save(t, "/look", CLASSIC));
  assert.equal((await save(t, "/look", CLASSIC)).isError, true);
  assert.equal((await state(t)).draft.count, 1);
  const fixed = make({ config: { fixedBrand: true } });
  assert.deepEqual(problems(await save(fixed, "/look", CLASSIC)), [BRAND_FIXED_MESSAGE]);
  assert.equal((await state(fixed)).brand?.looks, null);
});

test("the review's change list starts with the look's name; a discard clears the look", async () => {
  const t = make();
  ok(await save(t, "/look", CLASSIC));
  const review = await t.editor.editReview(owner);
  ok(review);
  assert.match((review.data as EditReviewData).changeList, /^New look: Classic in forest green\n/);
  ok(await t.editor.editDiscard(owner));
  const s = await state(t);
  assert.equal(s.brand?.look, null);
  assert.equal(s.draft.count, 0);
});

test("an unreadable approved color is never in an offer, and every offer passes every pair", async () => {
  const t = make({}, { ...brandFile, approved: { brand: ["#f5e663", ...brandFile.approved.brand], accent: ["#fb923c", ...brandFile.approved.accent] } });
  const offers = (await state(t)).brand?.looks?.offers ?? [];
  assert.ok(offers.length > 0);
  for (const offer of offers) {
    assert.notEqual(offer.colors.brand, "#f5e663");
    assert.notEqual(offer.colors.accent, "#fb923c");
    assert.deepEqual(failingPairs(offer.palette), []);
  }
  assert.equal((await save(t, "/look", "classic:#f5e663:#9a3412")).isError, true);
});

describe("the demo's in-tab looks", () => {
  const file = tryItBrand(brandFile, false);
  assert.ok(file);

  /** The try-it layer run on its own, with every name it takes from the editor's script stubbed. */
  function layer() {
    const stub = (): unknown => new Proxy(function () {}, { get: (_t, key) => (key === Symbol.toPrimitive ? () => "" : stub()), set: () => true, apply: () => stub() });
    const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
    const memory = new Map<string, string>();
    const sandbox: Record<string, unknown> = {
      BOOT: { tryIt: { ai: false, turnstileSiteKey: null } },
      pagePath: "/",
      changeName,
      thisThing,
      same,
      window: { HLJudge: { judge: judgeSwatch } },
      sessionStorage: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) },
      location: { href: "https://example.test/?try-it", pathname: "/", search: "?try-it" },
      fetch: async (url: string) => (String(url) === "/_try-it/brand.json" ? { ok: true, json: async () => file } : { ok: false, json: async () => null }),
      console,
    };
    const context = vm.createContext(sandbox);
    for (let tries = 0; tries < 200; tries++) {
      try {
        vm.runInContext(`${SHARED_SCRIPT}\n${TRY_IT_SCRIPT}`, context);
        return context as Record<string, (...args: unknown[]) => unknown> & Record<string, unknown>;
      } catch (caught) {
        const named = /^(\w+) is not defined$/.exec(String((caught as { message?: unknown }).message));
        if (!named) throw caught;
        sandbox[named[1]] = stub();
      }
    }
    throw new Error("the try-it layer needed too many stubs");
  }
  const post = async (ctx: ReturnType<typeof layer>, name: string, body: unknown): Promise<Record<string, unknown>> => JSON.parse(JSON.stringify(await (ctx.api as (m: string, u: string, b: unknown) => Promise<unknown>)("POST", `/owner/edit/${name}`, body))) as Record<string, unknown>;
  const brandOf = (ctx: ReturnType<typeof layer>) => (ctx.tryBrandState as (f: unknown) => { look: { id: string } | null; colors: { brand: string }; fonts: { display: string }; looks: { offers: { id: string }[] } })(file);

  test("trying a look is one change in the tab, offers leave out the look in the tab, take it back and a hand edit end it", async () => {
    const ctx = layer();
    const tried = await post(ctx, "draft", { page: BRAND_TARGET, pointer: "/look", value: CLASSIC });
    assert.equal(tried.count, 1);
    const s = brandOf(ctx);
    assert.equal(s.look?.id, CLASSIC);
    assert.equal(s.colors.brand, "#1f6b3a");
    assert.equal(s.fonts.display, "fraunces");
    assert.ok(!s.looks.offers.some((l) => l.id === CLASSIC));
    const refused = await post(ctx, "draft", { page: BRAND_TARGET, pointer: "/look", value: "classic:#123456:#9a3412" });
    assert.equal(refused.ok, false);
    assert.equal(refused.message, "That look isn't offered any more. Pick another.");
    assert.equal((await post(ctx, "draft", { page: BRAND_TARGET, pointer: "/look", value: FRIENDLY })).count, 1);
    assert.equal((await post(ctx, "revert", { page: BRAND_TARGET, pointer: "/look" })).count, 1);
    assert.equal(brandOf(ctx).look?.id, CLASSIC);
    assert.deepEqual(bare(await post(ctx, "revert", { page: BRAND_TARGET, pointer: "/look" })), { ok: true, count: 0 });
    const back = brandOf(ctx);
    assert.equal(back.look, null);
    assert.equal(back.fonts.display, "outfit");
    await post(ctx, "draft", { page: BRAND_TARGET, pointer: "/look", value: CLASSIC });
    const hand = await post(ctx, "draft", { page: BRAND_TARGET, pointer: "/colors/accent", value: "#b91c1c" });
    assert.deepEqual(bare(hand), { ok: true, count: 5 });
    assert.equal(brandOf(ctx).look, null);
  });
});

test("tapping the look that is already on says so, and changes nothing", async () => {
  const t = make();
  ok(await save(t, "/look", CLASSIC));
  const again = await save(t, "/look", CLASSIC);
  assert.equal(again.isError, true);
  assert.match(again.text, /already on your site/);
  assert.equal((await state(t)).draft.count, 1);
});

test("the look names use the same color words as the Style screen's swatches", () => {
  const table = /var COLOR_WORDS = (\{[^}]+\})/.exec(EDIT_SCRIPT);
  assert.ok(table, "the Style screen's color words are found");
  const words = new Function(`return ${table[1]};`)() as Record<string, string>;
  for (const [hex, word] of Object.entries(words)) assert.equal(lookColorWord(hex), word, hex);
});
