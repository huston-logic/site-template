// How the busy owner does each thing on the list of abilities (src/edit-mode/abilities.ts). Every recipe reads what the editor offers on a
// page (its state answer) and uses all of it, so a site's own sections, lists and pages are covered without being named here.
import { siteConfig } from "../../../site.config.ts";
import { registry } from "../../../src/blocks/definitions.ts";
import { ITEM_ADD } from "../../../src/edit-mode/item-forms.ts";
import { VOICE_KEYS, VOICE_MAX } from "../../../src/settings/voice-keys.ts";
import { SOCIAL_NETWORKS, WEEKDAYS } from "../../../src/settings/business-facts.ts";
import { NOTICE_MAX } from "../../../src/settings/notice.ts";
import { MAX_DOC_KEYS, itemKey } from "../../../src/edit-mode/doc-fields.ts";
import { ALT_MAX } from "../../../src/edit-mode/fields.ts";
import { NEW_SPOT } from "../../../src/edit-mode/spots.ts";
import type { NewItemField } from "../../../src/edit-mode/new-item.ts";
import type { EditorField, SectionChoice } from "../edit-mode/drafts.ts";
import type { PlaceKind } from "../edit-mode/own-rules.ts";
import { tapKeyOf } from "../edit-mode/tap-keys.ts";
import type { ListView } from "../edit-mode/lists.ts";
import type { Player } from "./player.ts";
import { altWords, priceWords, wordsFor } from "./words.ts";

export type Recipe = (player: Player) => Promise<void>;

const BUTTON_TEXT = ": button text";
const isButton = (field: { label: string }): boolean => field.label.endsWith(BUTTON_TEXT);
/** A page takes at most this many sections (src/blocks/validate.ts MAX_BLOCKS). */
const SECTIONS_MAX = 20;

/** Words as long as the field takes them. */
function longWords(player: Player, field: { word?: string; max?: number; min?: number; format?: readonly string[] }): string {
  const max = field.max ?? 60;
  return field.word === "Price" ? priceWords(max) : wordsFor(player.seed(), max, { min: field.min, bold: field.format?.includes("bold"), long: true });
}

/** Every field the page's own sections offer, with the full pointer a tap sends (in the quick stage, a few of each design's). */
async function fieldsOn(player: Player, path: string): Promise<(EditorField & { at: string })[]> {
  const { blocks } = await player.outline(path);
  return blocks.flatMap((block) => block.fields.map((field) => ({ ...field, at: `/blocks/${block.index}/content${field.pointer}` })).filter((field) => player.worth(`${block.type} ${field.kind} ${field.pointer.replace(/\/\d+(?=\/|$)/g, "/*")}`)));
}

/** Every text at its longest, every day filled in; then, on each page, one heading given the words of another. */
const words: Recipe = async (player) => {
  for (const path of player.pages()) {
    for (const field of await fieldsOn(player, path)) {
      if (field.kind === "text") await player.set(path, field.at, isButton(field) ? wordsFor(player.seed(), field.max) : longWords(player, field), { kind: "text" });
      if (field.kind === "date") await player.set(path, field.at, player.day(60), { kind: "date" });
      if (field.kind === "datetime") await player.set(path, field.at, `${player.day(60)}T18:30`, { kind: "datetime" });
    }
  }
  for (const path of player.pages()) {
    const headings = (await player.outline(path)).blocks.flatMap((block) => block.fields.flatMap((field) => (field.kind === "text" && field.pointer === "/heading" ? [{ ...field, at: `/blocks/${block.index}/content/heading` }] : [])));
    const [first, last] = [headings[0], headings[headings.length - 1]];
    if (first && last && first !== last) for (const { at } of [first, last]) await player.set(path, at, "The same words twice", { kind: "text" });
  }
};

/** Every line that may be left out, left out. */
const emptied: Recipe = async (player) => {
  for (const path of player.pages()) {
    for (const field of await fieldsOn(player, path)) {
      if (field.required) continue;
      if (field.kind === "text" && field.value !== "") await player.set(path, field.at, "", { kind: "text" });
      if ((field.kind === "date" || field.kind === "datetime") && typeof field.value === "string") await player.set(path, field.at, null, { kind: field.kind });
    }
  }
};

/** Every photo swapped for one of the owner's own. */
const photos: Recipe = async (player) => {
  for (const path of player.pages()) {
    for (const field of await fieldsOn(player, path)) {
      if (field.kind === "image") await player.set(path, field.at, { src: await player.photo(), alt: altWords(player.seed(), ALT_MAX), focus: "top" }, { kind: "image" });
    }
  }
};

/** Every button sent somewhere else, one kind of place after another, and drawn in each look. */
const buttons: Recipe = async (player) => {
  const pages = player.pages();
  const other = pages[1] ?? "/";
  const places = ["https://www.example.com/tickets?day=friday", other, "tel:+13035550142", "mailto:hello@example.com", ...(player.allow.bookingLink ? ["@booking"] : [])];
  const looks = ["link", "button", ""];
  let turn = 0;
  for (const path of pages) {
    for (const field of (await fieldsOn(player, path)).filter(isButton)) {
      const action = field.at.slice(0, -"/label".length);
      await player.set(path, `${action}/href`, places[turn % places.length]);
      await player.set(path, `${action}/style`, looks[turn % looks.length]);
      turn += 1;
    }
  }
};

