// Tests for gift certificates at booking checkout (docs/superpowers/specs/2026-11-30-gift-certificate-redemption-design.md,
// G1 to G13). The harness is a copy of worker/booking.test.ts with the fake Stripe ledger (worker/payments/fake-stripe-ledger.ts)
// answering the customer-balance and product requests at the fetch level. Nothing leaves the process and every value is fake.
// The afterEach also proves that no log line holds a certificate code or an account id.
import assert from "node:assert/strict";
import { afterEach, before, beforeEach, describe, test } from "node:test";
import type { CheckoutAnswer, GiftCertificateAnswer } from "../src/booking/api.ts";
import type { BookingSettings, Hours, Interval, Service } from "../src/booking/schema.ts";
import { zonedToUtc } from "../src/booking/zone.ts";
import type { GiftCardSettings } from "../src/gift-cards/schema.ts";
import { buildWorkerConfig, type WorkerConfig, type WorkerSiteConfig } from "./config.ts";
import type { CalendarClient, CalendarEvent, EventChanges, NewEvent } from "./booking/calendar.ts";
import { resetBusyCache } from "./booking/events.ts";
import { ledgerCells } from "./booking/ledger.ts";
import { LockCore, memoryLock, type Lease, type SlotLock } from "./booking/lock.ts";
import { bookingMetadata, cardMinor, laterMinor, parseBooking, type BookingInput } from "./booking/metadata.ts";
import { createWorker } from "./contact.ts";
import bookingForm from "./editor/fixtures/src/content/forms/booking.json" with { type: "json" };
import type { ContactEnv } from "./env.ts";
import { openAccount, readBalance, type LedgerContext } from "./gift-cards/redemption.ts";
import { copyCertificateUse } from "./gift-cards/sheet-copy.ts";
import { FakeStripeLedger } from "./payments/fake-stripe-ledger.ts";
import { readCounts } from "./counts.ts";
import { countCtx, FakeCountKv } from "./fake-count-kv.ts";
import { MARK_KEYS } from "./payments/marks.ts";
import type { Outcome } from "./payments/types.ts";
import { signStripePayload } from "./payments/webhook.ts";
import { resetTokenCache } from "./sheets.ts";

/** The helpers below send their requests with this context, as Cloudflare does. */
const counts = countCtx();

const ORIGIN = "https://example.test";
const WEBHOOK_URL = "https://script.google.com/macros/s/EXAMPLE_DEPLOYMENT_ID/exec";
const PIPELINE_URL = "https://pipeline.example.test";
const WHSEC = "whsec_fake_endpoint_secret";
const LIVE_KEY = "rk_live_fake_key_for_tests";
const TEST_KEY = "rk_test_fake_key_for_tests";
const REAL_CAL = "owner-cal@example.test";
const BUSY_CAL = "busy-cal@example.test";
const TEST_CAL = "test-cal@example.test";
const NAME = "Ada Lovelace";
const EMAIL = "ada@example.org";
const PHONE = "(555) 010-0100";
const NOTE = "Allergic to cats";
const CODE = "ABCD-EFGH-JKMN";
const OTHER_CODE = "PQRS-TVWX-YZ23";
const PAYMENT = "pi_certificate_sale";
// Friday 2026-11-27, noon in Chicago.
const START = Date.UTC(2026, 10, 27, 18, 0, 0);
const TZ = "America/Chicago";
const MINUTE = 60_000;
const HOUR = 3_600_000;

const BASE: WorkerSiteConfig = {
  business: { name: "Example Co", tagline: "Plain words for plain work", timeZone: TZ },
  owner: { name: "Pat Example", role: "Founder" },
  domain: { url: ORIGIN, workerName: "example-site", previewHostSuffix: ".workers.dev" },
  payments: { provider: "stripe", currency: "usd" },
  booking: { calendarId: REAL_CAL, busyCalendarIds: [BUSY_CAL], previewCalendarId: TEST_CAL },
  contact: {
    siteEmail: "hello@example.test",
    fromName: "Example Co",
    replyFromName: "Pat Example",
    schedulerUrl: "https://example.test/book",
    sheetWriter: "apps-script",
    sheetTabs: { production: "Submissions", preview: "Preview" },
    emailColors: { green: "#112233", ink: "#223344", ink2: "#334455", rust: "#445566", line: "#556677" },
  },
};
const ON: WorkerSiteConfig = { ...BASE, giftCardRedemption: true };

const HOURS: Hours = {
  weekly: { mon: [["09:00", "17:00"]], tue: [["09:00", "17:00"]], wed: [["09:00", "17:00"]], thu: [["09:00", "17:00"]], fri: [["09:00", "17:00"]], sat: [], sun: [] },
  starts: { every: 60 },
  bufferMinutes: 15,
  noticeHours: 24,
  aheadDays: 60,
  closed: [{ from: "2026-12-24", to: "2026-12-26" }],
};

const WORKSHOP: Service = {
  id: "workshop",
  name: "Workshop",
  description: "A two-session workshop.",
  status: "live",
  sessions: [{ minutes: 120 }, { minutes: 120 }],
  between: { minDays: 2, maxDays: 10 },
  party: { min: 1, max: 10 },
  price: { amount: 150, per: "person" },
  payment: { kind: "deposit", percent: 25 },
};
const CONSULT: Service = { id: "consult", name: "Consultation", description: "One hour.", status: "live", sessions: [{ minutes: 60 }], between: null, party: { min: 1, max: 1 }, price: null, payment: { kind: "free" } };
/** $249.00 in full, online. */
const GRAND: Service = { id: "grand", name: "Grand session", description: "One paid hour.", status: "live", sessions: [{ minutes: 60 }], between: null, party: { min: 1, max: 4 }, price: { amount: 249, per: "booking" }, payment: { kind: "full" } };
/** $80.00, paid on the day: nothing due now, all of it due later. */
const LATER: Service = { id: "later", name: "Pay later", description: "One hour.", status: "live", sessions: [{ minutes: 60 }], between: null, party: { min: 1, max: 4 }, price: { amount: 80, per: "booking" }, payment: { kind: "free" } };

const SETTINGS: BookingSettings = {
  taking: true,
  policy: "Cancel 48 hours ahead for a refund.",
  changeWording: "To change your booking, reply to this email.",
  giftCardLine: "Gift cards are welcome.",
  hours: HOURS,
  services: [WORKSHOP, CONSULT, GRAND, LATER],
};
const GIFT: GiftCardSettings = { selling: false, amounts: [{ amount: 50 }], custom: null, redeemWording: "x", termsLine: "y", validForMonths: null };

// ---- the fake calendar ----

interface Stored extends CalendarEvent {
  calendar: string;
  description: string;
  createdAt: number;
}

class FakeCalendar implements CalendarClient {
  events = new Map<string, Stored>();
  log: string[] = [];
  outage = false;
  failInsertFrom: number | null = null;
  failInsertStatus = 500;
  failDelete = false;
  /** Runs at the start of every insert (a test uses it to break something at an exact moment). */
  beforeInsert: (() => void) | null = null;
  private inserts = 0;
  private readonly clock: () => number;
  constructor(clock: () => number) {
    this.clock = clock;
  }

  private key = (calendar: string, id: string) => `${calendar}/${id}`;
  private down = <T>(): Outcome<T> | null => (this.outage ? { ok: false, status: 503, code: null } : null);
  of(calendar: string): Stored[] {
    return [...this.events.values()].filter((event) => event.calendar === calendar);
  }
  count(op: string): number {
    return this.log.filter((entry) => entry === op).length;
  }

  async freeBusy(ids: string[], from: number, to: number): Promise<Outcome<Interval[]>> {
    this.log.push("freebusy");
    const failed = this.down<Interval[]>();
    if (failed) return failed;
    const spans = [...this.events.values()]
      .filter((event) => ids.includes(event.calendar) && !event.transparent && event.status !== "cancelled" && event.start < to && event.end > from)
      .map((event) => ({ start: event.start, end: event.end }))
      .sort((a, b) => a.start - b.start);
    return { ok: true, value: spans };
  }

  async listHolds(calendarId: string, from: number, to: number, site: string): Promise<Outcome<CalendarEvent[]>> {
    this.log.push("list");
    const failed = this.down<CalendarEvent[]>();
    if (failed) return failed;
    return { ok: true, value: this.of(calendarId).filter((event) => event.props["hl_kind"] === "hold" && event.props["hl_site"] === site && event.start < to && event.end > from) };
  }

  async insertEvent(calendarId: string, event: NewEvent): Promise<Outcome<CalendarEvent>> {
    this.log.push("insert");
    this.beforeInsert?.();
    const failed = this.down<CalendarEvent>();
    if (failed) return failed;
    this.inserts += 1;
    if (this.failInsertFrom !== null && this.inserts >= this.failInsertFrom) return { ok: false, status: this.failInsertStatus, code: null };
    if (this.events.has(this.key(calendarId, event.id))) return { ok: false, status: 409, code: "duplicate" };
    const stored: Stored = { id: event.id, start: event.start, end: event.end, transparent: event.transparent, status: "confirmed", summary: event.summary, props: { ...event.props }, calendar: calendarId, description: event.description, createdAt: this.clock() };
    this.events.set(this.key(calendarId, event.id), stored);
    return { ok: true, value: stored };
  }

  async getEvent(calendarId: string, eventId: string): Promise<Outcome<CalendarEvent | null>> {
    this.log.push("get");
    const failed = this.down<CalendarEvent | null>();
    if (failed) return failed;
    return { ok: true, value: this.events.get(this.key(calendarId, eventId)) ?? null };
  }

