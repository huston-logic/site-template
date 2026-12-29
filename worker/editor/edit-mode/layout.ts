// The layout half of Edit mode's draft (design S3 to S7): sections the owner added, moved or removed, and new pages. Pure: no I/O.
// A draft keeps, per page, the page's blocks in draft order. Each entry is a block that already exists (`from`, its index in the page
// file) or a new one (`id`). A removed block keeps its place so Take back restores it there. This file turns that into the
// editor's own operations (in the fixed order of S5), judges the owner's actions up front and names each section's limits.
import { sectionContent, type Resolved } from "./ask/new-words.ts";
import { partHeading } from "../../../src/edit-mode/owner-words.ts";
import { PAGE_PATH_RE, designsBeside, exampleFor, unheld, type AnyBlockDefinition } from "../../../src/blocks/schema.ts";
import { PUT_ABOVE_CLOSING, PUT_LAST, PUT_UNDER_TOP, clampLine, designThatHolds, type LimitName } from "../../../src/edit-mode/limits.ts";
import { copyLimit, mustKeep, moveLimits, pickable, placeFor, roomLimit } from "../../../src/edit-mode/sections.ts";
import { isObject } from "../json.ts";

export interface ExistingEntry {
  from: number;
  removed?: true;
}
export interface NewEntry {
  id: string;
  type: string;
  variant?: string;
  /**
   * The section's content: its design's example, or an ask's own words. The owner's words are kept apart, as draft edits at
   * /blocks/@<id>/content<field>, until a change to one of its lists folds them in (`foldSection`).
   */
  content: unknown;
  /** Set when the owner hid it: it goes on the page hidden. */
  hidden?: true;
  /** The section it was made from ("3" or "@id"): the page draws it from that one while it is there. */
  copyOf?: string;
  /** The published section it stands for ("3"), which an ask made into this other kind: the two are one change, and putting that one back takes this one away. */
  insteadOf?: string;
  /** The address that section had, so a link to it still goes somewhere. */
  anchor?: string;
  removed?: true;
}
export type LayoutEntry = ExistingEntry | NewEntry;

export interface NewPage {
  /** The name the owner typed; it is the hero's headline and the menu label. */
  name: string;
  title: string;
  description: string;
  menu: boolean;
}

export type Layouts = Record<string, LayoutEntry[]>;
export type Bases = Record<string, string[]>;
export type NewPages = Record<string, NewPage>;

/** What the operations need to know about an edit. */
export interface EditLike {
  page: string;
  pointer: string;
  value: unknown;
}

export const isNewEntry = (entry: LayoutEntry): entry is NewEntry => "id" in entry;
export const keyOf = (entry: LayoutEntry): string => (isNewEntry(entry) ? `@${entry.id}` : String(entry.from));

const ID_RE = /^[a-z0-9]{6}$/;
const NEW_POINTER_RE = /^\/blocks\/@([a-z0-9]{6})\/content(\/.*)$/;
const OLD_POINTER_RE = /^\/blocks\/(0|[1-9][0-9]*)\/content(\/.*)$/;
const OLD_VARIANT_RE = /^\/blocks\/(0|[1-9][0-9]*)\/variant$/;
const OLD_HIDDEN_RE = /^\/blocks\/(0|[1-9][0-9]*)\/hidden$/;
export const KEY_RE = /^(?:0|[1-9][0-9]*|@[a-z0-9]{6})$/;

/** A new block's id: 6 characters of a to z and 0 to 9, from the platform's random numbers (no modulo bias). */
export function newId(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  while (out.length < 6) {
    for (const byte of crypto.getRandomValues(new Uint8Array(12))) {
      if (byte < 252 && out.length < 6) out += alphabet[byte % 36];
    }
  }
  return out;
}

/** The new block an edit's pointer names, with the field's pointer inside its content; null for any other pointer. */
export function newBlockPointer(pointer: string): { id: string; field: string } | null {
  const match = NEW_POINTER_RE.exec(pointer);
  return match ? { id: match[1], field: match[2] } : null;
}

/** The page-file block an edit's pointer names (0-based index), or null. */
export function oldBlockIndex(pointer: string): number | null {
  const match = OLD_POINTER_RE.exec(pointer) ?? OLD_VARIANT_RE.exec(pointer) ?? OLD_HIDDEN_RE.exec(pointer);
  return match ? Number(match[1]) : null;
}