interface Place {
  kind: PlaceKind;
  to: () => Promise<{ href: string }> | { href: string } | { spot: { page: string; block: number } };
}
/** One of every kind of place this site has for a button or a link in words. */
async function placesOf(player: Player): Promise<Place[]> {
  const spots = (await player.state("/")).linkTo?.spots ?? [];
  const spot = spots.find((entry) => entry.page !== "/") ?? spots[0];
  return [
    { kind: "page", to: () => ({ href: player.pages()[1] ?? "/" }) },
    { kind: "phone", to: () => ({ href: "tel:+13035550142" }) },
    { kind: "email", to: () => ({ href: "mailto:hello@example.com" }) },
    { kind: "website", to: () => ({ href: "https://www.example.com/tickets?day=friday" }) },
    { kind: "file", to: async () => ({ href: await player.pdf() }) },
    ...(spot ? [{ kind: "spot", to: () => ({ spot: { page: spot.page, block: spot.block } }) } as const] : []),
    ...(player.allow.tryIt ? [{ kind: "demo", to: () => ({ href: "/?try-it" }) } as const] : []),
    ...(player.allow.bookingLink ? [{ kind: "booking", to: () => ({ href: "@booking" }) } as const] : []),
  ];
}

/** Every section's row of buttons filled, each button sent to another kind of place, and the two of a row changed over. */
const buttonRows: Recipe = async (player) => {
  const pages = player.pages();
  const places = await placesOf(player);
  let turn = 0;
  for (const path of pages) {
    for (const start of ((await player.state(path)).lists ?? []).filter((entry) => entry.row)) {
      // The quick stage stops at a few rows, but not before every kind of place has had its button.
      if (!start.canAdd || (!player.worth(`row of ${start.max}`) && turn >= places.length)) continue;
      // The row in one publish: one in between would give its new buttons other names.
      await player.room(5);
      let row = start;
      const act = async (action: "add-item" | "move-item", key: string, extra: Record<string, unknown>): Promise<boolean> => {
        const done = await player.tap(`layout ${action}`, `the buttons of section ${row.block} on ${path}`, () => player.editor.layoutSave(player.owner, { page: path, action, block: row.block, list: row.pointer, ...extra } as Parameters<Player["editor"]["layoutSave"]>[1]));
        if (!done || !("list" in done) || !done.list) return false;
        row = done.list;
        player.carried([key]);
        return true;
      };
      while (row.canAdd) {
        const place = places[turn % places.length];
        turn += 1;
        if (!(await act("add-item", "button add", { content: { action: { label: wordsFor(player.seed(), 40), ...(await place.to()) } } }))) break;
        player.carried([`goes to ${place.kind}`]);
      }
      const second = row.refs[1];
      if (second !== undefined) await act("move-item", "button move", { index: second, direction: "up" });
    }
  }
  // The section's own button may go to a spot too.
  const own = (await fieldsOn(player, "/")).find(isButton);
  const spot = await places.find((place) => place.kind === "spot")?.to();
  if (own && spot && "spot" in spot) await player.set("/", `${own.at.slice(0, -"/label".length)}/href`, null, spot);
};

/** Every button of every row taken out, and every section's own button where its design may do without. */
const bareButtons: Recipe = async (player) => {
  for (const path of player.pages()) {
    for (const row of ((await player.state(path)).lists ?? []).filter((entry) => entry.row)) {
      // The last first: what is taken out renumbers only what comes after it.
      for (const ref of [...row.refs].reverse()) {
        if (await player.tap("layout remove-item", `a button of section ${row.block} on ${path}`, () => player.editor.layoutSave(player.owner, { page: path, action: "remove-item", block: row.block, list: row.pointer, index: ref } as Parameters<Player["editor"]["layoutSave"]>[1]))) player.carried(["button remove"]);
      }
    }
    for (const field of (await fieldsOn(player, path)).filter((entry) => entry.kind === "text" && entry.ownButton === "optional")) await player.set(path, field.at.slice(0, -"/label".length), null, { kind: "button" });
    await player.publish();
  }
};

/** What the linked words say, for each kind of place. */
const LINK_WORDS: Readonly<Record<PlaceKind, string>> = { page: "the other page", spot: "that part", demo: "the demo", phone: "our number", email: "our email", file: "the price list", website: "the maker's guide", booking: "a free time" };

