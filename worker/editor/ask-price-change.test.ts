// Bulk price asks (catalog editing, PR 3, spec B1 to B3, Q1, Q5) with the fake AI: size_up's `price_change` is checked by the Worker against the draft's
// own tables, said back in the Worker's words with the count, and Build applies it with the chat tool's scaling as one step of history, with no plan call.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { SIZE_TOOL } from "./edit-mode/ask/contract.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { planPriceChange, parsePriceChange } from "./edit-mode/price-change.ts";
import { accessToken, makeOwnerRig, RIG_SITE, toolReply, type OwnerRig } from "./edit-mode-rig.ts";
import { GitHubError } from "./github.ts";
import { seedFiles } from "./test-support.ts";

const PRICING_KEY = "settings:pricing";
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const settings = {
  itemWord: { singular: "design", plural: "designs" },
  filters: [{ id: "type", name: "Type", values: [{ id: "ring", label: "Ring" }, { id: "band", label: "Band" }] }],
};
const group = (ids: [string, string] = ["14k-gold", "18k-gold"]) => [{ id: "metal", name: "Metal", choices: [{ id: ids[0], label: "14K gold", add: 400 }, { id: ids[1], label: "18K gold", add: 800 }] }];
const pricing = {
  currency: "USD",
  rounding: 5,
  spread: 0,
  note: "Prices are estimates. I confirm the final price after we talk.",
  groups: group(),
  perPerson: null,
  exact: { "plain-band": { metal: { "14k-gold": 1000, "18k-gold": 1500 } } },
  amounts: { "oval-halo-ring": { metal: { "14k-gold": 100, "18k-gold": 255 } } },
};
const piece = (name: string, order: number, extra: Record<string, unknown> = {}) => ({
  status: "live",
  name,
  photos: [{ src: `/images/${name.toLowerCase().replace(/ /g, "-")}.webp`, alt: `The ${name.toLowerCase()} on a white cloth` }],
  description: `A ${name.toLowerCase()}, made to order.`,
  filters: { type: ["ring"] },
  price: { low: 1200, high: 1800 },
  options: ["metal"],
  order,
  ...extra,
});
const base: Record<string, Record<string, unknown>> = {
  "oval-halo-ring": piece("Oval halo ring", 1),
  "plain-band": piece("Plain band", 2, { price: { low: 400, high: 600 }, filters: { type: ["band"] } }),
  "slim-band": piece("Slim band", 5, { price: { low: 300, high: 500 }, filters: { type: ["band"] }, options: [] }),
  "stacking-ring": piece("Stacking ring", 3, { price: "ask", options: [] }),
  "retired-ring": piece("Retired ring", 4, { status: "archived" }),
};
const rings = (count: number): Record<string, Record<string, unknown>> => Object.fromEntries(Array.from({ length: count }, (_, i) => [`ring-number-${i + 1}`, piece(`Ring number ${i + 1}`, 10 + i)]));

function sitePages(extra: Record<string, Record<string, unknown>> = {}, table: unknown = pricing): Record<string, string> {
  const out: Record<string, string> = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/")));
  out["src/content/catalog.json"] = json(settings);
  out["src/content/pricing.json"] = json(table);
  for (const [slug, item] of Object.entries({ ...base, ...extra })) {
    out[`src/content/collections/catalog/${slug}.json`] = json(item);
    for (const { src } of item.photos as { src: string }[]) {
      out[`public${src}`] = "image-bytes";
      out[`public${src.replace(/\.webp$/, "-card.webp")}`] = "card-bytes";
    }
  }
  out["src/content/pages/catalog.json"] = json({
    path: "/catalog",
    title: "Catalog",
    description: "Designs made to order.",
    status: "live",
    menu: { label: "Catalog", order: 15, places: ["header"] },
    blocks: [{ type: "hero", content: { title: "The catalog" } }, { type: "catalog", content: { heading: "Designs" } }],
  });
  return out;
}

const rig = (extra: Record<string, Record<string, unknown>> = {}, options: { catalog?: boolean; credits?: number } = {}) =>
  makeOwnerRig(sitePages(extra), { ai: { monthlyCredits: options.credits ?? 100 }, site: { catalog: options.catalog ?? true }, strictKv: true });
