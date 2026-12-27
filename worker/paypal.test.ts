// Tests for PayPal as the payment provider (docs/superpowers/specs/2026-11-30-paypal-provider-design.md). The whole Worker runs against
// a mocked PayPal and the real Apps Script over a fake Sheet (worker/payments/fake-paypal-world.ts). Every value is fake.
import { readCounts } from "./counts.ts";
import { countCtx, FakeCountKv } from "./fake-count-kv.ts";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import type { CheckoutAnswer } from "../src/booking/api.ts";
import type { BookingSettings, Interval, Service } from "../src/booking/schema.ts";
import { zonedToUtc } from "../src/booking/zone.ts";
import type { GiftCardSettings } from "../src/gift-cards/schema.ts";
import type { CalendarClient, CalendarEvent, EventChanges, NewEvent } from "./booking/calendar.ts";
import { resetBusyCache } from "./booking/events.ts";
import { LockCore, memoryLock } from "./booking/lock.ts";
import { buildWorkerConfig, type WorkerSiteConfig } from "./config.ts";
import { createWorker } from "./contact.ts";
import bookingForm from "./editor/fixtures/src/content/forms/booking.json" with { type: "json" };
import type { ContactEnv } from "./env.ts";
import { createCertificateDesk } from "./editor/certificates.ts";
import { paymentProvider } from "./payments/provider.ts";
import { sessionState } from "./payments/session-state.ts";
import { FakePayPal, FakeSheet } from "./payments/fake-paypal-world.ts";
import { resetPayPalToken } from "./payments/paypal.ts";
import type { Outcome } from "./payments/types.ts";

/** The counting test sends its requests with this context, as Cloudflare does. */
const counts = countCtx();

const ORIGIN = "https://example.test";
const PREVIEW = "https://branch-example-site.example.workers.dev";
const TZ = "America/Chicago";
const START = Date.UTC(2026, 10, 27, 18, 0, 0);
const MINUTE = 60_000;
const CAL = "owner-cal@example.test";
// No letter of "quinn" is a hex digit, so no random id in an address can spell it by chance.
const NAME = "Quinn Zephyr";
const EMAIL = "quinn@example.org";
const CODE = "ABCD-EFGH-JKMN";
const CODE_SHAPE = /[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}/;
const TABS = ["Submissions", "Gift cards", "Gift cards preview", "Bookings", "Bookings preview", "PayPal orders", "PayPal orders preview", "Gift card uses", "Gift card uses preview"];

const SITE: WorkerSiteConfig = {
  business: { name: "Example Co", tagline: "Plain words for plain work", timeZone: TZ },
  owner: { name: "Pat Example", role: "Founder" },
  domain: { url: ORIGIN, workerName: "example-site", previewHostSuffix: ".workers.dev" },
  payments: { provider: "paypal", currency: "usd" },
  booking: { calendarId: CAL, busyCalendarIds: [], previewCalendarId: "test-cal@example.test" },
  giftCardRedemption: true,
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
const GRAND: Service = { id: "grand", name: "Grand session", description: "One paid hour.", status: "live", sessions: [{ minutes: 60 }], between: null, party: { min: 1, max: 4 }, price: { amount: 249, per: "booking" }, payment: { kind: "full" } };
const BOOKING: BookingSettings = {
  taking: true,
  policy: "Cancel 48 hours ahead for a refund.",
  changeWording: "To change your booking, reply to this email.",
  giftCardLine: "Gift cards are welcome.",
  hours: {
    weekly: { mon: [["09:00", "17:00"]], tue: [["09:00", "17:00"]], wed: [["09:00", "17:00"]], thu: [["09:00", "17:00"]], fri: [["09:00", "17:00"]], sat: [], sun: [] },
    starts: { every: 60 },
    bufferMinutes: 15,
    noticeHours: 24,
    aheadDays: 60,
    closed: [],
  },
  services: [GRAND],
};
const CARDS: GiftCardSettings = { selling: true, amounts: [{ amount: 50 }], custom: null, redeemWording: "Enter the code when you book.", termsLine: "Not redeemable for cash.", validForMonths: null };

interface Stored extends CalendarEvent {
  description: string;
}

class FakeCalendar implements CalendarClient {
  events = new Map<string, Stored>();
  outage = false;
  private down = <T>(): Outcome<T> | null => (this.outage ? { ok: false, status: 503, code: null } : null);
  get list(): Stored[] {
    return [...this.events.values()];
  }
  kind(kind: string): Stored[] {
    return this.list.filter((event) => event.props["hl_kind"] === kind);
  }
  async freeBusy(_ids: string[], from: number, to: number): Promise<Outcome<Interval[]>> {
    return this.down<Interval[]>() ?? { ok: true, value: this.list.filter((event) => !event.transparent && event.start < to && event.end > from).map(({ start, end }) => ({ start, end })) };
  }
  async listHolds(): Promise<Outcome<CalendarEvent[]>> {
    return this.down<CalendarEvent[]>() ?? { ok: true, value: this.kind("hold") };
  }
  async insertEvent(_calendar: string, event: NewEvent): Promise<Outcome<CalendarEvent>> {
    const failed = this.down<CalendarEvent>();
    if (failed) return failed;
    const stored: Stored = { id: event.id, start: event.start, end: event.end, transparent: event.transparent, status: "confirmed", summary: event.summary, props: { ...event.props }, description: event.description };
    this.events.set(event.id, stored);
    return { ok: true, value: stored };
  }
  async getEvent(_calendar: string, id: string): Promise<Outcome<CalendarEvent | null>> {
    return this.down<CalendarEvent | null>() ?? { ok: true, value: this.events.get(id) ?? null };
  }
  async patchEvent(_calendar: string, id: string, changes: EventChanges): Promise<Outcome<CalendarEvent>> {
    const found = this.events.get(id);
    if (this.outage || !found) return { ok: false, status: 503, code: null };
    Object.assign(found, { ...changes, props: { ...found.props, ...changes.props } });
    return { ok: true, value: found };
  }
  async deleteEvent(_calendar: string, id: string): Promise<Outcome<null>> {
    const failed = this.down<null>();
    if (failed) return failed;
    this.events.delete(id);
    return { ok: true, value: null };
  }
}

type Email = { key: string; to: string; subject: string; text: string };
let clock = START;
let paypal = new FakePayPal(() => clock);
let sheet = new FakeSheet("webhook-test-secret", TABS);
let calendar = new FakeCalendar();
let emails: Email[] = [];
let resendDown = false;
let turnstileAction = "gift_card";
let logs: string[] = [];
const real = { fetch: globalThis.fetch, log: console.log, now: Date.now };
const ok = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  clock = START;
  paypal = new FakePayPal(() => clock);
  sheet = new FakeSheet("webhook-test-secret", TABS);
  calendar = new FakeCalendar();
  emails = [];
  resendDown = false;
  logs = [];
  resetPayPalToken();
  resetBusyCache();
  Date.now = () => clock;
  console.log = (...args: unknown[]) => logs.push(args.join(" "));
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    if (Object.hasOwn(paypal.keys, new URL(url).hostname)) return paypal.fetch(url, init);
    if (url.startsWith("https://script.google.com/")) return sheet.fetch(init);
    if (url.includes("turnstile/v0/siteverify")) return ok({ success: true, hostname: new URL(currentBase).hostname, action: turnstileAction });
    if (url === "https://api.resend.com/emails") {
      if (resendDown) return ok({}, 500);
      const key = (init.headers as Record<string, string>)["idempotency-key"] ?? "";
      const body = JSON.parse(String(init.body)) as { to: string[]; subject: string; text: string };
      if (!emails.some((email) => email.key === key)) emails.push({ key, to: body.to[0] ?? "", subject: body.subject, text: body.text });
      return ok({ id: "email" });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as typeof fetch;
});

