// Where the items of a new section's lists stand now. A section the owner added holds its lists whole until it is published, so an item there has
// no name of its own: a step points at it by its place, and a place moves when the newest change is taken back, or when the first part of a long
// ask was made. Both go through `movedOn`. An item that cannot be told for certain is gone: another one is never taken in its place.
import type { PlanOutline, PlanOutlinePage } from "../drafts.ts";
import type { About } from "./about.ts";
import type { ListRef } from "./context.ts";
import type { Step } from "./steps.ts";

/** For each list of a new section, by `<page>|@<id>|<list>`: what stood at each of today's places, by the place it had then, or a name of its own for what is new. */
export type Places = Map<string, (number | string)[]>;

export const inNew = (key: string): boolean => /\|@/.test(key);

/** The place an item has now, by the place it had; null once it is gone. In a section that is on the site its name never changes. */
export function placeNow(places: Places, key: string, ref: number | string): number | string | null {
  if (!inNew(key)) return ref;
  const at = places.get(key)?.indexOf(ref) ?? -1;
  return at === -1 ? null : at;
}

/** The same for a pointer into such an item, or the pointer unchanged. */
export function pointerNow(places: Places, page: string, pointer: string): string | null {
  const [, block, list, at, rest] = /^\/blocks\/(@[a-z0-9]{6})\/content(\/[A-Za-z][A-Za-z0-9_-]*)\/(\d+)(\/.*)?$/.exec(pointer) ?? [];
  if (block === undefined) return pointer;
  const place = placeNow(places, `${page}|${block}|${list}`, Number(at));
  return place === null ? null : `/blocks/${block}/content${list}/${place}${rest ?? ""}`;
}

/** A step written for the places from before, for the ones of now; null when what it names is gone. */
export function movedOn(step: Step, places: Places): Step | null {
  switch (step.do) {
    case "words":
    case "photo": {
      const pointer = pointerNow(places, step.ref.target, step.ref.pointer);
      if (pointer === null) return null;
      return step.do === "words" ? { ...step, ref: { ...step.ref, pointer } } : { ...step, ref: { ...step.ref, pointer } };
    }
    case "item": {
      const key = listKey(step.list);
      const ref = placeNow(places, key, step.ref);
      const to = step.next ? placeNow(places, key, step.next.to) : null;
      if (ref === null || (step.next && to === null)) return null;
      return { ...step, ref, ...(step.next && to !== null ? { next: { ...step.next, to } } : {}) };
    }
    case "button":
    case "button-out":
    case "button-move": {
      const { row } = step.ref;
      const pointer = pointerNow(places, step.ref.page, step.ref.pointer);
      const at = row ? placeNow(places, `${step.ref.page}|${row.block}|${row.list}`, row.ref) : null;
      if (pointer === null || (row && at === null)) return null;
      return { ...step, ref: { ...step.ref, pointer, ...(row && at !== null ? { row: { ...row, ref: at } } : {}) } };
    }
    default: return step;
  }
}

export const listKey = (list: Pick<ListRef, "page" | "block" | "pointer">): string => `${list.page}|${list.block}|${list.pointer}`;

/** What each item of a new section's lists holds, in order, as text to compare. */
function itemsOf(outline: PlanOutline): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (key: string, page: PlanOutlinePage, block: string, pointer: string, at: number): void => {
    const fields = (page.blocks.find((entry) => entry.index === block)?.fields ?? []).filter((field) => field.pointer.startsWith(`${pointer}/${at}/`)).map((field) => [field.pointer.slice(`${pointer}/${at}`.length), field.value]);
    const buttons = page.buttons.filter((button) => button.row?.block === block && button.row.list === pointer && button.row.ref === at).map(({ label, href, style }) => [label, href, style]);
    out.set(key, [...(out.get(key) ?? []), JSON.stringify([fields, buttons])]);
  };
  for (const page of outline.pages) {
    for (const list of page.lists) if (typeof list.block === "string") for (const at of list.refs.keys()) add(listKey({ page: page.path, ...list }), page, list.block, list.pointer, at);
    for (const { row } of page.buttons) if (typeof row?.block === "string" && typeof row.ref === "number" && !page.lists.some((list) => list.block === row.block && list.pointer === row.list)) add(listKey({ page: page.path, block: row.block, pointer: row.list }), page, row.block, row.list, row.ref);
  }
  return out;
}

/**
 * The places after the newest change was taken back, from the site as it was before (`given`) and as it is now. An item is known by what it
 * holds. One whose words that change had written holds others now: it is the one at the same place, when `about` says the change wrote words
 * there and moved nothing in that list.
 */
export function placesAfter(given: PlanOutline, now: PlanOutline, about: readonly About[]): Places {
  const before = itemsOf(given);
  return new Map([...itemsOf(now)].map(([key, items]) => {
    const was = before.get(key) ?? [];
    const refs = items.map((_, at): number | string => `new${at}`);
    const known = new Set<number>();
    was.forEach((held, old) => {
      const at = items.findIndex((item, place) => item === held && typeof refs[place] === "string");
      if (at === -1) return;
      refs[at] = old;
      known.add(old);
    });
    const [page, block, pointer] = key.split("|");
    const wrote = (at: number): boolean => about.some((entry) => entry.kind === "field" && entry.page === page && entry.pointer.startsWith(`/blocks/${block}/content${pointer}/${at}/`));
    const moved = was.length !== items.length || about.some((entry) => (entry.kind === "item" && entry.page === page && entry.key === block && entry.list === pointer) || (entry.kind === "section" && entry.page === page && entry.key === block));
    if (!moved) items.forEach((_, at) => { if (typeof refs[at] === "string" && !known.has(at) && wrote(at)) refs[at] = at; });
    return [key, refs];
  }));
}