const headers = async (extra: Record<string, string> = {}) => ({ "Cf-Access-Jwt-Assertion": await accessToken(), ...extra });
async function post<T>(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: T }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: await headers({ origin: RIG_SITE, "content-type": "application/json" }), body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as T };
}
const ask = (r: OwnerRig, words = "raise 14K gold by 5%") => {
  r.clock.advance(61_000);
  return post<AskAnswer>(r, "/owner/edit/ask", { page: "/catalog", block: null, ask: words });
};
const build = (r: OwnerRig) => {
  r.clock.advance(61_000);
  return post<AskAnswer & { history?: { undo: string | null } }>(r, "/owner/edit/ask/build", {});
};
const state = async (r: OwnerRig): Promise<EditStateData> => {
  const result = await r.t.editor.editState({ email: "owner@example.test" }, "/catalog", []);
  assert.ok(result.data, result.text);
  return result.data;
};
const draftValue = async (r: OwnerRig, page: string, pointer: string): Promise<unknown> => (await state(r)).draft.edits.find((edit) => edit.page === page && edit.pointer === pointer)?.value;
const sizeUp = (price_change: unknown, extra: Record<string, unknown> = {}) =>
  toolReply(SIZE_TOOL, { size: "medium", understood: ["You want 14K gold to cost more."], needs: "", pages: [], photos: [], huston_part: "", reach: "page", price_change, ...extra });
const choice = (percent = 5, id = "14k-gold") => ({ target: "choice", group: "metal", choice: id, percent, filter: null, value: null });
const basePrice = (percent: number, filter: string | null = null, value: string | null = null) => ({ target: "base", group: null, choice: null, percent, filter, value });
const LINE_CHOICE = "14K gold: up 5%, on its added amounts and exact prices";

test("a choice change is said back in the Worker's lines with the count, Build applies it with no plan call, and Undo takes it back", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp(choice()));
  const said = await ask(r);
  assert.equal(said.body.outcome, "say-back");
  assert.deepEqual(said.body.understood, [LINE_CHOICE, "This changes the price of 2 designs."]);
  assert.equal(said.body.credits?.left, 99);
  assert.equal((await state(r)).draft.count, 0, "nothing changes before Build");

  const done = await build(r);
  assert.equal(done.body.outcome, "done", done.body.message);
  assert.equal(done.body.message, "Changed: 14K gold prices up 5%, not yet published.");
  assert.equal(done.body.credits?.left, 95, "a medium build, 5 in all");
  assert.equal(r.requests.length, 1, "only the first call: no plan call");
  assert.deepEqual(done.body.tour, [{ page: "/catalog", label: "14K gold prices up 5%" }]);

  const groups = (await draftValue(r, PRICING_KEY, "/groups")) as ReturnType<typeof group>;
  assert.deepEqual(groups[0].choices.map((c) => [c.id, "add" in c ? c.add : null]), [["14k-gold", 420], ["18k-gold", 800]]);
  assert.deepEqual(await draftValue(r, PRICING_KEY, "/exact"), { "plain-band": { metal: { "14k-gold": 1050, "18k-gold": 1500 } } });
  assert.deepEqual(await draftValue(r, PRICING_KEY, "/amounts"), { "oval-halo-ring": { metal: { "14k-gold": 105, "18k-gold": 255 } } });
  const after = await state(r);
  assert.equal(after.history.undo, "14K gold prices up 5%");
  assert.equal(after.draft.count, 3, "groups, exact prices and added amounts");

  assert.equal((await post<{ ok: boolean }>(r, "/owner/edit/history", { action: "undo" })).body.ok, true);
  assert.equal((await state(r)).draft.count, 0);
});

test("whole units on the template: an added amount of 255 up 5% is 268", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp(choice(5, "18k-gold")));
  await ask(r);
  assert.equal((await build(r)).body.outcome, "done");
  assert.deepEqual(await draftValue(r, PRICING_KEY, "/amounts"), { "oval-halo-ring": { metal: { "14k-gold": 100, "18k-gold": 268 } } });
  const groups = (await draftValue(r, PRICING_KEY, "/groups")) as ReturnType<typeof group>;
  assert.equal("add" in groups[0].choices[1] ? groups[0].choices[1].add : null, 840);
});

test("a base change with a filter value changes only those pieces, and says the filter in the line", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp(basePrice(10, "type", "band"), { understood: ["You want band prices up."] }));
  const said = await ask(r, "raise band prices by 10%");
  assert.deepEqual(said.body.understood, ["Every design's base price (Type: Band): up 10%", "This changes the price of 1 design."]);
  const done = await build(r);
  assert.equal(done.body.outcome, "done", done.body.message);
  assert.equal(done.body.message, "Changed: design base prices (Type: Band) up 10%, not yet published.");
  assert.deepEqual(await draftValue(r, "item:catalog/plain-band", "/price"), { low: 440, high: 660 });
  assert.deepEqual(await draftValue(r, "item:catalog/slim-band", "/price"), { low: 330, high: 550 });
  assert.equal(await draftValue(r, "item:catalog/oval-halo-ring", "/price"), undefined);
  assert.equal((await state(r)).draft.count, 2);
  assert.deepEqual(done.body.tour, [{ page: "/catalog", label: "Plain band's base price" }, { page: "/catalog", label: "Slim band's base price" }]);
});

