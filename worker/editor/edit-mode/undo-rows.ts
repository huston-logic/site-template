// The rows of "Undo last change" (Edit mode build 12, section 5.3): what taking a published change back does to the site, one row per
// thing, in the owner's words. The chat reads its own change list; the owner never does. Pure: no I/O.
import type { AnyBlockDefinition } from "../../../src/blocks/schema.ts";
import { docEditableFields } from "../../../src/edit-mode/doc-fields.ts";
import { blockFields, valueAt, type EditableField } from "../../../src/edit-mode/fields.ts";
import { ITEM_WORD } from "../../../src/edit-mode/item-forms.ts";
import { changeName, itemWords, type OwnerNames } from "../../../src/edit-mode/owner-words.ts";
import { listPages } from "../../../src/edit-mode/site-view.ts";
import { isObject } from "../json.ts";
import { deepEqual } from "../operations.ts";
import { quote, upperFirst, wasWords, type ChangeRow } from "./history.ts";
import { listSpecs } from "./lists.ts";

type Docs = ReadonlyMap<string, unknown>;
interface Sides {
  pages: Docs;
  items: Docs;
  settings: Docs;
  forms: Docs;
}
type Named = EditableField & OwnerNames;

const BUSINESS_FACTS = [["/hours", "Opening hours"], ["/social", "Social links"], ["/serviceArea", "Service area"]] as const;
const SETTINGS: Record<string, { where: string; word: string }> = {
  business: { where: "Your business facts", word: "Business facts" },
  brand: { where: "Your brand", word: "Colors, fonts or logo" },
  notice: { where: "Every page", word: "Announcement" },
  voice: { where: "Your voice", word: "Voice" },
  pricing: { where: "Your prices", word: "Prices" },
  catalog: { where: "Catalog", word: "Catalog settings" },
  "gift-cards": { where: "Gift cards", word: "Gift cards" },
  booking: { where: "Booking", word: "Booking" },
};

const live = (json: unknown): boolean => isObject(json) && json.status === "live";
const blocksOf = (json: unknown): Record<string, unknown>[] => (isObject(json) && Array.isArray(json.blocks) ? json.blocks.filter(isObject) : []);
const nameOf = (json: unknown): string => (isObject(json) ? ([json.name, json.title].find((word): word is string => typeof word === "string" && word !== "") ?? "") : "");

/** What a value will read once the change is taken back. */
function valueText(name: string, now: unknown, then: unknown): string {
  if (typeof then === "string") return then.trim() === "" ? `${name}: removed` : `${name}: ${quote(then)}`;
  if (then === undefined || then === null) return `${name}: removed`;
  if (isObject(then) && typeof then.src === "string") {
    if (!isObject(now) || now.src !== then.src) return `${name}: the photo before`;
    return now.alt !== then.alt ? `${name} description: ${quote(then.alt)}` : `${name}: shows another part`;
  }
  return `${name}: as it was`;
}

