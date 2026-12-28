// Where a button goes and what the menu holds (build 13, pull request 2), worked out from the site with the draft on it. Pure: no I/O.
// The draft (drafts.ts) keeps every change as an ordinary edit; this file only says what those edits mean.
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

/** Whether more pages show at the top of the site than fit. */
export const headerIsOver = (entries: readonly MenuEntry[]): boolean => entries.filter((entry) => entry.places.includes("header")).length > MAX_HEADER_LINKS;

/**
 * The new places when a page moves past its neighbour, the nearest page that shows in one of the same menus. Only the moved page gets a new
 * number where there is room between the neighbour and the page after it, because one publish changes few pages; `home`, its number on
 * the site, is used again where it fits, so moving a page back leaves no change. With no room the two change numbers.
 */
export function moveOrder(current: readonly (MenuEntry & { path: string })[], path: string, direction: "earlier" | "later", home?: number): { ok: true; orders: [string, number][] } | { ok: false; problem: string } {
  const at = current.findIndex((entry) => entry.path === path);
  if (at === -1) return { ok: false, problem: MENU_WORDS.out };
  const me = current[at];
  const step = direction === "earlier" ? -1 : 1;
  const nextFrom = (from: number): number => {
    let next = from + step;
    while (next >= 0 && next < current.length && !current[next].places.some((place) => me.places.includes(place))) next += step;
    return next;
  };
  const next = nextFrom(at);
  const other = current[next];
  if (!other) return { ok: false, problem: direction === "earlier" ? MENU_WORDS.first : MENU_WORDS.last };
  const beyond = current[nextFrom(next)]?.order;
  const fits = (order: number): boolean => (order - other.order) * step > 0 && (beyond === undefined || (beyond - order) * step > 0);
  if (home !== undefined && fits(home)) return { ok: true, orders: [[path, home]] };
  const between = beyond === undefined ? other.order + 10 * step : Math.floor((other.order + beyond) / 2);
  if (fits(between)) return { ok: true, orders: [[path, between]] };
  return { ok: true, orders: other.order === me.order ? [[path, other.order + step]] : [[path, other.order], [other.path, me.order]] };
}
