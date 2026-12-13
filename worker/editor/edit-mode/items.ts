// The collection half of Edit mode's draft (build 9, T1): items the owner added to a collection (a team member, a post, a video, an
// episode) and live items the owner took out. Pure: no I/O. It turns that into the editor's own `add_item` (status live: an added item
// shows once published) and `set_item_status` (archived: nothing is deleted, Take back restores it) operations.
import { COLLECTION_KINDS, SLUG_RE } from "../../../src/collections/schema.ts";
import { isObject } from "../json.ts";

/** An item the owner is adding (its fields, status live), or a live item the owner is taking out. Keyed "<kind>/<slug>". */
export type ItemDraft = { added: Record<string, unknown> } | { out: true };
export type Items = Record<string, ItemDraft>;

const KEY_RE = /^([a-z]+)\/([a-z0-9-]+)$/;

export function parseItemKey(key: unknown): { kind: string; slug: string } | null {
  if (typeof key !== "string") return null;
  const match = KEY_RE.exec(key);
  if (!match || !(COLLECTION_KINDS as readonly string[]).includes(match[1]) || !SLUG_RE.test(match[2])) return null;
  return { kind: match[1], slug: match[2] };
}

/** A stored draft's items, read defensively: anything that is not a well-formed entry is dropped. */
export function parseItems(value: unknown): Items {
  const out: Items = {};
  if (!isObject(value)) return out;
  for (const [key, entry] of Object.entries(value)) {
    if (parseItemKey(key) === null || !isObject(entry)) continue;
    if (entry.out === true) out[key] = { out: true };
    else if (isObject(entry.added)) out[key] = { added: entry.added };
  }
  return out;
}

export const isAdded = (entry: ItemDraft): entry is { added: Record<string, unknown> } => "added" in entry;

/** One change per entry. */
export const countItemChanges = (items: Items): number => Object.keys(items).length;

/** The operations: every add, then every take-out. They go after the sets, so a word changed in an item is set before it is archived. */
export function itemOperations(items: Items): unknown[] {
  const adds: unknown[] = [];
  const outs: unknown[] = [];
  for (const [key, entry] of Object.entries(items)) {
    const named = parseItemKey(key);
    if (!named) continue;
    if (isAdded(entry)) adds.push({ op: "add_item", collection: named.kind, slug: named.slug, item: entry.added });
    else outs.push({ op: "set_item_status", item: key, status: "archived" });
  }
  return [...adds, ...outs];
}