/** Every mark a field's words may carry, in a few of each design's fields: the rest keep the long words they have. A long text's two links go to the next two kinds of place. */
const formats: Recipe = async (player) => {
  const seen = new Map<string, number>();
  const pages = player.pages();
  const places = await placesOf(player);
  let turn = 0;
  for (const path of pages) {
    for (const block of (await player.outline(path)).blocks) {
      for (const field of block.fields) {
        if (field.kind !== "text" || !field.format?.length || field.max < 24) continue;
        const kind = `${block.type} ${field.pointer.replace(/\/\d+(?=\/|$)/g, "/*")}`;
        seen.set(kind, (seen.get(kind) ?? 0) + 1);
        const has = (mark: NonNullable<typeof field.format>[number]): boolean => field.format?.includes(mark) === true;
        const isLong = has("list") && field.max >= 130;
        // A few of each kind, but not before words have linked to every kind of place.
        if ((seen.get(kind) ?? 0) > 2 && !(isLong && turn < places.length)) continue;
        const short = ["Warm", has("accent") ? "==bread==" : has("italic") ? "*bread*" : "bread", has("bold") ? "**daily**" : "daily"].join(" ");
        let spot: { page: string; block: number } | undefined;
        const links: string[] = [];
        for (const place of isLong ? [places[turn % places.length], places[(turn + 1) % places.length]] : []) {
          const to = await place.to();
          if ("spot" in to) spot = to.spot;
          links.push(`[${LINK_WORDS[place.kind]}](${"spot" in to ? `${to.spot.page}#${NEW_SPOT}` : to.href})`);
        }
        if (isLong) turn += 2;
        const long = `${short}. See ${links.join(" or ")}.\nA line of its own.\n- the first thing\n- the **second** thing`;
        // What a visitor reads of the long one is about 110 letters.
        const words = !isLong ? short : field.max >= 260 ? `${wordsFor(player.seed(), field.max - 130, { long: true })} ${long}` : long;
        await player.set(path, `/blocks/${block.index}/content${field.pointer}`, words, { kind: "text", ...(spot ? { spot } : {}) });
      }
    }
  }
};

/** A page put into the menu, and one moved each way there. */
const menu: Recipe = async (player) => {
  const now = async () => (await player.state("/")).menuPages ?? [];
  const act = (key: string, page: string, pointer: string, value: unknown) => player.tap(key, `${page} in the menu`, () => player.editor.editSave(player.owner, { page, pointer, value }));
  const out = (await now()).find((page) => !page.inMenu);
  if (out) {
    // A menu with no room for one more says so; the owner then takes one out first, as it says.
    const added = await act("menu in", out.path, "/menu", { label: "One more page" });
    const last = (await now()).findLast((page) => page.inMenu);
    if (added === null && last && (await act("menu out", last.path, "/menu", null)) !== null) await act("menu in", out.path, "/menu", { label: "One more page" });
  }
  const later = (await now()).find((page) => page.later);
  if (later) await act("menu move", later.path, "/menu/order", "later");
  const earlier = (await now()).findLast((page) => page.earlier);
  if (earlier) await act("menu move", earlier.path, "/menu/order", "earlier");
};

/** Every page out of the menu. */
const noMenu: Recipe = async (player) => {
  for (const page of (await player.state("/")).menuPages ?? []) if (page.inMenu) await player.tap("menu out", `${page.path} in the menu`, () => player.editor.editSave(player.owner, { page: page.path, pointer: "/menu", value: null }));
  await player.publish();
};

/** One of each kind taken out, published, and put back from the Taken out list. */
const putBack: Recipe = async (player) => {
  const gone: string[] = [];
  for (const kind of await kindsShown(player)) {
    const live = player.items(kind);
    if (live.length < 2) continue;
    const item = `${kind}/${live[live.length - 1]}`;
    if (await player.tap("layout remove-doc", item, () => player.editor.itemSave(player.owner, { action: "remove-doc", item }))) gone.push(item);
  }
  await player.publish();
  for (const item of gone) await player.tap("item put back", item, () => player.editor.itemSave(player.owner, { action: "restore-doc", item, consent: true }));
};

/** The same words put in two places, then changed in both at once. */
const everywhere: Recipe = async (player) => {
  const found: { page: string; pointer: string }[] = [];
  for (const page of player.pages()) {
    const field = (await fieldsOn(player, page)).find((entry) => entry.kind === "text" && !isButton(entry) && entry.max >= 30);
    if (field) found.push({ page, pointer: field.at });
  }
  const [targets, was] = [found.slice(0, 2), "Made by hand on the corner"];
  if (targets.length < 2) return;
  for (const { page, pointer } of targets) await player.set(page, pointer, was, { kind: "text" });
  await player.publish();
  await player.tap("draft everywhere", targets.map((target) => target.page).join(" and "), () => player.editor.editSaveGroup(player.owner, { targets, value: "Made by hand, just round here", was }));
};

/** Every design the owner can pick, each added to some page, and at least one to every page. */
const sections: Recipe = async (player) => {
  const pages = player.pages();
  const offered = (await player.editor.editSections()).data ?? [];
  const closing = offered.find((choice) => closes(choice.type));
  const open = offered.filter((choice) => !closes(choice.type));
  const waiting = open.map((pick) => ({ pick, tries: 0 }));
  // A page that takes none of the library's designs (a site may have pages of its own kind) is left alone after its second refusal.
  const refused = new Map<string, number>();
  for (let round = 0; round < SECTIONS_MAX && (waiting.length > 0 || round === 0); round += 1) {
    for (const [at, path] of [...pages.slice(1), "/"].entries()) {
      if ((refused.get(path) ?? 0) > 1) continue;
      const next = waiting.shift() ?? (round === 0 ? { pick: open[at % open.length], tries: 0 } : undefined);
      if (next === undefined) break;
      const entries = (await player.outline(path)).layout?.entries ?? [];
      if (entries.length >= SECTIONS_MAX) {
        waiting.push(next);
        continue;
      }
      // After the top section, before what was there: a closing section stays last.
      const after = entries[Math.min(round, Math.max(0, entries.length - 2))]?.key ?? null;
      if ((await add(player, path, next.pick, after)) !== null) continue;
      refused.set(path, (refused.get(path) ?? 0) + 1);
      if (next.tries < 3) waiting.push({ pick: next.pick, tries: next.tries + 1 });
    }
    await player.publish();
  }
  // A closing section goes at the end, on a page that has none.
  for (const path of pages) {
    const entries = (await player.outline(path)).layout?.entries ?? [];
    if (closing === undefined || entries.length >= SECTIONS_MAX || entries.some((entry) => closes(entry.type))) continue;
    await add(player, path, closing, entries[entries.length - 1]?.key ?? null);
    break;
  }
};
const closes = (type: string): boolean => registry.find((def) => def.type === type)?.placement.position === "last";
const add = (player: Player, page: string, pick: SectionChoice, after: string | null) =>
  player.tap("layout add", `${pick.type} (${pick.variant}) on ${page}`, () => player.editor.layoutSave(player.owner, { page, action: "add", after, type: pick.type, variant: pick.variant }));

/** On every page a section moved each way; one taken out and taken back. On the first two pages a section duplicated. */
const moves: Recipe = async (player) => {
  for (const path of player.pages()) {
    await player.room(5);
    let entries = (await player.outline(path)).layout?.entries ?? [];
    const act = async (action: string, block: string, how: Record<string, unknown> = {}): Promise<void> => {
      const done = await player.tap(`layout ${action}`, `section ${block} of ${path}`, () => player.editor.layoutSave(player.owner, { page: path, action, block, ...how }));
      if (done && "layout" in done) entries = done.layout.entries;
    };
    const twin = player.pages().indexOf(path) < 2 ? entries.find((entry) => entry.dup === null) : undefined;
    if (twin) await act("duplicate", twin.key);
    const down = entries.find((entry) => entry.down === null);
    if (down) await act("move", down.key, { direction: "down" });
    const up = entries.findLast((entry) => entry.up === null && !closes(entry.type));
    if (up) await act("move", up.key, { direction: "up" });
    const last = entries.findLast((entry) => entry.up === null && !closes(entry.type));
    if (last && entries.length > 3) await act("move", last.key, { to: 2 });
    const out = entries.find((entry) => entry.keep === null);
    if (!out) continue;
    await act("remove", out.key);
    await act("restore", out.key);
  }
};

/** Every section in the next of its designs. */
const designs: Recipe = async (player) => {
  const offered = (await player.editor.editSections()).data ?? [];
  for (const path of player.pages()) {
    for (const entry of (await player.outline(path)).layout?.entries ?? []) {
      const own = offered.filter((choice) => choice.type === entry.type).map((choice) => choice.variant);
      const next = own[(own.indexOf(entry.variant) + 1) % own.length];
      if (next !== undefined && next !== entry.variant) await player.set(path, `/blocks/${entry.key}/variant`, next);
    }
  }
};

/** A whole new item for a list, every box filled as full as it goes. */
async function filledItem(player: Player, list: ListView): Promise<Record<string, unknown>> {
  const content: Record<string, unknown> = {};
  for (const field of list.fields as NewItemField[]) {
    if (field.kind === "date") content[field.name] = player.day(90);
    else if (field.kind === "image") {
      // A photo goes with the other items' photos, or with none.
      if (field.required || list.needsPhoto) content[field.name] = { src: await player.photo(), alt: altWords(player.seed(), ALT_MAX) };
    } else content[field.name] = field.word === "Link" ? VIDEO : longWords(player, field);
  }
  return content;
}
const VIDEO = "https://vimeo.com/76979871";

/** Every list grown by a filled item and a copied one, the new ones moved up, an item taken out and back. */
const lists: Recipe = async (player) => {
  for (const path of player.pages()) {
    for (const start of (await player.outline(path)).lists) {
      if (!player.worth(`list ${start.fields.map((field) => field.name).join()} ${start.pointer}`)) continue;
      await player.room(12);
      let list = start;
      const act = async (action: string, extra: Record<string, unknown>): Promise<string | undefined> => {
        const done = await player.tap(`layout ${action}`, `${list.pointer} of section ${list.block} on ${path}`, () => player.editor.layoutSave(player.owner, { page: path, action, block: list.block, list: list.pointer, ...extra }));
        if (!done || !("layout" in done)) return undefined;
        if (done.list) list = done.list;
        return done.id;
      };
      const [first, second] = list.refs;
      if (list.canRemove && typeof first === "number") {
        await act("remove-item", { index: first });
        await act("restore-item", { index: first });
      }
      if (second !== undefined) {
        await act("move-item", { index: second, direction: "up" });
        await act("reset-order", {});
      }
      const copied = list.canAdd && first !== undefined && list.itemWord !== "Button" ? await act("duplicate-item", { index: first }) : undefined;
      if (copied !== undefined) await act("move-item", { index: copied, direction: "down" });
      const added = list.canAdd ? await act("add-item", { content: await filledItem(player, list) }) : undefined;
      if (added !== undefined) await act("move-item", { index: added, direction: "up" });
      if (list.canAdd) await act("add-item", {});
    }
  }
};

/** Every list down to the fewest it may show: every other item hidden, the rest taken out. */
const shortLists: Recipe = async (player) => {
  for (const path of player.pages()) {
    for (const { block, pointer, refs, hidden, min } of (await player.outline(path)).lists) {
      const shown = refs.filter((ref): ref is number => typeof ref === "number" && !hidden.includes(ref));
      for (const [turn, ref] of shown.slice(min).reverse().entries()) {
        if (turn % 2 === 0) await player.set(path, `/blocks/${block}/content${pointer}/${ref}/hidden`, true);
        else await player.tap("layout remove-item", `${pointer} of section ${block} on ${path}`, () => player.editor.layoutSave(player.owner, { page: path, action: "remove-item", block, list: pointer, index: ref }));
        // What is taken out renumbers what comes after it, never what is before: the last go first, so a publish between them is safe.
      }
    }
    await player.publish();
  }
};

/**
 * Home and every second page bare: every section that may go is hidden or taken out, turn about, so nothing is left but what a page must
 * keep. The pages between keep their sections, so what the other recipes emptied and shortened is still there to be drawn and checked.
 */
const barePages: Recipe = async (player) => {
  for (const [at, path] of player.pages().entries()) {
    if (at % 2 === 1) continue;
    const entries = ((await player.outline(path)).layout?.entries ?? []).filter((entry) => entry.keep === null && !entry.hidden && !entry.removed);
    for (const [turn, entry] of entries.entries()) {
      if (turn % 2 === 0) await player.set(path, `/blocks/${entry.key}/hidden`, true);
      else await player.tap("layout remove", `section ${entry.key} of ${path}`, () => player.editor.layoutSave(player.owner, { page: path, action: "remove", block: entry.key }));
    }
    await player.publish();
  }
};

/** One section and one list item hidden and published, then everything hidden on the site shown again. */
const shownAgain: Recipe = async (player) => {
  const pages = player.pages();
  for (const path of pages) {
    const { layout, lists: found } = await player.outline(path);
    const section = layout?.entries.find((entry) => entry.keep === null && !entry.hidden);
    const list = found.find((entry) => entry.canRemove && typeof entry.refs[0] === "number");
    if (section) await player.set(path, `/blocks/${section.key}/hidden`, true);
    if (list) await player.set(path, `/blocks/${list.block}/content${list.pointer}/${list.refs[0]}/hidden`, true);
    if (section && list) break;
  }
  await player.publish();
  for (const path of pages) {
    const { layout, lists: found } = await player.outline(path);
    for (const entry of layout?.entries ?? []) if (entry.hidden) await player.set(path, `/blocks/${entry.key}/hidden`, null);
    for (const list of found) for (const at of list.hidden) await player.set(path, `/blocks/${list.block}/content${list.pointer}/${at}/hidden`, null);
  }
};

/** A new page in the menu with three sections and its words written; another started and dropped. */
const newPage: Recipe = async (player) => {
  const description = wordsFor(player.seed(), 160, { unique: true, min: 50 });
  const input = { name: "Classes and evenings", title: wordsFor(player.seed(), 60, { unique: true }), description };
  // A header with no room for one more link refuses the page; the owner then leaves it out of the menu.
  const made = (await player.tap("page", input.name, () => player.editor.pageSave(player.owner, { ...input, menu: !player.allow.fixedMenu }))) ?? (await player.tap("page", input.name, () => player.editor.pageSave(player.owner, { ...input, menu: false })));
  if (!made || !("path" in made)) return;
  const offered = (await player.editor.editSections()).data ?? [];
  let after = made.first;
  for (const pick of [offered[0], offered[Math.floor(offered.length / 2)], offered[offered.length - 1]]) {
    if (pick === undefined) continue;
    const added = await player.tap("layout add", `${pick.type} on the new page`, () => player.editor.layoutSave(player.owner, { page: made.path, action: "add", after, type: pick.type, variant: pick.variant }));
    if (added && "id" in added && added.id !== undefined) after = added.id;
  }
  for (const field of await fieldsOn(player, made.path)) if (field.kind === "text" && !isButton(field)) await player.set(made.path, field.at, longWords(player, field), { kind: "text" });
  const second = await player.tap("page", "a page to drop", () => player.editor.pageSave(player.owner, { name: "A page to drop", title: wordsFor(player.seed(), 60, { unique: true }), description: wordsFor(player.seed(), 160, { unique: true, min: 50 }), menu: false }));
  if (second && "path" in second) await player.tap("page/drop", second.path, () => player.editor.pageDrop(player.owner, second.path));
  await player.publish();
};

/** Every page's title, line on Google and menu name at its longest. */
const pageWords: Recipe = async (player) => {
  for (const path of player.pages()) {
    for (const field of (await player.state(path)).meta?.fields ?? []) {
      if (field.kind === "text") await player.set(path, field.pointer, wordsFor(player.seed(), field.max, { min: field.min, unique: true }));
    }
  }
};

/** The answers of a kind's form; a post brings a photo and a whole body, as the post screen sends them. */
async function formValues(player: Player, kind: string): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const field of ITEM_ADD[kind]?.fields ?? []) {
    if (field.kind === "video") out[field.name] = VIDEO;
    else if (field.kind === "audio") out[field.name] = "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk";
    else if (field.kind === "date") out[field.name] = player.day(40);
    else if (field.kind === "time") out[field.name] = field.name === "end" ? "21:00" : "18:30";
    else out[field.name] = wordsFor(player.seed(), field.max, { unique: true });
  }
  if (kind === "posts") Object.assign(out, { image: { src: await player.photo(), alt: altWords(player.seed(), ALT_MAX) }, body: postBody(player, siteConfig.contact.pagePath) });
  return out;
}

