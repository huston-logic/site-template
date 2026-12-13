// The ask box's credits and usage log (design A9 and A11): counts in EDITOR_KV, never words. One ask is one credit, taken
// before the AI is called and given back when the AI gave no answer. One request uses one meter and commits it once. KV is not atomic, so two asks in one instant can both pass
// the last credit; the per-minute cap bounds that overshoot.
import { isObject } from "../../json.ts";
import { ASK_LIMITS, ASK_PRICES, type AskCredits, type AskEnded, type AskModel, type AskSettings, type AskUsage } from "./contract.ts";

const MONTH_TTL = 400 * 86_400;
const DAY_TTL = 3 * 86_400;
const MINUTE_TTL = 120;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** What one call used (the API's `usage`, each missing number counted as 0). */
export interface TokenCounts {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

/** Where a credit was taken, so a refund gives it back to that same month and day. */
export type Charged = { month: string; day: string; cost: number };
export type Taken = { ok: true; charged: Charged } | { ok: false; reason: "too-fast" } | { ok: false; reason: "no-credits"; which: "month" | "day"; monthName: string };

export interface Meter {
  credits(): Promise<AskCredits>;
  /** Checks the per-minute cap, then the month and day for `cost` credits (all of them or none), and only then raises all three. */
  take(owner: string, cost?: number): Promise<Taken>;
  /** Gives the month and day credits back (held until `commit`). The minute count stays: it bounds the rate, not the spend. */
  refund(charged: Charged): Promise<void>;
  /** Counts how an ask ended (A7). */
  recordEnd(kind: keyof AskEnded): Promise<void>;
  addUsage(model: AskModel, counts: TokenCounts): Promise<void>;
  /** Writes what the request held (refunds, tokens, how it ended), each key once. Call it once, at the end. */
  commit(): Promise<void>;
  usage(): Promise<AskUsage>;
}

export interface MeterDeps {
  kv: KVNamespace;
  /** The site's IANA time zone: months and days roll over there. */
  timeZone: string;
  settings: AskSettings;
  now: () => Date;
}

const whole = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** Estimated cost in millionths of a dollar: a price per million tokens is a price per token in millionths of a dollar. */
export function costMicros(model: AskModel, counts: TokenCounts): number {
  const price = ASK_PRICES[model];
  return Math.round(counts.input * price.input + counts.output * price.output + counts.cacheWrite * price.input * 1.25 + counts.cacheRead * price.input * 0.1);
}

function localDate(now: Date, timeZone: string): { year: string; month: number; day: string } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? "";
  return { year: get("year"), month: Number(get("month")), day: get("day") };
}

/** The site-local month ("2026-12") and its name, for counts that roll over with the meter's months. */
export function monthStamp(now: Date, timeZone: string): { month: string; monthName: string } {
  const date = localDate(now, timeZone);
  return { month: `${date.year}-${String(date.month).padStart(2, "0")}`, monthName: MONTHS[date.month - 1] ?? "" };
}

interface StoredUse {
  refunded: number;
  tokensIn: number;
  tokensOut: number;
  cacheRead: number;
  cacheWrite: number;
  costMicros: number;
  ended: AskEnded;
}

const endedOf = (value: unknown): AskEnded => {
  const o = isObject(value) ? value : {};
  return { done: whole(o.done), question: whole(o.question), partial: whole(o.partial), sent: whole(o.sent) };
};

export function createMeter(deps: MeterDeps): Meter {
  const { kv, settings } = deps;

  // Workers KV takes one write per key per second, and one request is one meter: `take` writes the asks counted, the minute and the day
  // (once each, before the AI is called); a refund, the tokens and how the ask ended are held here and written once, by `commit`, to their
  // own keys (`askuse:<month>` and `askdayback:<day>`), so no key is written twice in a request.
  const pending = {
    refundMonth: new Map<string, number>(),
    refundDay: new Map<string, number>(),
    usage: new Map<string, { tokensIn: number; tokensOut: number; cacheRead: number; cacheWrite: number; costMicros: number; ended: AskEnded }>(),
  };
  const usageFor = (month: string) => {
    let held = pending.usage.get(month);
    if (!held) {
      held = { tokensIn: 0, tokensOut: 0, cacheRead: 0, cacheWrite: 0, costMicros: 0, ended: { done: 0, question: 0, partial: 0, sent: 0 } };
      pending.usage.set(month, held);
    }
    return held;
  };

  function stamps() {
    const now = deps.now();
    const date = localDate(now, deps.timeZone);
    const month = `${date.year}-${String(date.month).padStart(2, "0")}`;
    return { minute: Math.floor(now.getTime() / 60_000), month, day: `${month}-${date.day}`, monthName: MONTHS[date.month - 1] ?? "", nextMonthName: MONTHS[date.month % 12] ?? "" };
  }

  async function readCharged(month: string): Promise<number> {
    const raw = await kv.get(`askmonth:${month}`, "text");
    if (raw === null) return 0;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isObject(parsed) ? whole(parsed.asks) : 0;
    } catch {
      return 0; // A damaged record counts as empty rather than blocking the owner.
    }
  }

  async function readStoredUse(month: string): Promise<StoredUse> {
    const raw = await kv.get(`askuse:${month}`, "text");
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (isObject(parsed)) {
          return { refunded: whole(parsed.refunded), tokensIn: whole(parsed.tokensIn), tokensOut: whole(parsed.tokensOut), cacheRead: whole(parsed.cacheRead), cacheWrite: whole(parsed.cacheWrite), costMicros: whole(parsed.costMicros), ended: endedOf(parsed.ended) };
        }
      } catch {
        // as above
      }
    }
    return { refunded: 0, tokensIn: 0, tokensOut: 0, cacheRead: 0, cacheWrite: 0, costMicros: 0, ended: endedOf(null) };
  }

  /** The month as it stands: what was charged less what was given back, with this request's held changes added. */
  async function readUsage(month: string): Promise<AskUsage> {
    const [charged, stored] = await Promise.all([readCharged(month), readStoredUse(month)]);
    const held = pending.usage.get(month);
    const refunded = stored.refunded + (pending.refundMonth.get(month) ?? 0);
    const ended = { ...stored.ended };
    if (held) for (const kind of Object.keys(ended) as (keyof AskEnded)[]) ended[kind] += held.ended[kind];
    return {
      month,
      asks: Math.max(0, charged - refunded),
      tokensIn: stored.tokensIn + (held?.tokensIn ?? 0),
      tokensOut: stored.tokensOut + (held?.tokensOut ?? 0),
      cacheRead: stored.cacheRead + (held?.cacheRead ?? 0),
      cacheWrite: stored.cacheWrite + (held?.cacheWrite ?? 0),
      costMicros: stored.costMicros + (held?.costMicros ?? 0),
      ended,
    };
  }

  async function readDay(day: string): Promise<number> {
    const [charged, back] = await Promise.all([kv.get(`askday:${day}`, "text"), kv.get(`askdayback:${day}`, "text")]);
    return Math.max(0, whole(Number(charged)) - whole(Number(back)) - (pending.refundDay.get(day) ?? 0));
  }

  function creditsFor(asks: number, today: number, nextMonthName: string): AskCredits {
    const left = Math.max(0, settings.monthlyCredits - asks);
    const dailyLeft = Math.max(0, settings.dailyCredits - today);
    // Whichever limit comes back first is the one the owner is waiting for.
    const renews = left > 0 && dailyLeft <= left ? "tomorrow" : `on 1 ${nextMonthName}`;
    return { left, monthly: settings.monthlyCredits, dailyLeft, daily: settings.dailyCredits, renews };
  }

  return {
    async credits() {
      const at = stamps();
      const [usage, today] = await Promise.all([readUsage(at.month), readDay(at.day)]);
      return creditsFor(usage.asks, today, at.nextMonthName);
    },

    async take(owner, cost = 1) {
      const at = stamps();
      const minuteKey = `askmin:${owner}:${at.minute}`;
      const [inMinute, usage, today, chargedMonth, chargedDay] = await Promise.all([
        kv.get(minuteKey, "text").then((value) => whole(Number(value))),
        readUsage(at.month),
        readDay(at.day),
        readCharged(at.month),
        kv.get(`askday:${at.day}`, "text").then((value) => whole(Number(value))),
      ]);
      if (inMinute >= ASK_LIMITS.asksPerMinute) return { ok: false, reason: "too-fast" };
      if (usage.asks + cost > settings.monthlyCredits) return { ok: false, reason: "no-credits", which: "month", monthName: at.monthName };
      if (today + cost > settings.dailyCredits) return { ok: false, reason: "no-credits", which: "day", monthName: at.monthName };
      await Promise.all([
        kv.put(minuteKey, String(inMinute + 1), { expirationTtl: MINUTE_TTL }),
        kv.put(`askmonth:${at.month}`, JSON.stringify({ asks: chargedMonth + cost }), { expirationTtl: MONTH_TTL }),
        kv.put(`askday:${at.day}`, String(chargedDay + cost), { expirationTtl: DAY_TTL }),
      ]);
      return { ok: true, charged: { month: at.month, day: at.day, cost } };
    },

    async refund(charged) {
      pending.refundMonth.set(charged.month, (pending.refundMonth.get(charged.month) ?? 0) + charged.cost);
      pending.refundDay.set(charged.day, (pending.refundDay.get(charged.day) ?? 0) + charged.cost);
    },

    async recordEnd(kind) {
      usageFor(stamps().month).ended[kind] += 1;
    },

    async addUsage(model, counts) {
      const held = usageFor(stamps().month);
      held.tokensIn += counts.input;
      held.tokensOut += counts.output;
      held.cacheRead += counts.cacheRead;
      held.cacheWrite += counts.cacheWrite;
      held.costMicros += costMicros(model, counts);
    },

    async commit() {
      const writes: Promise<void>[] = [];
      const months = new Set([...pending.usage.keys(), ...pending.refundMonth.keys()]);
      for (const month of months) {
        const stored = await readStoredUse(month);
        const held = usageFor(month);
        const merged: StoredUse = {
          refunded: stored.refunded + (pending.refundMonth.get(month) ?? 0),
          tokensIn: stored.tokensIn + held.tokensIn,
          tokensOut: stored.tokensOut + held.tokensOut,
          cacheRead: stored.cacheRead + held.cacheRead,
          cacheWrite: stored.cacheWrite + held.cacheWrite,
          costMicros: stored.costMicros + held.costMicros,
          ended: { done: stored.ended.done + held.ended.done, question: stored.ended.question + held.ended.question, partial: stored.ended.partial + held.ended.partial, sent: stored.ended.sent + held.ended.sent },
        };
        writes.push(kv.put(`askuse:${month}`, JSON.stringify(merged), { expirationTtl: MONTH_TTL }));
      }
      for (const [day, count] of pending.refundDay) {
        const back = whole(Number(await kv.get(`askdayback:${day}`, "text")));
        writes.push(kv.put(`askdayback:${day}`, String(back + count), { expirationTtl: DAY_TTL }));
      }
      pending.refundMonth.clear();
      pending.refundDay.clear();
      pending.usage.clear();
      await Promise.all(writes);
    },

    async usage() {
      return readUsage(stamps().month);
    },
  };
}
