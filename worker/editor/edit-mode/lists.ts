// The list half of Edit mode's draft (build 6, PR 2): items the owner added to or took out of a list inside a section that is
// already on a live page (the questions of a FAQ, the steps, the photos of a gallery). Pure: no I/O. It mirrors the sections' layout
// (layout.ts): a removed item keeps its place so "Take back" restores it, an added item starts as a copy of the list's last item and
// the owner's words in it are kept apart, as draft edits at /blocks/<n>/content<list>/@<id><field>, and fold into the item at publish.
// It turns that into the editor's own `remove_item` and `insert_item` operations, which run after the sets and before the section moves.
import type { AnyBlockDefinition, ListField, ObjectField } from "../../../src/blocks/schema.ts";
import { ACTION_STYLES, PAGE_PATH_RE, designsBeside, heldBy, rowRoom, type HeldDesign } from "../../../src/blocks/schema.ts";
import { vagueLinkProblem } from "../../../src/blocks/validate.ts";
import { editableFields, valueAt, type EditableField } from "../../../src/edit-mode/fields.ts";
import { designThatHolds, fewLine, fullLine, twoButtonsLine, type LimitName } from "../../../src/edit-mode/limits.ts";
import { checkNewItem, needsPhoto, newItemFields, type NewItemField } from "../../../src/edit-mode/new-item.ts";
import { UNFIT, itemWord, itemWords, distinctNames, ownerNames, tooLong, type OwnerNames } from "../../../src/edit-mode/owner-words.ts";
import { isObject } from "../json.ts";
import { asksForPhoneCopy } from "../uploads.ts";
import { PHONE_TWICE } from "./files-cap.ts";
import { foldedContent, has, isNewEntry, keyOf, own, setPointer, type EditLike, type Layouts } from "./layout.ts";
import { RULE_WORDS } from "./own-rules.ts";
import { onIt, type OnIt } from "../../../src/edit-mode/thing-names.ts";

export interface AddedItem {
  /** Counted up per list; never reused while the item is in the draft. */
  id: number;
  /** The item as it started: what the owner filled in, or a copy of the list's last item. The owner's words are draft edits, folded in by `foldedItem`. */
  content: unknown;
  /** Set on items added together in one request: the first one's id. They are one change and one row in the change list. */
  batch?: number;
}

/** The most items one request may add. */
export const BATCH_MAX = 24;

/** The added items as the owner's changes: the items of one batch together (while two or more of it are left), every other alone. */
export function addedGroups(added: readonly AddedItem[]): { batch?: number; items: AddedItem[] }[] {
  return added.flatMap((item) => {
    const members = item.batch === undefined ? [item] : added.filter((entry) => entry.batch === item.batch);
    if (members.length < 2) return [{ items: [item] }];
    return members[0] === item ? [{ batch: item.batch, items: members }] : [];
  });
}

export interface ListDraft {
  /** Original indexes (in the page file) of the items taken out. */
  removed: number[];
  added: AddedItem[];
  /** The list as the page file held it when the first change was made; a different list later makes the draft stale. */
  base: unknown[];
  /** The owner's order, when they moved an item (build 10, L2): every item, taken out ones too, as its original index or "@<id>". Absent while the order is the page file's. */
  order?: (number | string)[];
}

/** Per page, per list ("<block>|<pointer of the list in the block's content>", the block's original index), what the owner changed. */
export type Lists = Record<string, Record<string, ListDraft>>;

/** A list of objects in a block's content that the owner may add items to and take items out of. */
export interface ListSpec {
  /** The content field's name ("items"). */
  name: string;
  /** Its pointer inside the block's content ("/items"). */
  pointer: string;
  field: ListField & { of: ObjectField };
  item: ObjectField;
  /** What the owner reads for one item ("Question"). */
  itemWord: string;
  /** The type of the section that holds it. */
  type: string;
}

export type ValuedField = EditableField & OwnerNames & { value: unknown };

/** A section of a page: its index in the page file, or "@<id>" for one the owner added. */
export type SectionRef = number | string;