let currentBase = ORIGIN;
afterEach(() => {
  globalThis.fetch = real.fetch;
  console.log = real.log;
  Date.now = real.now;
  currentBase = ORIGIN;
  for (const line of logs) {
    for (const secret of [NAME, EMAIL, "live-secret", "live-id", "sandbox-secret", "token-api", "webhook-test-secret", "EXAMPLE_DEPLOYMENT_ID", "ORDER0", "pp_", CAL, "re_test"]) assert.ok(!line.includes(secret), `log line leaked "${secret}": ${line}`);
    assert.ok(!CODE_SHAPE.test(line), `log line holds a code: ${line}`);
  }
});

const env = (overrides: Partial<ContactEnv> = {}): ContactEnv => ({
  SITE_ENV: "production",
  RESEND_API_KEY: "re_test",
  TURNSTILE_SECRET_KEY: "turnstile-test-secret",
  SHEET_WEBHOOK_URL: "https://script.google.com/macros/s/EXAMPLE_DEPLOYMENT_ID/exec",
  SHEET_WEBHOOK_SECRET: "webhook-test-secret",
  PAYPAL_CLIENT_ID: "live-id",
  PAYPAL_CLIENT_SECRET: "live-secret",
  CONTACT_RATE_LIMIT: { limit: async () => ({ success: true }) },
  ...overrides,
});

function worker(site: WorkerSiteConfig = SITE, cards: GiftCardSettings = CARDS) {
  return createWorker(buildWorkerConfig(site), [], false, { booking: BOOKING, form: bookingForm, calendar, lock: memoryLock(new LockCore(() => clock)), giftCards: cards, makeCertificate: async () => new TextEncoder().encode("%PDF-1.7 fake"), now: () => clock });
}
type W = ReturnType<typeof worker>;

const post = (path: string, body: unknown, base = ORIGIN): Request =>
  new Request(`${base}${path}`, { method: "POST", headers: { origin: base, "content-type": "application/json", "sec-fetch-site": "same-origin", "cf-connecting-ip": "203.0.113.9" }, body: JSON.stringify(body) });
const get = (path: string, base = ORIGIN): Request => new Request(`${base}${path}`, { headers: { "sec-fetch-site": "same-origin", "cf-connecting-ip": "203.0.113.9" } });

// ---- gift cards ----