/** The kinds of item the site shows somewhere: those the New screen offers. */
async function kindsShown(player: Player): Promise<string[]> {
  const kinds = new Set<string>();
  for (const path of player.pages()) for (const view of (await player.state(path)).collections ?? []) if (view.canAdd) kinds.add(view.kind);
  return [...kinds];
}

/** Two of every kind the site shows, one of them changed before it is published; a live one taken out and back. */
const newItems: Recipe = async (player) => {
  for (const kind of await kindsShown(player)) {
    for (let count = 0; count < 2; count += 1) {
      const values = await formValues(player, kind);
      const added = await player.tap("layout add-doc", kind, () => player.editor.itemSave(player.owner, { action: "add-doc", kind, values, consent: true }));
      if (count > 0 || !added || !("item" in added)) continue;
      const others = await formValues(player, kind);
      await player.tap("layout change-doc", added.item, () => player.editor.itemSave(player.owner, { action: "change-doc", key: added.item, values: others, consent: true }));
    }
    const [live] = player.items(kind);
    if (live !== undefined) {
      if (kind !== "testimonials") await player.tap("layout duplicate-doc", `${kind}/${live}`, () => player.editor.itemSave(player.owner, { action: "duplicate-doc", item: `${kind}/${live}` }));
      await player.tap("layout remove-doc", `${kind}/${live}`, () => player.editor.itemSave(player.owner, { action: "remove-doc", item: `${kind}/${live}` }));
      await player.tap("layout restore-doc", `${kind}/${live}`, () => player.editor.itemSave(player.owner, { action: "restore-doc", item: `${kind}/${live}` }));
    }
  }
  await player.publish();
};

