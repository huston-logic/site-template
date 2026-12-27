// Where a button goes and what the menu holds (build 13, pull request 2), worked out from the site with the draft on it. Pure: no I/O.
// The draft (drafts.ts) keeps every change as an ordinary edit; this file only says what those edits mean.
import type { AnyBlockDefinition } from "../../../src/blocks/schema.ts";
import { MAX_HEADER_LINKS, MENU_LABEL_MAX, vagueLinkProblem } from "../../../src/blocks/validate.ts";
import { isObject } from "../json.ts";
import { RULE_WORDS } from "./own-rules.ts";

/** The pieces of a draft edit this file reads. */
export interface PlaceEdit {
  page: string;
  pointer: string;
  value: unknown;
}

export const SPOT_POINTER_RE = /^\/blocks\/(0|[1-9][0-9]*)\/anchor$/;
export const isSpotEdit = (edit: PlaceEdit): boolean => SPOT_POINTER_RE.test(edit.pointer);

export const MENU = "/menu";
export const MENU_ORDER = "/menu/order";
export const MENU_LABEL = "/menu/label";
export const isMenuPointer = (pointer: string): boolean => pointer === MENU || pointer === MENU_ORDER || pointer === MENU_LABEL;

/** A page's file and its sections, as far as this file needs them. */
export interface PageLike {
  path: string;
  blocks: readonly unknown[];
  /** The sections the draft takes out or hides, by their place in the file. */
  gone?: ReadonlySet<number>;
}

export interface Spot {
  page: string;
  block: number;
  heading: string;
  /** The section's address, when it has one. */
  anchor: string | null;
}

const editAt = (edits: readonly PlaceEdit[], page: string, pointer: string): PlaceEdit | undefined => [...edits].reverse().find((edit) => edit.page === page && edit.pointer === pointer);

function anchorOf(page: string, index: number, block: Record<string, unknown>, definition: AnyBlockDefinition, edits: readonly PlaceEdit[]): string | null {
  if (definition.fixedAnchor !== undefined) return definition.fixedAnchor;
  if (typeof block.anchor === "string") return block.anchor;
  const made = editAt(edits, page, `/blocks/${index}/anchor`)?.value;
  return typeof made === "string" ? made : null;
}

/** The sections of a page a button can go to: each by the words at its top, never the top of the page and never one that is hidden. */
export function spotsOf(page: PageLike, registry: readonly AnyBlockDefinition[], edits: readonly PlaceEdit[]): Spot[] {
  return page.blocks.flatMap((block, index): Spot[] => {
    if (!isObject(block) || !isObject(block.content) || page.gone?.has(index) === true) return [];
    const definition = registry.find((entry) => entry.type === block.type);
    if (!definition || definition.placement.position === "first") return [];
    const name = "heading" in block.content ? "heading" : "title";
    const typed = editAt(edits, page.path, `/blocks/${index}/content/${name}`)?.value;
    const heading = (typeof typed === "string" ? typed : typeof block.content[name] === "string" ? block.content[name] : "").replaceAll("**", "").trim();
    return heading === "" ? [] : [{ page: page.path, block: index, heading, anchor: anchorOf(page.path, index, block, definition, edits) }];
  });
}

/** Every address a page's sections have, taken out ones too: a new one must be none of these. */
export function anchorsOn(page: PageLike, registry: readonly AnyBlockDefinition[], edits: readonly PlaceEdit[]): Set<string> {
  return new Set(
    page.blocks.flatMap((block, index) => {
      if (!isObject(block)) return [];
      const definition = registry.find((entry) => entry.type === block.type);
      const found = definition ? anchorOf(page.path, index, block, definition, edits) : null;
      return found === null ? [] : [found];
    }),
  );
}