async function buyCard(w: W, environment = env(), base = ORIGIN): Promise<Response> {
  turnstileAction = "gift_card";
  currentBase = base;
  return w.fetch(post("/api/gift-cards/checkout", { choice: { kind: "preset", amount: 50 }, buyerName: NAME, buyerEmail: EMAIL, recipientName: "Grace", recipientEmail: "", message: "With love", returnPath: "/gift-cards", turnstileToken: "t", company_fax: "" }, base), environment);
}
/** The reference PayPal sends the buyer back with. */
const returned = (): string => new URL(paypal.orders.at(-1)?.returnUrl ?? "").searchParams.get("session_id") ?? "";
async function confirmCard(w: W, id = returned()): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await w.fetch(get(`/api/gift-cards/confirm?session_id=${id}`), env());
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe("a gift card paid with PayPal", () => {
  test("checkout makes one order for the Worker's amount, writes its row, and sends the buyer to PayPal's page", async () => {
    const response = await buyCard(worker());
    assert.equal(response.status, 200, await response.clone().text());
    const { url } = (await response.json()) as { url: string };
    assert.equal(url, `https://www.paypal.com/checkoutnow?token=${paypal.orders[0]?.id}`);
    assert.equal(paypal.orders[0]?.value, "50.00");
    assert.equal(paypal.orders[0]?.currency, "USD");
    assert.match(returned(), /^pp_[0-9a-f]{32}$/);
    assert.equal(paypal.orders[0]?.customId, returned());
    assert.ok(!paypal.orders[0]?.returnUrl.toLowerCase().includes("quinn"), "no answer is ever in an address");
    const [row] = sheet.rows("PayPal orders");
    assert.deepEqual(row?.slice(0, 4), [returned(), paypal.orders[0]?.id, new Date(START).toISOString(), "open"]);
    assert.equal(sheet.rows("Gift cards").length, 0);
    assert.equal(emails.length, 0);
  });

  test("back from PayPal: captured once, one row keyed by the order, one email each; a reload and a second tab change nothing", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    const first = await confirmCard(w);
    assert.deepEqual({ ...first.body, transactionId: undefined }, { status: "paid", value: 50, currency: "USD", transactionId: undefined, delivered: true, amountText: "$50.00", recipientCopy: false });
    assert.equal(first.body["transactionId"], paypal.orders[0]?.id);
    const [card] = sheet.rows("Gift cards");
    assert.match(card?.[1] ?? "", CODE_SHAPE);
    assert.deepEqual([card?.[2], card?.[4], card?.[7]], ["$50.00", EMAIL, paypal.orders[0]?.id]);
    assert.deepEqual(emails.map((email) => email.to).sort(), [EMAIL, "hello@example.test"].sort());
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "done");

    const sent = emails.length;
    const again = await Promise.all([confirmCard(w), confirmCard(w)]);
    for (const answer of again) assert.equal(answer.body["delivered"], true);
    assert.equal(paypal.taken, 1);
    assert.equal(emails.length, sent);
    assert.equal(sheet.rows("Gift cards").length, 1);
  });

  test("two tabs coming back at once: one capture, one certificate, one row", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    const both = await Promise.all([confirmCard(w), confirmCard(w)]);
    assert.deepEqual(both.map((answer) => answer.body["status"]), ["paid", "paid"]);
    assert.equal(paypal.taken, 1);
    assert.ok(paypal.captureRequestIds.every((id) => id === `capture-${paypal.orders[0]?.id}`));
    assert.equal(sheet.rows("Gift cards").length, 1);
    assert.equal(emails.filter((email) => email.to === EMAIL).length, 1);
  });

  test("a buyer who never said yes, or never comes back, is not charged", async () => {
    const w = worker();
    await buyCard(w);
    assert.deepEqual((await confirmCard(w)).body, { status: "unpaid" });
    paypal.approve();
    clock += 4 * 60 * MINUTE;
    await runTimer(w);
    assert.equal(paypal.taken, 0);
    // Coming back after PayPal's three hours: closed, never charged.
    assert.equal((await confirmCard(w)).body["status"], "unpaid");
    assert.equal(paypal.taken, 0);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "closed");
    assert.equal(sheet.rows("Gift cards").length, 0);
  });

  test("a declined card: nothing charged, the order is closed for good", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    paypal.next = ["decline"];
    assert.equal((await confirmCard(w)).body["status"], "unpaid");
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "closed");
    assert.equal((await confirmCard(w)).body["status"], "unpaid");
    assert.equal(paypal.captureRequestIds.length, 1);
    assert.equal(emails.length, 0);
  });

  test("the capture's answer is lost: the money is found, taken once, and the certificate goes out", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    paypal.next = ["lost"];
    assert.equal((await confirmCard(w)).body["status"], "paid");
    assert.equal(paypal.taken, 1);
    assert.equal(sheet.rows("Gift cards").length, 1);
  });

  test("PayPal is down at capture: an error, the row waits, and the next ask takes it once", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    paypal.next = ["down"];
    assert.equal((await confirmCard(w)).status, 502);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "capturing");
    assert.equal((await confirmCard(w)).body["status"], "paid");
    assert.equal(paypal.taken, 1);
    // Not the call that claimed it, so it waits like a late notice; the timer delivers.
    clock += 3 * MINUTE;
    await runTimer(w);
    assert.equal(sheet.rows("Gift cards").length, 1);
    assert.equal(emails.filter((email) => email.to === EMAIL).length, 1);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "done");
  });

  test("a step that failed after the money was taken is finished by the timer, with nothing sent twice", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    resendDown = true;
    assert.equal((await confirmCard(w)).body["delivered"], false);
    assert.equal(sheet.rows("Gift cards").length, 1);
    resendDown = false;
    clock += 15 * MINUTE;
    await runTimer(w);
    await runTimer(w);
    assert.equal(emails.filter((email) => email.to === EMAIL).length, 1);
    assert.equal(sheet.rows("Gift cards").length, 1);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "done");
  });

  test("only PayPal's plain no closes an order: an unknown refusal, or a capture it words in a new way, stays open to be asked again", async () => {
    for (const odd of ["odd-refusal", "odd-capture", "already"] as const) {
      sheet = new FakeSheet("webhook-test-secret", TABS);
      const w = worker();
      await buyCard(w);
      const order = paypal.approve();
      paypal.next = [odd];
      assert.equal((await confirmCard(w)).status, 502, odd);
      assert.equal(sheet.rows("PayPal orders")[0]?.[3], "capturing", odd);
      clock += 5 * 60 * MINUTE;
      if (odd !== "odd-refusal") {
        // Long past its deadline it is still not called off, and the moment PayPal says COMPLETED it is delivered.
        await runTimer(w);
        assert.equal(sheet.rows("PayPal orders")[0]?.[3], "capturing", odd);
        order.captures = [{ id: "CAPX", status: "COMPLETED", value: order.value, at: new Date(clock).toISOString() }];
        clock += 15 * MINUTE;
        await runTimer(w);
        assert.equal(sheet.rows("Gift cards").length, 1, odd);
      }
      clock = START;
    }
  });

  test("a capture is sent once per ask: a lost first answer is never followed by a retry that could read as a refusal", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    paypal.next = ["down"];
    await confirmCard(w);
    assert.equal(paypal.captureRequestIds.length, 1);
  });

  test("a payment unfinished for a day is told to the owner once, and a pending one still delivers weeks later", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    paypal.next = ["pending"];
    await confirmCard(w);
    clock += 12 * 60 * MINUTE;
    await runTimer(w);
    assert.equal(emails.length, 0);
    clock += 13 * 60 * MINUTE;
    await runTimer(w);
    clock += 15 * MINUTE;
    await runTimer(w);
    assert.deepEqual(emails.map((email) => email.subject), ["Action needed: a PayPal payment is not finished"]);
    assert.ok(emails[0]?.text.includes(paypal.orders[0]?.id ?? "?"));
    clock += 10 * 24 * 60 * MINUTE;
    Object.assign(paypal.orders[0]?.captures[0] as object, { status: "COMPLETED", at: new Date(clock).toISOString() });
    clock += 15 * MINUTE;
    await runTimer(w);
    assert.equal(sheet.rows("Gift cards").length, 1);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "done");
  });

  test("a row that could not be saved is tried again, because it is the certificate's account", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    const send = sheet.fetch.bind(sheet);
    let refuse = true;
    sheet.fetch = (init: RequestInit) => (refuse && String(init.body).includes('"row":') ? ok({ ok: false }) : send(init));
    assert.equal((await confirmCard(w)).body["delivered"], true);
    assert.ok(emails.some((email) => /NOT saved/.test(email.text)), "the owner is told at once");
    refuse = false;
    clock += 15 * MINUTE;
    await runTimer(w);
    assert.equal(sheet.rows("Gift cards").length, 1);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "done");
    assert.equal(emails.filter((email) => email.to === EMAIL).length, 1);
  });

  test("another site's order on the same Sheet is left alone by the timer", async () => {
    const other = worker({ ...SITE, domain: { ...SITE.domain, workerName: "other-site" } });
    await buyCard(other);
    paypal.approve();
    resendDown = true;
    await confirmCard(other);
    resendDown = false;
    clock += 15 * MINUTE;
    await runTimer(worker());
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "capturing");
    assert.equal(emails.length, 0);
  });

  test("a pending capture delivers only when PayPal says it is complete", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    paypal.next = ["pending"];
    assert.equal((await confirmCard(w)).body["status"], "pending");
    await runTimer(w);
    assert.equal(sheet.rows("Gift cards").length, 0);
    (paypal.orders[0]?.captures[0] as { status: string }).status = "COMPLETED";
    clock += 15 * MINUTE;
    await runTimer(w);
    assert.equal(sheet.rows("Gift cards").length, 1);
  });

  test("the Sheet is down at checkout: no payment page is shown", async () => {
    sheet.down = true;
    const response = await buyCard(worker());
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { ok: false, error: "unavailable" });
  });

  test("the confirm request is handed to waitUntil, so a closed tab does not stop it", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    const waited: Promise<unknown>[] = [];
    const ctx = { waitUntil: (work: Promise<unknown>) => waited.push(work), passThroughOnException: () => undefined } as unknown as ExecutionContext;
    await w.fetch(get(`/api/gift-cards/confirm?session_id=${returned()}`), env(), ctx);
    assert.equal(waited.length, 1);
  });

  test("there is no webhook: Stripe's address is a 404 on a PayPal site", async () => {
    assert.equal((await worker().fetch(post("/api/payments/stripe", {}), env())).status, 404);
  });

  test("a reference nobody made, and Stripe's shape, find nothing", async () => {
    const w = worker();
    assert.equal((await confirmCard(w, `pp_${"0".repeat(32)}`)).status, 404);
    assert.equal((await confirmCard(w, "pp_short")).status, 404);
  });

  test("the owner's notes name PayPal, never Stripe", async () => {
    const w = worker();
    await buyCard(w);
    paypal.approve();
    await confirmCard(w);
    for (const email of emails) assert.ok(!/stripe/i.test(`${email.subject}${email.text}`), email.text);
  });

  test("a card that expires carries its last day on its row", async () => {
    const w = worker(SITE, { ...CARDS, validForMonths: 60 });
    await buyCard(w);
    paypal.approve();
    await confirmCard(w);
    assert.equal(sheet.rows("Gift cards")[0]?.[16], "2031-11-27");
  });
});