const ITEM_KINDS = Object.keys(ITEM_ADD);

/** A post with one of everything the post screen makes. */
const postBody = (player: Player, link: string): unknown[] => [
  { type: "heading", level: 2, text: wordsFor(player.seed(), 120) },
  { type: "paragraph", text: [wordsFor(player.seed(), 900, { bold: true, long: true }), " ", { text: "Come and see us", href: link }, " or ", { text: "read the guide", href: "https://www.example.com/guide" }, "."] },
  { type: "list", style: "bullet", items: [wordsFor(player.seed(), 200), wordsFor(player.seed(), 400)] },
  { type: "list", style: "number", items: [wordsFor(player.seed(), 60), wordsFor(player.seed(), 60)] },
];

/** Every live item's words, photo, day and address. */
const itemWords: Recipe = async (player) => {
  const contact = siteConfig.contact.pagePath;
  for (const kind of ITEM_KINDS) {
    const slugs = player.items(kind);
    const docs = [];
    for (let from = 0; from < slugs.length; from += MAX_DOC_KEYS) docs.push(...((await player.state("/", slugs.slice(from, from + MAX_DOC_KEYS).map((slug) => itemKey(kind, slug)))).docs ?? []));
    for (const [at, slug] of slugs.entries()) {
      const key = itemKey(kind, slug);
      const doc = docs.find((entry) => entry.key === key);
      for (const field of doc?.fields ?? []) {
        const consent = kind === "testimonials" ? { consent: true } : {};
        // A post's title is a page's title too, so no two may be the same.
        if (field.kind === "text") await player.set(key, field.pointer, wordsFor(player.seed(), field.max, { min: field.min, unique: field.pointer === "/title" || field.pointer === "/name" || field.pointer === "/description" }), consent);
        if (field.kind === "image") await player.set(key, field.pointer, { src: await player.photo(), alt: altWords(player.seed(), ALT_MAX) });
        if (field.kind === "datetime") await player.set(key, field.pointer, `${player.day(30 + at)}T${field.pointer === "/end" ? "22:00" : "19:00"}`);
      }
      if (doc?.link) await player.set(key, "/url", doc.link.kind === "video" ? "https://www.youtube.com/watch?v=dQw4w9WgXcQ" : "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMl");
      if (!doc?.body) continue;
      await player.set(key, "/body", postBody(player, contact));
      if (at === 0) {
        const post = { page: key, title: wordsFor(player.seed(), 90, { unique: true }), description: wordsFor(player.seed(), 170, { unique: true }), ...(doc.fields.some((field) => field.pointer === "/image") ? { image: { src: await player.photo(), alt: altWords(player.seed(), ALT_MAX) } } : {}), body: postBody(player, contact) };
        await player.tap("draft post", key, () => player.editor.editSavePost(player.owner, post));
      }
    }
  }
};

