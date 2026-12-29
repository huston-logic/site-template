import { expect, test } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { notAnOwnersWord } from "../../worker/editor/step-names";

// What the demo calls its steps (Undo, Redo) and its rows (Your changes), over every kind of change a visitor can make on the sample page
// and in the example catalog, and each one's Take back: an owner's words, never a file's name, an address or a key. The requests are the
// ones the sheet sends, made to the demo's own answering layer. The owner's editor is held to the same by the busy owner
// (worker/editor/busy-owner.test.ts).

const SAMPLE = "/blocks/sample";
interface Said {
  what: string;
  text: string;
}

test("every step and row of the demo is named in an owner's words", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Words, not layout: once is enough.");
  await page.route("**/_try-it/editor.js", async (route) => {
    const response = await route.fetch();
    const script = await response.text();
    const end = script.lastIndexOf("})();");
    await route.fulfill({ response, body: `${script.slice(0, end)}window.__demo = { api: api, rows: tryRows, labels: tryLabels };\n${script.slice(end)}` });
  });
  await page.goto(`${SAMPLE}?try-it`);
  await page.getByRole("region", { name: "Edit mode demo" }).waitFor();

  const { said, refused, kinds } = await page.evaluate(async (path) => {
    type Json = Record<string, unknown>;
    interface Field { pointer: string; kind: string; value: unknown; max?: number }
    interface Row { text: string; where: string; back: { route: string; body: Json } | null }
    interface State {
      page: { blocks: { index: number; fields: Field[] }[] };
      layout: { entries: { key: string; keep?: string | null; dup?: string | null; down?: string | null; hidden: boolean }[] };
      lists: { block: number; pointer: string; live: number; canAdd: boolean; canRemove: boolean; row?: boolean }[];
      docs: { key: string; fields: Field[] }[];
      menuPages: { path: string }[];
    }
    const demo = (window as unknown as { __demo: { api: (method: string, url: string, body?: unknown) => Promise<Json>; rows: () => Row[]; labels: () => { undo: string | null; redo: string | null } } }).__demo;
    const said: { what: string; text: string }[] = [];
    const refused: string[] = [];
    const kinds = new Set<string>();
    const read = (what: string): void => {
      const { undo, redo } = demo.labels();
      for (const text of [undo, redo]) if (text !== null) said.push({ what, text });
      for (const row of demo.rows()) said.push({ what: `row after ${what}`, text: row.text.split(":")[0] }, { what: `where after ${what}`, text: row.where });
    };
    const send = async (what: string, name: string, body: Json): Promise<Json | null> => {
      const answer = await demo.api("POST", `/owner/edit/${name}`, body);
      if (answer.ok === false) {
        refused.push(`${what}: ${String(answer.message)}`);
        return null;
      }
      kinds.add(what.split(" ")[0]);
      read(what);
      return answer;
    };
    /** Takes back every row, each undone again, then starts afresh. */
    const takeAllBack = async (): Promise<void> => {
      for (const row of demo.rows()) {
        if (row.back === null || !(await send(`take-back ${row.back.route} ${row.text}`, row.back.route, row.back.body))) continue;
        await demo.api("POST", "/owner/edit/history", { action: "undo" });
        read(`undoing the take back of ${row.text}`);
      }
      // What a page reload after Discard would do for the parts of the page: every step undone.
      while ((await demo.api("POST", "/owner/edit/history", { action: "undo" })).ok !== false) read("undoing everything");
      await demo.api("POST", "/owner/edit/discard", {});
    };
    const docsOnPage = [...new Set([...document.querySelectorAll("[data-hl-doc]")].map((node) => node.getAttribute("data-hl-doc") ?? ""))];
    const state = (await demo.api("GET", `/owner/edit/state?path=${encodeURIComponent(path)}&docs=${encodeURIComponent(docsOnPage.join(","))}`)) as unknown as State;
    const items = docsOnPage.filter((key) => key.startsWith("item:"));
    const draft = (what: string, target: string, pointer: string, value: unknown, more: Json = {}) => send(what, "draft", { page: target, pointer, value, ...more });
    const layout = (what: string, body: Json) => send(what, "layout", { page: path, ...body });
    const day = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
    const changed = (field: Field): unknown => (/^\/(start|end)$/.test(field.pointer) ? `${day}T${field.pointer === "/start" ? "10" : "12"}:00` : (field.kind === "image" ? { ...(field.value as Json), alt: "Another description of it" } : field.kind === "date" ? day : "Something new here"));

    // Words, photos and dates of the page.
    for (const block of state.page.blocks) for (const field of block.fields.slice(0, 6)) await draft("field", path, `/blocks/${block.index}/content${field.pointer}`, changed(field));
    await takeAllBack();

    // Parts of the page: hidden, looks, moved, copied, taken out and put back.
    for (const entry of state.layout.entries) await draft("hide", path, `/blocks/${entry.key}/hidden`, true);
    await draft("design", path, "/blocks/1/variant", "plain");
    await takeAllBack();
    for (const entry of state.layout.entries.slice(1, 6)) {
      await layout("move", { action: "move", block: entry.key, direction: "down" });
      await layout("duplicate", { action: "duplicate", block: entry.key });
      if (!entry.keep && (await layout("remove", { action: "remove", block: entry.key }))) await layout("restore", { action: "restore", block: entry.key });
      if (!entry.keep) await layout("remove", { action: "remove", block: entry.key });
    }
    await takeAllBack();

    // Lists.
    for (const list of state.lists.filter((one) => one.live > 1)) {
      const at = { block: list.block, list: list.pointer };
      await draft("hide-item", path, `/blocks/${list.block}/content${list.pointer}/0/hidden`, true);
      await layout("move-item", { action: "move-item", ...at, index: 0, direction: "down" });
      await layout("reset-order", { action: "reset-order", ...at });
      await layout("duplicate-item", { action: "duplicate-item", ...at, index: 0 });
      if (await layout("remove-item", { action: "remove-item", ...at, index: 1 })) await layout("restore-item", { action: "restore-item", ...at, index: 1 });
      await layout("add-item", { action: "add-item", ...at });
      await takeAllBack();
    }
    const row = state.lists.find((list) => list.row === true && list.canAdd);
    if (row) await layout("add-button", { action: "add-item", block: row.block, list: row.pointer, content: { action: { kind: "link", label: "See the prices", href: path } } });
    await takeAllBack();

    // Items: every kind the page shows.
    for (const kind of [...new Set(items.map((key) => key.split(":")[1].split("/")[0]))]) {
      const key = items.find((one) => one.startsWith(`item:${kind}/`)) ?? "";
      const doc = state.docs.find((one) => one.key === key);
      for (const field of doc?.fields ?? []) await draft("item", key, field.pointer, changed(field), { consent: true });
      await takeAllBack();
      const slug = key.slice("item:".length);
      await layout("duplicate-doc", { action: "duplicate-doc", item: slug, consent: true });
      if (await layout("remove-doc", { action: "remove-doc", item: slug })) await layout("restore-doc", { action: "restore-doc", item: slug });
      await layout("remove-doc", { action: "remove-doc", item: slug });
      await takeAllBack();
    }
    const added = await layout("add-doc", { action: "add-doc", kind: "team", values: { name: "Robin Baker", role: "Pastry" } });
    if (added) await layout("change-doc", { action: "change-doc", key: added.item, values: { name: "Robin B. Baker", role: "Bread" } });
    if (added) await layout("remove-doc", { action: "remove-doc", item: added.item });
    await takeAllBack();

    // The settings: brand, business, announcement, voice, menu and what Google shows.
    await draft("brand", "settings:brand", "/look", "classic:#1f6b3a:#9a3412");
    await draft("brand", "settings:brand", "/fonts/display", "manrope");
    await draft("brand", "settings:brand", "/colors/accent", "#1f6b3a");
    await takeAllBack();
    for (const [pointer, value] of [["/name", "The Corner Bakery"], ["/phone", "(555) 010-0199"], ["/hoursNote", "Ring the bell"], ["/serviceArea", "Sample City"], ["/social", []]] as [string, unknown][]) await draft("business", "settings:business", pointer, value);
    await draft("voice", "settings:voice", "/tone", "Warm and short");
    await draft("notice", "settings:notice", "/text", "Closed for a week");
    await draft("notice", "settings:notice", "/endsOn", day);
    await takeAllBack();
    await send("closure", "closure", { entry: { from: day, to: day, closed: true } });
    await takeAllBack();
    await draft("google", path, "/title", "Example Bakery, bread and cakes");
    await draft("google", path, "/description", "Fresh bread and cakes baked every morning on Example Street in Sample City.");
    await draft("menu", path, "/menu/label", "Start");
    await draft("menu", path, "/menu", null);
    await takeAllBack();

    // A new page.
    const made = await send("page", "page", { name: "Classes and evenings", title: "Classes and evenings at the bakery", description: "What we teach in the evenings, when, and how to keep a place at the table.", menu: true });
    if (made) await send("page-drop", "page/drop", { path: made.path });
    await takeAllBack();

    // The example catalog.
    const catalog = (await demo.api("GET", "/owner/edit/catalog")) as { pieces: { slug: string }[] };
    const [piece, other] = catalog.pieces.map((one) => one.slug);
    await draft("piece", `item:catalog/${piece}`, "/name", "The tall one");
    await draft("piece", `item:catalog/${piece}`, "/description", "Tall, blue and heavy.");
    await draft("piece", `item:catalog/${other}`, "/available", false);
    await send("piece-status", "catalog/status", { slug: other, status: "archived" });
    await send("prices", "catalog/save", { edits: [{ page: `item:catalog/${piece}`, pointer: "/price", value: { low: 100, high: 200 } }], slug: piece });
    await send("prices", "catalog/save", { edits: [{ page: "settings:pricing", pointer: "/rounding", value: 10 }] });
    await takeAllBack();
    return { said, refused, kinds: [...kinds].sort() };
  }, SAMPLE);

  const odd = [...new Set((said as Said[]).flatMap(({ what, text }) => {
    const word = notAnOwnersWord(text);
    return word === null ? [] : [`${what}: "${text}" says "${word}"`];
  }))];
  expect(odd).toEqual([]);
  // Nothing above may quietly stop being tried.
  const fixed = [...(siteConfig.fixedMenu ? ["menu"] : []), ...(siteConfig.fixedBrand ? ["brand"] : [])];
  expect(kinds, refused.join("\n")).toEqual([
    "add-button", "add-doc", "add-item", "brand", "business", "change-doc", "closure", "design", "duplicate", "duplicate-doc", "duplicate-item", "field", "google", "hide", "hide-item", "item", "menu", "move", "move-item",
    "notice", "page", "page-drop", "piece", "piece-status", "prices", "remove", "remove-doc", "remove-item", "reset-order", "restore", "restore-doc", "restore-item", "take-back", "voice",
  ].filter((kind) => !fixed.includes(kind)));
});
