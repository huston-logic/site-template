// The ask box's credits and usage log (design A9 and A11): counts in EDITOR_KV, never words. One ask is one credit, taken
// before the AI is called and given back when the AI gave no answer. KV is not atomic, so two asks in one instant can both pass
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
  /** Gives the month and day credits back. The minute count stays: it bounds the rate, not the spend. */
  refund(charged: Charged): Promise<void>;
  /** Counts how an ask ended (A7). */
  recordEnd(kind: keyof AskEnded): Promise<void>;
  addUsage(model: AskModel, counts: TokenCounts): Promise<void>;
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

const endedOf = (value: unknown): AskEnded => {
  const o = isObject(value) ? value : {};
  return { done: whole(o.done), question: whole(o.question), partial: whole(o.partial), sent: whole(o.sent) };
};

const emptyUsage = (month: string): AskUsage => ({ month, asks: 0, tokensIn: 0, tokensOut: 0, cacheRead: 0, cacheWrite: 0, costMicros: 0, ended: { done: 0, question: 0, partial: 0, sent: 0 } });

export function createMeter(deps: MeterDeps): Meter {
  const { kv, settings } = deps;

  function stamps() {
    const now = deps.now();
    const date = localDate(now, deps.timeZone);
    const month = `${date.year}-${String(date.month).padStart(2, "0")}`;
    return { minute: Math.floor(now.getTime() / 60_000), month, day: `${month}-${date.day}`, monthName: MONTHS[date.month - 1] ?? "", nextMonthName: MONTHS[date.month % 12] ?? "" };
  }

  async function readUsage(month: string): Promise<AskUsage> {
    const raw = await kv.get(`askmonth:${month}`, "text");
    if (raw === null) return emptyUsage(month);
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isObject(parsed)) {
        return { month, asks: whole(parsed.asks), tokensIn: whole(parsed.tokensIn), tokensOut: whole(parsed.tokensOut), cacheRead: whole(parsed.cacheRead), cacheWrite: whole(parsed.cacheWrite), costMicros: whole(parsed.costMicros), ended: endedOf(parsed.ended) };
      }
    } catch {
      // A damaged record counts as empty rather than blocking the owner.
    }
    return emptyUsage(month);
  }

  const writeUsage = async ({ month, ...counts }: AskUsage): Promise<void> => kv.put(`askmonth:${month}`, JSON.stringify(counts), { expirationTtl: MONTH_TTL });

  async function readDay(day: string): Promise<number> {
    return whole(Number(await kv.get(`askday:${day}`, "text")));
  }

  async function writeDay(day: string, count: number): Promise<void> {
    await kv.put(`askday:${day}`, String(count), { expirationTtl: DAY_TTL });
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
      const [inMinute, usage, today] = await Promise.all([kv.get(minuteKey, "text").then((value) => whole(Number(value))), readUsage(at.month), readDay(at.day)]);
      if (inMinute >= ASK_LIMITS.asksPerMinute) return { ok: false, reason: "too-fast" };
      if (usage.asks + cost > settings.monthlyCredits) return { ok: false, reason: "no-credits", which: "month", monthName: at.monthName };
      if (today + cost > settings.dailyCredits) return { ok: false, reason: "no-credits", which: "day", monthName: at.monthName };
      await Promise.all([kv.put(minuteKey, String(inMinute + 1), { expirationTtl: MINUTE_TTL }), writeUsage({ ...usage, asks: usage.asks + cost }), writeDay(at.day, today + cost)]);
      return { ok: true, charged: { month: at.month, day: at.day, cost } };
    },

    async refund(charged) {
      const [usage, today] = await Promise.all([readUsage(charged.month), readDay(charged.day)]);
      await Promise.all([writeUsage({ ...usage, asks: Math.max(0, usage.asks - charged.cost) }), writeDay(charged.day, Math.max(0, today - charged.cost))]);
    },

    async recordEnd(kind) {
      const usage = await readUsage(stamps().month);
      await writeUsage({ ...usage, ended: { ...usage.ended, [kind]: usage.ended[kind] + 1 } });
    },

    async addUsage(model, counts) {
      const usage = await readUsage(stamps().month);
      await writeUsage({
        ...usage,
        tokensIn: usage.tokensIn + counts.input,
        tokensOut: usage.tokensOut + counts.output,
        cacheRead: usage.cacheRead + counts.cacheRead,
        cacheWrite: usage.cacheWrite + counts.cacheWrite,
        costMicros: usage.costMicros + costMicros(model, counts),
      });
    },

    async usage() {
      return readUsage(stamps().month);
    },
  };
}