describe("keys and modes", () => {
  test("sandbox keys on the live site, and live keys on a preview, make nothing", async () => {
    const w = worker();
    const live = await buyCard(w, env({ PAYPAL_CLIENT_ID: "sandbox-id", PAYPAL_CLIENT_SECRET: "sandbox-secret" }));
    assert.deepEqual([live.status, await live.json()], [502, { ok: false, error: "payments_misconfigured" }]);
    resetPayPalToken();
    const preview = await buyCard(w, env({ SITE_ENV: "preview" }), PREVIEW);
    assert.deepEqual([preview.status, await preview.json()], [502, { ok: false, error: "payments_misconfigured" }]);
    assert.equal(paypal.orders.length, 0);
    assert.ok(paypal.calls.every((call) => call.endsWith("/v1/oauth2/token")));
  });

  test("a preview uses the sandbox only, and the preview tabs", async () => {
    const response = await buyCard(worker(), env({ SITE_ENV: "preview", PAYPAL_CLIENT_ID: "sandbox-id", PAYPAL_CLIENT_SECRET: "sandbox-secret" }), PREVIEW);
    assert.equal(response.status, 200, await response.clone().text());
    assert.ok(paypal.calls.every((call) => /^(?:GET|POST) api-m\.sandbox\.paypal\.com\//.test(call)));
    assert.equal(sheet.rows("PayPal orders preview").length, 1);
    assert.equal(sheet.rows("PayPal orders").length, 0);
  });

  test("a missing key or Sheet secret refuses before anything is made", async () => {
    for (const gap of [{ PAYPAL_CLIENT_ID: undefined }, { PAYPAL_CLIENT_SECRET: undefined }, { SHEET_WEBHOOK_SECRET: undefined }]) {
      const response = await buyCard(worker(), env(gap));
      assert.deepEqual([response.status, await response.json()], [502, { ok: false, error: "payments_misconfigured" }]);
    }
    assert.equal(paypal.calls.length, 0);
  });
});

// ---- booking ----

const at = (day: number, hour = "09:00"): number => zonedToUtc(`2026-12-${String(day).padStart(2, "0")}`, hour, TZ) as number;
async function book(w: W, start: number, gift?: { code: string; applied: number }): Promise<{ status: number; body: CheckoutAnswer }> {
  turnstileAction = "booking";
  const response = await w.fetch(
    post("/api/booking/checkout", { service: "grand", party: 1, starts: [start], answers: { name: NAME, email: EMAIL, phone: "(555) 010-0100", notes: "" }, returnPath: "/book", turnstileToken: "t", company_fax: "", ...(gift ? { giftCode: gift.code, giftApplied: gift.applied } : {}) }),
    env(),
  );
  return { status: response.status, body: (await response.json()) as CheckoutAnswer };
}
async function confirmBooking(w: W, id = returned()): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await w.fetch(get(`/api/booking/confirm?session_id=${id}`), env());
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}
async function runTimer(w: W): Promise<void> {
  await w.scheduled({} as ScheduledController, env());
}

describe("a booking paid with PayPal", () => {
  test("the confirm route, a reload and the timer count the booking once", async () => {
    const store = new FakeCountKv();
    const counting = env({ EDITOR_KV: store.asKv() });
    const w = worker();
    await book(w, at(1));
    paypal.approve();
    assert.equal((await w.fetch(get(`/api/booking/confirm?session_id=${returned()}`), counting, counts.ctx)).status, 200);
    await w.fetch(get(`/api/booking/confirm?session_id=${returned()}`), counting, counts.ctx);
    await w.scheduled({} as ScheduledController, counting);
    await counts.settled();
    assert.equal((await readCounts(store.asKv(), new Date(clock).toISOString().slice(0, 7)))?.booking, 1);
  });

  test("the holds become the booking, the row is keyed by the order, and a reload changes nothing", async () => {
    const w = worker();
    const started = await book(w, at(1));
    assert.equal(started.status, 200, JSON.stringify(started.body));
    assert.equal(calendar.kind("hold")[0]?.props["hl_session"], returned());
    paypal.approve();
    const answer = await confirmBooking(w);
    assert.deepEqual([answer.body["status"], answer.body["booked"], answer.body["value"], answer.body["transactionId"], answer.body["emailed"]], ["paid", "booked", 249, paypal.orders[0]?.id, true]);
    assert.equal(calendar.kind("hold").length, 0);
    assert.match(calendar.kind("booking")[0]?.description ?? "", /refunds are made in PayPal/);
    assert.equal(sheet.rows("Bookings")[0]?.[9], paypal.orders[0]?.id);
    const sent = emails.length;
    await confirmBooking(w);
    await runTimer(w);
    assert.equal(paypal.taken, 1);
    assert.equal(emails.length, sent);
    assert.equal(sheet.rows("Bookings").length, 1);
    for (const email of emails) assert.ok(!/stripe/i.test(email.text), email.text);
  });

  test("the hold has expired: not captured, told plainly, and the time is free again", async () => {
    const w = worker();
    await book(w, at(1));
    paypal.approve();
    clock += 32 * MINUTE;
    assert.deepEqual((await confirmBooking(w)).body, { status: "lapsed" });
    assert.equal(paypal.captureRequestIds.length, 0);
    assert.equal(calendar.list.length, 0);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "closed");
    assert.deepEqual((await confirmBooking(w)).body, { status: "lapsed" });
    assert.equal((await book(w, at(1))).status, 200);
  });

  test("the hold was removed, or belongs to another checkout: not captured", async () => {
    for (const spoil of [(event: Stored) => void calendar.events.delete(event.id), (event: Stored) => void (event.props["hl_session"] = "pp_other")]) {
      const w = worker();
      await book(w, at(1));
      paypal.approve();
      spoil(calendar.kind("hold")[0] as Stored);
      assert.deepEqual((await confirmBooking(w)).body, { status: "lapsed" });
      assert.equal(paypal.captureRequestIds.length, 0);
      calendar.events.clear();
      clock = START;
    }
  });

  test("the owner put another event over the held time: not captured", async () => {
    const w = worker();
    await book(w, at(1));
    paypal.approve();
    await calendar.insertEvent(CAL, { id: "owner1", start: at(1), end: at(1) + 30 * MINUTE, timeZone: TZ, summary: "Dentist", description: "", transparent: false, props: {} });
    assert.deepEqual((await confirmBooking(w)).body, { status: "lapsed" });
    assert.equal(paypal.taken, 0);
  });

  test("the calendar cannot be read: not captured yet, and the next ask books", async () => {
    const w = worker();
    await book(w, at(1));
    paypal.approve();
    calendar.outage = true;
    assert.equal((await confirmBooking(w)).status, 502);
    assert.equal(paypal.captureRequestIds.length, 0);
    calendar.outage = false;
    assert.equal((await confirmBooking(w)).body["booked"], "booked");
  });

  test("paying in the hold's last minute still books", async () => {
    const w = worker();
    await book(w, at(1));
    paypal.approve();
    clock += 30 * MINUTE;
    assert.equal((await confirmBooking(w)).body["booked"], "booked");
  });

  test("going back from PayPal closes the order: it can never be charged, and the time is free", async () => {
    const w = worker();
    const started = await book(w, at(1));
    assert.ok(started.body.ok && started.body.kind === "checkout");
    await w.fetch(post("/api/booking/release", { sessionId: started.body.sessionId, releaseToken: started.body.releaseToken }), env());
    assert.equal(calendar.list.length, 0);
    paypal.approve();
    assert.deepEqual((await confirmBooking(w)).body, { status: "lapsed" });
    assert.equal(paypal.captureRequestIds.length, 0);
  });

  test("another tab finished it all between this one's read and its claim: booked, never \"no longer held\"", async () => {
    const w = worker();
    await book(w, at(1));
    paypal.approve();
    const freeBusy = calendar.freeBusy.bind(calendar);
    let raced = false;
    calendar.freeBusy = async (ids, from, to) => {
      const answer = await freeBusy(ids, from, to);
      if (!raced) {
        raced = true;
        assert.equal((await confirmBooking(w)).body["booked"], "booked");
      }
      return answer;
    };
    const answer = await confirmBooking(w);
    assert.ok(raced);
    assert.deepEqual([answer.body["status"], answer.body["booked"]], ["paid", "booked"]);
    assert.equal(paypal.taken, 1);
    assert.equal(calendar.kind("booking").length, 1);
    assert.equal(sheet.rows("Bookings").length, 1);
  });

  test("a declined card gives the time back at once", async () => {
    const w = worker();
    await book(w, at(1));
    paypal.approve();
    paypal.next = ["decline"];
    assert.deepEqual((await confirmBooking(w)).body, { status: "unpaid" });
    assert.equal(calendar.list.length, 0);
  });

  test("a visitor who never comes back: the timer closes the order and removes the hold", async () => {
    const w = worker();
    await book(w, at(1));
    clock += 30 * MINUTE;
    await runTimer(w);
    assert.equal(calendar.kind("hold").length, 1, "the hold has not ended yet");
    clock += 15 * MINUTE;
    await runTimer(w);
    assert.equal(calendar.list.length, 0);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "closed");
  });

  test("a hold left by the site's other provider is not touched: this one cannot know how it ended", async () => {
    const w = worker();
    await calendar.insertEvent(CAL, { id: "stripehold", start: at(1), end: at(1) + 60 * MINUTE, timeZone: TZ, summary: "Hold", description: "", transparent: true, props: { hl_kind: "hold", hl_site: "example-site", hl_mode: "production", hl_session: "cs_live_abc", hl_expires: String(START / 1000 - 600) } });
    await runTimer(w);
    assert.equal(calendar.list.length, 1);
  });

  test("the calendar fails after the money is taken: the owner is told, and the timer books it", async () => {
    const w = worker();
    await book(w, at(1));
    paypal.approve();
    const patch = calendar.patchEvent.bind(calendar);
    calendar.patchEvent = async () => ({ ok: false, status: 503, code: null });
    assert.equal((await confirmBooking(w)).body["booked"], "waiting");
    assert.ok(emails.some((email) => email.subject.startsWith("ACTION NEEDED")));
    calendar.patchEvent = patch;
    clock += 15 * MINUTE;
    await runTimer(w);
    assert.equal(calendar.kind("booking").length, 1);
    assert.equal(sheet.rows("Bookings").length, 1);
    assert.equal(sheet.rows("PayPal orders")[0]?.[3], "done");
  });
});