/** One row per thing that will read differently: `now` is the site today, `then` is the site with the change taken back. */
export function undoRows(now: Sides, then: Sides, registry: readonly AnyBlockDefinition[]): ChangeRow[] {
  const names = new Map(listPages([...now.pages.values(), ...then.pages.values()]).map((entry) => [entry.path, entry.name]));
  const rows: ChangeRow[] = [];
  const add = (text: string, where: string, was?: string): void => void rows.push({ id: `u:${rows.length}`, text, where, href: null, target: null, back: null, at: 0, ...(was ? { was } : {}) });
  const addValue = (name: string, where: string, a: unknown, b: unknown): void => {
    if (!deepEqual(a, b)) add(valueText(name, a, b), where, wasWords(a, b));
  };
  const fieldsBoth = (a: readonly Named[], b: readonly Named[]): Named[] => [...a, ...b.filter((field) => !a.some((other) => other.pointer === field.pointer))];
  /** Calls `work`; a file it finds nothing in still gets one row, so no part of an undo goes unsaid. */
  const orWhole = (word: string, where: string, work: () => void): void => {
    const before = rows.length;
    work();
    if (rows.length === before) add(`${word}: as it was before the change`, where);
  };

  function sectionRows(where: string, a: Record<string, unknown>, b: Record<string, unknown>): void {
    const definition = registry.find((entry) => entry.type === a.type);
    const title = definition?.title ?? "a section";
    if ((a.hidden === true) !== (b.hidden === true)) add(b.hidden === true ? `Hidden: ${title}` : `Shown again: ${title}`, where);
    if (a.variant !== b.variant) add(`Design of ${title}: as it was`, where);
    if (!definition) return;
    const moved = new Set<string>();
    for (const spec of listSpecs(definition)) {
      const [was, will] = [valueAt(a.content, spec.pointer), valueAt(b.content, spec.pointer)];
      if (!Array.isArray(was) || !Array.isArray(will) || was.length === will.length) continue;
      // Items were added or taken out, so their places no longer match one by one.
      moved.add(`${spec.pointer}/`);
      const gone = was.length - will.length;
      add(gone > 0 ? `Takes out ${gone} ${gone === 1 ? spec.itemWord.toLowerCase() : itemWords(spec.itemWord)}` : `Puts back ${-gone} ${gone === -1 ? spec.itemWord.toLowerCase() : itemWords(spec.itemWord)}`, where);
    }
    for (const field of fieldsBoth(blockFields(definition.type, definition.fields, a.content), blockFields(definition.type, definition.fields, b.content))) {
      if ([...moved].some((list) => field.pointer.startsWith(list))) continue;
      const name = changeName(field);
      addValue(name, where, valueAt(a.content, field.pointer), valueAt(b.content, field.pointer));
      if (field.word === "Button" && field.pointer.endsWith("/label")) {
        const action = field.pointer.slice(0, -"/label".length);
        addValue(`${name} link`, where, valueAt(a.content, `${action}/href`), valueAt(b.content, `${action}/href`));
        addValue(`${name} look`, where, valueAt(a.content, `${action}/style`), valueAt(b.content, `${action}/style`));
      }
    }
  }

  function pageRows(where: string, a: unknown, b: unknown): void {
    if (live(a) !== live(b)) return add(live(b) ? `Page back on the site: ${where}` : `Page taken off the site: ${where}`, where);
    for (const [pointer, word] of [["/title", "Title for search"], ["/description", "Description for search"], ["/menu/label", "Name in the menu"]] as const) addValue(word, where, valueAt(a, pointer), valueAt(b, pointer));
    const [was, will] = [blocksOf(a), blocksOf(b)];
    const titleOf = (type: unknown): string => registry.find((entry) => entry.type === type)?.title ?? "a section";
    // Sections are matched by type, in order: the first FAQ with the first FAQ.
    const left = [...will];
    const pairs: [Record<string, unknown>, Record<string, unknown>][] = [];
    for (const block of was) {
      const at = left.findIndex((other) => other.type === block.type);
      if (at === -1) add(`Removed section: ${titleOf(block.type)}`, where);
      else pairs.push([block, left.splice(at, 1)[0]]);
    }
    for (const block of left) add(`Section back: ${titleOf(block.type)}`, where);
    const order = pairs.map(([, other]) => will.indexOf(other));
    if (order.some((place, at) => at > 0 && place < order[at - 1])) add("Sections: back in the order they had", where);
    for (const [from, to] of pairs) sectionRows(where, from, to);
  }

  const changed = (a: Docs, b: Docs): string[] => [...b.keys()].filter((key) => !deepEqual(a.get(key), b.get(key)));
  for (const path of changed(now.pages, then.pages)) {
    const where = names.get(path) ?? path;
    orWhole("Page", where, () => pageRows(where, now.pages.get(path), then.pages.get(path)));
  }
  for (const key of changed(now.items, then.items)) {
    const [a, b] = [now.items.get(key), then.items.get(key)];
    const word = upperFirst(ITEM_WORD[key.split("/")[0]] ?? "item");
    const where = nameOf(b) || nameOf(a) || word;
    orWhole(word, where, () => {
      if (live(a) !== live(b)) return add(live(b) ? `${word} back on the site: ${where}` : `${word} taken off the site: ${where}`, where);
      for (const field of fieldsBoth(docEditableFields(`item:${key}`, a), docEditableFields(`item:${key}`, b))) addValue(changeName(field), where, valueAt(a, field.pointer), valueAt(b, field.pointer));
    });
  }
  for (const key of changed(now.settings, then.settings)) {
    const { where, word } = SETTINGS[key] ?? { where: "Your site", word: "Settings" };
    orWhole(word, where, () => {
      if (key !== "business") return;
      const [a, b] = [now.settings.get(key), then.settings.get(key)];
      for (const field of fieldsBoth(docEditableFields("settings:business", a), docEditableFields("settings:business", b))) addValue(changeName(field), where, valueAt(a, field.pointer), valueAt(b, field.pointer));
      for (const [pointer, label] of BUSINESS_FACTS) addValue(label, where, valueAt(a, pointer), valueAt(b, pointer));
    });
  }
  for (const key of changed(now.forms, then.forms)) add("Form: as it was before the change", nameOf(then.forms.get(key)) || "Your forms");
  return rows;
}
