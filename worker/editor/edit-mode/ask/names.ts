// What an ask calls the parts of a page and the entries of their lists, as the draft has the page now: `says` is told apart from other words by the
// conversation (thread.ts), and `called` is the whole name, only where those words in quotes would not say which one is meant (thing-names.ts).
import { isObject } from "../../json.ts";
import type { Edit, EditorField, PlanOutlinePage } from "../drafts.ts";
import { byItsPlace, called, entryCalled, onIt, partNames, whichOf } from "../thing-names.ts";

export interface EntryName {
  says: string;
  called?: string;
  out?: true;
}
export interface PageNames {
  parts: Map<string, string>;
  /** By `entryKey`. */
  entries: Map<string, EntryName>;
}

export const entryKey = (section: string, list: string, ref: number | string): string => `${section}|${list}|${ref}`;

/** A part in quotes, or its whole name where that is not enough. */
export const partCalled = (page: PlanOutlinePage, parts: ReadonlyMap<string, string>, key: string): string => {
  const entry = page.layout?.entries.find((one) => one.key === key);
  return parts.get(key) ?? (entry ? called(entry.heading.trim() || entry.title) : "");
};

export function namesOn(page: PlanOutlinePage, edits: readonly Edit[]): PageNames {
  const parts = partNames(page.layout?.entries ?? []);
  const now = (pointer: string, value: unknown): unknown => edits.find((edit) => edit.page === page.path && edit.pointer === pointer)?.value ?? value;
  const found = page.lists.flatMap((list) => {
    const section = String(list.block);
    const fields = page.blocks.find((entry) => String(entry.index) === section)?.fields ?? [];
    const valuesOf = (all: readonly EditorField[], pointer: (field: EditorField) => string): { kind: string; value: unknown }[] => all.map((field) => ({ kind: field.kind, value: now(pointer(field), field.value) }));
    const live = (ref: number): { kind: string; value: unknown }[] => valuesOf(fields.filter((field) => field.pointer.startsWith(`${list.pointer}/${ref}/`)), (field) => `/blocks/${section}/content${field.pointer}`);
    const added = (ref: string): { kind: string; value: unknown }[] => valuesOf(list.added.find((entry) => `@${entry.id}` === ref)?.fields ?? [], (field) => field.pointer);
    // Its place as the page shows it with the ones taken out still in it, which is how Your changes and Undo count; once the owner moved one, as they stand.
    const shown = list.refs.map((ref, at) => ({ ref, place: list.moved ? at + 1 : typeof ref === "number" ? ref + 1 : at + 1 + list.removed.length, copy: typeof ref === "string", out: false, values: typeof ref === "number" ? live(ref) : added(ref) }));
    const gone = list.removed.map((ref) => ({ ref, place: ref + 1, copy: false, out: true, values: live(ref) }));
    const all = [...shown, ...gone].map((entry) => ({ ...entry, ...onIt(entry.values), section, list: list.pointer, word: list.itemWord.toLowerCase() }));
    const some = (out: boolean) => { const mine = all.filter((entry) => entry.out === out); return whichOf(mine).map((which, at) => ({ ...mine[at], which })); };
    // One that only repeats another new one is no copy of something on the site: which of them it is says enough.
    return [...some(false), ...some(true)].map((entry) => ({ ...entry, which: entry.which && !all.some((other) => !other.copy && called(other.words) === called(entry.words)) ? { ...entry.which, after: "" } : entry.which }));
  });
  const entries = new Map<string, EntryName>();
  for (const entry of found) {
    const part = partCalled(page, parts, entry.section);
    const twice = found.some((other) => other.out === entry.out && (other.section !== entry.section || other.list !== entry.list) && other.word === entry.word && entry.words !== "" && called(other.words).toLowerCase() === called(entry.words).toLowerCase());
    const whole = entry.words === "" ? byItsPlace(entry.word, entry.place, part, entry.shows)
      : entry.which || twice ? `${entryCalled(entry.word, entry.words, entry.which)}${twice && part !== "" ? ` in ${part}` : ""}` : undefined;
    const other = entry.values.map(({ value }) => (isObject(value) ? "" : value)).find((value): value is string => typeof value === "string" && value !== "");
    entries.set(entryKey(entry.section, entry.list, entry.ref), { says: entry.words || entry.shows || (other ?? ""), ...(whole === undefined ? {} : { called: whole }), ...(entry.out ? { out: true } : {}) });
  }
  return { parts, entries };
}