export interface ListView {
  block: SectionRef;
  pointer: string;
  /** The definition's own names, for the AI. */
  label: string;
  itemLabel: string;
  /** What the owner reads for one item ("Question"). */
  itemWord: string;
  min: number;
  max: number;
  live: number;
  removed: number[];
  /** `href` and `style`: an added button, whose place and look are not words. */
  added: { id: number; fields: ValuedField[]; href?: string; style?: string; /** In a section the owner added: the button's place, which is how it is named. */ at?: number }[];
  /** The items the list shows, in the owner's order (taken out ones left out; hidden ones in): an original index or "@<id>". */
  refs: (number | string)[];
  /** True when the owner moved an item (the order is not the page file's). */
  moved: boolean;
  /** The original indexes of the items hidden once the draft is applied, and of those the page file already hides. */
  hidden: number[];
  fileHidden: number[];
  canAdd: boolean;
  canRemove: boolean;
  /** Every item the list shows has a photo, so a new one must bring one. */
  needsPhoto: boolean;
  /** What one item holds, for the new-item flow. */
  fields: NewItemField[];
  /** The section's row of buttons (build 13): a new one brings its words and where it goes, and the editor draws no on-page Add for it. */
  row?: true;
  /** The section's design and its others with room for the rest of it, where they take different numbers of this list: `min` and `max` are the first's. */
  design?: string;
  designs?: HeldDesign[];
  /** How many files a publish carries for each new photo here, when that is more than one: these photos bring a phone copy (files-cap.ts). */
  filesEach?: 2;
  /** Why, in the owner's words; with `filesEach`. */
  filesWhy?: string;
}

/** The row of buttons a library section has (`buttons: "row"`): a list `defineBlock` adds, absent in a page file until used. */
export const BUTTON_LIST = "buttons";
export const isButtonRow = (spec: ListSpec): boolean => spec.name === BUTTON_LIST && spec.item.fields.action?.kind === "action";

/** The list in a block's content, or undefined when it has none. A button row that is not there yet is empty. */
export function liveListOf(definition: AnyBlockDefinition, spec: ListSpec, content: unknown): unknown[] | undefined {
  if (!isObject(content)) return undefined;
  const found = content[spec.name];
  if (Array.isArray(found)) return found;
  return found === undefined && definition.buttons === "row" && isButtonRow(spec) ? [] : undefined;
}

const NEW_BUTTON = "Write what the button says and where it goes.";
export const NO_BUTTON_WORDS = "Write what the button says.";
export const NO_BUTTON_PLACE = "Choose where the button goes.";

/** A new button as the owner filled it in: its words and where it goes (the draft judges the place against the site), or the first thing wrong. */
export function checkNewButton(spec: ListSpec, content: unknown): { ok: true; item: { action: { label: string; href: string; style?: string } } } | { ok: false; problem: string } {
  if (!isObject(content) || Object.keys(content).some((key) => key !== "action") || !isObject(content.action)) return { ok: false, problem: NEW_BUTTON };
  const { label, href, style } = content.action;
  if (Object.keys(content.action).some((key) => key !== "label" && key !== "href" && key !== "style")) return { ok: false, problem: UNFIT };
  if (typeof label !== "string" || label.trim() === "") return { ok: false, problem: NO_BUTTON_WORDS };
  const words = label.replace(/[\r\n\u2028\u2029]+/g, " ").trim();
  const action = spec.item.fields.action;
  const long = action.kind === "action" ? tooLong("Button", words.length, action.labelMax) : null;
  if (long !== null) return { ok: false, problem: long };
  if (vagueLinkProblem(words, "") !== null) return { ok: false, problem: RULE_WORDS.button };
  if (typeof href !== "string" || href === "") return { ok: false, problem: NO_BUTTON_PLACE };
  if (style !== undefined && !ACTION_STYLES.some((entry) => entry === style)) return { ok: false, problem: "That isn't one of this site's button looks." };
  return { ok: true, item: { action: { label: words, href, ...(style === undefined ? {} : { style: String(style) }) } } };
}

export const listKey = (block: number, pointer: string): string => `${block}|${pointer}`;
const KEY_PARSE = /^(0|[1-9][0-9]*)\|(\/[A-Za-z][A-Za-z0-9_-]*)$/;
export const LIST_POINTER_RE = /^\/[A-Za-z][A-Za-z0-9_-]*$/;

/** The list a key names: the block's original index and the list's pointer; null for anything else. */
export function parseListKey(key: string): { block: number; pointer: string } | null {
  const match = KEY_PARSE.exec(key);
  return match ? { block: Number(match[1]), pointer: match[2] } : null;
}

/** Whether a list of a section is the owner's to add to and take from: every one, but only its row of buttons in a section that lists a collection. */
export const listIsOffered = (definition: AnyBlockDefinition, name: string): boolean => definition.collection === undefined || (name === BUTTON_LIST && definition.buttons === "row");

/** The lists of a block definition the owner may add to and take from: top-level lists of objects. */
export function listSpecs(definition: AnyBlockDefinition): ListSpec[] {
  const out: ListSpec[] = [];
  for (const [name, field] of Object.entries(definition.fields)) {
    if (listIsOffered(definition, name) && field.kind === "list" && field.of.kind === "object" && LIST_POINTER_RE.test(`/${name}`)) out.push({ name, pointer: `/${name}`, field: { ...field, of: field.of }, item: field.of, itemWord: itemWord({ label: field.label, itemLabel: field.of.label, type: definition.type, word: field.itemWord }), type: definition.type });
  }
  return out;
}