// ---- Parsing a stored draft defensively ----

function parseEntry(value: unknown): LayoutEntry | null {
  if (!isObject(value)) return null;
  const removed = value.removed === true ? ({ removed: true } as const) : {};
  if (typeof value.from === "number" && Number.isInteger(value.from) && value.from >= 0 && !("id" in value)) return { from: value.from, ...removed };
  if (typeof value.id === "string" && ID_RE.test(value.id) && typeof value.type === "string" && "content" in value) {
    return { id: value.id, type: value.type, ...(typeof value.variant === "string" ? { variant: value.variant } : {}), content: value.content, ...(value.hidden === true ? { hidden: true as const } : {}), ...(typeof value.copyOf === "string" ? { copyOf: value.copyOf } : {}), ...(typeof value.insteadOf === "string" ? { insteadOf: value.insteadOf } : {}), ...(typeof value.anchor === "string" ? { anchor: value.anchor } : {}), ...removed };
  }
  return null;
}

/** An own key of a plain-data map: a request's path such as "/constructor" never finds what the prototype holds. */
export const has = (map: object, key: string): boolean => Object.hasOwn(map, key);
export const own = <T>(map: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(map, key) ? map[key] : undefined);

export function parseLayouts(value: unknown): Layouts {
  const out: Layouts = Object.create(null);
  if (!isObject(value)) return out;
  for (const [page, list] of Object.entries(value)) {
    if (!PAGE_PATH_RE.test(page) || !Array.isArray(list)) continue;
    const entries = list.map(parseEntry);
    if (entries.every((entry): entry is LayoutEntry => entry !== null)) out[page] = entries;
  }
  return out;
}

export function parseBases(value: unknown): Bases {
  const out: Bases = Object.create(null);
  if (!isObject(value)) return out;
  for (const [page, list] of Object.entries(value)) {
    if (PAGE_PATH_RE.test(page) && Array.isArray(list) && list.every((type) => typeof type === "string")) out[page] = list as string[];
  }
  return out;
}

export function parseNewPages(value: unknown): NewPages {
  const out: NewPages = Object.create(null);
  if (!isObject(value)) return out;
  for (const [path, page] of Object.entries(value)) {
    if (!PAGE_PATH_RE.test(path) || !isObject(page)) continue;
    if (typeof page.name === "string" && typeof page.title === "string" && typeof page.description === "string" && typeof page.menu === "boolean") {
      out[path] = { name: page.name, title: page.title, description: page.description, menu: page.menu };
    }
  }
  return out;
}

// ---- Which existing sections count as moved ----

/** The largest set of existing sections that keep their order (a longest increasing run of the original indexes); the rest are the moved ones. */
function stayingSet(order: number[]): Set<number> {
  const n = order.length;
  const length: number[] = Array(n).fill(1);
  const previous: number[] = Array(n).fill(-1);
  let best = -1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if (order[j] < order[i] && length[j] + 1 > length[i]) {
        length[i] = length[j] + 1;
        previous[i] = j;
      }
    }
    if (best === -1 || length[i] > length[best]) best = i;
  }
  const out = new Set<number>();
  for (let at = best; at !== -1; at = previous[at]) out.add(order[at]);
  return out;
}

/** The original indexes of the existing, not removed sections that sit out of their order. */
export function movedFrom(entries: readonly LayoutEntry[]): Set<number> {
  const order = entries.filter((entry): entry is ExistingEntry => !isNewEntry(entry) && entry.removed !== true).map((entry) => entry.from);
  const staying = stayingSet(order);
  return new Set(order.filter((from) => !staying.has(from)));
}

/** True when the entries are exactly the page as it is: nothing added, removed or moved. */
export const isNatural = (entries: readonly LayoutEntry[]): boolean => entries.every((entry, index) => !isNewEntry(entry) && entry.removed !== true && entry.from === index);

export const naturalEntries = (count: number): LayoutEntry[] => Array.from({ length: count }, (_, from) => ({ from }));

// ---- Editing a pointer in plain data ----

