/**
 * The monthly counts behind the owner's note (docs/TRACKING.md, "Reports for the monthly note"). One number per kind and
 * month in the editor's KV, `count:<kind>:<YYYY-MM>` (UTC month), and nothing else: no name, email, id or message.
 * Best effort by design: a missing store or a failing one is swallowed, so a count can never change what a visitor gets.
 */

export type CountKind = "contact" | "form" | "booking" | "order";
export const COUNT_KINDS: readonly CountKind[] = ["contact", "form", "booking", "order"];

/** About 14 months, so last year's month is still there for a comparison. */
const COUNT_TTL_SECONDS = 400 * 86_400;

export const monthOf = (now: Date): string => `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

export const countKey = (kind: CountKind, month: string): string => `count:${kind}:${month}`;

/** Adds one. Read then write (KV has no increment), so two submissions in the same instant may count once: a rough count is the promise. Never throws. */
export async function countOne(kv: KVNamespace | undefined, kind: CountKind, now: Date): Promise<void> {
  if (!kv) return;
  try {
    const key = countKey(kind, monthOf(now));
    const current = Number(await kv.get(key, "text"));
    const next = (Number.isInteger(current) && current >= 0 ? current : 0) + 1;
    await kv.put(key, String(next), { expirationTtl: COUNT_TTL_SECONDS });
  } catch {
    // A count is never worth failing for.
  }
}

/** Kinds counted one key per item: a booking or an order is one opaque key, so writing it again changes nothing. */
export const ITEM_KINDS: readonly CountKind[] = ["booking", "order"];
const isItemKind = (kind: CountKind): boolean => ITEM_KINDS.includes(kind);

export const itemPrefix = (kind: CountKind, month: string): string => `${countKey(kind, month)}:`;

/** First 16 hex characters of the SHA-256 of an item's stable id: opaque, so the store never holds an id, name or email. */
export async function itemHash(id: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Counts one booking or order by writing the key `count:<kind>:<month>:<hash of its id>` (value "1"). Idempotent by construction:
 * any number of runs, races or retries for the same item write the same key, so it is counted once. The month is the item's own
 * (its payment's time), so a retry in a later month lands on the same key. Never throws.
 */
export async function countItem(kv: KVNamespace | undefined, kind: CountKind, id: string, at: Date): Promise<void> {
  if (!kv || id === "") return;
  try {
    await kv.put(`${itemPrefix(kind, monthOf(at))}${await itemHash(id)}`, "1", { expirationTtl: COUNT_TTL_SECONDS });
  } catch {
    // A count is never worth failing for.
  }
}

const MAX_LIST_PAGES = 200;

/** Keys under a prefix, following the list cursor. */
async function countKeys(kv: KVNamespace, prefix: string): Promise<number> {
  let total = 0;
  let cursor: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const listed = await kv.list({ prefix, ...(cursor ? { cursor } : {}) });
    total += listed.keys.length;
    if (listed.list_complete || !("cursor" in listed) || !listed.cursor) return total;
    cursor = listed.cursor;
  }
  return total;
}

/** A month's counts; a kind with no record is 0. Contact and form are one number each; booking and order are the keys under their prefix. Never throws: a failing store reads as null. */
export async function readCounts(kv: KVNamespace | undefined, month: string): Promise<Record<CountKind, number> | null> {
  if (!kv) return null;
  try {
    const entries = await Promise.all(COUNT_KINDS.map(async (kind) => {
      if (isItemKind(kind)) return [kind, await countKeys(kv, itemPrefix(kind, month))] as const;
      const n = Number(await kv.get(countKey(kind, month), "text"));
      return [kind, Number.isInteger(n) && n >= 0 ? n : 0] as const;
    }));
    return Object.fromEntries(entries) as Record<CountKind, number>;
  } catch {
    return null;
  }
}

/**
 * The function the handlers call: schedules the count with the request's `waitUntil` (or lets it run on its own when there is
 * none), only on the live site, only when the store is bound. Returns at once.
 */
export function makeTally(kv: KVNamespace | undefined, ctx: Pick<ExecutionContext, "waitUntil"> | undefined, live: boolean, now: () => number = Date.now): (kind: CountKind, id?: string, atMs?: number) => void {
  return (kind, id, atMs) => {
    if (!kv || !live) return;
    // A booking or an order needs its stable id; without one it is not counted (the plain number could count it twice).
    if (isItemKind(kind) && !id) return;
    const work = isItemKind(kind) ? countItem(kv, kind, id as string, new Date(atMs ?? now())) : countOne(kv, kind, new Date(now()));
    try {
      ctx?.waitUntil(work);
    } catch {
      // The count runs on without it.
    }
  };
}