// ---- Parsing a stored draft defensively ----

const isIndex = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const REF_RE = /^@[1-9][0-9]*$/;

function parseListDraft(value: unknown): ListDraft | null {
  if (!isObject(value) || !Array.isArray(value.removed) || !Array.isArray(value.added) || !Array.isArray(value.base)) return null;
  if (!value.removed.every(isIndex)) return null;
  const added: AddedItem[] = [];
  for (const item of value.added) {
    if (!isObject(item) || typeof item.id !== "number" || !Number.isInteger(item.id) || item.id < 1 || !("content" in item)) return null;
    if (added.some((entry) => entry.id === item.id)) return null;
    const batch = typeof item.batch === "number" && Number.isInteger(item.batch) && item.batch >= 1 ? item.batch : undefined;
    added.push({ id: item.id, content: item.content, ...(batch === undefined ? {} : { batch }) });
  }
  const removed = [...new Set(value.removed as number[])].sort((a, b) => a - b);
  const order = Array.isArray(value.order) && value.order.every((ref) => isIndex(ref) || (typeof ref === "string" && REF_RE.test(ref))) ? (value.order as (number | string)[]) : undefined;
  if (removed.length === 0 && added.length === 0 && order === undefined) return null;
  return { removed, added, base: value.base, ...(order === undefined ? {} : { order }) };
}

export function parseLists(value: unknown): Lists {
  const out: Lists = Object.create(null);
  if (!isObject(value)) return out;
  for (const [page, byKey] of Object.entries(value)) {
    if (!PAGE_PATH_RE.test(page) || !isObject(byKey)) continue;
    const kept: Record<string, ListDraft> = Object.create(null);
    for (const [key, entry] of Object.entries(byKey)) {
      const parsed = parseListKey(key) && parseListDraft(entry);
      if (parsed) kept[key] = parsed;
    }
    if (Object.keys(kept).length > 0) out[page] = kept;
  }
  return out;
}

// ---- Pointers ----

/** A pointer into a list's item on a page: `/blocks/<n>/content/<list>/<index or @id><rest>`. */
const ITEM_POINTER_RE = /^\/blocks\/(0|[1-9][0-9]*)\/content(\/[A-Za-z][A-Za-z0-9_-]*)\/(?:(0|[1-9][0-9]*)|@([1-9][0-9]*))(\/.*)?$/;

export interface ItemPointer {
  block: number;
  list: string;
  /** The item's index in the page file, or the id of an item the owner added. */
  original?: number;
  added?: number;
  /** What is left of the pointer inside the item ("/question"), "" for the item itself. */
  rest: string;
}

export function itemPointer(pointer: string): ItemPointer | null {
  const match = ITEM_POINTER_RE.exec(pointer);
  if (!match) return null;
  return {
    block: Number(match[1]),
    list: match[2],
    ...(match[3] === undefined ? {} : { original: Number(match[3]) }),
    ...(match[4] === undefined ? {} : { added: Number(match[4]) }),
    rest: match[5] ?? "",
  };
}

export const isAddedItemPointer = (pointer: string): boolean => itemPointer(pointer)?.added !== undefined;

/** The list draft a pointer's list has, if any. */
export function listDraftFor(lists: Lists, page: string, block: number, pointer: string): ListDraft | undefined {
  return own(own(lists, page) ?? {}, listKey(block, pointer));
}

/** Whether an edit is published as far as lists go: not when it sits in an item that is taken out (or an added item that is gone). */
export function listEditIsLive(edit: EditLike, lists: Lists): boolean {
  const named = itemPointer(edit.pointer);
  if (!named) return true;
  const draft = listDraftFor(lists, edit.page, named.block, named.list);
  if (named.added !== undefined) return draft?.added.some((item) => item.id === named.added) === true;
  return !(draft !== undefined && named.original !== undefined && draft.removed.includes(named.original));
}

// ---- What the list looks like with the draft applied ----

const blockRemoved = (layouts: Layouts, page: string, block: number): boolean =>
  (own(layouts, page) ?? []).some((entry) => !isNewEntry(entry) && entry.from === block && entry.removed === true);

/** An added item with the owner's words folded in (the copy it started as is the starting point). */
export function foldedItem(item: AddedItem, page: string, block: number, list: string, edits: readonly EditLike[]): unknown {
  const content = structuredClone(item.content);
  const prefix = `/blocks/${block}/content${list}/@${item.id}`;
  for (const edit of edits) {
    if (edit.page !== page || !edit.pointer.startsWith(prefix + "/")) continue;
    setPointer(content, edit.pointer.slice(prefix.length), edit.value);
  }
  return content;
}

