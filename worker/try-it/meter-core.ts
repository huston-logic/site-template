// The demo ask box's meter (try-it design T10), as plain code over a small storage and a clock so Node can test it. The
// Durable Object (meter-object.ts) is the thin class around it. One stored object holds the day's counts; a visitor is a hash of
// the IP and a salt made fresh each day, so no IP is stored and yesterday's visitors cannot be matched to today's. Every call runs
// one at a time, so two asks cannot both take the last one.

export interface MeterStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
}

export interface MeterDeps {
  storage: MeterStorage;
  /** Milliseconds, like `Date.now`. */
  now: () => number;
  /** The site's IANA time zone: the day rolls over there. */
  timeZone: string;
  randomSalt: () => string;
  /** A hex digest of the text. */
  hash: (text: string) => Promise<string>;
}

export interface MeterLimits {
  /** Asks for the whole site per day. */
  dailyAsks: number;
  /** Asks per visitor per day. */
  visitorAsks: number;
  /** Asks per visitor per minute. */
  perMinute: number;
}

/** What one taken ask remembers, so a refund goes back to the same day and visitor. */
export interface Receipt {
  day: string;
  visitor: string;
}

export interface MeterStatus {
  /** Asks this visitor has left today. */
  visitorLeft: number;
  /** False once the whole site's asks for today are used up. */
  siteLeft: boolean;
}

export type TakeResult =
  | { ok: true; receipt: Receipt; status: MeterStatus }
  | { ok: false; reason: "too-fast" | "visitor-used-up" | "used-up"; status: MeterStatus };

export interface MeterCore {
  take(ip: string, limits: MeterLimits): Promise<TakeResult>;
  give(receipt: Receipt): Promise<void>;
  peek(ip: string, limits: MeterLimits): Promise<MeterStatus>;
}

interface Visitor {
  asks: number;
  minute: number;
  inMinute: number;
}

interface State {
  day: string;
  salt: string;
  site: number;
  visitors: Record<string, Visitor>;
}

const KEY = "state";
const MINUTE_MS = 60_000;

const whole = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** The date (YYYY-MM-DD) in the site's time zone. */
export function dayIn(timeZone: string, now: number): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(now));
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function readState(value: unknown): State | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.day !== "string" || typeof raw.salt !== "string" || typeof raw.visitors !== "object" || raw.visitors === null) return null;
  const visitors: Record<string, Visitor> = {};
  for (const [hash, entry] of Object.entries(raw.visitors)) {
    if (typeof entry !== "object" || entry === null) continue;
    const visitor = entry as Record<string, unknown>;
    visitors[hash] = { asks: whole(visitor.asks), minute: whole(visitor.minute), inMinute: whole(visitor.inMinute) };
  }
  return { day: raw.day, salt: raw.salt, site: whole(raw.site), visitors };
}

export function createMeterCore(deps: MeterDeps): MeterCore {
  let queue: Promise<unknown> = Promise.resolve();
  /** One call at a time: a hash is awaited in the middle of a take, and another call must not read the old counts meanwhile. */
  function serial<T>(work: () => Promise<T>): Promise<T> {
    const result = queue.then(work, work);
    queue = result.catch(() => undefined);
    return result;
  }

  const fresh = (day: string): State => ({ day, salt: deps.randomSalt(), site: 0, visitors: {} });

  async function load(): Promise<{ state: State; rolled: boolean }> {
    const day = dayIn(deps.timeZone, deps.now());
    const stored = readState(await deps.storage.get(KEY));
    // A new day drops the salt and every count: nothing from yesterday can be matched to anyone today.
    return stored !== null && stored.day === day ? { state: stored, rolled: false } : { state: fresh(day), rolled: true };
  }

  const visitorOf = (state: State, ip: string): Promise<string> => deps.hash(`${state.salt}|${ip}`);

  const statusOf = (state: State, visitor: string, limits: MeterLimits): MeterStatus => ({
    visitorLeft: Math.max(0, limits.visitorAsks - (state.visitors[visitor]?.asks ?? 0)),
    siteLeft: state.site < limits.dailyAsks,
  });

  return {
    take: (ip, limits) =>
      serial(async () => {
        const { state } = await load();
        const visitor = await visitorOf(state, ip);
        const known = state.visitors[visitor];
        const minute = Math.floor(deps.now() / MINUTE_MS);
        const inMinute = known && known.minute === minute ? known.inMinute : 0;
        const status = statusOf(state, visitor, limits);
        // Checked in this order, and nothing is counted unless all three pass.
        if (inMinute >= limits.perMinute) return { ok: false, reason: "too-fast", status };
        if ((known?.asks ?? 0) >= limits.visitorAsks) return { ok: false, reason: "visitor-used-up", status };
        if (state.site >= limits.dailyAsks) return { ok: false, reason: "used-up", status };
        state.site += 1;
        state.visitors[visitor] = { asks: (known?.asks ?? 0) + 1, minute, inMinute: inMinute + 1 };
        await deps.storage.put(KEY, state);
        return { ok: true, receipt: { day: state.day, visitor }, status: statusOf(state, visitor, limits) };
      }),

    give: (receipt) =>
      serial(async () => {
        const { state, rolled } = await load();
        // A refund for another day has nothing to give back to: that day's counts are gone.
        if (rolled || receipt.day !== state.day) return;
        state.site = Math.max(0, state.site - 1);
        const known = state.visitors[receipt.visitor];
        // The minute count stays: it bounds the rate, not the spend.
        if (known) known.asks = Math.max(0, known.asks - 1);
        await deps.storage.put(KEY, state);
      }),

    peek: (ip, limits) =>
      serial(async () => {
        const { state, rolled } = await load();
        if (rolled) return statusOf(state, "", limits);
        return statusOf(state, await visitorOf(state, ip), limits);
      }),
  };
}