test("a base change over 10 pieces is offered to Huston Logic and nothing changes; exactly 10 is built here", async () => {
  const r = await rig(rings(9));
  r.queue.push(() => sizeUp(basePrice(5)));
  const big = await ask(r, "raise every price by 5%");
  assert.equal(big.body.outcome, "big", "oval halo, plain band, slim band and 9 rings are 12 base prices");
  assert.equal(big.body.message, "One publish can change at most 10 designs' own prices, so Huston Logic will make this change for you.");
  assert.deepEqual(big.body.understood, ["Every design's base price: up 5%", "This changes the base price of 12 designs."]);
  assert.equal((await state(r)).draft.count, 0);
  assert.equal(big.body.credits?.left, 99, "only the first ask");
  // The held write-up is what Send posts to Huston Logic.
  const sent = await post<{ ok: boolean; message: string }>(r, "/owner/edit/ask/send", {});
  assert.notEqual(sent.status, 400, "a write-up is waiting for Send");

  const ten = await rig(rings(7));
  ten.queue.push(() => sizeUp(basePrice(5)));
  const fits = await ask(ten, "raise every price by 5%");
  assert.equal(fits.body.outcome, "say-back", "10 pieces is within one publish");
  assert.equal((await build(ten)).body.outcome, "done");
  assert.equal((await state(ten)).draft.count, 10);
});

const REJECTED = /^I couldn't make that price change: .+\. You can change prices on the Prices screen\.$/;

test("a price change the Worker cannot make is told in one plain line, spends only the first credit and offers no Build", async () => {
  for (const bad of [{ ...choice(), group: "stones" }, choice(5, "silver"), basePrice(5, "colour", "red"), basePrice(5, "type", "bracelet"), basePrice(5, "type", null), choice(150), choice(-60), choice(0), choice(1.234), { ...choice(), extra: 1 }, "up 5%"]) {
    const r = await rig();
    r.queue.push(() => sizeUp(bad));
    const said = await ask(r);
    assert.equal(said.body.outcome, "unusable", JSON.stringify(bad));
    assert.match(said.body.message, REJECTED, JSON.stringify(bad));
    assert.equal(said.body.credits?.left, 99);
    assert.equal((await build(r)).status, 400, "no say-back is held");
  }
  const unknown = await rig();
  unknown.queue.push(() => sizeUp({ ...choice(), group: "stones" }));
  assert.equal((await ask(unknown)).body.message, "I couldn't make that price change: There is no choice 14k-gold in stones. You can change prices on the Prices screen.");
});

test("the percent must be a number the owner typed, for a raise or a lowering; page words cannot choose one", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp(choice(7)));
  const said = await ask(r, "raise 14K gold by 5%");
  assert.equal(said.body.outcome, "unusable");
  assert.equal(said.body.message, "I couldn't make that price change: the percent has to be a number you typed in your ask. You can change prices on the Prices screen.");
  for (const [words, percent] of [["lower 14K gold by 10 percent", -10], ["raise 14K gold by 2.5%", 2.5], ["14K gold 5", 5]] as const) {
    const ok = await rig();
    ok.queue.push(() => sizeUp(choice(percent)));
    assert.equal((await ask(ok, words)).body.outcome, "say-back", words);
  }
  const wrongSign = await rig();
  wrongSign.queue.push(() => sizeUp(choice(-5)));
  assert.equal((await ask(wrongSign, "raise 14K gold by 15%")).body.outcome, "unusable", "15 is not 5");
});

test("a mixed ask says only the price change is built, and keeps the Huston Logic part on offer", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp(choice(), { huston_part: "Taking payments" }));
  const said = await ask(r);
  assert.deepEqual(said.body.understood, [LINE_CHOICE, "This changes the price of 2 designs.", "Only the price change is built here."]);
  assert.equal(said.body.hustonPart, "Taking payments");
  const done = await build(r);
  assert.equal(done.body.outcome, "done");
  assert.equal(done.body.hustonPart, "Taking payments");
  const sent = await post<{ ok: boolean }>(r, "/owner/edit/ask/send", {});
  assert.equal(sent.body.ok, true, "the Send offer is still held");
  const photos = await rig();
  photos.queue.push(() => sizeUp(choice(), { pages: ["/about-us"] }));
  assert.ok((await ask(photos)).body.understood?.includes("Only the price change is built here."));
  const plain = await rig();
  plain.queue.push(() => sizeUp(choice()));
  assert.ok(!(await ask(plain)).body.understood?.includes("Only the price change is built here."));
});