function tokensOf(pointer: string): string[] {
  return pointer.slice(1).split("/").map((token) => token.replace(/~1/g, "/").replace(/~0/g, "~"));
}

/** Sets the value at an RFC 6901 pointer inside `root` (changed in place); "" or null removes an object's key instead. Quietly ignores a path that is not there. */
export function setPointer(root: unknown, pointer: string, value: unknown): void {
  const tokens = tokensOf(pointer);
  let at: unknown = root;
  for (const token of tokens.slice(0, -1)) {
    at = Array.isArray(at) ? at[Number(token)] : isObject(at) ? at[token] : undefined;
  }
  const last = tokens[tokens.length - 1];
  const removing = value === "" || value === null;
  if (Array.isArray(at)) {
    if (!removing && /^(0|[1-9][0-9]*)$/.test(last) && Number(last) < at.length) at[Number(last)] = value;
  } else if (isObject(at)) {
    if (removing) delete at[last];
    else at[last] = value;
  }
}

/** The words of a new section folded into its content for good, so its lists can be changed: the page's entries and the edits that are left. Null when the page has no such section. */
export function foldSection<T extends EditLike>(entries: readonly LayoutEntry[] | undefined, page: string, key: string, edits: readonly T[]): { entry: NewEntry; entries: LayoutEntry[]; edits: T[] } | null {
  const found = entries?.find((item): item is NewEntry => isNewEntry(item) && keyOf(item) === key);
  if (!entries || !found) return null;
  const entry: NewEntry = { ...found, content: foldedContent(found, page, edits) };
  return { entry, entries: entries.map((item) => (item === found ? entry : item)), edits: edits.filter((edit) => !(edit.page === page && newBlockPointer(edit.pointer)?.id === found.id)) };
}

/** A new block's content with the owner's edits folded in (the example's words are the starting point). */
export function foldedContent(entry: NewEntry, page: string, edits: readonly EditLike[]): unknown {
  const content = structuredClone(entry.content);
  for (const edit of edits) {
    if (edit.page !== page) continue;
    const named = newBlockPointer(edit.pointer);
    if (named && named.id === entry.id) setPointer(content, named.field, edit.value);
  }
  return content;
}

// ---- The operations (S5) ----

function blockOf(entry: NewEntry, page: string, edits: readonly EditLike[]): Record<string, unknown> {
  return { type: entry.type, ...(entry.variant === undefined ? {} : { variant: entry.variant }), ...(entry.anchor === undefined ? {} : { anchor: entry.anchor }), ...(entry.hidden === true ? { hidden: true } : {}), content: foldedContent(entry, page, edits) };
}

/** One live page's layout as operations: removes (highest first), then the moves, then the inserts. */
export function pageOperations(page: string, entries: readonly LayoutEntry[], edits: readonly EditLike[]): unknown[] {
  const ops: unknown[] = [];
  const kept = entries.filter((entry) => entry.removed !== true);
  for (const entry of entries.filter((item): item is ExistingEntry => !isNewEntry(item) && item.removed === true).sort((a, b) => b.from - a.from)) {
    ops.push({ op: "remove_block", page, block: entry.from + 1 });
  }
  // What the page holds now, as original indexes: the existing sections that were not removed, in page order.
  const current = entries.filter((entry): entry is ExistingEntry => !isNewEntry(entry) && entry.removed !== true).map((entry) => entry.from).sort((a, b) => a - b);
  const wanted = kept.filter((entry): entry is ExistingEntry => !isNewEntry(entry)).map((entry) => entry.from);
  const staying = stayingSet(wanted);
  for (const from of wanted) {
    if (staying.has(from)) continue;
    const at = current.indexOf(from);
    current.splice(at, 1);
    const before = wanted[wanted.indexOf(from) - 1];
    const to = before === undefined ? 0 : current.indexOf(before) + 1;
    current.splice(to, 0, from);
    if (to !== at) ops.push({ op: "move_block", page, from: at + 1, to: to + 1 });
  }
  kept.forEach((entry, index) => {
    if (isNewEntry(entry)) ops.push({ op: "insert_block", page, at: index + 1, block: blockOf(entry, page, edits) });
  });
  return ops;
}