/** Every item of every kind taken off the site. */
const noItems: Recipe = async (player) => {
  for (const kind of ITEM_KINDS) {
    for (const slug of player.items(kind)) await player.tap("layout remove-doc", `${kind}/${slug}`, () => player.editor.itemSave(player.owner, { action: "remove-doc", item: `${kind}/${slug}` }));
  }
  await player.publish();
};

/** Different hours, a closed day that is announced, then an announcement of the owner's own with a last day. */
const announcement: Recipe = async (player) => {
  const close = (entry: Record<string, unknown>, announce: { text?: unknown } | null) => player.tap("closure", String(entry.from), () => player.editor.saveClosure(player.owner, { entry, announce }));
  await close({ from: player.day(9), to: player.day(9), opens: "10:00", closes: "14:00", label: "The day before the holiday, short hours" }, null);
  await close({ from: player.day(10), to: player.day(12), closed: true, label: "Our holiday" }, {});
  await player.publish();
  await player.set("settings:notice", "/text", wordsFor(player.seed(), NOTICE_MAX), { endsOn: player.day(20) });
  await player.set("settings:notice", "/endsOn", player.day(25));
};

const HOURS = Object.fromEntries(WEEKDAYS.map((day, at) => [day, at > 4 ? "closed" : { opens: at % 2 === 0 ? "08:30" : "09:00", closes: at === 3 ? "20:00" : "17:30" }]));
const ACCOUNTS = SOCIAL_NETWORKS.map((network) => ({ network: network.id, url: `https://www.${network.hosts[0]}/the-shop-on-the-corner` }));

