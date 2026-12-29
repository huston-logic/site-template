// The page files try-it mode serves (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T4): for one live page
// file, the editable blocks and each field's value, in the shape build 1's state answer gives (worker/editor/edit-mode/drafts.ts).
// Only what a visitor can already see on the page, plus the public limits. Import-free apart from the block schema and the
// field rules, so scripts/finish-build.mjs, the Worker and the tests share it.
import type { TryItLayoutEntry, TryItList, TryItPage } from "../../worker/editor/edit-mode/try-it/contract.ts";
import { fileForPath, heldBy, rowRoom } from "../blocks/schema.ts";
import { sectionIsOut } from "../blocks/sequence.ts";
import { spotsOf } from "./spots.ts";
import type { AnyBlockDefinition } from "../blocks/schema.ts";
import { blockFields, valueAt } from "./fields.ts";
import { ITEM_WORD, TESTIMONIAL_WHY, addFormFor } from "./item-forms.ts";
import { needsPhoto, newItemFields } from "./new-item.ts";
import { itemWord } from "./owner-words.ts";
import { mustKeep } from "./sections.ts";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Where the page's blocks sit and which must stay (contact page, catalog page); given, the page also lists every block in `layout`. */
export type TryItLayoutContext = {
  contactPath: string;
  catalogPath: string | null;
  /** Today in the site's time zone and the collections with something to show: a section the build leaves out is no spot for a link. */
  shows?: { today: string; kinds: ReadonlySet<string> };
};

/**
 * The lists of objects the demo may add to and take from (of a collection's block only its row of buttons); the same rule as listSpecs in
 * the Worker. `block` is the section's place in the page file; a design the demo can add (sections.json) has none yet, so it is -1 there.
 */
export function tryItLists(definition: AnyBlockDefinition, content: unknown, block: number, variant?: unknown): TryItList[] {
  const type = definition.type;
  const lists: TryItList[] = [];
  if (!isRecord(content)) return lists;
  for (const [name, field] of Object.entries(definition.fields)) {
    // A row of buttons that is not in the file yet is empty, as the Worker reads it (lists.ts, liveListOf).
    const row = name === "buttons" && definition.buttons === "row";
    if (definition.collection !== undefined && !row) continue;
    const items = content[name] === undefined && row ? [] : content[name];
    if (field.kind === "list" && field.of.kind === "object" && /^[A-Za-z][A-Za-z0-9_-]*$/.test(name) && Array.isArray(items)) {
      const own = row ? Object.keys(definition.fields).find((key) => definition.fields[key]?.kind === "action" && content[key] !== undefined) : undefined;
      // What each design takes, where they differ: the demo changes the design when a list is full, as the Worker does.
      const designs = !row && definition.variants.some((entry) => entry.holds?.[name] !== undefined) ? definition.variants.map((entry) => ({ name: entry.name, ...(heldBy(definition, entry.name, name) ?? { min: field.min, max: field.max }) })) : [];
      const hidden = items.flatMap((item, at) => (isRecord(item) && item["hidden"] === true ? [at] : []));
      lists.push({ block, pointer: `/${name}`, label: field.label, itemLabel: field.of.label, itemWord: itemWord({ label: field.label, itemLabel: field.of.label, type, word: field.itemWord }), min: field.min, max: row ? rowRoom(definition.fields, content) : field.max, live: items.length, ...(hidden.length > 0 ? { hidden } : {}), needsPhoto: needsPhoto({ ...field, of: field.of }, items), fields: newItemFields(type, { ...field, of: field.of }, isRecord(definition.example) ? definition.example[name] : undefined), ...(row ? { row: true as const } : {}), ...(designs.length > 0 ? { designs, design: typeof variant === "string" ? variant : definition.variants[0].name } : {}), ...(own !== undefined ? { own: `/${own}` } : {}) });
    }
  }
  return lists;
}

