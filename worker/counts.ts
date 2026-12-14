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

/** A month's counts; a kind with no record is 0. Never throws: a failing store reads as null. */
export async function readCounts(kv: KVNamespace | undefined, month: string): Promise<Record<CountKind, number> | null> {
  if (!kv) return null;
  try {
    const entries = await Promise.all(COUNT_KINDS.map(async (kind) => {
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
export function makeTally(kv: KVNamespace | undefined, ctx: Pick<ExecutionContext, "waitUntil"> | undefined, live: boolean, now: () => number = Date.now): (kind: CountKind) => void {
  return (kind) => {
    if (!kv || !live) return;
    const work = countOne(kv, kind, new Date(now()));
    try {
      ctx?.waitUntil(work);
    } catch {
      // The count runs on without it.
    }
  };
}