/** The page file a new page becomes. `order` is its place in the menu when `menu` is set. */
export function newPageFile(path: string, info: NewPage, entries: readonly LayoutEntry[], edits: readonly EditLike[], order: number): Record<string, unknown> {
  const blocks = entries.filter((entry): entry is NewEntry => isNewEntry(entry) && entry.removed !== true).map((entry) => blockOf(entry, path, edits));
  return {
    path,
    title: info.title,
    description: info.description,
    status: "live",
    ...(info.menu ? { menu: { label: info.name, order, places: ["header", "footer"] } } : {}),
    blocks,
  };
}

/** Every layout and new page as operations: each live page's, then each new page's `add_page`. */
export function structuralOperations(layouts: Layouts, pages: NewPages, edits: readonly EditLike[], firstMenuOrder: number): unknown[] {
  const ops: unknown[] = [];
  for (const [page, entries] of Object.entries(layouts)) {
    if (has(pages, page)) continue;
    ops.push(...pageOperations(page, entries, edits));
  }
  Object.entries(pages).forEach(([path, info], index) => {
    ops.push({ op: "add_page", page: newPageFile(path, info, own(layouts, path) ?? [], edits, firstMenuOrder + index * 10) });
  });
  return ops;
}

/** Whether an edit is published: not when it sits in a section that is removed (or one that is not on its page any more). */
export function editIsLive(edit: EditLike, layouts: Layouts): boolean {
  const entries = own(layouts, edit.page);
  if (entries === undefined) return newBlockPointer(edit.pointer) === null;
  const named = newBlockPointer(edit.pointer);
  if (named) return entries.some((entry) => isNewEntry(entry) && entry.id === named.id && entry.removed !== true);
  const index = oldBlockIndex(edit.pointer);
  if (index === null) return true;
  return !entries.some((entry) => !isNewEntry(entry) && entry.from === index && entry.removed === true);
}

/** The section that stands in place of this one, which was taken out for it. */
export const standsFor = (entries: readonly LayoutEntry[], entry: LayoutEntry): NewEntry | undefined =>
  entry.removed === true ? entries.find((item): item is NewEntry => isNewEntry(item) && item.removed !== true && item.insteadOf === keyOf(entry)) : undefined;

/** The number of changes the owner sees (S7): each live edit, each added, moved or removed section on a page (one made into another kind once), each new page. */
export function countChanges(edits: readonly EditLike[], layouts: Layouts, pages: NewPages): number {
  let count = edits.filter((edit) => editIsLive(edit, layouts)).length + Object.keys(pages).length;
  for (const [page, entries] of Object.entries(layouts)) {
    if (has(pages, page)) continue;
    count += entries.filter((entry) => (isNewEntry(entry) ? entry.removed !== true : entry.removed === true && standsFor(entries, entry) === undefined)).length;
    count += movedFrom(entries).size;
  }
  return count;
}

/** The pages the operations touch (an `add_page` names its own path), for the cap. */
export function pagesOf(operations: readonly unknown[]): Set<string> {
  const out = new Set<string>();
  for (const op of operations) {
    if (!isObject(op)) continue;
    const page = op.op === "add_page" && isObject(op.page) ? op.page.path : op.page;
    if (typeof page === "string") out.add(page);
  }
  return out;
}

// ---- The owner's actions (S8) ----

/** What an action needs to know about the page. */
export interface LayoutContext {
  page: string;
  registry: readonly AnyBlockDefinition[];
  liveKinds: ReadonlySet<string>;
  contactPath: string;
  catalogPath: string | null;
  /** The type of each block in the live page file, by index; empty for a new page. */
  liveTypes: readonly string[];
  /** The variant each live block shows. */
  liveVariants: readonly string[];
  /** Whether each live block is hidden in the page file. */
  liveHidden?: readonly boolean[];
  /** The content of each live block, by index, to read a section's own heading from. */
  liveContents?: readonly unknown[];
  /** The draft's edits, to read a section's hidden state and its heading from. */
  edits?: readonly EditLike[];
}