  async patchEvent(calendarId: string, eventId: string, changes: EventChanges): Promise<Outcome<CalendarEvent>> {
    this.log.push("patch");
    const failed = this.down<CalendarEvent>();
    if (failed) return failed;
    const found = this.events.get(this.key(calendarId, eventId));
    if (!found) return { ok: false, status: 404, code: null };
    if (changes.summary !== undefined) found.summary = changes.summary;
    if (changes.description !== undefined) found.description = changes.description;
    if (changes.transparent !== undefined) found.transparent = changes.transparent;
    if (changes.props) found.props = { ...found.props, ...changes.props };
    return { ok: true, value: found };
  }

  async deleteEvent(calendarId: string, eventId: string): Promise<Outcome<null>> {
    this.log.push("delete");
    const failed = this.down<null>();
    if (failed) return failed;
    if (this.failDelete) return { ok: false, status: 500, code: null };
    this.events.delete(this.key(calendarId, eventId));
    return { ok: true, value: null };
  }
}

// ---- the fake world ----

type Session = {
  id: string;
  pi: string;
  idempotencyKey: string;
  unit_amount: number;
  productName?: string;
  currency: string;
  amount_total: number;
  status: "open" | "complete" | "expired";
  payment_status: "unpaid" | "paid";
  created: number;
  chargeAt: number | null;
  expiresAt: number | null;
  metadata: Record<string, string>;
  piMetadata: Record<string, string>;
};
type Email = { key: string; to: string; subject: string; text: string };
type Row = { tab: string; row: string[] };
type Use = { tab: string; use: { code: string; used: string; balance: string } };

let sessions: Session[] = [];
let emails: Email[] = [];
let rows: Row[] = [];
let uses: Use[] = [];
let intakes: Record<string, unknown>[] = [];
let stripeCalls: string[] = [];
let logs: string[] = [];
let clock = START;
let calendar = new FakeCalendar(() => clock);
let ledger = new FakeStripeLedger();
let seen = 0;
let failSessionCreate = false;
let interleave = false;
let sheetUseOk = true;
/** Resend and the Sheet both refuse everything. */
let deliveryDown = false;
const realFetch = globalThis.fetch;
const realLog = console.log;
const realNow = Date.now;

const jsonResponse = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function stripeSessionJson(s: Session): Record<string, unknown> {
  return {
    id: s.id,
    status: s.status,
    payment_status: s.payment_status,
    amount_total: s.amount_total,
    currency: s.currency,
    created: s.created,
    expires_at: s.expiresAt,
    metadata: s.metadata,
    url: `https://checkout.stripe.com/c/pay/${s.id}`,
    payment_intent: { id: s.pi, metadata: { ...s.piMetadata }, latest_charge: s.chargeAt === null ? null : { created: s.chargeAt } },
  };
}

function fromForm(form: URLSearchParams, prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of form) if (key.startsWith(prefix) && key.endsWith("]") && value !== "") out[key.slice(prefix.length, -1)] = value;
  return out;
}

async function stripe(url: string, init: RequestInit): Promise<Response> {
  const parsed = new URL(url);
  const path = parsed.pathname.replace("/v1", "");
  const method = init.method ?? "GET";
  stripeCalls.push(`${method} ${path}`);
  const headers = init.headers as Record<string, string>;
  assert.match(headers["authorization"] ?? "", /^Bearer rk_(live|test)_/);
  if (interleave) await FakeStripeLedger.tick();
  const handled = ledger.handle(method, path, parsed.searchParams, init.body ? new URLSearchParams(String(init.body)) : new URLSearchParams(), headers);
  if (handled) return handled;
  if (method === "POST" && path === "/checkout/sessions") {
    if (failSessionCreate) return jsonResponse({ error: { code: "api_error" } }, 500);
    const form = new URLSearchParams(String(init.body));
    const key = headers["idempotency-key"] ?? "";
    const again = sessions.find((s) => s.idempotencyKey === key);
    if (again) return jsonResponse(stripeSessionJson(again));
    const metadata = fromForm(form, "metadata[");
    const piMetadata = fromForm(form, "payment_intent_data[metadata][");
    assert.ok(Object.keys(metadata).length <= 50, "more than 50 metadata keys");
    const amount = Number(form.get("line_items[0][price_data][unit_amount]"));
    seen += 1;
    const expires = form.get("expires_at");
    const session: Session = {
      id: `cs_test_session${seen}`,
      pi: `pi_payment${seen}`,
      idempotencyKey: key,
      unit_amount: amount,
      productName: form.get("line_items[0][price_data][product_data][name]") ?? "",
      currency: form.get("line_items[0][price_data][currency]") ?? "",
      amount_total: amount,
      status: "open",
      payment_status: "unpaid",
      created: Math.floor(clock / 1000),
      chargeAt: null,
      expiresAt: expires === null ? null : Number(expires),
      metadata,
      piMetadata,
    };
    sessions.push(session);
    return jsonResponse(stripeSessionJson(session));
  }
  const expireMatch = /^\/checkout\/sessions\/(cs_[A-Za-z0-9_]+)\/expire$/.exec(path);
  if (method === "POST" && expireMatch) {
    const found = sessions.find((s) => s.id === expireMatch[1]);
    if (!found) return jsonResponse({ error: { code: "resource_missing" } }, 404);
    if (found.status !== "open") return jsonResponse({ error: { code: "resource_invalid" } }, 400);
    found.status = "expired";
    return jsonResponse(stripeSessionJson(found));
  }
  const sessionMatch = /^\/checkout\/sessions\/(cs_[A-Za-z0-9_]+)$/.exec(path);
  if (method === "GET") {
    const found = sessions.find((s) => s.id === sessionMatch?.[1]);
    return found ? jsonResponse(stripeSessionJson(found)) : jsonResponse({ error: { code: "resource_missing" } }, 404);
  }
  const intentMatch = /^\/payment_intents\/(pi_[A-Za-z0-9_]+)$/.exec(path);
  const owner = sessions.find((s) => s.pi === intentMatch?.[1]);
  if (method === "POST" && owner) {
    Object.assign(owner.piMetadata, fromForm(new URLSearchParams(String(init.body)), "metadata["));
    return jsonResponse({ id: owner.pi });
  }
  throw new Error(`Unexpected Stripe call: ${method} ${path}`);
}

function resend(init: RequestInit): Response {
  const headers = init.headers as Record<string, string>;
  const key = headers["idempotency-key"] ?? "";
  if (deliveryDown) return jsonResponse({ message: "down" }, 500);
  const body = JSON.parse(String(init.body)) as { to: string[]; subject: string; text: string; html?: string };
  assert.equal(body.html, undefined, "booking emails are plain text");
  if (!emails.some((email) => email.key === key)) emails.push({ key, to: body.to[0] ?? "", subject: body.subject, text: body.text });
  return jsonResponse({ id: `email-${emails.length}` });
}

function appsScript(init: RequestInit): Response {
  if (deliveryDown) return jsonResponse({ ok: false });
  const body = JSON.parse(String(init.body)) as { tab: string; row?: string[]; use?: Use["use"] };
  if (body.use) {
    if (!sheetUseOk) return jsonResponse({ ok: false });
    uses.push({ tab: body.tab, use: body.use });
    return jsonResponse({ ok: true });
  }
  const row = body.row ?? [];
  if (body.tab.startsWith("Bookings") && rows.some((entry) => entry.tab === body.tab && entry.row[9] === row[9])) return jsonResponse({ ok: true });
  rows.push({ tab: body.tab, row });
  return jsonResponse({ ok: true });
}

beforeEach(() => {
  sessions = [];
  emails = [];
  rows = [];
  uses = [];
  intakes = [];
  stripeCalls = [];
  logs = [];
  clock = START;
  calendar = new FakeCalendar(() => clock);
  ledger = new FakeStripeLedger();
  ledger.clock = Math.floor(clock / 1000);
  seen = 0;
  failSessionCreate = false;
  deliveryDown = false;
  interleave = false;
  sheetUseOk = true;
  resetBusyCache();
  Date.now = () => clock;
  console.log = (...args: unknown[]) => logs.push(args.join(" "));
  ledger.setPayment(PAYMENT);
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    if (url.startsWith("https://api.stripe.com/")) return stripe(url, init);
    if (url === "https://api.resend.com/emails") return resend(init);
    if (url.startsWith("https://script.google.com/")) return appsScript(init);
    if (url.startsWith(`${PIPELINE_URL}/`)) {
      intakes.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return jsonResponse({ ok: true }, 201);
    }
    if (url.includes("turnstile/v0/siteverify")) return jsonResponse({ success: true, hostname: "example.test", action: "booking" });
    throw new Error(`Unexpected fetch: ${url}`);
  }) as typeof fetch;
});

const CODE_SHAPE = /[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}/;

afterEach(() => {
  globalThis.fetch = realFetch;
  console.log = realLog;
  Date.now = realNow;
  const ids = [...calendar.events.values()].map((event) => event.id);
  const accounts = [...ledger.accounts.keys()];
  for (const line of logs) {
    for (const secret of [NAME, EMAIL, PHONE, NOTE, "203.0.113.9", "re_test", WHSEC, LIVE_KEY, TEST_KEY, "webhook-test-secret", "EXAMPLE_DEPLOYMENT_ID", "turnstile-test-secret", REAL_CAL, BUSY_CAL, TEST_CAL, "cus_", "hl-gift-", ...ids, ...accounts]) {
      assert.ok(!line.includes(secret), `log line leaked "${secret}": ${line}`);
    }
    assert.ok(!CODE_SHAPE.test(line), `log line holds a code: ${line}`);
  }
});