/**
 * The page's editable blocks, or null unless the file is a live page with at least one editable block. A block with no editable
 * field is left out. With `context` (build 4: sections), every live page gets a file, even one with no editable block, and the
 * file lists each block in `layout` so the demo can move and remove sections.
 */
export function tryItPage(file: unknown, registry: readonly AnyBlockDefinition[], context?: TryItLayoutContext): TryItPage | null {
  if (!isRecord(file) || file["status"] !== "live" || typeof file["path"] !== "string" || !Array.isArray(file["blocks"])) return null;
  const blocks: TryItPage["blocks"] = [];
  const layout: TryItLayoutEntry[] = [];
  const lists: TryItList[] = [];
  const collections: NonNullable<TryItPage["collections"]> = [];
  const path = file["path"];
  file["blocks"].forEach((block: unknown, index) => {
    if (!isRecord(block) || typeof block["type"] !== "string") return;
    const type = block["type"];
    const definition = registry.find((entry) => entry.type === type);
    if (!definition) return;
    if (context !== undefined) {
      const variant = typeof block["variant"] === "string" ? block["variant"] : (definition.variants[0]?.name ?? "default");
      const { maxPerPage } = definition.placement;
      layout.push({
        index,
        type,
        variant,
        title: definition.title,
        position: definition.placement.position,
        ...(typeof maxPerPage === "number" ? { maxPerPage } : {}),
        keep: mustKeep({ page: path, type, index, contactPath: context.contactPath, catalogPath: context.catalogPath }),
        ...(block["hidden"] === true ? { hidden: true as const } : {}),
      });
    }
    const content = block["content"];
    // The collection a list block shows, and what the New screen offers there (the same words the Worker gives).
    const word = definition.collection === undefined ? undefined : ITEM_WORD[definition.collection];
    if (definition.collection !== undefined && word !== undefined) {
      const form = addFormFor(definition.collection);
      collections.push({ block: index, kind: definition.collection, word, canAdd: form !== undefined, ...(form === undefined ? { why: TESTIMONIAL_WHY } : {}), fields: form?.fields ?? [] });
    }
    lists.push(...tryItLists(definition, content, index, block["variant"]));
    const fields = blockFields(type, definition.fields, block["content"]);
    if (fields.length === 0) return;
    blocks.push({ index, type, fields: fields.map((field) => ({ ...field, value: valueAt(block["content"], field.pointer) ?? null })) });
  });
  // A page with nothing to change gets no file, so the demo says the page can't be edited here.
  // What **Where it goes** offers on this page, and why a section takes no buttons.
  const shows = context?.shows;
  const isOut = (block: Record<string, unknown>): boolean =>
    shows === undefined ? block["hidden"] === true : sectionIsOut({ type: String(block["type"]), hidden: block["hidden"], content: block["content"] }, registry.find((entry) => entry.type === block["type"]), shows.today, (kind) => shows.kinds.has(kind));
  const spots = spotsOf({ path, blocks: file["blocks"], gone: new Set(file["blocks"].flatMap((block: unknown, index) => (isRecord(block) && isOut(block) ? [index] : []))) }, registry, []);
  const noButtons = file["blocks"].flatMap((block: unknown, index) => {
    const rule = isRecord(block) ? registry.find((entry) => entry.type === block["type"])?.buttons : undefined;
    return typeof rule === "object" ? [{ block: index, reason: rule.none }] : [];
  });
  const extra = { ...(lists.length > 0 ? { lists } : {}), ...(collections.length > 0 ? { collections } : {}), ...(spots.length > 0 ? { spots } : {}), ...(noButtons.length > 0 ? { noButtons } : {}) };
  if (context !== undefined) return { path, blocks, layout, ...extra };
  return blocks.length === 0 ? null : { path, blocks, ...extra };
}

/** The served file name for a page path: "/" is "home", "/a" is "a", "/a/b" is "a--b" (a page file's name without ".json"). */
export function tryItFileName(path: string): string {
  return fileForPath(path).replace(/\.json$/, "");
}