// ---- gift codes ----

/** A row of the Gift cards tab as the site, or the owner, wrote it. */
const cardRow = (code: string, amount: string, { used = "", balance = "", notes = "", payment = "pi_sold_with_stripe", until = "" } = {}): string[] => ["2026-01-05T10:00:00.000Z", code, amount, NAME, EMAIL, "", "", payment, "", "", "", "", "", used, balance, notes, until];
async function lookup(w: W, code = CODE): Promise<Record<string, unknown>> {
  const response = await w.fetch(post("/api/booking/gift-certificate", { code }), env());
  return (await response.json()) as Record<string, unknown>;
}
const uses = (): string[][] => sheet.rows("Gift card uses");

describe("gift codes at booking, with the Sheet as the ledger", () => {
  test("a certificate sold earlier pays a whole booking in one script call, and the Sheet shows what is left", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$498.00"));
    const w = worker();
    assert.deepEqual(await lookup(w), { ok: true, ending: "JKMN", balanceMinor: 49_800, currency: "USD" });
    sheet.messages = [];
    const booked = await book(w, at(1), { code: "abcd efgh-jkmn", applied: 24_900 });
    assert.ok(booked.body.ok && booked.body.kind === "booked", JSON.stringify(booked.body));
    assert.equal(paypal.calls.length, 0, "nothing to pay, so PayPal is never asked");
    assert.equal(sheet.messages.filter((message) => (message["gift"] as { do?: string } | undefined)?.do === "post").length, 1);
    assert.deepEqual([uses()[0]?.[1], uses()[0]?.[2], uses()[0]?.[3]], [CODE, "249.00", ""]);
    assert.deepEqual(sheet.rows("Gift cards")[0]?.slice(13, 15), ["$249.00", "$249.00"]);
    assert.equal((await lookup(w))["balanceMinor"], 24_900);
  });

  test("a certificate and PayPal share a booking: the order is for the rest, and the take is spent when it is paid", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$100.00"));
    const w = worker();
    const started = await book(w, at(1), { code: CODE, applied: 10_000 });
    assert.equal(started.status, 200, JSON.stringify(started.body));
    assert.equal(paypal.orders[0]?.value, "149.00");
    assert.equal((await lookup(w))["error"], "empty", "held while the payment page is open");
    paypal.approve();
    assert.equal((await confirmBooking(w)).body["booked"], "booked");
    assert.match(uses()[0]?.[6] ?? "", /"state":"spent"/);
    assert.deepEqual(sheet.rows("Bookings")[0]?.slice(18, 20), ["$149.00", `$100.00 (${CODE})`]);
  });

  test("the value comes back when the visitor cancels, when the hold lapses and when the card is declined", async () => {
    for (const end of ["cancel", "lapse", "decline"] as const) {
      sheet = new FakeSheet("webhook-test-secret", TABS);
      calendar.events.clear();
      clock = START;
      sheet.add("Gift cards", cardRow(CODE, "$100.00"));
      const w = worker();
      const started = await book(w, at(1), { code: CODE, applied: 10_000 });
      assert.ok(started.body.ok && started.body.kind === "checkout");
      if (end === "cancel") await w.fetch(post("/api/booking/release", { sessionId: started.body.sessionId, releaseToken: started.body.releaseToken }), env());
      else {
        paypal.approve();
        if (end === "lapse") clock += 100 * MINUTE;
        else paypal.next = ["decline"];
        await confirmBooking(w);
      }
      assert.equal((await lookup(w))["balanceMinor"], 10_000, end);
      assert.deepEqual(uses().map((row) => [row[2], row[3]]), [["100.00", ""], ["", "100.00"]]);
      assert.equal(paypal.taken, 0);
    }
  });

  test("two bookings at once never spend the same value, even with no lock between them", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$249.00"));
    const [a, b] = await Promise.all([book(worker(), at(1), { code: CODE, applied: 24_900 }), book(worker(), at(2), { code: CODE, applied: 24_900 })]);
    const good = [a, b].filter((answer) => answer.body.ok);
    assert.equal(good.length, 1);
    assert.equal([a, b].find((answer) => !answer.body.ok)?.status, 409);
    assert.equal(uses().length, 1);
    assert.equal(calendar.kind("booking").length, 1);
  });

  test("a spend whose answer was lost is the same spend when it is sent again", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$498.00"));
    const w = worker();
    const send = sheet.fetch.bind(sheet);
    let lost = false;
    sheet.fetch = (init: RequestInit) => {
      if (!lost && String(init.body).includes('"do":"post"')) {
        lost = true;
        sheet.next = ["lost"];
      }
      return send(init);
    };
    assert.ok((await book(w, at(1), { code: CODE, applied: 24_900 })).body.ok);
    assert.ok(lost);
    assert.equal(uses().length, 1);
    assert.equal((await lookup(w))["balanceMinor"], 24_900);
  });

  test("what the owner used by hand before this counts: a Balance cell, or else a Used cell", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$500.00", { balance: "300" }));
    sheet.add("Gift cards", cardRow("PQRS-TVWX-YZ23", "$500.00", { used: "$120.50" }));
    const w = worker();
    assert.equal((await lookup(w))["balanceMinor"], 30_000);
    assert.equal((await lookup(w, "PQRS-TVWX-YZ23"))["balanceMinor"], 37_950);
    assert.ok((await book(w, at(1), { code: CODE, applied: 24_900 })).body.ok);
    assert.deepEqual(uses().map((row) => [row[2], row[4]]), [["200.00", "Used before"], ["249.00", uses()[1]?.[4]]]);
    assert.equal((await lookup(w))["balanceMinor"], 5_100);
  });

  test("a row the owner adds to the uses tab is a use, and one they write under Given back gives value back", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$500.00"));
    sheet.add("Gift card uses", ["Dec 1", "abcd-efgh-jkmn", "$100", "", "Phone booking"]);
    const w = worker();
    assert.equal((await lookup(w))["balanceMinor"], 40_000);
    sheet.add("Gift card uses", ["Dec 2", CODE, "", "25.50"]);
    assert.equal((await lookup(w))["balanceMinor"], 42_550);
  });

  test("a Balance or Used cell and the owner's own rows both count, whatever they type under Entry", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$500.00", { balance: "300" }));
    const w = worker();
    for (const [row, left] of [[["Dec 1", CODE, "$100", "", "Phone", "phone"], 20_000], [["Dec 2", CODE, "", "50"], 25_000], [["Dec 3", CODE, "250"], 0]] as const) {
      sheet.add("Gift card uses", [...row]);
      const answer = await lookup(w);
      assert.equal(left === 0 ? answer["error"] : answer["balanceMinor"], left === 0 ? "empty" : left);
    }
    sheet.add("Gift cards", cardRow("PQRS-TVWX-YZ23", "$500.00", { used: "100" }));
    sheet.add("Gift card uses", ["Dec 1", "PQRS-TVWX-YZ23", "100"]);
    assert.ok((await book(w, at(1), { code: "PQRS-TVWX-YZ23", applied: 24_900 })).body.ok);
    assert.equal((await lookup(w, "PQRS-TVWX-YZ23"))["balanceMinor"], 5_100, "500 less 100 before, 100 by hand and 249 online");
  });

  test("a code is refused: unknown, unreadable cells, stopped in Notes, refunded in PayPal, past its day, empty", async () => {
    sheet.add("Gift cards", cardRow("AAAA-AAAA-AAAA", "fifty dollars"));
    sheet.add("Gift cards", cardRow("BBBB-BBBB-BBBB", "$50.00", { used: "some of it" }));
    sheet.add("Gift cards", cardRow("CCCC-CCCC-CCCC", "$50.00", { notes: "Refunded Dec 1" }));
    sheet.add("Gift cards", cardRow("DDDD-DDDD-DDDD", "$50.00", { until: "2026-11-01" }));
    sheet.add("Gift cards", cardRow("EEEE-EEEE-EEEE", "$50.00", { balance: "0" }));
    sheet.add("Gift cards", cardRow("FFFF-FFFF-FFFF", "$50.00", { until: "11/1/2027" }));
    const w = worker();
    assert.equal((await lookup(w, "FFFF-FFFF-FFFF"))["error"], "unavailable");
    for (const [code, error] of [[CODE, "not_found"], ["AAAA-AAAA-AAAA", "unavailable"], ["BBBB-BBBB-BBBB", "unavailable"], ["CCCC-CCCC-CCCC", "refunded"], ["DDDD-DDDD-DDDD", "expired"], ["EEEE-EEEE-EEEE", "empty"]] as const) assert.equal((await lookup(w, code))["error"], error, code);
    await buyCard(w);
    paypal.approve();
    await confirmCard(w);
    const sold = sheet.rows("Gift cards").at(-1)?.[1] ?? "";
    assert.equal((await lookup(w, sold))["balanceMinor"], 5_000, "a certificate just sold works at once");
    (paypal.orders[0]?.captures[0] as { status: string }).status = "PARTIALLY_REFUNDED";
    assert.equal((await lookup(w, sold))["error"], "refunded");
  });
});