export interface EntryView {
  key: string;
  type: string;
  variant: string;
  title: string;
  /** The section's own heading as the owner has it now, cut to one short line; "" when it has none. */
  heading: string;
  isNew: boolean;
  removed: boolean;
  moved: boolean;
  /** Hidden once the draft is applied, and hidden in the page file now. */
  hidden: boolean;
  fileHidden: boolean;
  keep: string | null;
  up: string | null;
  down: string | null;
  /** Why it can't be duplicated, or null when it can. */
  dup: string | null;
  /** The section it was made from, for one that is new. */
  copyOf?: string;
  /** On a section that was taken out: another one stands in its place, so nothing of it shows, not even its Take back. */
  replaced?: true;
}

const TAKE_BACK_FIRST = "Take this section back first.";

const typeOf = (entry: LayoutEntry, ctx: LayoutContext): string => (isNewEntry(entry) ? entry.type : (ctx.liveTypes[entry.from] ?? ""));

/** Whether a section is hidden once the draft is applied. */
function entryHidden(entry: LayoutEntry, ctx: LayoutContext): boolean {
  if (isNewEntry(entry)) return entry.hidden === true;
  const edit = (ctx.edits ?? []).find((item) => item.page === ctx.page && item.pointer === `/blocks/${entry.from}/hidden`);
  return edit ? edit.value === true : ctx.liveHidden?.[entry.from] === true;
}

/** A live section's content with the draft's heading on it. */
function headingEdited(content: unknown, ctx: LayoutContext, index: number): Record<string, unknown> {
  const out: Record<string, unknown> = isObject(content) ? { title: content.title, heading: content.heading } : {};
  for (const name of ["title", "heading"]) {
    const edit = (ctx.edits ?? []).find((item) => item.page === ctx.page && item.pointer === `/blocks/${index}/content/${name}`);
    if (edit) out[name] = edit.value;
  }
  return out;
}

/** The entries as the owner sees them: each section's name, state and what the owner may do with it. */
export function entryViews(entries: readonly LayoutEntry[], ctx: LayoutContext): EntryView[] {
  const kept = entries.filter((entry) => entry.removed !== true);
  const types = kept.map((entry) => typeOf(entry, ctx));
  const limits = moveLimits(types, ctx.registry);
  const moved = movedFrom(entries);
  return entries.map((entry) => {
    const type = typeOf(entry, ctx);
    const def = ctx.registry.find((item) => item.type === type);
    const variant = isNewEntry(entry) ? (entry.variant ?? def?.variants[0]?.name ?? "default") : (ctx.liveVariants[entry.from] ?? def?.variants[0]?.name ?? "default");
    const fileHidden = !isNewEntry(entry) && ctx.liveHidden?.[entry.from] === true;
    const hidden = entryHidden(entry, ctx);
    const heading = partHeading(isNewEntry(entry) ? foldedContent(entry, ctx.page, ctx.edits ?? []) : headingEdited(ctx.liveContents?.[entry.from], ctx, entry.from));
    const base = { key: keyOf(entry), type, variant, title: def?.title ?? type, heading, isNew: isNewEntry(entry), hidden, fileHidden };
    if (entry.removed === true) return { ...base, removed: true, moved: false, keep: null, up: TAKE_BACK_FIRST, down: TAKE_BACK_FIRST, dup: TAKE_BACK_FIRST, ...(standsFor(entries, entry) === undefined ? {} : { replaced: true as const }) };
    const at = kept.indexOf(entry);
    const keep = mustKeep({ page: ctx.page, type, index: at, contactPath: ctx.contactPath, catalogPath: ctx.catalogPath });
    return { ...base, removed: false, moved: !isNewEntry(entry) && moved.has(entry.from), keep, up: limits[at].up, down: limits[at].down, dup: copyLimit(types, at, ctx.registry, ctx.liveKinds)?.problem ?? null, ...(isNewEntry(entry) && entry.copyOf !== undefined ? { copyOf: entry.copyOf } : {}) };
  });
}

export type LayoutAction =
  /** `words`: an ask's own words for the new section, in place of the design's example. `insteadOf`: the section it takes the place of, with that one's address. */
  | { action: "add"; after: string | null; type: string; variant?: string; words?: Resolved[]; insteadOf?: string; anchor?: string }
  | { action: "move"; block: string; direction: "up" | "down" }
  | { action: "move"; block: string; to: number }
  /** `copy`: the section as it looks now, read by the draft. */
  | { action: "duplicate"; block: string; copy?: Pick<NewEntry, "variant" | "content" | "hidden"> }
  | { action: "remove"; block: string }
  | { action: "restore"; block: string };