function worker(site: WorkerSiteConfig = ON, settings: BookingSettings = SETTINGS, extra: Record<string, unknown> = {}) {
  return createWorker(buildWorkerConfig(site), [], false, { booking: settings, form: bookingForm, calendar, lock: memoryLock(new LockCore(() => clock)), giftCards: GIFT, now: () => clock, ...extra });
}

function env(overrides: Partial<ContactEnv> = {}): ContactEnv {
  return {
    SITE_ENV: "production",
    RESEND_API_KEY: "re_test",
    TURNSTILE_SECRET_KEY: "turnstile-test-secret",
    SHEET_WEBHOOK_URL: WEBHOOK_URL,
    SHEET_WEBHOOK_SECRET: "webhook-test-secret",
    INTAKE_SECRET: "intake-test-secret",
    STRIPE_SECRET_KEY: LIVE_KEY,
    STRIPE_WEBHOOK_SECRET: WHSEC,
    CONTACT_RATE_LIMIT: { limit: async () => ({ success: true }) },
    ...overrides,
  };
}

const local = (date: string, time: string): number => {
  const ms = zonedToUtc(date, time, TZ);
  assert.ok(ms !== null, `${date} ${time} does not exist`);
  return ms;
};
/** 9:00 on a weekday of December 2026 (1 to 4, 7 to 11). */
const at = (day: number): number => local(`2026-12-${String(day).padStart(2, "0")}`, "09:00");

const ctx = (): LedgerContext => ({ ledger, site: "example-site", mode: "production", currency: "usd", timeZone: TZ, now: () => clock });

/** A certificate sold for `amount` minor units, opened in the fake ledger. Returns its account id. */
async function issue(code = CODE, amount = 24_900, expires: string | null = null): Promise<string> {
  const opened = await openAccount(ctx(), { code, faceMinor: amount, openingMinor: amount, currency: "usd", paymentId: PAYMENT, soldIso: new Date(clock).toISOString(), expires });
  assert.ok(opened.ok);
  return opened.accountId;
}
const available = async (accountId: string): Promise<number> => {
  const balance = await readBalance(ctx(), accountId);
  assert.ok(balance.ok);
  return balance.value.availableMinor;
};
const advance = (ms: number): void => {
  clock += ms;
  ledger.clock = Math.floor(clock / 1000);
};

const baseBody = (starts: number[], overrides: Record<string, unknown> = {}) => ({
  service: "grand",
  party: 1,
  starts,
  answers: { name: NAME, email: EMAIL, phone: PHONE, notes: NOTE },
  returnPath: "/book",
  turnstileToken: "token-abc",
  company_fax: "",
  ...overrides,
});
const withGift = (starts: number[], applied: number, code = CODE, overrides: Record<string, unknown> = {}) => baseBody(starts, { giftCode: code, giftApplied: applied, ...overrides });

function checkoutRequest(body: unknown): Request {
  return new Request(`${ORIGIN}/api/booking/checkout`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", "sec-fetch-site": "same-origin", "cf-connecting-ip": "203.0.113.9" },
    body: JSON.stringify(body),
  });
}

async function checkout(w: ReturnType<typeof worker>, body: unknown, environment: ContactEnv = env()): Promise<{ status: number; body: CheckoutAnswer }> {
  const response = await w.fetch(checkoutRequest(body), environment, counts.ctx);
  return { status: response.status, body: (await response.json()) as CheckoutAnswer };
}

function lookupRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}/api/booking/gift-certificate`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", "sec-fetch-site": "same-origin", "cf-connecting-ip": "203.0.113.9", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
async function lookup(w: ReturnType<typeof worker>, body: unknown, environment: ContactEnv = env()): Promise<{ status: number; body: GiftCertificateAnswer }> {
  const response = await w.fetch(lookupRequest(body), environment);
  return { status: response.status, body: (await response.json()) as GiftCertificateAnswer };
}

async function webhookRequest(type: string, sessionId: string): Promise<Request> {
  const raw = JSON.stringify({ id: `evt_${type}_${sessionId}`, type, data: { object: { id: sessionId } } });
  const signature = await signStripePayload(raw, WHSEC, Math.floor(clock / 1000));
  return new Request(`${ORIGIN}/api/payments/stripe`, { method: "POST", headers: { "stripe-signature": signature, "content-type": "application/json" }, body: raw });
}
async function deliver(w: ReturnType<typeof worker>, session: Session, type = "checkout.session.completed", environment: ContactEnv = env()): Promise<Response> {
  return w.fetch(await webhookRequest(type, session.id), environment, counts.ctx);
}
function pay(session: Session, at = clock): void {
  session.status = "complete";
  session.payment_status = "paid";
  session.chargeAt = Math.floor(at / 1000);
}
function release(w: ReturnType<typeof worker>, session: Session): Promise<Response> {
  return w.fetch(new Request(`${ORIGIN}/api/booking/release`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json", "sec-fetch-site": "same-origin" }, body: JSON.stringify({ sessionId: session.id, releaseToken: session.metadata["rt"] }) }), env());
}
const scheduled = (w: ReturnType<typeof worker>, environment: ContactEnv = env()) => w.scheduled?.({ scheduledTime: clock, cron: "*/15 * * * *", noRetry() {} } as ScheduledController, environment);

const kindOf = (email: Email): string => email.key.split("-").at(-1) ?? "";
const emailsOf = (kind: string): Email[] => emails.filter((email) => kindOf(email) === kind);
const bookingsIn = (calendarId: string) => calendar.of(calendarId).filter((event) => event.props["hl_kind"] === "booking");
const holdsIn = (calendarId: string) => calendar.of(calendarId).filter((event) => event.props["hl_kind"] === "hold");
const entriesOf = (accountId: string) => ledger.entriesOf(accountId);
const releasesOf = (accountId: string) => entriesOf(accountId).filter((entry) => entry.metadata["kind"] === "release");
const holdsOf = (accountId: string) => entriesOf(accountId).filter((entry) => entry.metadata["kind"] === "hold");
const sessionCreates = () => stripeCalls.filter((call) => call === "POST /checkout/sessions").length;
const nothingWritten = () => assert.deepEqual({ sessions: sessionCreates(), inserts: calendar.count("insert"), emails: emails.length, rows: rows.length }, { sessions: 0, inserts: 0, emails: 0, rows: 0 });

/** A $249.00 booking: the certificate pays `applied` (default $100.00, so it must hold exactly that) and the card pays the rest. */
async function partPaid(w: ReturnType<typeof worker>, day = 1, code = CODE, applied = 10_000): Promise<Session> {
  const result = await checkout(w, withGift([at(day)], applied, code));
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.ok(result.body.ok && result.body.kind === "checkout");
  const session = sessions.at(-1);
  assert.ok(session);
  return session;
}

describe("the lookup route", () => {
  test("answers the balance and only the last four characters; a lower-case code with spaces and a trailing newline works", async () => {
    await issue(CODE, 24_900);
    const w = worker();
    const exact = await lookup(w, { code: CODE });
    assert.equal(exact.status, 200);
    assert.deepEqual(exact.body, { ok: true, ending: "JKMN", balanceMinor: 24_900, currency: "USD" });
    assert.deepEqual((await lookup(w, { code: "abcd efgh-jkmn\n" })).body, exact.body);
    assert.ok(!JSON.stringify(exact.body).includes("ABCD"), "the code never comes back");
  });

  test("a code that is unknown, mistyped, not a code, expired, refunded or used up says which, and nothing else", async () => {
    const w = worker();
    await issue(CODE, 24_900);
    assert.deepEqual((await lookup(w, { code: OTHER_CODE })).body, { ok: false, error: "not_found" });
    assert.deepEqual((await lookup(w, { code: "ABCD-EFGH-JKMP" })).body, { ok: false, error: "not_found" });
    assert.deepEqual((await lookup(w, { code: "hello" })).body, { ok: false, error: "not_found" });

    await issue(OTHER_CODE, 5_000, "2026-11-26");
    assert.deepEqual((await lookup(w, { code: OTHER_CODE })).body, { ok: false, error: "expired" });

    const used = await issue("234A-BCDE-FGHJ", 5_000);
    ledger.dashboardEntry(used, -5_000);
    assert.deepEqual((await lookup(w, { code: "234A-BCDE-FGHJ" })).body, { ok: false, error: "empty" });

    ledger.setPayment("pi_refunded", { refundedMinor: 100 });
    const refunded = await openAccount(ctx(), { code: "KMNP-QRST-VWXY", faceMinor: 5_000, openingMinor: 5_000, currency: "usd", paymentId: "pi_refunded", soldIso: "2026-11-01T00:00:00.000Z", expires: null });
    assert.ok(refunded.ok);
    assert.deepEqual((await lookup(w, { code: "KMNP-QRST-VWXY" })).body, { ok: false, error: "refunded" });
  });

  test("the layers: another origin, a wrong content type, a big body, other keys, a number for a code, a rate limit, a missing binding", async () => {
    await issue();
    const w = worker();
    assert.equal((await w.fetch(lookupRequest({ code: CODE }, { origin: "https://evil.test" }), env())).status, 403);
    assert.equal((await w.fetch(lookupRequest({ code: CODE }, { "content-type": "text/plain" }), env())).status, 415);
    assert.equal((await w.fetch(lookupRequest({ code: CODE, pad: "x".repeat(2_000) }), env())).status, 413);
    assert.equal((await lookup(w, { code: CODE, extra: 1 })).status, 400);
    assert.equal((await lookup(w, { code: 5 })).status, 400);
    assert.equal((await w.fetch(lookupRequest("{nope"), env())).status, 400);
    const keys: string[] = [];
    const limited = await lookup(w, { code: CODE }, env({ CONTACT_RATE_LIMIT: { limit: async ({ key }: { key: string }) => (keys.push(key), { success: false }) } }));
    assert.equal(limited.status, 429);
    assert.deepEqual(limited.body, { ok: false, error: "rate_limited" });
    assert.deepEqual(keys, ["booking-gift:203.0.113.9"]);
    const missing = await lookup(w, { code: CODE }, env({ CONTACT_RATE_LIMIT: undefined }));
    assert.equal(missing.status, 502);
    assert.equal(emails.length + rows.length, 0);
  });

  test("a GET is 405; with the setting off, or booking off, the route is the same 404 as every off route; development answers unavailable", async () => {
    await issue();
    const w = worker();
    const get = await w.fetch(new Request(`${ORIGIN}/api/booking/gift-certificate`), env());
    assert.equal(get.status, 405);
    const off = await worker(BASE).fetch(lookupRequest({ code: CODE }), env());
    assert.equal(off.status, 404);
    assert.deepEqual(await off.json(), { error: "not_found" });
    const noBooking = await worker({ ...ON, booking: null }).fetch(lookupRequest({ code: CODE }), env());
    assert.equal(noBooking.status, 404);
    const local = new Request("http://localhost:8787/api/booking/gift-certificate", { method: "POST", headers: { origin: "http://localhost:8787", "content-type": "application/json", "sec-fetch-site": "same-origin" }, body: JSON.stringify({ code: CODE }) });
    const dev = await w.fetch(local, env({ SITE_ENV: "development" }));
    assert.deepEqual(await dev.json(), { ok: false, error: "unavailable" });
    assert.equal(dev.status, 502);
    assert.equal(stripeCalls.length, 0, "development calls no Stripe");
  });

  test("Stripe being unreachable is unavailable, never a guess", async () => {
    await issue();
    ledger.failNext("readIndex", 2);
    const result = await lookup(worker(), { code: CODE });
    assert.deepEqual(result.body, { ok: false, error: "unavailable" });
    assert.equal(result.status, 502);
  });

  test("settling on read: a take whose page expired comes back, one whose page was paid is marked spent", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    assert.equal(await available(accountId), 0);
    session.status = "expired";
    assert.deepEqual((await lookup(w, { code: CODE })).body, { ok: true, ending: "JKMN", balanceMinor: 10_000, currency: "USD" });
    assert.equal(releasesOf(accountId).length, 1);

    const second = await partPaid(w, 2);
    pay(second);
    assert.deepEqual((await lookup(w, { code: CODE })).body, { ok: false, error: "empty" });
    assert.equal(holdsOf(accountId).find((entry) => entry.metadata["session"] === second.id)?.metadata["state"], "spent");
  });
});

describe("a certificate pays part, the card pays the rest", () => {
  test("the Worker's split: the page for the card's share, the take with the page, the hold, nothing charged twice", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const result = await checkout(w, withGift([at(1)], 10_000));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(result.body.ok && result.body.kind === "checkout");
    assert.equal(result.body.dueNow, 149, "begin_checkout carries the card's share only");
    const [session] = sessions;
    assert.ok(session);
    assert.equal(session.unit_amount, 14_900);
    assert.equal(session.metadata["gift"], `${CODE}:10000:0:${accountId}`);
    assert.deepEqual(session.piMetadata, session.metadata);
    assert.equal(session.productName, "Grand session booking (the rest after your gift certificate)");
    const [take] = holdsOf(accountId);
    assert.ok(take);
    assert.equal(take.valueMinor, -10_000);
    assert.equal(take.metadata["session"], session.id);
    assert.equal(take.metadata["ref"], session.metadata["ref"]);
    assert.equal(await available(accountId), 0);
    assert.equal(holdsIn(REAL_CAL).length, 1);
    assert.equal(emails.length + rows.length, 0, "nothing is sent before payment");
  });

  test("paid: the booking, the take marked spent once, the Sheet copy, emails and the ledger row say what each paid", async () => {
    const accountId = await issue(CODE, 14_900);
    const w = worker();
    const session = await partPaid(w, 1, CODE, 14_900);
    assert.equal(session.metadata["gift"], `${CODE}:14900:0:${accountId}`);
    assert.equal(session.unit_amount, 10_000);
    pay(session);
    assert.equal((await deliver(w, session)).status, 200);

    assert.equal(holdsIn(REAL_CAL).length, 0);
    assert.equal(bookingsIn(REAL_CAL).length, 1);
    const [event] = bookingsIn(REAL_CAL);
    assert.ok(event?.description.split("\n").includes(`Paid by gift certificate: $149.00 (${CODE})`), event?.description);
    assert.ok(event?.description.split("\n").includes("Paid online: $100.00"));
    assert.ok(event?.description.split("\n").includes("Left on the certificate: $0.00"));

    assert.equal(holdsOf(accountId)[0]?.metadata["state"], "spent");
    assert.equal(session.piMetadata["hl_gift"], "spent");
    assert.deepEqual(Object.keys(session.piMetadata).filter((key) => key.startsWith("hl_")).sort(), ["hl_buyer", "hl_calendar", "hl_gift", "hl_ledger", "hl_owner"]);
    assert.deepEqual(uses, [{ tab: "Gift cards", use: { code: CODE, used: "$149.00", balance: "$0.00" } }]);

    const [buyer] = emailsOf("buyer");
    assert.ok(buyer);
    for (const line of ["Thank you. Your payment of $100.00 went through, I have taken $149.00 from your gift certificate, and your booking with Example Co is confirmed.", "Paid by gift certificate (ending JKMN): $149.00", "Paid by card: $100.00", "Left on the certificate: $0.00"]) {
      assert.ok(buyer.text.includes(line), `missing: ${line}\n${buyer.text}`);
    }
    assert.ok(!buyer.text.includes(CODE) && !buyer.text.includes("ABCD"), "the visitor sees the last four only");
    assert.ok(!buyer.text.includes("Paid now:"));
    const [owner] = emailsOf("owner");
    assert.ok(owner?.text.includes(`Paid by gift certificate (${CODE}): $149.00`), owner?.text);
    assert.ok(owner?.text.includes("Paid by card: $100.00"));
    assert.ok(owner?.text.includes(`put $149.00 on certificate ${CODE} (Stripe Dashboard: Customers, find the code, Adjust balance)`), owner?.text);

    assert.equal(rows.length, 1);
    const row = rows[0]?.row ?? [];
    assert.equal(row.length, 20);
    assert.deepEqual([row[7], row[8], row[9], row[16]], ["$249.00", "$0.00", session.pi, "Booked"]);
    assert.deepEqual([row[18], row[19]], ["$100.00", `$149.00 (${CODE})`]);

    const again = await deliver(w, session);
    assert.equal(again.status, 200);
    assert.equal(uses.length, 1, "the use is copied once");
    assert.equal(emails.length, 2);
  });

  test("the minimum rule: the card pays exactly Stripe's smallest charge", async () => {
    const accountId = await issue(CODE, 24_860);
    const w = worker();
    const result = await checkout(w, withGift([at(1)], 24_850));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const [made] = sessions;
    assert.equal(made?.unit_amount, 50);
    assert.equal(made?.metadata["gift"], `${CODE}:24850:10:${accountId}`);
    assert.equal(await available(accountId), 10);
  });

  test("a deposit service: the certificate pays the deposit and then some of the rest", async () => {
    await issue(CODE, 5_000);
    const w = worker();
    // Party 3: $112.50 now, $337.50 later. $50.00 pays part of what is due now; the card pays $62.50.
    const result = await checkout(w, withGift([at(1), at(4)], 5_000, CODE, { service: "workshop", party: 3 }));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const [session] = sessions;
    assert.equal(session?.unit_amount, 6_250);
    assert.equal(session?.productName, "Workshop booking (the rest after your gift certificate)");
    assert.equal(holdsIn(REAL_CAL).length, 2);
    pay(session as Session);
    assert.equal((await deliver(w, session as Session)).status, 200);
    const [buyer] = emailsOf("buyer");
    assert.ok(buyer?.text.includes("Paid by card: $62.50") && buyer.text.includes("Still to pay: $337.50"), buyer?.text);
    assert.equal(rows[0]?.row[8], "$337.50");
  });
});

describe("a certificate pays all of it", () => {
  test("a covered booking is one count in the month's booking count", async () => {
    const fake = new FakeCountKv();
    const kv = fake.asKv();
    await issue(CODE, 49_800);
    const result = await checkout(worker(), withGift([at(1)], 24_900), env({ EDITOR_KV: kv }));
    assert.ok(result.body.ok && result.body.kind === "booked");
    await counts.settled();
    assert.equal((await readCounts(kv, new Date(clock).toISOString().slice(0, 7)))?.booking, 1);
  });

  test("no Stripe page: booked at once, marked spent, one email each, the Sheet copy, the answer says so", async () => {
    const accountId = await issue(CODE, 49_800);
    const w = worker();
    const result = await checkout(w, withGift([at(1)], 24_900));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(result.body.ok && result.body.kind === "booked");
    assert.equal(result.body.summary.certificateText, "$249.00 from gift certificate ending JKMN, $249.00 left on it");
    assert.equal(result.body.summary.paidText, "");
    assert.equal(result.body.summary.dueLaterText, "");
    assert.ok(!JSON.stringify(result.body).includes("ABCD"), "the visitor's answer holds the last four only");
    assert.equal(sessionCreates(), 0);
    assert.deepEqual(stripeCalls.filter((call) => call.includes("checkout")), []);
    assert.equal(bookingsIn(REAL_CAL).length, 1);
    assert.equal(holdsIn(REAL_CAL).length, 0);

    const [take] = holdsOf(accountId);
    assert.equal(take?.valueMinor, -24_900);
    assert.equal(take?.metadata["state"], "spent");
    assert.equal(take?.metadata["events"], bookingsIn(REAL_CAL)[0]?.id);
    assert.equal(take?.metadata["session"], undefined);
    assert.equal(await available(accountId), 24_900);
    assert.deepEqual(uses, [{ tab: "Gift cards", use: { code: CODE, used: "$249.00", balance: "$249.00" } }]);

    const [buyer] = emailsOf("buyer");
    assert.ok(buyer?.text.includes("Thank you. I have taken $249.00 from your gift certificate, and your booking with Example Co is confirmed."), buyer?.text);
    assert.ok(buyer.text.includes("Paid by gift certificate (ending JKMN): $249.00") && buyer.text.includes("Left on the certificate: $249.00"));
    assert.ok(!buyer.text.includes("Paid by card") && !buyer.text.includes("Paid now"));
    const [owner] = emailsOf("owner");
    assert.ok(owner?.text.includes(`Paid by gift certificate (${CODE}): $249.00`));
    assert.equal(emails.length, 2);
    const row = rows[0]?.row ?? [];
    assert.equal(row.length, 20);
    assert.deepEqual([row[7], row[8], row[18], row[19]], ["$249.00", "$0.00", "$0.00", `$249.00 (${CODE})`]);
    assert.match(row[9] ?? "", /^BK-/, "the booking reference is where the Stripe reference goes");
  });

  test("a service paid on the day: the certificate takes from the amount due later, with no card at all", async () => {
    const accountId = await issue(CODE, 3_000);
    const w = worker();
    const result = await checkout(w, withGift([at(1)], 3_000, CODE, { service: "later" }));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(result.body.ok && result.body.kind === "booked");
    assert.equal(result.body.summary.dueLaterText, "$50.00 due later");
    assert.equal(result.body.summary.paidText, "");
    assert.equal(result.body.summary.certificateText, "$30.00 from gift certificate ending JKMN, $0.00 left on it");
    assert.equal(sessionCreates(), 0);
    assert.equal(await available(accountId), 0);
    const [buyer] = emailsOf("buyer");
    assert.ok(buyer?.text.includes("Still to pay: $50.00") && buyer.text.includes("Paid by gift certificate (ending JKMN): $30.00"));
    assert.equal(rows[0]?.row[7], "$30.00");
    assert.equal(rows[0]?.row[8], "$50.00");
  });

  test("a deposit service: $200.00 covers the deposit and some of the rest; more than the whole price takes only the whole price", async () => {
    const accountId = await issue(CODE, 20_000);
    const w = worker();
    const result = await checkout(w, withGift([at(1), at(4)], 20_000, CODE, { service: "workshop", party: 3 }));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(result.body.ok && result.body.kind === "booked");
    assert.equal(result.body.summary.dueLaterText, "$250.00 due later");
    assert.equal(bookingsIn(REAL_CAL).length, 2);
    assert.equal(holdsOf(accountId)[0]?.metadata["events"]?.split(",").length, 2);

    const big = await issue(OTHER_CODE, 90_000);
    const whole = await checkout(w, withGift([at(7), at(10)], 45_000, OTHER_CODE, { service: "workshop", party: 3 }));
    assert.equal(whole.status, 200, JSON.stringify(whole.body));
    assert.ok(whole.body.ok && whole.body.kind === "booked");
    assert.equal(whole.body.summary.dueLaterText, "");
    assert.equal(await available(big), 45_000);
  });
});

describe("what the Worker refuses, with nothing written", () => {
  test("the page's figure is not the Worker's: gift_changed with the new balance, before and inside the lock", async () => {
    const accountId = await issue(CODE, 24_900);
    ledger.dashboardEntry(accountId, -4_900);
    const w = worker();
    const stale = await checkout(w, withGift([at(1)], 24_900));
    assert.equal(stale.status, 409);
    assert.deepEqual(stale.body, { ok: false, error: "gift_changed", balanceMinor: 20_000 });
    nothingWritten();
    assert.equal(holdsOf(accountId).length, 0);

    // The balance changes after the pre-check, while this checkout waits for the lock.
    let moved = false;
    const lock: SlotLock = {
      acquire: async (): Promise<Lease> => {
        if (!moved) {
          moved = true;
          ledger.dashboardEntry(accountId, -5_000);
        }
        return { token: "t", claims: [], acquiredAt: clock };
      },
      release: async () => {},
    };
    const inside = await checkout(worker(ON, SETTINGS, { lock }), withGift([at(1)], 20_000));
    assert.equal(inside.status, 409);
    assert.deepEqual(inside.body, { ok: false, error: "gift_changed", balanceMinor: 15_000 });
    nothingWritten();
    assert.equal(holdsOf(accountId).length, 0);
    assert.equal(await available(accountId), 15_000);
  });

  test("an unknown, expired, refunded or used-up code is gift_refused; so is a free service", async () => {
    const w = worker();
    const refused = async (code: string, body: Record<string, unknown> = {}) => {
      const result = await checkout(w, withGift([at(1)], 100, code, body));
      assert.equal(result.status, 409, JSON.stringify(result.body));
      return result.body;
    };
    assert.deepEqual(await refused(OTHER_CODE), { ok: false, error: "gift_refused", problem: "not_found" });
    assert.deepEqual(await refused("nope"), { ok: false, error: "gift_refused", problem: "not_found" });
    await issue(OTHER_CODE, 5_000, "2026-11-26");
    assert.deepEqual(await refused(OTHER_CODE), { ok: false, error: "gift_refused", problem: "expired" });
    ledger.setPayment("pi_refunded", { refundedMinor: 5_000 });
    await openAccount(ctx(), { code: "KMNP-QRST-VWXY", faceMinor: 5_000, openingMinor: 5_000, currency: "usd", paymentId: "pi_refunded", soldIso: "2026-11-01T00:00:00.000Z", expires: null });
    assert.deepEqual(await refused("KMNP-QRST-VWXY"), { ok: false, error: "gift_refused", problem: "refunded" });
    const used = await issue("234A-BCDE-FGHJ", 5_000);
    ledger.dashboardEntry(used, -5_000);
    assert.deepEqual(await refused("234A-BCDE-FGHJ"), { ok: false, error: "gift_refused", problem: "empty" });
    await issue(CODE, 24_900);
    assert.deepEqual(await refused(CODE, { service: "consult" }), { ok: false, error: "gift_refused", problem: "empty" });
    nothingWritten();
  });

  test("a code without its figure, a figure without its code, or a figure that is not a whole number is a plain refusal", async () => {
    await issue();
    const w = worker();
    for (const extra of [{ giftCode: CODE }, { giftApplied: 100 }, { giftCode: CODE, giftApplied: 0 }, { giftCode: CODE, giftApplied: 1.5 }, { giftCode: CODE, giftApplied: "100" }, { giftCode: 5, giftApplied: 100 }, { giftCode: CODE, giftApplied: -1 }]) {
      const result = await checkout(w, baseBody([at(1)], extra));
      assert.equal(result.status, 400, JSON.stringify(extra));
      assert.deepEqual(result.body, { ok: false, error: "rejected" });
    }
    nothingWritten();
    assert.equal(stripeCalls.length, 0, "no Stripe call was made for any of them");
  });

  test("Stripe unreachable for the certificate is unavailable; nothing is taken", async () => {
    const accountId = await issue();
    ledger.failNext("readIndex", 2);
    const result = await checkout(worker(), withGift([at(1)], 24_900));
    assert.equal(result.status, 502);
    assert.deepEqual(result.body, { ok: false, error: "unavailable" });
    nothingWritten();
    assert.equal(holdsOf(accountId).length, 0);
  });

  test("a paid-online booking with a certificate still needs the webhook secret; one the certificate covers does not", async () => {
    await issue(CODE, 10_000);
    const w = worker();
    const part = await checkout(w, withGift([at(1)], 10_000), env({ STRIPE_WEBHOOK_SECRET: undefined }));
    assert.equal(part.status, 502);
    assert.deepEqual(part.body, { ok: false, error: "payments_misconfigured" });
    nothingWritten();
    const covered = await issue(OTHER_CODE, 24_900);
    const result = await checkout(w, withGift([at(1)], 24_900, OTHER_CODE), env({ STRIPE_WEBHOOK_SECRET: undefined }));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(await available(covered), 0);
    const noKey = await checkout(w, withGift([at(2)], 100, CODE), env({ STRIPE_SECRET_KEY: undefined }));
    assert.deepEqual(noKey.body, { ok: false, error: "payments_misconfigured" });
    const wrongMode = await checkout(w, withGift([at(2)], 100, CODE), env({ STRIPE_SECRET_KEY: TEST_KEY }));
    assert.deepEqual(wrongMode.body, { ok: false, error: "payments_misconfigured" });
  });

  test("development ignores the code: the dry run is the same as without one, and no Stripe call is made", async () => {
    const w = worker();
    const request = new Request("http://localhost:8787/api/booking/checkout", { method: "POST", headers: { origin: "http://localhost:8787", "content-type": "application/json", "sec-fetch-site": "same-origin" }, body: JSON.stringify(withGift([at(1)], 24_900)) });
    const response = await w.fetch(request, env({ SITE_ENV: "development" }));
    const body = (await response.json()) as CheckoutAnswer;
    assert.equal(response.status, 200);
    assert.ok(body.ok && body.kind === "checkout" && body.dueNow === 249);
    assert.equal(stripeCalls.length, 0);
  });
});

describe("with the setting off", () => {
  test("the code keys are unknown keys, the lookup is a 404, a booking row keeps 18 cells and a sale is not touched", async () => {
    await issue();
    const w = worker(BASE);
    const refused = await checkout(w, withGift([at(1)], 24_900));
    assert.equal(refused.status, 400);
    assert.deepEqual(refused.body, { ok: false, error: "rejected" });
    nothingWritten();
    assert.equal(stripeCalls.length, 0);
    assert.equal((await w.fetch(lookupRequest({ code: CODE }), env())).status, 404);

    const paid = await checkout(w, baseBody([at(1)]));
    assert.ok(paid.body.ok);
    const [session] = sessions;
    assert.ok(session);
    assert.equal(session.metadata["gift"], undefined);
    pay(session);
    assert.equal((await deliver(w, session)).status, 200);
    assert.equal(rows[0]?.row.length, 18);
    assert.equal(emailsOf("buyer")[0]?.text.includes("gift certificate"), false);
    assert.equal(uses.length, 0);
  });

  test("with the setting on, an ordinary booking row has 20 cells: the card's share and no certificate", async () => {
    const w = worker();
    assert.ok((await checkout(w, baseBody([at(1)]))).body.ok);
    const [session] = sessions;
    assert.ok(session);
    pay(session);
    assert.equal((await deliver(w, session)).status, 200);
    const row = rows[0]?.row ?? [];
    assert.equal(row.length, 20);
    assert.deepEqual([row[7], row[18], row[19]], ["$249.00", "$249.00", ""]);
    assert.equal(session.piMetadata["hl_gift"], undefined);
  });

  test("a payment made while the setting was on is finished, and an abandoned one is given back, after it is turned off", async () => {
    const keptAccount = await issue(CODE, 10_000);
    const droppedAccount = await issue(OTHER_CODE, 10_000);
    const on = worker();
    const kept = await partPaid(on, 1);
    const dropped = await partPaid(on, 2, OTHER_CODE);
    const off = worker(BASE);
    pay(kept);
    assert.equal((await deliver(off, kept)).status, 200);
    assert.equal(bookingsIn(REAL_CAL).length, 1);
    assert.equal(holdsOf(keptAccount)[0]?.metadata["state"], "spent");
    assert.equal(rows[0]?.row.length, 20, "a booking that carries a certificate always records it");
    assert.equal(rows[0]?.row[19], `$100.00 (${CODE})`);

    dropped.status = "expired";
    assert.equal((await deliver(off, dropped, "checkout.session.expired")).status, 200);
    assert.equal(await available(droppedAccount), 10_000);
    assert.equal(releasesOf(droppedAccount).length, 1);
  });
});

describe("one code, two bookings", () => {
  test("two covered bookings at once on different days: one is booked, the other is told the balance changed; the balance is right", async () => {
    const accountId = await issue(CODE, 24_900);
    const w = worker();
    const [a, b] = await Promise.all([checkout(w, withGift([at(1)], 24_900)), checkout(w, withGift([at(2)], 24_900))]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
    const loser = a.status === 409 ? a : b;
    assert.deepEqual(loser.body, { ok: false, error: "gift_changed", balanceMinor: 0 });
    assert.equal(bookingsIn(REAL_CAL).length, 1);
    assert.equal(holdsOf(accountId).length, 1);
    assert.equal(await available(accountId), 0);
    assert.equal(uses.length, 1);
  });

  test("the same race with a lock that grants everyone at once and a ledger that interleaves: at most one booking stands, and the calendar, the ledger and Stripe agree", async () => {
    const accountId = await issue(CODE, 6_000);
    interleave = true;
    const everyone: SlotLock = { acquire: async (): Promise<Lease> => ({ token: "t", claims: [], acquiredAt: clock }), release: async () => {} };
    const w = worker(ON, SETTINGS, { lock: everyone });
    const results = await Promise.all([checkout(w, withGift([at(1)], 6_000)), checkout(w, withGift([at(2)], 6_000)), checkout(w, withGift([at(3)], 6_000))]);
    const standing = sessions.filter((session) => session.status === "open");
    assert.ok(sessions.length > 1, "the race was real: more than one page was made before any take");
    assert.ok(standing.length <= 1, `${standing.length} pages are open`);
    assert.equal(results.filter((result) => result.body.ok).length, standing.length);
    assert.equal(holdsIn(REAL_CAL).length, standing.length, "the calendar holds only the winner");
    assert.equal(holdsOf(accountId).filter((take) => !releasesOf(accountId).some((back) => back.metadata["of"] === take.id)).length, standing.length, "the ledger holds only the winner's take");
    assert.equal(await available(accountId), standing.length === 1 ? 0 : 6_000);
    for (const session of sessions) if (!standing.includes(session)) assert.equal(session.status, "expired", "a loser's page is closed");
    assert.ok(await available(accountId) >= 0);
  });
});

describe("giving back", () => {
  test("an expired page: the webhook gives the value back once, however often it comes, even after Stripe forgets its keys", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    assert.equal(await available(accountId), 0);
    session.status = "expired";
    assert.equal((await deliver(w, session, "checkout.session.expired")).status, 200);
    assert.equal((await deliver(w, session, "checkout.session.expired")).status, 200);
    advance(25 * HOUR);
    ledger.forgetKeys();
    assert.equal((await deliver(w, session, "checkout.session.expired")).status, 200);
    assert.equal(await available(accountId), 10_000);
    assert.equal(releasesOf(accountId).length, 1);
    assert.equal(holdsIn(REAL_CAL).length, 0);
  });

  test("an expired event for a page that is not expired gives nothing back", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    assert.equal((await deliver(w, session, "checkout.session.expired")).status, 200);
    assert.equal(await available(accountId), 0);
    assert.equal(holdsIn(REAL_CAL).length, 1);
  });

  test("a give-back that fails asks Stripe to deliver again (500), the holds are still removed, and the retry finishes it", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    session.status = "expired";
    ledger.failNext("post", 2);
    assert.equal((await deliver(w, session, "checkout.session.expired")).status, 500);
    assert.equal(holdsIn(REAL_CAL).length, 0);
    assert.equal(await available(accountId), 0);
    assert.equal((await deliver(w, session, "checkout.session.expired")).status, 200);
    assert.equal(await available(accountId), 10_000);
  });

  test("the release route: the visitor came back from Stripe; the page is closed, the value is back, and the same time can be booked again at once", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    assert.equal((await release(w, session)).status, 200);
    assert.equal(session.status, "expired");
    assert.equal(await available(accountId), 10_000);
    assert.equal(holdsIn(REAL_CAL).length, 0);
    const again = await checkout(w, withGift([at(1)], 10_000));
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.ok(again.body.ok && again.body.kind === "checkout");
    assert.equal(await available(accountId), 0);
  });

  test("a page paid between the click and the release keeps its take", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    pay(session);
    assert.equal((await release(w, session)).status, 200);
    assert.equal(await available(accountId), 0);
    assert.equal(releasesOf(accountId).length, 0);
  });

  test("the cron: a closed checkout's holds go and its value comes back; an open one is left", async () => {
    const accountId = await issue(CODE, 10_000);
    const openAccount = await issue(OTHER_CODE, 10_000);
    const w = worker();
    const abandoned = await partPaid(w, 1);
    const open = await partPaid(w, 2, OTHER_CODE);
    advance(40 * MINUTE);
    abandoned.status = "expired";
    await scheduled(w);
    assert.equal(holdsIn(REAL_CAL).filter((hold) => hold.props["hl_session"] === abandoned.id).length, 0);
    assert.equal(holdsIn(REAL_CAL).filter((hold) => hold.props["hl_session"] === open.id).length, 1);
    assert.equal(await available(accountId), 10_000, "the abandoned page's $100.00 came back");
    assert.equal(await available(openAccount), 0, "the open page keeps its take");
    assert.equal(releasesOf(accountId).length, 1);
    await scheduled(w);
    assert.equal(releasesOf(accountId).length, 1);
  });

  test("the cron finishes a paid one the webhook missed: booked, spent, copied", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    advance(40 * MINUTE);
    pay(session, clock - 30 * MINUTE);
    await scheduled(w);
    assert.equal(bookingsIn(REAL_CAL).length, 1);
    assert.equal(holdsOf(accountId)[0]?.metadata["state"], "spent");
    assert.equal(uses.length, 1);
  });
});

describe("a take or a step that fails", () => {
  test("the page cannot be made: nothing is taken, nothing is held", async () => {
    const accountId = await issue(CODE, 10_000);
    failSessionCreate = true;
    const result = await checkout(worker(), withGift([at(1)], 10_000));
    assert.equal(result.status, 502);
    assert.deepEqual(result.body, { ok: false, error: "unavailable" });
    assert.equal(holdsOf(accountId).length, 0);
    assert.equal(calendar.count("insert"), 0);
    assert.equal(await available(accountId), 10_000);
  });

  test("the take's answer is lost (Stripe did it): the page is closed, the value comes back, nothing is held", async () => {
    const accountId = await issue(CODE, 10_000);
    ledger.dropAnswers(2);
    const result = await checkout(worker(), withGift([at(1)], 10_000));
    assert.equal(result.status, 502, JSON.stringify(result.body));
    assert.equal(sessions[0]?.status, "expired");
    assert.equal(holdsIn(REAL_CAL).length, 0);
    assert.equal(await available(accountId), 10_000);
    assert.ok(!result.body.ok && (result.body.error === "unavailable" || result.body.error === "gift_changed"));
  });

  test("a covered booking whose take answer is lost is refused and the value comes back", async () => {
    const accountId = await issue(CODE, 24_900);
    ledger.dropAnswers(2);
    const result = await checkout(worker(), withGift([at(1)], 24_900));
    assert.equal(result.status, 502, JSON.stringify(result.body));
    assert.equal(bookingsIn(REAL_CAL).length, 0);
    assert.equal(calendar.count("insert"), 0);
    assert.equal(await available(accountId), 24_900);
  });

  test("a covered booking whose emails and row all fail is still answered as booked: the value is spent and the calendar has it", async () => {
    const accountId = await issue(CODE, 24_900);
    deliveryDown = true;
    const result = await checkout(worker(), withGift([at(1)], 24_900));
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(result.body.ok && result.body.kind === "booked");
    assert.equal(bookingsIn(REAL_CAL).length, 1);
    assert.equal(await available(accountId), 0);
    assert.ok(logs.some((line) => line.includes("booking_free_not_recorded")));
  });

  test("a hold that cannot be written: the page is closed, the take is given back, no holds are left", async () => {
    const accountId = await issue(CODE, 10_000);
    calendar.failInsertFrom = 1;
    const result = await checkout(worker(), withGift([at(1)], 10_000));
    assert.equal(result.status, 502);
    assert.deepEqual(result.body, { ok: false, error: "unavailable" });
    assert.equal(sessions[0]?.status, "expired");
    assert.equal(holdsIn(REAL_CAL).length, 0);
    assert.equal(await available(accountId), 10_000);
    assert.equal(releasesOf(accountId).length, 1);
  });

  test("a covered booking whose second event cannot be written: the first is removed, the value comes back", async () => {
    const accountId = await issue(CODE, 45_000);
    calendar.failInsertFrom = 2;
    const result = await checkout(worker(), withGift([at(1), at(4)], 45_000, CODE, { service: "workshop", party: 3 }));
    assert.equal(result.status, 502);
    assert.equal(bookingsIn(REAL_CAL).length, 0);
    assert.equal(await available(accountId), 45_000);
    assert.equal(emails.length + rows.length + uses.length, 0);
  });

  test("a calendar write whose answer never came keeps the take until it is settled: the event may still land", async () => {
    const accountId = await issue(CODE, 24_900);
    calendar.failInsertFrom = 1;
    calendar.failInsertStatus = 0;
    assert.equal((await checkout(worker(), withGift([at(1)], 24_900))).status, 502);
    assert.equal(await available(accountId), 0, "held, not given back yet");
    assert.ok(logs.some((line) => line.includes("certificate_kept_for_settling")));
    advance(20 * MINUTE);
    await lookup(worker(), { code: CODE });
    assert.equal(await available(accountId), 24_900, "no event ever landed, so it came back");
  });

  test("an event that may still exist keeps the take: the next read settles it from the calendar", async () => {
    const accountId = await issue(CODE, 45_000);
    calendar.failInsertFrom = 2;
    calendar.failDelete = true;
    const result = await checkout(worker(), withGift([at(1), at(4)], 45_000, CODE, { service: "workshop", party: 3 }));
    assert.equal(result.status, 502);
    assert.equal(await available(accountId), 0, "not given back while an event may exist");
    assert.equal(releasesOf(accountId).length, 0);
    assert.ok(logs.some((line) => line.includes("booking_rollback_failed")));
    calendar.failDelete = false;
    advance(20 * MINUTE);
    await lookup(worker(), { code: CODE });
    assert.equal(holdsOf(accountId)[0]?.metadata["state"], "spent", "an event exists, so the calendar says it was booked");
  });

  test("a give-back that fails is logged without the code, and the next read finishes it", async () => {
    const accountId = await issue(CODE, 24_900);
    // The take posts, the calendar fails, and the give-back's own post then fails (twice: the client retries once).
    calendar.failInsertFrom = 1;
    calendar.beforeInsert = () => ledger.failNext("post", 2);
    const w = worker();
    const result = await checkout(w, withGift([at(1)], 24_900));
    assert.equal(result.status, 502);
    assert.ok(logs.some((line) => line.includes("certificate_return_failed")));
    assert.equal(await available(accountId), 0);
    advance(20 * MINUTE);
    assert.ok((await lookup(w, { code: CODE })).body.ok);
    assert.equal(await available(accountId), 24_900, "no event exists, so settling gave it back");
  });

  test("the Sheet copy failing, or the old Apps Script rejecting it, only logs certificate_copy_failed; the booking stands", async () => {
    await issue(CODE, 24_900);
    sheetUseOk = false;
    const result = await checkout(worker(), withGift([at(1)], 24_900));
    assert.equal(result.status, 200);
    assert.ok(result.body.ok && result.body.kind === "booked");
    assert.equal(logs.filter((line) => line.includes("certificate_copy_failed")).length, 1);
    assert.equal(emails.length, 2);
  });

  test("the owner is never told a booking failed when only the markSpent step failed: settling finishes it", async () => {
    const accountId = await issue(CODE, 24_900);
    ledger.failNext("annotate", 2);
    const result = await checkout(worker(), withGift([at(1)], 24_900));
    assert.equal(result.status, 200);
    assert.equal(holdsOf(accountId)[0]?.metadata["state"], undefined);
    advance(20 * MINUTE);
    await lookup(worker(), { code: CODE });
    assert.equal(holdsOf(accountId)[0]?.metadata["state"], "spent");
  });
});

describe("a payment that does not fit", () => {
  test("Stripe took the whole price instead of the card's share: no booking, one alert with the code, the take stays", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    pay(session);
    session.amount_total = 24_900;
    assert.equal((await deliver(w, session)).status, 200);
    assert.equal(bookingsIn(REAL_CAL).length, 0);
    const [mismatch] = emailsOf("mismatch");
    assert.ok(mismatch?.text.includes(CODE) && mismatch.text.includes("$100.00") && mismatch.text.includes("$149.00"), mismatch?.text);
    assert.ok(/put it back|refund/i.test(mismatch?.text ?? ""));
    assert.equal(holdsOf(accountId).length, 1);
    assert.equal((await deliver(w, session)).status, 200);
    assert.equal(emailsOf("mismatch").length, 1);
  });

  test("a clash after payment keeps the take, marks it spent, and the owner's alert says what the certificate paid and how to put it back", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    for (const hold of holdsIn(REAL_CAL)) calendar.events.delete(`${REAL_CAL}/${hold.id}`);
    pay(session);
    assert.equal((await deliver(w, session)).status, 200);
    const [alert] = emailsOf("alert");
    assert.ok(alert?.text.includes(`Paid by gift certificate (${CODE}): $100.00`), alert?.text);
    assert.ok(/put .*\$100\.00.* back on .*ABCD-EFGH-JKMN/i.test(alert?.text ?? ""), alert?.text);
    assert.ok(!emailsOf("buyer").length);
    const [wait] = emailsOf("wait");
    assert.ok(wait?.text.includes("Your payment of $149.00 went through and I have taken $100.00 from your gift certificate"), wait?.text);
    assert.ok(!wait.text.includes(CODE));
    assert.equal(holdsOf(accountId)[0]?.metadata["state"], "spent");
    assert.equal(session.piMetadata["hl_gift"], "spent");
  });

  test("a paid booking that reaches a site where booking is off tells the owner the code and what to put back", async () => {
    const accountId = await issue(CODE, 10_000);
    const w = worker();
    const session = await partPaid(w);
    pay(session);
    const off = worker({ ...ON, booking: null });
    assert.equal((await deliver(off, session)).status, 200);
    const [alert] = emails;
    assert.ok(alert?.text.includes(`Gift certificate: $100.00 paid with ${CODE}`), alert?.text);
    assert.ok(/back on the certificate|refund/i.test(alert?.text ?? ""));
    assert.equal(holdsOf(accountId).length, 1);
  });

  test("a booking whose gift key cannot be read is not treated as having no certificate", () => {
    const input: BookingInput = {
      reference: "BK-ABCDEFGH",
      serviceId: "grand",
      serviceName: "Grand session",
      party: 1,
      starts: [at(1)],
      ends: [at(1) + HOUR],
      eventIds: ["abcde12345"],
      totalMinor: 24_900,
      dueNowMinor: 24_900,
      dueLaterMinor: 0,
      currency: "usd",
      name: NAME,
      email: EMAIL,
      phone: "",
      answers: [],
      item: null,
      siteMode: "production",
      site: "example-site",
      releaseToken: "0123456789abcdef0123456789abcdef",
      gift: { code: CODE, appliedMinor: 10_000, leftMinor: 0, accountId: "cus_1" },
    };
    const metadata = bookingMetadata(input, null, "2026-11-27T18:00:00.000Z");
    assert.equal(metadata["gift"], `${CODE}:10000:0:cus_1`);
    const booking = parseBooking(metadata);
    assert.ok(booking);
    assert.deepEqual(booking.gift, { code: CODE, appliedMinor: 10_000, leftMinor: 0, accountId: "cus_1" });
    assert.equal(cardMinor(booking), 14_900);
    assert.equal(laterMinor(booking), 0);
    for (const bad of ["", "nope", `${CODE}:10000:0`, `${CODE}:0:0:cus_1`, `${CODE}:24901:0:cus_1`, `${CODE}:-1:0:cus_1`, `${CODE}:1.5:0:cus_1`, `BAD:10000:0:cus_1`, `${CODE}:10000:0:`, `${CODE}:10000:x:cus_1`]) {
      assert.equal(parseBooking({ ...metadata, gift: bad }), null, bad);
    }
    assert.equal(parseBooking({ ...metadata, gift: undefined as unknown as string })?.gift ?? null, null, "a missing key is a booking without a certificate (JSON drops undefined)");
    const without = { ...metadata };
    delete without["gift"];
    assert.equal(parseBooking(without)?.gift, null);
  });

  test("the certificate comes off the deposit first and then what is due later", () => {
    const base = { reference: "BK-ABCDEFGH", serviceId: "workshop", serviceName: "Workshop", party: 3, starts: [at(1)], ends: [at(1) + HOUR], eventIds: ["abcde12345"], totalMinor: 45_000, dueNowMinor: 11_250, dueLaterMinor: 33_750, currency: "usd" as const, name: NAME, email: EMAIL, phone: "", answers: [], item: null, siteMode: "production", site: "example-site", releaseToken: "0123456789abcdef0123456789abcdef" };
    const split = (applied: number): number[] => {
      const booking = parseBooking(bookingMetadata({ ...base, gift: { code: CODE, appliedMinor: applied, leftMinor: 0, accountId: "cus_1" } }, null, "2026-11-27T18:00:00.000Z"));
      assert.ok(booking);
      return [cardMinor(booking), laterMinor(booking)];
    };
    assert.deepEqual(split(5_000), [6_250, 33_750]);
    assert.deepEqual(split(20_000), [0, 25_000]);
    assert.deepEqual(split(45_000), [0, 0]);
  });
});

describe("the record of a booking", () => {
  test("a Pipeline site's lead says what the certificate and the card paid, with the full code", async () => {
    await issue(CODE, 24_900);
    const pipeline: WorkerSiteConfig = { ...ON, contact: { ...BASE.contact, destination: "pipeline" as const, pipelineUrl: PIPELINE_URL } };
    const w = worker(pipeline);
    assert.equal((await checkout(w, withGift([at(1)], 24_900))).status, 200);
    assert.equal(intakes.length, 1);
    const message = String(intakes[0]?.["message"]);
    assert.ok(message.includes(`Paid by gift certificate: $249.00 (${CODE})`), message);
    assert.ok(message.includes("Paid: $249.00") && message.includes("Due later: $0.00"));
    assert.equal(uses.length, 0, "a Pipeline site has no Sheet copy");
  });

  test("the owner's hand-add list names the new columns", () => {
    const row = Array.from({ length: 20 }, (_, index) => `v${index}`);
    const cells = ledgerCells(row);
    assert.deepEqual(cells.slice(-2), [
      { label: "Paid by card", value: "v18" },
      { label: "Paid by certificate", value: "v19" },
    ]);
    assert.equal(ledgerCells(row.slice(0, 18)).length, 18);
  });

  test("the metadata of the worst case has at most 50 keys with every payment mark on it", () => {
    const base: BookingInput = {
      reference: "BK-ABCDEFGH",
      serviceId: "workshop",
      serviceName: "x".repeat(600),
      party: 3,
      unit: { one: "ring", many: "rings" },
      starts: [at(1), at(4)],
      ends: [at(1) + HOUR, at(4) + HOUR],
      eventIds: ["abcde12345", "abcde12346"],
      totalMinor: 45_000,
      dueNowMinor: 11_250,
      dueLaterMinor: 33_750,
      currency: "usd",
      name: "n".repeat(600),
      email: "e".repeat(600),
      phone: "5".repeat(600),
      answers: Array.from({ length: 12 }, (_, index) => ({ label: `Question ${index}`, text: "t".repeat(900) })),
      item: { slug: "s".repeat(600), name: "i".repeat(600) },
      siteMode: "production",
      site: "example-site",
      releaseToken: "0123456789abcdef0123456789abcdef",
      gift: { code: CODE, appliedMinor: 10_000, leftMinor: 0, accountId: "cus_" + "a".repeat(40) },
    };
    const metadata = bookingMetadata(base, null, "2026-11-27T18:00:00.000Z");
    // The lead source takes one piece here and up to eight (`src_pipe0` to `src_pipe7`) at its largest.
    const lead = Object.keys(metadata).filter((key) => key.startsWith("src_pipe")).length;
    const worst = Object.keys(metadata).length - lead + 8;
    assert.ok(worst + MARK_KEYS.length <= 50, `${worst} keys plus ${MARK_KEYS.length} marks`);
    assert.equal(MARK_KEYS.length, 10);
    assert.ok(Object.values(metadata).every((value) => value.length <= 500));
    assert.ok("gift" in metadata);
  });
});

describe("the Sheet copy of a certificate's use", () => {
  const config = (site: WorkerSiteConfig): WorkerConfig => buildWorkerConfig(site);
  const use = { code: CODE, usedMinor: 10_000, balanceMinor: 14_900, currency: "usd" as const };

  test("the Apps Script gets the code and the two texts on the production tab, and the preview tab in a preview", async () => {
    await copyCertificateUse(config(ON), env(), "production", use);
    await copyCertificateUse(config(ON), env(), "preview", use);
    assert.deepEqual(uses, [
      { tab: "Gift cards", use: { code: CODE, used: "$100.00", balance: "$149.00" } },
      { tab: "Gift cards preview", use: { code: CODE, used: "$100.00", balance: "$149.00" } },
    ]);
  });

  test("a Pipeline site has no Sheet to copy to; a refusing script only logs, with no code in the line", async () => {
    await copyCertificateUse(config({ ...ON, contact: { ...BASE.contact, destination: "pipeline" as const, pipelineUrl: PIPELINE_URL } }), env(), "production", use);
    assert.equal(uses.length, 0);
    assert.equal(logs.length, 0);
    sheetUseOk = false;
    await copyCertificateUse(config(ON), env(), "production", use);
    assert.deepEqual(
      logs.filter((line) => line.includes("copy")),
      [JSON.stringify({ event: "certificate_copy_failed" })],
    );
    await copyCertificateUse(config(ON), env({ SHEET_WEBHOOK_URL: undefined }), "production", use);
    assert.equal(logs.filter((line) => line.includes("certificate_copy_failed")).length, 2);
  });

  describe("the service account", () => {
    let keyJson = "";
    const calls: { method: string; url: string; body: string }[] = [];
    let column: unknown[] = [];
    const toPem = (der: ArrayBuffer): string => `-----BEGIN PRIVATE KEY-----\n${Buffer.from(der).toString("base64").replace(/(.{64})/g, "$1\n")}\n-----END PRIVATE KEY-----\n`;

    before(async () => {
      const pair = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
      keyJson = JSON.stringify({ client_email: "writer@test.iam.gserviceaccount.com", private_key: toPem((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer) });
    });
    beforeEach(() => {
      calls.length = 0;
      column = ["Code", "WXYZ-2345-6789", CODE];
      resetTokenCache();
      const inner = globalThis.fetch;
      globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
        const url = String(input);
        if (url.startsWith("https://oauth2.googleapis.com/")) return Response.json({ access_token: "token-1", expires_in: 3600 });
        if (url.startsWith("https://sheets.googleapis.com/")) {
          calls.push({ method: init.method ?? "GET", url, body: String(init.body ?? "") });
          return init.method === "PUT" ? Response.json({ ok: true }) : Response.json({ values: [column] });
        }
        return inner(input, init);
      }) as typeof fetch;
    });

    const site = (): WorkerConfig => config({ ...ON, contact: { ...BASE.contact, sheetWriter: "service-account" as const } });
    const keyed = (): ContactEnv => env({ GOOGLE_SERVICE_ACCOUNT_KEY: keyJson, GOOGLE_SHEET_ID: "sheet-1" });

    test("reads column B for the code and writes N and O of that row as plain text", async () => {
      await copyCertificateUse(site(), keyed(), "production", use);
      const read = calls.find((call) => call.method === "GET");
      assert.ok(read?.url.includes("'Gift%20cards'!B%3AB") && read.url.includes("majorDimension=COLUMNS"), read?.url);
      const write = calls.find((call) => call.method === "PUT");
      assert.ok(write?.url.includes("/values/'Gift%20cards'!N3%3AO3") && write.url.includes("valueInputOption=RAW"), write?.url);
      assert.deepEqual(JSON.parse(write?.body ?? "{}"), { values: [["$100.00", "$149.00"]] });
    });

    test("a code that is not in the tab, or a tab that cannot be read, writes nothing and logs one fixed line", async () => {
      column = ["Code", "WXYZ-2345-6789"];
      await copyCertificateUse(site(), keyed(), "production", use);
      assert.equal(calls.filter((call) => call.method === "PUT").length, 0);
      assert.equal(logs.filter((line) => line.includes("certificate_copy_failed")).length, 1);
      await copyCertificateUse(site(), env({ GOOGLE_SERVICE_ACCOUNT_KEY: undefined }), "production", use);
      assert.equal(logs.filter((line) => line.includes("certificate_copy_failed")).length, 2);
    });
  });
});