test("a failed first Build leaves the say-back with its price change, and the second Build still applies it", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp(choice()));
  await ask(r);
  // A tree is read once per editor (its sha never changes), so GitHub going down shows at the head of main, which is read every time.
  const head = r.t.github.headOfMain.bind(r.t.github);
  r.t.github.headOfMain = async () => {
    throw new GitHubError(503, "read branch");
  };
  const down = await build(r);
  assert.equal(down.body.outcome, "unavailable");
  assert.equal(down.body.credits?.left, 99);
  r.t.github.headOfMain = head;
  const built = await build(r);
  assert.equal(built.body.outcome, "done", JSON.stringify(built.body));
  assert.equal(built.body.credits?.left, 95);
  assert.equal(r.requests.length, 1, "never a plan call");
  assert.equal((await state(r)).draft.count, 3);
});

test("a base change that grew past 10 pieces before Build is told with the over-10 words, not a blank refusal", async () => {
  const r = await rig(rings(7));
  r.queue.push(() => sizeUp(basePrice(5)));
  assert.equal((await ask(r, "raise every price by 5%")).body.outcome, "say-back");
  const made = await r.t.editor.catalogNew({ email: "owner@example.test" }, { name: "Extra one", description: "A design.", photo: { src: "/images/plain-band.webp", alt: "A band on cloth" }, price: { low: 300, high: 400 } });
  assert.equal(made.isError, undefined, made.text);
  const done = await build(r);
  assert.equal(done.body.outcome, "refused");
  assert.equal(done.body.message, "One publish can change at most 10 designs' own prices, so Huston Logic will make this change for you.");
});

test("10 or more prices adds the warning line after the count", async () => {
  const r = await rig(rings(9));
  r.queue.push(() => sizeUp(choice()));
  const said = await ask(r);
  assert.deepEqual(said.body.understood, [LINE_CHOICE, "This changes the price of 11 designs.", "That's a lot of prices. Look at the preview before you publish."]);
  const few = await rig(rings(7));
  few.queue.push(() => sizeUp(choice()));
  assert.deepEqual((await ask(few)).body.understood, [LINE_CHOICE, "This changes the price of 9 designs."]);
});

test("Cancel spends only the first credit and changes nothing", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp(choice()));
  const said = await ask(r);
  assert.equal(said.body.credits?.left, 99);
  const cancelled = await post<{ ok: boolean }>(r, "/owner/edit/ask/cancel", {});
  assert.equal(cancelled.body.ok, true);
  assert.equal((await state(r)).draft.count, 0);
  const again = await build(r);
  assert.equal(again.status, 400, "the say-back is gone");
  assert.equal(r.requests.length, 1);
});