/** An address made from a section's heading: letters, digits and hyphens, starting with a letter, at most 40, not one already taken. */
export function newAnchor(heading: string, taken: ReadonlySet<string>): string {
  const plain = heading.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+/, "");
  const base = plain.slice(0, 40).replace(/-+$/, "") || "part";
  for (let n = 1; ; n++) {
    const tail = n === 1 ? "" : `-${n}`;
    const name = `${base.slice(0, 40 - tail.length).replace(/-+$/, "")}${tail}`;
    if (!taken.has(name)) return name;
  }
}

// ---- The menu ----

export interface MenuEntry {
  label: string;
  order: number;
  places: string[];
}

const entryOf = (value: unknown): MenuEntry | null =>
  isObject(value) && typeof value.label === "string" && typeof value.order === "number" && Array.isArray(value.places) ? { label: value.label, order: value.order, places: value.places.map(String) } : null;

/** A page's menu entry once the draft's edits are on it; null when the page is not in the menu. */
export function menuOf(path: string, file: unknown, edits: readonly PlaceEdit[]): MenuEntry | null {
  let entry = entryOf(isObject(file) ? file.menu : undefined);
  for (const edit of edits) {
    if (edit.page !== path) continue;
    if (edit.pointer === MENU) entry = entryOf(edit.value);
    else if (entry && edit.pointer === MENU_LABEL && typeof edit.value === "string") entry = { ...entry, label: edit.value };
    else if (entry && edit.pointer === MENU_ORDER && typeof edit.value === "number") entry = { ...entry, order: edit.value };
  }
  return entry;
}

/** The pages in the menu in the order the site shows them (src/lib/pages.ts, getMenu). */
export function menuInOrder(pages: readonly (readonly [string, unknown])[], edits: readonly PlaceEdit[]): (MenuEntry & { path: string })[] {
  return pages
    .flatMap(([path, file]) => {
      const entry = menuOf(path, file, edits);
      return entry ? [{ path, ...entry }] : [];
    })
    .sort((a, b) => a.order - b.order || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
}

export const MENU_WORDS = {
  long: `A name shown in the menu can be at most ${MENU_LABEL_MAX} characters. Use a shorter name.`,
  full: `The top of the site has room for ${MAX_HEADER_LINKS} pages. Take one out of the menu first.`,
  out: "That page isn't in the menu.",
  first: "This page is already first in the menu.",
  last: "This page is already last in the menu.",
} as const;

/** A new menu entry for a page that has none, after the others; or why it cannot go in. */
export function newMenuEntry(label: unknown, current: readonly (MenuEntry & { path: string })[]): { ok: true; entry: MenuEntry } | { ok: false; problem: string } {
  const name = typeof label === "string" ? label.trim() : "";
  if (name === "" || name.length > MENU_LABEL_MAX) return { ok: false, problem: MENU_WORDS.long };
  if (vagueLinkProblem(name, "") !== null) return { ok: false, problem: RULE_WORDS.menuName(name) };
  if (current.filter((entry) => entry.places.includes("header")).length >= MAX_HEADER_LINKS) return { ok: false, problem: MENU_WORDS.full };
  return { ok: true, entry: { label: name, order: current.reduce((top, entry) => Math.max(top, entry.order), 0) + 10, places: ["header", "footer"] } };
}

/** The new places of two pages when one moves past its neighbour: the nearest page that shows in one of the same menus. */
export function swapOrder(current: readonly (MenuEntry & { path: string })[], path: string, direction: "earlier" | "later"): { ok: true; orders: [string, number][] } | { ok: false; problem: string } {
  const at = current.findIndex((entry) => entry.path === path);
  if (at === -1) return { ok: false, problem: MENU_WORDS.out };
  const me = current[at];
  const step = direction === "earlier" ? -1 : 1;
  let next = at + step;
  while (next >= 0 && next < current.length && !current[next].places.some((place) => me.places.includes(place))) next += step;
  const other = current[next];
  if (!other) return { ok: false, problem: direction === "earlier" ? MENU_WORDS.first : MENU_WORDS.last };
  return { ok: true, orders: other.order === me.order ? [[path, other.order + step]] : [[path, other.order], [other.path, me.order]] };
}