export type LayoutResult = { ok: true; entries: LayoutEntry[]; id?: string; position?: number; total?: number; said?: string } | { ok: false; problem: string; limit?: LimitName };

const no = (problem: string, limit?: LimitName): { ok: false; problem: string; limit?: LimitName } => ({ ok: false, problem, ...(limit === undefined ? {} : { limit }) });
const NOT_THERE = "That section isn't on this page any more. Reload the page and try again.";

/** Applies one action to a page's entries. Refuses, in plain words, what the page must keep and what cannot move; the editor's own build judges the rest. */
export function applyLayoutAction(entries: readonly LayoutEntry[], input: LayoutAction, ctx: LayoutContext): LayoutResult {
  const list = [...entries];
  const indexOfKey = (key: string): number => list.findIndex((entry) => keyOf(entry) === key);

  if (input.action === "add") {
    const def = ctx.registry.find((item) => item.type === input.type);
    if (!def || !pickable(def, ctx.liveKinds)) return no("That kind of section can't be added here. Pick one from the list.");
    const variant = input.variant ?? def.variants[0]?.name;
    if (variant === undefined || !def.variants.some((item) => item.name === variant)) return no("That style isn't one of this section's designs. Pick one from the list.");
    let at = 0;
    // The one it takes the place of goes first: the page needs no room for both, and the place is that one's own.
    const old = input.insteadOf === undefined ? undefined : list[indexOfKey(input.insteadOf)];
    if (input.insteadOf !== undefined) {
      if (!old || old.removed === true) return no(NOT_THERE);
      const keep = mustKeep({ page: ctx.page, type: typeOf(old, ctx), index: list.filter((item) => item.removed !== true).indexOf(old), contactPath: ctx.contactPath, catalogPath: ctx.catalogPath });
      if (keep !== null) return no(keep, "stays");
      at = list.indexOf(old);
      if (isNewEntry(old)) list.splice(at, 1);
      else list[at++] = { ...old, removed: true };
    } else if (input.after !== null) {
      const found = indexOfKey(input.after);
      if (found === -1) return no(NOT_THERE);
      at = found + 1;
    }
    const here = list.filter((item) => item.removed !== true);
    const types = here.map((item) => typeOf(item, ctx));
    const why = roomLimit(types, def.type, ctx.registry, ctx.liveKinds);
    if (why !== null) return no(why.problem, why.limit);
    // Asked for above the top, below the closing section or in the middle for a closing one: the nearest place it can have.
    const asked = list.slice(0, at).filter((item) => item.removed !== true).length;
    const before = placeFor(types, asked, def.type, ctx.registry);
    if (before !== asked) at = before === 0 ? 0 : list.indexOf(here[before - 1]) + 1;
    const said = before === asked ? undefined : before < asked ? PUT_ABOVE_CLOSING : def.placement.position === "last" ? PUT_LAST : before === 0 ? undefined : PUT_UNDER_TOP;
    const made = input.words === undefined ? { ok: true as const, content: structuredClone(exampleFor(def, variant)) as Record<string, unknown> } : sectionContent(def, input.words);
    if (!made.ok) return no(`${made.problem.charAt(0).toUpperCase()}${made.problem.slice(1)}.`);
    // More photos than the design asked for holds, or fewer than it needs: one of its other designs takes them.
    const fits = unheld(def, variant, made.content)[0];
    const entry: NewEntry = { id: newId(), type: def.type, variant: fits === undefined ? variant : (designThatHolds(designsBeside(def, variant, made.content, fits.list), fits.all, fits.shown)?.name ?? variant), content: made.content };
    if (old) {
      const published = isNewEntry(old) ? old.insteadOf : keyOf(old);
      if (published !== undefined) entry.insteadOf = published;
      if (entryHidden(old, ctx)) entry.hidden = true;
      if (input.anchor !== undefined && def.fixedAnchor === undefined) entry.anchor = input.anchor;
    }
    list.splice(at, 0, entry);
    return { ok: true, entries: list, id: `@${entry.id}`, position: before + 1, total: list.filter((item) => item.removed !== true).length, ...(said === undefined ? {} : { said }) };
  }

  const at = indexOfKey(input.block);
  if (at === -1) return no(NOT_THERE);
  const entry = list[at];

  if (input.action === "restore") {
    if (entry.removed !== true) return no("That section is already on the page.");
    // What was made of it goes as it comes back.
    const made = standsFor(list, entry);
    if (made) list.splice(list.indexOf(made), 1);
    const at = list.indexOf(entry);
    // A closing section was added in the meantime, or other sections were put after its place.
    const here = list.filter((item) => item.removed !== true);
    const types = here.map((item) => typeOf(item, ctx));
    const why = roomLimit(types, typeOf(entry, ctx), ctx.registry, ctx.liveKinds, true);
    if (why !== null) return no(why.problem, why.limit);
    const back = { ...entry };
    delete back.removed;
    const asked = list.slice(0, at).filter((item) => item.removed !== true).length;
    const before = asked === 0 ? 0 : placeFor(types, asked, typeOf(entry, ctx), ctx.registry);
    list[at] = back;
    if (before !== asked) {
      list.splice(at, 1);
      list.splice(list.indexOf(here[before - 1]) + 1, 0, back);
    }
    return { ok: true, entries: list };
  }

  if (entry.removed === true) return no(TAKE_BACK_FIRST);
  const kept = list.filter((item) => item.removed !== true);
  const place = kept.indexOf(entry);

  if (input.action === "duplicate") {
    const why = copyLimit(kept.map((item) => typeOf(item, ctx)), place, ctx.registry, ctx.liveKinds);
    if (why !== null) return no(why.problem, why.limit);
    if (input.copy === undefined) return no(NOT_THERE);
    const copy: NewEntry = { id: newId(), type: typeOf(entry, ctx), ...input.copy, copyOf: input.block };
    list.splice(at + 1, 0, copy);
    return { ok: true, entries: list, id: keyOf(copy), position: place + 2, total: kept.length + 1 };
  }

  if (input.action === "remove") {
    const keep = mustKeep({ page: ctx.page, type: typeOf(entry, ctx), index: place, contactPath: ctx.contactPath, catalogPath: ctx.catalogPath });
    if (keep !== null) return no(keep, "stays");
    // One that was never published leaves nothing behind, as an item the owner added does: Undo brings it back. A published one keeps its place for Take back.
    if (isNewEntry(entry)) list.splice(at, 1);
    else list[at] = { ...entry, removed: true };
    return { ok: true, entries: list };
  }

  // move: step by step, so every step meets the limits of the order it starts from. Asked for a place it can't have, it goes as far as it can.
  let edge: "top" | "closing" | null = null;
  let target = "to" in input ? input.to : place + (input.direction === "up" ? -1 : 1) + 1;
  if (!Number.isInteger(target) || target < 1 || target > kept.length) return no("There is no such place on this page.");
  const types = kept.map((item) => typeOf(item, ctx));
  let now = place;
  while (now !== target - 1) {
    const dir = target - 1 < now ? "up" : "down";
    const limit = moveLimits(types, ctx.registry)[now][dir];
    if (limit !== null) {
      const own = ctx.registry.find((def) => def.type === types[now])?.placement.position;
      if (!("to" in input) || now === 0 || own === "first" || own === "last") return no(limit, now === 0 || own === "first" || own === "last" ? "stays" : dir === "up" ? "top" : "closing");
      edge = dir === "up" ? "top" : "closing";
      target = now + 1;
      break;
    }
    const next = now + (dir === "up" ? -1 : 1);
    [types[now], types[next]] = [types[next], types[now]];
    now = next;
  }
  const said = edge === null ? {} : { said: clampLine(edge, now === place ? null : target) };
  if (now === place) return { ok: true, entries: list, position: place + 1, total: kept.length, ...said };
  const rest = list.filter((item) => item !== entry);
  const keptRest = rest.filter((item) => item.removed !== true);
  const before = keptRest[target - 1];
  rest.splice(before === undefined ? rest.length : rest.indexOf(before), 0, entry);
  return { ok: true, entries: rest, position: target, total: kept.length, ...said };
}