test("a change the draft no longer allows at Build ends like an unusable plan: the extra asks are kept, the reason is in words", async () => {
  const r = await rig();
  r.queue.push(() => sizeUp(choice(5, "18k-gold")));
  await ask(r);
  // The owner renames the 18K choice before pressing Build, so the held change names a choice that is gone.
  const renamed = await r.t.editor.catalogSave({ email: "owner@example.test" }, {
    edits: [
      { page: PRICING_KEY, pointer: "/groups", value: group(["14k-gold", "platinum"]) },
      { page: PRICING_KEY, pointer: "/exact", value: { "plain-band": { metal: { "14k-gold": 1000, platinum: 1500 } } } },
      { page: PRICING_KEY, pointer: "/amounts", value: { "oval-halo-ring": { metal: { "14k-gold": 100, platinum: 255 } } } },
    ],
  });
  assert.equal(renamed.isError, undefined, renamed.text);
  const done = await build(r);
  assert.equal(done.body.outcome, "refused");
  assert.match(done.body.message, /can't be made as asked, so nothing changed/);
  assert.equal(done.body.credits?.left, 95);
  assert.equal(r.requests.length, 1);
  assert.equal((await state(r)).draft.count, 3, "only the owner's own rename is in the draft");
});

test("a big job that carries a price_change with nothing in it is only a big job; a percent written as text is the number", async () => {
  for (const nothing of [{}, { target: "none" }, { percent: 0, group: "" }, { target: null, percent: null }]) {
    const r = await rig();
    r.queue.push(() => sizeUp(nothing));
    const said = await ask(r);
    assert.deepEqual([said.body.outcome, said.body.understood], ["say-back", ["You want 14K gold to cost more."]], JSON.stringify(nothing));
  }
  const r = await rig();
  r.queue.push(() => sizeUp({ target: "choice", group: "metal", choice: "14k-gold", percent: "5" }));
  const priced = await ask(r);
  assert.equal(priced.body.outcome, "say-back", priced.body.message);
  assert.notDeepEqual(priced.body.understood, ["You want 14K gold to cost more."], "the Worker's own lines, for the change it checked");
});

test("with catalog editing off price_change is not offered, not described, and ignored if sent", async () => {
  const off = await rig({}, { catalog: false });
  off.queue.push(() => sizeUp(choice()));
  const said = await ask(off);
  assert.equal(said.body.outcome, "unusable", "as before this change: a size_up with an extra key was not usable");
  const request = off.requests[0] as { system: { text: string }[]; tools: { name: string; input_schema: { properties: Record<string, unknown>; required: string[] } }[]; messages: { content: string }[] };
  const sizeTool = request.tools.find((tool) => tool.name === SIZE_TOOL);
  assert.ok(sizeTool);
  assert.equal("price_change" in sizeTool.input_schema.properties, false);
  assert.equal(sizeTool.input_schema.required.includes("price_change"), false);
  assert.doesNotMatch(request.system[0].text, /catalog_prices/);
  assert.doesNotMatch(String(request.messages[0].content), /catalog_prices/);

  const on = await rig();
  on.queue.push(() => sizeUp(null));
  await ask(on);
  const asked = on.requests[0] as typeof request;
  const tool = asked.tools.find((entry) => entry.name === SIZE_TOOL);
  assert.ok(tool && "price_change" in tool.input_schema.properties && tool.input_schema.required.includes("price_change"));
  assert.match(asked.system[0].text, /<catalog_prices>/);
  const ids = /<catalog_prices>(.*?)<\/catalog_prices>/s.exec(String(asked.messages[0].content))?.[1] ?? "";
  assert.deepEqual(JSON.parse(ids), {
    itemWord: settings.itemWord,
    groups: [{ id: "metal", name: "Metal", choices: [{ id: "14k-gold", label: "14K gold" }, { id: "18k-gold", label: "18K gold" }] }],
    filters: [{ id: "type", name: "Type", values: [{ id: "ring", label: "Ring" }, { id: "band", label: "Band" }] }],
  });
});

test("cents: a client table whose own check accepts them keeps whole cents on added amounts, and exact prices stay whole", () => {
  const table = { ...pricing, amounts: { "oval-halo-ring": { metal: { "14k-gold": 100.25, "18k-gold": 255.5 } } }, exact: { "plain-band": { metal: { "14k-gold": 1000, "18k-gold": 1500 } } } };
  const pieces = [{ slug: "oval-halo-ring", name: "Oval halo ring", price: { low: 1200, high: 1800 }, filters: {} }];
  const change = parsePriceChange({ target: "choice", group: "metal", choice: "14k-gold", percent: 5 });
  assert.ok(change);
  const accepts = planPriceChange(change, { pricing: table, settings, pieces, validate: () => [] });
  assert.ok(accepts.ok);
  assert.deepEqual(accepts.plan.edits.find((edit) => edit.pointer === "/amounts")?.value, { "oval-halo-ring": { metal: { "14k-gold": 105.26, "18k-gold": 255.5 } } });
  assert.deepEqual(accepts.plan.edits.find((edit) => edit.pointer === "/exact")?.value, { "plain-band": { metal: { "14k-gold": 1050, "18k-gold": 1500 } } });
  // The template's own check refuses a fractional amount, so the same table steps in whole units.
  const whole = planPriceChange(change, { pricing: { ...table, amounts: { "oval-halo-ring": { metal: { "14k-gold": 100, "18k-gold": 255 } } } }, settings, pieces });
  assert.ok(whole.ok);
  assert.deepEqual(whole.plan.edits.find((edit) => edit.pointer === "/amounts")?.value, { "oval-halo-ring": { metal: { "14k-gold": 105, "18k-gold": 255 } } });
  // A base price stays in whole units even where added amounts may have cents (a piece's price is a whole-number range).
  const basePlan = planPriceChange({ target: "base", percent: 5 }, { pricing: table, settings, pieces: [{ slug: "a", name: "A", price: { low: 999, high: 1205 }, filters: {} }], validate: () => [] });
  assert.ok(basePlan.ok);
  assert.deepEqual(basePlan.plan.edits, [{ page: "item:catalog/a", pointer: "/price", value: { low: 1049, high: 1265 } }]);
});