/** What an item can be told by: the first words on it (its question, its title), and what its first photo shows. */
export const itemSays = (spec: ListSpec, content: unknown): OnIt => onIt(editableFields(spec.item.fields, content).map((field) => ({ kind: field.kind, value: valueAt(content, field.pointer) })));

/** The first words an item shows, to tell two items apart; "" for one with none, such as a photo. */
export const firstWords = (spec: ListSpec, content: unknown): string => itemSays(spec, content).words;

/** A live item with the owner's edits applied. */
function editedItem(live: unknown, page: string, block: number, list: string, index: number, edits: readonly EditLike[]): unknown {
  const content = structuredClone(live);
  const prefix = `/blocks/${block}/content${list}/${index}`;
  for (const edit of edits) {
    if (edit.page !== page || !edit.pointer.startsWith(prefix + "/")) continue;
    setPointer(content, edit.pointer.slice(prefix.length), edit.value);
  }
  return content;
}

export interface ShownItem {
  /** The item's index in the page file, or "@<id>" for an added item. */
  ref: number | string;
  content: unknown;
}

/** Every item of the list in the page file's order, then the added ones: the order nothing has been moved from. */
const naturalOrder = (liveCount: number, draft: ListDraft | undefined): (number | string)[] => [
  ...Array.from({ length: liveCount }, (_, index) => index),
  ...(draft?.added ?? []).map((item) => `@${item.id}`),
];

/** The refs of the items the list shows, in the owner's order: not the ones taken out. */
export function shownRefs(liveCount: number, draft: ListDraft | undefined): (number | string)[] {
  const all = naturalOrder(liveCount, draft);
  const present = new Set(all.map(String));
  const first = (draft?.order ?? []).filter((ref) => present.has(String(ref)));
  const seen = new Set(first.map(String));
  const full = [...first, ...all.filter((ref) => !seen.has(String(ref)))];
  return full.filter((ref) => typeof ref === "string" || !draft?.removed.includes(ref));
}

/** The items the list shows once the draft is applied, in the owner's order: the live items not taken out and the added ones. */
export function shownItems(live: readonly unknown[], draft: ListDraft | undefined, page: string, block: number, list: string, edits: readonly EditLike[]): ShownItem[] {
  return shownRefs(live.length, draft).flatMap((ref): ShownItem[] => {
    if (typeof ref === "number") return [{ ref, content: editedItem(live[ref], page, block, list, ref, edits) }];
    const item = draft?.added.find((entry) => `@${entry.id}` === ref);
    return item ? [{ ref, content: foldedItem(item, page, block, list, edits) }] : [];
  });
}

/** The items of a list that is held whole: each by its place. */
export const wholeItems = (live: readonly unknown[]): ShownItem[] => live.map((content, ref) => ({ ref, content }));

const isHiddenContent = (content: unknown): boolean => isObject(content) && content.hidden === true;

/** An added item's fields, with the pointers a draft edit uses (`/<list>/@<id>/question`, relative to the block's content) and names numbered by its place. */
export function addedFields(spec: ListSpec, id: number, place: number, content: unknown): (EditableField & OwnerNames)[] {
  const filler = Array.from({ length: place - 1 }, () => null);
  const fields = editableFields({ [spec.name]: spec.field }, { [spec.name]: [...filler, content] });
  const from = `${spec.pointer}/${place - 1}`;
  return distinctNames(fields.map((field) => ({
    ...field,
    ...ownerNames(field, { [spec.name]: spec.field }, { type: spec.type }, valueAt(content, field.pointer.slice(from.length))),
    pointer: `${spec.pointer}/@${id}${field.pointer.slice(from.length)}`,
  })));
}

/**
 * A list as it is now: a section's row of buttons takes two once the section's own button is out, here or on the live page
 * (`rowRoom`). `block` is the section; every other list is as the design the section has says (`holds`).
 */
export function specNow(definition: AnyBlockDefinition, spec: ListSpec, content: unknown, page: string, block: SectionRef, edits: readonly EditLike[], variant?: unknown): ListSpec {
  const held = heldBy(definition, variant, spec.name);
  if (!isButtonRow(spec) || definition.buttons !== "row") return held === null || (held.min === spec.field.min && held.max === spec.field.max) ? spec : { ...spec, field: { ...spec.field, ...held } };
  const max = rowRoom(definition.fields, content, (name) => edits.some((edit) => edit.page === page && edit.pointer === `/blocks/${block}/content/${name}` && edit.value === null));
  return { ...spec, field: { ...spec.field, max } };
}

/** Every item in the owner's order, whole: what a list of a new section holds after a change (it has no page file to keep apart from). */
export function listAfter(live: readonly unknown[], draft: ListDraft | null): unknown[] {
  if (draft === null) return [...live];
  return shownRefs(live.length, draft).map((ref) => (typeof ref === "number" ? live[ref] : draft.added.find((item) => `@${item.id}` === ref)?.content));
}