describe("the owner's tools", () => {
  function desk() {
    const config = buildWorkerConfig(SITE);
    const made = paymentProvider({ provider: "paypal", currency: "usd" }, env(), "production", config);
    assert.ok(made.ok);
    return createCertificateDesk({ ledger: made.provider.ledger, site: config.workerName, mode: "production", currency: "usd", timeZone: TZ, now: () => clock, settleSession: sessionState(made.provider), keeper: "The Google Sheet", seller: "PayPal" });
  }
  const spend = (amount: string, balanceSeen: string) => desk().spend({ code: CODE, amount, balanceSeen, note: "Phone booking", confirmation: "yes" });

  test("a use by hand is one row on the uses tab, refused when the balance is not the one shown", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$100.00"));
    assert.match((await desk().look(CODE)).text, /Left to use: \$100\.00/);
    assert.equal((await spend("40", "90.00")).isError, true);
    assert.match((await spend("40", "100.00")).text, /Used \$40\.00 .* \$60\.00 is left/);
    assert.deepEqual(uses().map((row) => [row[1], row[2], row[4]]), [[CODE, "40.00", "Used by hand: Phone booking"]]);
    assert.equal((await spend("40", "100.00")).isError, true, "the same words again take nothing");
    assert.equal(uses().length, 1);
  });

  test("two uses sent at once never both stand, and a Sheet that does not answer is named", async () => {
    sheet.add("Gift cards", cardRow(CODE, "$100.00"));
    const both = await Promise.all([spend("80", "100.00"), spend("80", "100.00")]);
    assert.equal(both.filter((answer) => !answer.isError).length, 1);
    assert.equal(((await desk().look(CODE)).data as { leftMinor: number }).leftMinor, 2_000);
    sheet.down = true;
    assert.match((await desk().look(CODE)).text, /The Google Sheet did not answer clearly/);
  });
});

