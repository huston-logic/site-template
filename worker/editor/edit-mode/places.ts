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

/** A new menu entry for a page that has none, after the others; or why it cannot go in. `added`: the new pages of the draft that go in the menu. */
export function newMenuEntry(label: unknown, current: readonly (MenuEntry & { path: string })[], added = 0): { ok: true; entry: MenuEntry } | { ok: false; problem: string } {
  const name = typeof label === "string" ? label.trim() : "";
  if (name === "" || name.length > MENU_LABEL_MAX) return { ok: false, problem: MENU_WORDS.long };
  if (vagueLinkProblem(name, "") !== null) return { ok: false, problem: RULE_WORDS.menuName(name) };
  if (current.filter((entry) => entry.places.includes("header")).length + added >= MAX_HEADER_LINKS) return { ok: false, problem: MENU_WORDS.full };
  return { ok: true, entry: { label: name, order: current.reduce((top, entry) => Math.max(top, entry.order), 0) + 10, places: ["header", "footer"] } };
}

/** Whether more pages show at the top of the site than fit. `added`: the new pages of the draft that go in the menu. */
export const headerIsOver = (entries: readonly MenuEntry[], added = 0): boolean => entries.filter((entry) => entry.places.includes("header")).length + added > MAX_HEADER_LINKS;

type Listed = MenuEntry & { path: string };
/** Which pages keep their number on the site, and the numbers of the rest. */
interface Numbering {
  /** Each page's number on the site; null for a page only this draft put in the menu. */
  live: (path: string) => number | null;
  /** The pages the draft changes anyway: a new number on one of them costs nothing. */
  touched: ReadonlySet<string>;
  /** How many more pages the draft may change. */
  room: number;
}

/** Numbers that put `wanted` in its order while every page but those of `moving` keeps its number on the site; null when there are none. Two pages with the same number stand by name: `ties` uses that too. */
function numbersFor(wanted: readonly Listed[], moving: ReadonlySet<string>, live: Numbering["live"], ties: boolean): number[] | null {
  const kept = wanted.map((entry) => (moving.has(entry.path) ? null : live(entry.path)));
  /** How far apart two pages have to be, the first before the second; null when no menu shows both. */
  const apart = (a: number, b: number): number | null => {
    if (!wanted[a].places.some((place) => wanted[b].places.includes(place))) return null;
    const byName = wanted[a].label < wanted[b].label;
    return byName && (ties || (kept[a] !== null && kept[a] === kept[b])) ? 0 : 1;
  };
  // The most each page may be: its own number, and below every kept page after it.
  const most = wanted.map(() => Infinity);
  for (let a = wanted.length - 1; a >= 0; a--) {
    most[a] = kept[a] ?? Infinity;
    for (let b = a + 1; b < wanted.length; b++) {
      const gap = apart(a, b);
      if (gap !== null) most[a] = Math.min(most[a], most[b] - gap);
    }
  }
  const out: number[] = [];
  for (let b = 0; b < wanted.length; b++) {
    let least = -Infinity;
    for (let a = 0; a < b; a++) {
      const gap = apart(a, b);
      if (gap !== null) least = Math.max(least, out[a] + gap);
    }
    const own = kept[b];
    if (least > most[b] || (own !== null && own !== most[b])) return null;
    // In the middle of the room there is, 10 away at an end, so the next move has room too.
    out.push(own ?? (Number.isFinite(least) && Number.isFinite(most[b]) ? Math.floor((least + most[b]) / 2) : Number.isFinite(least) ? least + 9 : Number.isFinite(most[b]) ? most[b] - 9 : 10));
  }
  return out;
}

/** Every choice of `size` of the names, the first names first. */
function* choices(names: readonly string[], size: number, from = 0): Generator<string[]> {
  if (size === 0) yield [];
  else for (let at = from; at <= names.length - size; at++) for (const rest of choices(names, size - 1, at + 1)) yield [names[at], ...rest];
}

/** The most pages a move gives new numbers: more could never be published at once (operations.ts, MAX_PAGES). */
const MOVED_MAX = 5;
/** The most ways one move tries (every one there is with 14 pages in the menu), so a very long menu never makes the Worker wait. */
const TRIES_MAX = 4000;

/**
 * The menu's numbers when a page moves past its neighbour, the nearest page that shows in one of the same menus. The order is worked out
 * from the numbers on the site, not from the last move, so however many moves a draft holds only the fewest pages get a new number (one,
 * where there is room) and a page moved back leaves no change. Numbers that tie, and so go by name, are used only when nothing else fits
 * in one publish.
 */
export function moveOrder(current: readonly Listed[], path: string, direction: "earlier" | "later", { live, touched, room }: Numbering): { ok: true; orders: [string, number][] } | { ok: false; problem: string } {
  const at = current.findIndex((entry) => entry.path === path);
  if (at === -1) return { ok: false, problem: MENU_WORDS.out };
  const me = current[at];
  const step = direction === "earlier" ? -1 : 1;
  let next = at + step;
  while (next >= 0 && next < current.length && !current[next].places.some((place) => me.places.includes(place))) next += step;
  if (!current[next]) return { ok: false, problem: direction === "earlier" ? MENU_WORDS.first : MENU_WORDS.last };
  const wanted = current.filter((entry) => entry !== me);
  wanted.splice(next, 0, me);
  const fresh = wanted.filter((entry) => live(entry.path) === null).map((entry) => entry.path);
  // The page being moved first, so of two ways that change as many pages the one that renumbers it is used.
  const names = [path, ...wanted.map((entry) => entry.path).filter((name) => name !== path)].filter((name) => !fresh.includes(name));
  let first: number[] | null = null;
  let tries: number;
  for (const ties of [false, true]) {
    tries = 0;
    for (let size = 0; size <= Math.min(MOVED_MAX, names.length); size++) {
      for (const some of choices(names, size)) {
        if ((tries += 1) > TRIES_MAX) break;
        const numbers = numbersFor(wanted, new Set([...fresh, ...some]), live, ties);
        if (numbers === null) continue;
        first ??= numbers;
        if (some.filter((name) => !touched.has(name)).length <= room) return { ok: true, orders: wanted.map((entry, index) => [entry.path, numbers[index]]) };
      }
    }
  }
  const numbers = first ?? wanted.map((_, index) => (index + 1) * 10);
  return { ok: true, orders: wanted.map((entry, index) => [entry.path, numbers[index]]) };
}