/** The design a section has: the owner's choice in the draft, else the page file's. */
export const designNow = (block: Readonly<Record<string, unknown>>, page: string, index: number, edits: readonly EditLike[]): unknown =>
  edits.find((edit) => edit.page === page && edit.pointer === `/blocks/${index}/variant`)?.value ?? block.variant;

/** A section's content with its lists as they are now: what a design has to have room for. */
export function listsNow(definition: AnyBlockDefinition, content: unknown, page: string, index: number, lists: Lists, edits: readonly EditLike[]): Record<string, unknown> {
  const out: Record<string, unknown> = isObject(content) ? { ...content } : {};
  for (const spec of listSpecs(definition)) {
    const live = liveListOf(definition, spec, content);
    if (live) out[spec.name] = shownItems(live, listDraftFor(lists, page, index, spec.pointer), page, index, spec.pointer, edits).map((item) => item.content);
  }
  return out;
}

/** How many entries show, of a list as the owner has it. */
export const showing = (shown: readonly ShownItem[]): number => shown.filter((item) => !isHiddenContent(item.content)).length;

/** A button of a new section's row: none is on the site yet, so the editor draws each and has to be told where it goes. */
function newRowButton(spec: ListSpec, content: unknown, at: number, block: string): ListView["added"][number] {
  const action = isObject(content) && isObject(content.action) ? content.action : {};
  const prefix = `${spec.pointer}/${at}`;
  return {
    id: at,
    at,
    href: String(action.href ?? ""),
    ...(typeof action.style === "string" ? { style: action.style } : {}),
    fields: addedFields(spec, at, at + 1, content).map((field) => {
      const rest = field.pointer.slice(`${spec.pointer}/@${at}`.length);
      return { ...field, pointer: `/blocks/${block}/content${prefix}${rest}`, value: valueAt(content, rest) };
    }),
  };
}

/** One list as the owner sees it. */
function viewOf(definition: AnyBlockDefinition, spec: ListSpec, live: readonly unknown[], block: SectionRef, draft: ListDraft | undefined, shown: readonly ShownItem[], publishing: boolean, beside: { design: unknown; designs: HeldDesign[] }): ListView {
  const row = isButtonRow(spec);
  const visible = showing(shown);
  const { designs } = beside;
  return {
    block,
    pointer: spec.pointer,
    label: spec.field.label,
    itemLabel: spec.item.label,
    itemWord: spec.itemWord,
    min: spec.field.min,
    max: spec.field.max,
    live: live.length,
    removed: draft?.removed ?? [],
    moved: draft?.order !== undefined,
    refs: shown.map((item) => item.ref),
    hidden: shown.flatMap((item) => (typeof item.ref === "number" && isHiddenContent(item.content) ? [item.ref] : [])).sort((a, b) => a - b),
    // A new section is in no page file yet, so none of its items is hidden there.
    fileHidden: typeof block === "string" ? [] : live.flatMap((item, at) => (isHiddenContent(item) ? [at] : [])),
    added: row && typeof block === "string" ? live.map((content, at) => newRowButton(spec, content, at, block)) : (draft?.added ?? []).map((item) => {
      const place = shown.findIndex((entry) => entry.ref === `@${item.id}`);
      const content = shown[place].content;
      const action = row && isObject(content) && isObject(content.action) ? content.action : null;
      return {
        id: item.id,
        ...(action ? { href: String(action.href), ...(typeof action.style === "string" ? { style: action.style } : {}) } : {}),
        fields: addedFields(spec, item.id, place + 1, content).map((field) => ({
          ...field,
          pointer: `/blocks/${block}/content${field.pointer}`,
          value: valueAt(content, field.pointer.slice(`${spec.pointer}/@${item.id}`.length)),
        })),
      };
    }),
    canAdd: !publishing && (shown.length < spec.field.max || designThatHolds(designs, shown.length + 1, visible + 1) !== null),
    canRemove: !publishing && (visible > spec.field.min || designThatHolds(designs, shown.length - 1, visible - 1) !== null),
    ...(designs.length > 0 ? { design: String(beside.design ?? definition.variants[0]?.name), designs } : {}),
    needsPhoto: needsPhoto(spec.field, shown.map((item) => item.content)),
    fields: newItemFields(spec.type, spec.field, isObject(definition.example) ? definition.example[spec.name] : undefined),
    ...(row ? { row: true as const } : {}),
    ...(asksForPhoneCopy(spec.item) ? { filesEach: 2 as const, filesWhy: PHONE_TWICE } : {}),
  };
}

/**
 * The lists of a page's sections as the owner sees them. `blocks` is the live page file's blocks (none for a new page); a section the
 * layout removed has no lists. A section the owner added holds its list whole, so its items are plain places and none is "added".
 */