describe("the script's own guards", () => {
  const send = (message: Record<string, unknown>) => sheet.send({ secret: "webhook-test-secret", ...message });
  const spendOf = (entry: string, used: string, extra: Record<string, unknown> = {}) => ({ tab: "Gift cards", gift: { do: "post", uses: "Gift card uses", code: CODE, entry, when: "2026-12-01T00:00:00Z", used, back: "", what: "Booking", details: "{}", ...extra } });

  test("a wrong secret, an unknown tab, crossed live and preview tabs, and plain rows on the new tabs are refused", () => {
    sheet.add("Gift cards", cardRow(CODE, "$50.00"));
    assert.deepEqual(sheet.send({ secret: "wrong", tab: "PayPal orders", order: { do: "read", ref: "x" } }), { ok: false });
    assert.deepEqual(send({ tab: "Submissions", order: { do: "read", ref: "x" } }), { ok: false });
    assert.deepEqual(send({ tab: "Gift cards", gift: { do: "read", uses: "Gift card uses preview", code: CODE } }), { ok: false });
    assert.deepEqual(send({ tab: "Bookings", gift: { do: "read", uses: "Gift card uses", code: CODE } }), { ok: false });
    assert.deepEqual(send({ tab: "PayPal orders", row: ["a"] }), { ok: false });
    assert.deepEqual(send({ tab: "Gift card uses", row: ["a"] }), { ok: false });
    assert.deepEqual(send({ tab: "PayPal orders", order: { do: "erase" } }), { ok: false });
  });

  test("an overspend, a reused entry name and a wrong amount are refused; the same entry again is the same use", () => {
    sheet.add("Gift cards", cardRow(CODE, "$50.00"));
    assert.deepEqual(send(spendOf("anything", "30.00")), { ok: false });
    assert.deepEqual(send(spendOf("gift-one", "30.00")), { ok: true, balance: 2000 });
    assert.deepEqual(send(spendOf("gift-one", "30.00")), { ok: true, balance: 2000 });
    assert.deepEqual(send(spendOf("gift-one", "31.00")), { ok: false, error: "conflict" });
    assert.deepEqual(send(spendOf("gift-two", "20.01")), { ok: false, error: "insufficient" });
    for (const bad of ["-5.00", "0", "", "=1+1", "1e3"]) assert.deepEqual(send(spendOf("gift-three", bad)), { ok: false }, bad);
    assert.deepEqual(send(spendOf("gift-four", "20.00")), { ok: true, balance: 0 });
    assert.equal(uses().length, 2);
  });

  test("an order's state moves only from the states named, so a closed one stays closed", () => {
    send({ tab: "PayPal orders", order: { do: "open", ref: "r1", id: "O1", started: "2026-12-01T00:00:00Z", details: "{}" } });
    const move = (from: string[], to: string) => send({ tab: "PayPal orders", order: { do: "move", ref: "r1", from, to } });
    assert.deepEqual(move(["open"], "closed"), { ok: true, moved: true, was: "open" });
    assert.deepEqual(move(["open", "capturing"], "capturing"), { ok: true, moved: false, was: "closed" });
    assert.deepEqual(move(["closed"], "nonsense"), { ok: false });
  });
});