/** Every business detail and every voice box filled in. */
const facts: Recipe = async (player) => {
  const business = "settings:business";
  await player.set(business, "/hours", HOURS);
  await player.set(business, "/address", ["The Old Shop on the Corner, second floor above the bakery", "1234 North Main Street, Suite 200", "Littleton, CO 80120"]);
  await player.publish();
  await player.set(business, "/address/0", "The Old Shop on the Corner");
  await player.set(business, "/name", wordsFor(player.seed(), 80).replace(/\.$/, ""));
  await player.set(business, "/phone", "+1 (303) 555-0142");
  await player.set(business, "/email", "hello.and.welcome.to.the.shop@the-shop-on-the-corner.example.com");
  await player.set(business, "/hoursNote", wordsFor(player.seed(), 120));
  await player.set(business, "/serviceArea", wordsFor(player.seed(), 120));
  await player.set(business, "/social", ACCOUNTS);
  const listed = player.json("src/content/business.json").specialHours;
  await player.set(business, "/specialHours", [...(Array.isArray(listed) ? listed : []), { from: player.day(50), to: player.day(50), closed: true }]);
  for (const key of VOICE_KEYS) await player.set("settings:voice", `/${key}`, wordsFor(player.seed(), VOICE_MAX[key]));
};

/** The announcement down, and every business detail that may be left out left out. */
const noFacts: Recipe = async (player) => {
  const { text } = player.json("src/content/notice.json");
  if (typeof text !== "string" || text === "") {
    await player.set("settings:notice", "/text", "Closed this Friday", { endsOn: player.day(20) });
    await player.publish();
  }
  await player.set("settings:notice", "/text", "");
  for (const [pointer, value] of [["/hours", null], ["/specialHours", []], ["/social", []], ["/address", []], ["/hoursNote", ""], ["/serviceArea", ""]] as const) await player.set("settings:business", pointer, value);
};

/** A ready-made look, published; then other fonts, another approved color for each role, and a logo. */
const look: Recipe = async (player) => {
  if (player.allow.fixedBrand) return;
  const brand = async () => (await player.state("/")).brand;
  const offer = (await brand())?.looks?.offers[0];
  if (offer) await player.set("settings:brand", "/look", offer.id);
  await player.publish();
  const now = await brand();
  if (!now) return;
  for (const role of ["display", "body", "accent"] as const) {
    const other = now.fontOptions[role].find((font) => font.id !== now.fonts[role]);
    if (other) await player.set("settings:brand", `/fonts/${role}`, other.id);
  }
  for (const role of ["brand", "accent"] as const) {
    const other = [...now.approved[role], ...now.swatches[role]].find((swatch) => swatch.ok && swatch.value.toLowerCase() !== now.colors[role].toLowerCase());
    if (other) await player.set("settings:brand", `/colors/${role}`, other.value);
  }
  await player.set("settings:brand", "/logo", { src: await player.photo(), alt: "The shop on the corner" });
};

/** One change taken back, another undone and done again. */
const secondThoughts: Recipe = async (player) => {
  await player.publish();
  await player.set("settings:notice", "/text", "Fresh loaves at the weekend");
  await player.tap("revert", "the announcement", () => player.editor.editRevert(player.owner, { page: "settings:notice", pointer: "/text" }));
  await player.set("settings:notice", "/text", wordsFor(player.seed(), NOTICE_MAX), { endsOn: player.day(30) });
  await player.tap("history", "undo", () => player.editor.editHistory(player.owner, "undo"));
  await player.tap("history", "redo", () => player.editor.editHistory(player.owner, "redo"));
};

/** Busy: a new piece, shown; every part of a piece and of the pricing table changed. */
const catalog: Recipe = async (player) => {
  if (!player.allow.catalog) return;
  const listed = await player.editor.catalogState(player.owner);
  if (listed.isError || listed.data === null || !("pieces" in listed.data)) return;
  const { filters, pricing } = listed.data;
  const values = Object.fromEntries(filters.map((filter) => [filter.id, filter.values.slice(0, 2).map((value) => value.id)]));
  const status = (slug: string, wanted: "live" | "archived") => player.tap("catalog/status", slug, () => player.editor.catalogStatus(player.owner, { slug, status: wanted }));
  const made = await player.tap("catalog/new", "a new piece", async () => player.editor.catalogNew(player.owner, { name: wordsFor(player.seed(), 80, { unique: true }), description: wordsFor(player.seed(), 600), photo: { src: await player.photo(), alt: altWords(player.seed(), ALT_MAX) }, price: { low: 1200, high: 1850 }, filters: values }));
  if (made && "slug" in made) await status(made.slug, "live");
  await player.publish();
  for (const [at, slug] of player.items("catalog").entries()) {
    const key = `item:catalog/${slug}`;
    await player.set(key, "/name", wordsFor(player.seed(), 80, { unique: true }));
    await player.set(key, "/description", wordsFor(player.seed(), 600, { long: true }));
    await player.set(key, "/photos", [{ src: await player.photo(), alt: altWords(player.seed(), ALT_MAX) }, { src: await player.photo(), alt: altWords(player.seed(), ALT_MAX) }]);
    await player.set(key, "/filters", values);
    if (at === 1) await player.set(key, "/available", false);
    if (pricing) await player.set(key, "/options", pricing.groups.slice(0, 4).map((group) => group.id));
  }
  await player.publish();
  const [first, second] = player.items("catalog");
  if (!pricing || first === undefined || second === undefined) return;
  const save = async (what: string, edits: { page: string; pointer: string; value: unknown }[]): Promise<void> => {
    if (await player.tap("catalog/save", what, () => player.editor.catalogSave(player.owner, { edits }))) player.carried(edits.map((edit) => tapKeyOf(edit.page, edit.pointer)));
  };
  const own = (slug: string, amount: number) => ({ [slug]: Object.fromEntries(pricing.groups.slice(0, 1).map((group) => [group.id, Object.fromEntries(group.choices.map((choice, at) => [choice.id, amount + at * 50]))])) });
  await save("a price and an option", [
    { page: `item:catalog/${first}`, pointer: "/price", value: { low: 950, high: 12500 } },
    { page: PRICING, pointer: "/groups", value: pricing.groups.map((group) => ({ ...group, choices: group.choices.map((choice) => ("add" in choice ? { ...choice, add: choice.add + 25 } : choice)) })) },
  ]);
  await player.publish();
  for (const [pointer, value] of [["/rounding", 25], ["/spread", 15], ["/note", wordsFor(player.seed(), 160)], ["/perPerson", { label: "Guests", amount: 45, min: 1, max: 12 }], ["/amounts", own(first, 100)], ["/exact", own(second, 1900)]] as const) await player.set(PRICING, pointer, value);
  await player.publish();
  await player.set(PRICING, `/amounts/${first}`, own(first, 150)[first]);
  await player.set(PRICING, `/exact/${second}`, own(second, 2100)[second]);
  await player.set(`item:catalog/${first}`, "/price", "ask");
};
const PRICING = "settings:pricing";