export function listViews(
  blocks: readonly unknown[],
  registry: readonly AnyBlockDefinition[],
  page: string,
  lists: Lists,
  layouts: Layouts,
  edits: readonly EditLike[],
  publishing: boolean,
): ListView[] {
  const out: ListView[] = [];
  blocks.forEach((block, index) => {
    if (!isObject(block) || typeof block.type !== "string" || !isObject(block.content) || blockRemoved(layouts, page, index)) return;
    const definition = registry.find((entry) => entry.type === block.type);
    if (!definition) return;
    const design = designNow(block, page, index, edits);
    const now = listsNow(definition, block.content, page, index, lists, edits);
    for (const asDesigned of listSpecs(definition)) {
      const spec = specNow(definition, asDesigned, block.content, page, index, edits, design);
      const live = liveListOf(definition, spec, block.content);
      if (!live) continue;
      const draft = listDraftFor(lists, page, index, spec.pointer);
      out.push(viewOf(definition, spec, live, index, draft, shownItems(live, draft, page, index, spec.pointer, edits), publishing, { design, designs: designsBeside(definition, design, now, spec.name) }));
    }
  });
  for (const entry of own(layouts, page) ?? []) {
    const definition = isNewEntry(entry) && entry.removed !== true ? registry.find((item) => item.type === entry.type) : undefined;
    if (!definition || !isNewEntry(entry)) continue;
    const content = foldedContent(entry, page, edits);
    for (const asDesigned of listSpecs(definition)) {
      const spec = specNow(definition, asDesigned, content, page, keyOf(entry), [], entry.variant);
      const live = liveListOf(definition, spec, content);
      if (live) out.push(viewOf(definition, spec, live, keyOf(entry), undefined, wholeItems(live), publishing, { design: entry.variant, designs: designsBeside(definition, entry.variant, content, spec.name) }));
    }
  }
  return out;
}

// ---- The owner's actions ----

export type ListAction =
  /** `content` is the whole new item as the owner filled it in; `items` is several of them; with neither, the item starts as a copy of the last one. */
  | { action: "add-item"; block: SectionRef; list: string; content?: unknown; items?: unknown }
  /** Takes back the items added together. */
  | { action: "remove-batch"; block: SectionRef; list: string; batch: number }
  | { action: "remove-item"; block: SectionRef; list: string; index: number | string }
  | { action: "duplicate-item"; block: SectionRef; list: string; index: number | string }
  | { action: "restore-item"; block: SectionRef; list: string; index: number }
  | { action: "move-item"; block: SectionRef; list: string; index: number | string; direction: "up" | "down" }
  | { action: "reset-order"; block: SectionRef; list: string };

/** `added` and `left` answer an add of several items (how many went in, how many did not fit); `removed` a batch taken back. */
export type ListResult = { ok: true; draft: ListDraft | null; id?: string; added?: number; left?: number; removed?: number } | { ok: false; problem: string; limit?: LimitName };

const no = (problem: string, limit?: LimitName): { ok: false; problem: string; limit?: LimitName } => ({ ok: false, problem, ...(limit === undefined ? {} : { limit }) });
const NOT_THERE = "That item isn't on this page any more. Reload the page and try again.";

