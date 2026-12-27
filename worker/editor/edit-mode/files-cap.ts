// How many new uploaded files one draft may hold. A publish makes one GitHub call for every binary file it commits (`createCommit`
// in github.ts: one blob each) on top of about 13 fixed calls, and no editor request may make more than 25 (`BUDGET` in
// call-budget-support.ts), so 12 files is the most one publish can carry. edit-mode-files-cap.test.ts fails if the fixed part grows.
import { isObject } from "../json.ts";

export const NEW_FILES_PER_PUBLISH = 12;

export const FILES_FULL = `One publish can carry ${NEW_FILES_PER_PUBLISH} new photos and files. Publish what you have, then add this one.`;

/** What an add of several at once says when not even the first has room. */
export const FILES_FULL_MANY = `One publish can carry ${NEW_FILES_PER_PUBLISH} new photos and files. Publish what you have, then add more.`;

const REF = /^upload:([a-z0-9]{8})$/;
const REF_IN_WORDS = /\]\(upload:([a-z0-9]{8})\)/g;

/** The upload ids a value refers to, found where publish looks for them (`resolveUploads`): under a `src` or `href` key, and in a link inside words. */
export function uploadRefs(value: unknown, key = "", found: Set<string> = new Set()): Set<string> {
  if (typeof value === "string") {
    const match = key === "src" || key === "href" ? REF.exec(value) : null;
    if (match) found.add(match[1]);
    for (const [, id] of value.matchAll(REF_IN_WORDS)) found.add(id);
  } else if (Array.isArray(value)) {
    for (const item of value) uploadRefs(item, "", found);
  } else if (isObject(value)) {
    for (const [name, item] of Object.entries(value)) uploadRefs(item, name, found);
  }
  return found;
}

/**
 * The files a publish of these operations reads from the inbox and commits: each upload once, and once more for the card of one a
 * catalog piece shows (`markCardUploads`). `items` is the site's collection items, for a touched piece whose own photo the draft also
 * uses elsewhere; without it, only the operations are read.
 */
export function newFiles(operations: readonly unknown[], items?: ReadonlyMap<string, unknown>): Set<string> {
  const files = new Set<string>();
  const cards = new Set<string>();
  const pieces = new Set<string>();
  for (const op of operations) {
    if (!isObject(op)) continue;
    // A `set` names its field in the pointer, not in a key.
    const last = typeof op.pointer === "string" ? op.pointer.slice(op.pointer.lastIndexOf("/") + 1) : "";
    const refs = uploadRefs(op.value, last, uploadRefs(op));
    for (const id of refs) files.add(id);
    const piece = typeof op.item === "string" && op.item.startsWith("catalog/") ? op.item : null;
    if (piece !== null) pieces.add(piece);
    if (piece !== null || op.collection === "catalog") for (const id of refs) cards.add(id);
  }
  for (const key of pieces) {
    const item = items?.get(key);
    const photos = isObject(item) && Array.isArray(item.photos) ? item.photos : [];
    for (const photo of photos) {
      const id = isObject(photo) && typeof photo.src === "string" ? /^\/images\/uploads\/([a-z0-9]{8})\.webp$/.exec(photo.src)?.[1] : undefined;
      if (id !== undefined && files.has(id)) cards.add(id);
    }
  }
  for (const id of cards) files.add(`${id}-card`);
  return files;
}

/** Whether going from `before` to `after` adds a file to a publish that would then carry too many. */
export const overFiles = (before: ReadonlySet<string>, after: ReadonlySet<string>): boolean => after.size > NEW_FILES_PER_PUBLISH && [...after].some((file) => !before.has(file));

/** How many of these new list items, from the first, a draft that holds `held` has room for. */
export function itemsThatFit(held: ReadonlySet<string>, items: readonly unknown[]): number {
  let now = new Set(held);
  for (const [at, item] of items.entries()) {
    const next = uploadRefs(item, "", new Set(now));
    if (overFiles(now, next)) return at;
    now = next;
  }
  return items.length;
}