/** Spare: every piece hidden. */
const noPieces: Recipe = async (player) => {
  if (!player.allow.catalog) return;
  for (const slug of player.items("catalog")) await player.tap("catalog/status", slug, () => player.editor.catalogStatus(player.owner, { slug, status: "archived" }));
  await player.publish();
};

const OWNER_FORM = {
  name: "Newsletter",
  status: "live",
  fields: [
    { id: "email", type: "email", label: "Email", required: true },
    { id: "interest", type: "dropdown", label: "What would you like to hear about?", options: ["New bread", "Classes and evenings"], required: false },
  ],
  button: "Send me the newsletter",
  thanks: "Thanks. You are on the list.",
};

/** What the chat does and no tap: a form of the owner's own on a page, a question taken off the booking form, booking and gift card settings, a link on the announcement, a post back to a draft. */
const chatMore: Recipe = async (player) => {
  await player.chat("A newsletter form", [{ op: "add_form", form: "newsletter", definition: OWNER_FORM }]);
  // After the top section of a page that has room for one more.
  for (const page of [...player.pages()].reverse()) {
    if (await player.chat(`The form on ${page}`, [{ op: "insert_block", page, at: 2, block: { type: "form", content: { form: "newsletter", heading: "Hear from us", intro: "One letter a month." } } }])) break;
  }
  const { fields } = player.json("src/content/forms/booking.json");
  const extra = Array.isArray(fields) ? fields.findIndex((field: { required?: unknown }) => field.required === false) : -1;
  if (extra !== -1) await player.chat("One question less when booking", [{ op: "remove_item", form: "booking", pointer: "/fields", at: extra + 1 }]);
  await player.chat("Booking days", [{ op: "set", settings: "booking", pointer: "/hours/noticeHours", value: 72 }, { op: "set", settings: "booking", pointer: "/hours/closed", value: [{ from: player.day(20), to: player.day(20) }] }]);
  await player.chat("Gift card amounts", [{ op: "set", settings: "gift-cards", pointer: "/amounts", value: [{ amount: 40 }, { amount: 90 }] }]);
  await player.chat("A link on the announcement", [{ op: "set", settings: "notice", pointer: "/link", value: { label: "See what is new", href: player.pages()[1] ?? "/" } }]);
  const [post, ...more] = player.items("posts");
  if (post !== undefined && more.length > 0) await player.chat("A post back to a draft", [{ op: "set_item_status", item: `posts/${post}`, status: "draft" }]);
};

/** The chat's half of taking everything away: no phone and no email, the quote form put away, and a page the site can do without archived. */
const chatLess: Recipe = async (player) => {
  await player.chat("No phone", [{ op: "set", settings: "business", pointer: "/phone", value: "" }]);
  await player.chat("No email", [{ op: "set", settings: "business", pointer: "/email", value: "" }]);
  await player.chat("The quote form put away", [{ op: "set_form_status", form: "quote", status: "archived" }]);
  // The editor says no to a page something still links to; the first it lets go is enough.
  for (const page of [...player.pages()].reverse()) if (await player.chat(`${page} archived`, [{ op: "archive_page", page }])) break;
};

/** The recipe of the chat, which is on no ability: a tap never does it. */
export const BY_CHAT = "by-chat";

/** The two sessions, in the order an owner could do them: what adds comes before what fills in, and what takes away goes last. */
export const SESSIONS: Readonly<Record<"busy" | "spare", readonly (readonly [name: string, recipe: Recipe])[]>> = {
  busy: [
    ["sections", sections],
    ["new-items", newItems],
    ["new-page", newPage],
    ["moves", moves],
    ["lists", lists],
    ["designs", designs],
    ["shown-again", shownAgain],
    ["words", words],
    ["formats", formats],
    ["buttons", buttons],
    ["button-rows", buttonRows],
    ["photos", photos],
    ["everywhere", everywhere],
    ["page-words", pageWords],
    ["menu", menu],
    ["item-words", itemWords],
    ["put-back", putBack],
    ["facts", facts],
    ["second-thoughts", secondThoughts],
    ["announcement", announcement],
    ["look", look],
    ["catalog", catalog],
    [BY_CHAT, chatMore],
  ],
  spare: [
    ["sections", sections],
    ["short-lists", shortLists],
    ["bare-buttons", bareButtons],
    ["emptied", emptied],
    ["no-items", noItems],
    ["facts", noFacts],
    ["no-menu", noMenu],
    ["catalog", noPieces],
    ["bare-pages", barePages],
    [BY_CHAT, chatLess],
  ],
};