/** Applies one action to a list. `shown` is the list as it looks with the draft applied. Refuses, in plain words, past the list's limits. */
export function applyListAction(current: ListDraft | undefined, action: ListAction, spec: ListSpec, live: readonly unknown[], shown: readonly ShownItem[], example: unknown): ListResult {
  const draft: ListDraft = current ? structuredClone(current) : { removed: [], added: [], base: structuredClone([...live]) };
  const one = spec.itemWord.toLowerCase();
  const noun = itemWords(spec.itemWord);
  const word = { one, many: noun };
  const names = isButtonRow(spec) ? shown.map((item) => String(valueAt(item.content, "/action/label") ?? "")) : [];
  const full = (): ListResult => (isButtonRow(spec) ? no(twoButtonsLine(names.length === 2 ? names : []), "buttons") : no(fullLine(spec.field.max, word), "full"));
  const finish = (id?: string, counts: { added?: number; left?: number; removed?: number } = {}): ListResult => {
    // An order that is the page file's own is no order at all.
    if (draft.order && draft.order.every((ref, at) => ref === naturalOrder(live.length, draft)[at]) && draft.order.length === naturalOrder(live.length, draft).length) delete draft.order;
    return { ok: true, draft: draft.removed.length === 0 && draft.added.length === 0 && draft.order === undefined ? null : draft, ...(id === undefined ? {} : { id }), ...counts };
  };

  if (action.action === "add-item") {
    if (shown.length >= spec.field.max) return full();
    const nextId = (): number => draft.added.reduce((top, item) => Math.max(top, item.id), 0) + 1;
    const push = (content: unknown, batch?: number): number => {
      const id = nextId();
      draft.added.push({ id, content, ...(batch === undefined ? {} : { batch }) });
      if (draft.order) draft.order.push(`@${id}`);
      return id;
    };
    // A button is never a copy of another: it brings its own words and place.
    if (isButtonRow(spec)) {
      const made = checkNewButton(spec, "content" in action ? action.content : undefined);
      return made.ok ? finish(`@${push(made.item)}`) : no(made.problem);
    }
    if ("items" in action) {
      const items = action.items;
      if (!Array.isArray(items) || items.length === 0) return no(UNFIT);
      if (items.length > BATCH_MAX) return no(`You can add at most ${BATCH_MAX} ${noun} at once.`);
      // Each is checked beside the ones before it, as adding them one at a time would.
      const others = shown.map((item) => item.content);
      const checked: unknown[] = [];
      for (const [at, raw] of items.entries()) {
        const result = checkNewItem(spec.type, spec.field, spec.itemWord, raw, others);
        if (!result.ok) return no(`${spec.itemWord} ${at + 1}: ${result.problem}`);
        others.push(result.item);
        checked.push(result.item);
      }
      const fit = checked.slice(0, spec.field.max - shown.length);
      const first = nextId();
      for (const content of fit) push(content, fit.length > 1 ? first : undefined);
      return finish(`@${first}`, { added: fit.length, left: checked.length - fit.length });
    }
    let content: unknown;
    if ("content" in action) {
      const checked = checkNewItem(spec.type, spec.field, spec.itemWord, action.content, shown.map((item) => item.content));
      if (!checked.ok) return no(checked.problem);
      content = checked.item;
    } else {
      const last = shown[shown.length - 1]?.content ?? (Array.isArray(example) ? example[0] : undefined);
      if (last === undefined) return no(`There is no ${one} here to start from, so one can't be added.`);
      content = structuredClone(last);
      if (isObject(content)) delete content.hidden;
    }
    return finish(`@${push(content)}`);
  }

  if (action.action === "duplicate-item") {
    const from = shown.find((item) => item.ref === action.index);
    if (!from) return no(NOT_THERE);
    if (isButtonRow(spec)) return no("A button isn't duplicated. Add another with its own words and where it goes.");
    if (shown.length >= spec.field.max) return full();
    const id = draft.added.reduce((top, item) => Math.max(top, item.id), 0) + 1;
    const order = draft.order ? [...draft.order] : naturalOrder(live.length, draft);
    // The copy of a hidden one shows: until it is published there is no way to show it.
    const content = structuredClone(from.content);
    if (isObject(content)) delete content.hidden;
    draft.added.push({ id, content });
    order.splice(order.indexOf(action.index) + 1, 0, `@${id}`);
    draft.order = order;
    return finish(`@${id}`);
  }

  if (action.action === "restore-item") {
    if (!draft.removed.includes(action.index)) return no(`That ${one} isn't taken out.`);
    if (shown.length >= spec.field.max) return full();
    draft.removed = draft.removed.filter((index) => index !== action.index);
    return finish();
  }

  if (action.action === "reset-order") {
    delete draft.order;
    return finish();
  }

  if (action.action === "move-item") {
    const at = shown.findIndex((item) => item.ref === action.index);
    if (at === -1) return no(NOT_THERE);
    const step = action.direction === "up" ? -1 : 1;
    let next = at + step;
    while (next >= 0 && next < shown.length && isHiddenContent(shown[next].content)) next += step;
    if (next < 0 || next >= shown.length) return no(`This ${one} is already ${action.direction === "up" ? "first" : "last"}.`);
    const order = draft.order ? [...draft.order] : naturalOrder(live.length, draft);
    const from = order.indexOf(action.index);
    const to = order.indexOf(shown[next].ref);
    if (from === -1 || to === -1) return no(NOT_THERE);
    [order[from], order[to]] = [order[to], order[from]];
    draft.order = order;
    return finish();
  }

  const tooFew = fewLine(spec.field.min, word, "taken out");
  const visible = showing(shown);
  if (action.action === "remove-batch") {
    const gone = new Set(draft.added.filter((item) => item.batch === action.batch).map((item) => `@${item.id}`));
    if (gone.size === 0) return no(NOT_THERE);
    const left = shown.filter((item) => !gone.has(String(item.ref)) && !isHiddenContent(item.content)).length;
    if (left < spec.field.min) return no(fewLine(spec.field.min, word, "taken out", true), "few");
    draft.added = draft.added.filter((item) => item.batch !== action.batch);
    if (draft.order) draft.order = draft.order.filter((ref) => !gone.has(String(ref)));
    return finish(undefined, { removed: gone.size });
  }
  if (typeof action.index === "string") {
    const id = /^@([1-9][0-9]*)$/.exec(action.index);
    if (!id || !draft.added.some((item) => item.id === Number(id[1]))) return no(NOT_THERE);
    if (visible <= spec.field.min) return no(tooFew, "few");
    draft.added = draft.added.filter((item) => item.id !== Number(id[1]));
    if (draft.order) draft.order = draft.order.filter((ref) => ref !== action.index);
    return finish();
  }
  if (action.index >= live.length) return no(NOT_THERE);
  if (draft.removed.includes(action.index)) return no(`That ${one} is already taken out.`);
  const target = shown.find((item) => item.ref === action.index);
  if (visible <= spec.field.min && !(target && isHiddenContent(target.content))) return no(tooFew, "few");
  draft.removed = [...draft.removed, action.index].sort((a, b) => a - b);
  return finish();
}

// ---- The operations ----

/** Every list change as operations: for each list, the removals (highest first), then the additions at the end. Run after the sets, before the section moves. */
export function listOperations(lists: Lists, layouts: Layouts, skipPages: (page: string) => boolean, edits: readonly EditLike[]): unknown[] {
  const ops: unknown[] = [];
  for (const [page, byKey] of Object.entries(lists)) {
    if (skipPages(page)) continue;
    for (const [key, draft] of Object.entries(byKey)) {
      const named = parseListKey(key);
      if (!named || blockRemoved(layouts, page, named.block)) continue;
      const pointer = `/blocks/${named.block}/content${named.pointer}`;
      // A row of buttons that was not in the file yet is written whole: there is no list to put an item into.
      if (draft.base.length === 0 && named.pointer === `/${BUTTON_LIST}`) {
        ops.push({ op: "set", page, pointer, value: shownItems([], draft, page, named.block, named.pointer, edits).map((item) => item.content) });
        continue;
      }
      for (const index of [...draft.removed].sort((a, b) => b - a)) ops.push({ op: "remove_item", page, pointer, at: index + 1 });
      draft.added.forEach((item, at) => {
        ops.push({ op: "insert_item", page, pointer, at: draft.base.length - draft.removed.length + at + 1, value: foldedItem(item, page, named.block, named.pointer, edits) });
      });
      ops.push(...moveOperations(draft, page, named.block, named.pointer, pointer, edits));
    }
  }
  return ops;
}

/** The moves of a list: one `remove_item` and one `insert_item` (the same content) for each item that is not where the owner's order wants it, after the removals and additions. */
function moveOperations(draft: ListDraft, page: string, block: number, list: string, pointer: string, edits: readonly EditLike[]): unknown[] {
  if (!draft.order) return [];
  const wanted = shownRefs(draft.base.length, draft);
  const now = shownRefs(draft.base.length, { ...draft, order: undefined });
  const contentOf = (ref: number | string): unknown => {
    if (typeof ref === "number") return editedItem(draft.base[ref], page, block, list, ref, edits);
    const item = draft.added.find((entry) => `@${entry.id}` === ref);
    return item ? foldedItem(item, page, block, list, edits) : null;
  };
  const ops: unknown[] = [];
  wanted.forEach((ref, place) => {
    if (now[place] === ref) return;
    const from = now.indexOf(ref);
    ops.push({ op: "remove_item", page, pointer, at: from + 1 }, { op: "insert_item", page, pointer, at: place + 1, value: contentOf(ref) });
    now.splice(from, 1);
    now.splice(place, 0, ref);
  });
  return ops;
}

/** How many of the page's own items the draft moves. Where a new one stands is part of adding it, so a copy beside its original is one change. */
export function movedCount(draft: ListDraft): number {
  const order = draft.order?.filter((ref) => typeof ref === "number");
  return moveOperations({ ...draft, added: [], order }, "/", 0, "/x", "/x", []).length / 2;
}

/** The changes lists add to the owner's count: each item taken out, each item added (a batch added together is one) and each move, on a section that is still on the page. */
export function countListChanges(lists: Lists, layouts: Layouts, skipPages: (page: string) => boolean): number {
  let count = 0;
  for (const [page, byKey] of Object.entries(lists)) {
    if (skipPages(page)) continue;
    for (const [key, draft] of Object.entries(byKey)) {
      const named = parseListKey(key);
      if (named && !blockRemoved(layouts, page, named.block)) count += draft.removed.length + addedGroups(draft.added).length + movedCount(draft);
    }
  }
  return count;
}

/** Whether the draft still holds this added item (an edit at its pointer goes when it does not). */
export function hasAdded(lists: Lists, page: string, block: number, list: string, id: number): boolean {
  return has(lists, page) && listDraftFor(lists, page, block, list)?.added.some((item) => item.id === id) === true;
}
