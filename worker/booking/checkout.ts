import type { BookingSummary, CheckoutAnswer } from "../../src/booking/api.ts";
import { TURNSTILE_ACTION } from "../../src/booking/api.ts";
import { bookingPrice } from "../../src/booking/price.ts";
import { CHECKOUT_MINUTES, MAX_SESSIONS, type Service } from "../../src/booking/schema.ts";
import { checkSelection } from "../../src/booking/slots.ts";
import { countText, customUnit } from "../../src/booking/unit.ts";
import { findService } from "../../src/booking/validate.ts";
import { normalizeGiftCode } from "../../src/gift-cards/code.ts";
import { CARD_MINIMUM, redeemSplit } from "../../src/gift-cards/redeem.ts";
import { bookingEmails } from "../../src/content/booking-emails.ts";
import { honeypot } from "../../src/content/contact-fields.ts";
import { answerLines, emailOf, nameOf } from "../../src/forms/answers.ts";
import { validateSubmission } from "../../src/forms/validate.ts";
import { readAttribution } from "../attribution.ts";
import { log } from "../env.ts";
import { giveBack, readBalance, takeValue, type Account } from "../gift-cards/redemption.ts";
import { json } from "../gift-cards/respond.ts";
import { deliveryProblem, paymentProvider } from "../payments/provider.ts";
import type { PaymentCurrency } from "../../src/payments/config.ts";
import type { PaymentProvider } from "../payments/types.ts";
import { readBody } from "../read-body.ts";
import { loadCatalogData } from "../quote.ts";
import { verifyTurnstile } from "../turnstile.ts";
import { newEventId } from "./calendar.ts";
import { ledgerContext, prepareCertificate, spendCertificate } from "./certificate.ts";
import type { BookingDeps } from "./deps.ts";
import { bookingEvent, holdEvent, insertOrAdopt, loadBusyForBooking, removeEvents, summaryOf, writeCalendarId } from "./events.ts";
import { finishFree } from "./fulfil.ts";
import { hasTimeLeft, type Claim, type Lease } from "./lock.ts";
import { bookingMetadata, cardMinor, laterMinor, newBookingReference, parseBooking, type Booking, type BookingInput, type GiftUse } from "./metadata.ts";

/**
 * POST /api/booking/checkout. The same layers, in the same order, as the gift card route (worker/gift-cards/checkout.ts):
 * mode, same-origin, JSON, 16 KB, unknown keys (a price is never accepted), rate limit, honeypot, validation, Turnstile
 * (action `booking`). Then the Worker, never the browser, judges the choice with the shared rules (`checkSelection`) and
 * decides every amount (`bookingPrice`). Inside the lock it reads the calendar fresh and re-checks every session:
 *   - a service that takes money: the payment page is created first (30 minutes, cards only), then one hold per session is
 *     written; any hold failing undoes the rest and closes the page. Answers `{ kind: "checkout", url, ... }`.
 *   - a free service: the sessions are written as bookings at once, then the ledger, the owner's note and the visitor's
 *     email. Answers `{ kind: "booked", summary }`. If the owner could neither be told nor have the row (R13) it answers 502
 *     `failed` and the calendar events stay: the time is booked, the visitor is asked to get in touch.
 * A gift certificate (`giftCode`, `giftApplied`; only while `giftCardRedemption` is on, redemption design G4 to G10): the Worker
 * reads the code's balance, works out its own split (`redeemSplit`) and answers 409 `gift_changed` when the page's figure is not
 * its own. Inside the lock the balance is read again, the booking's metadata gets its `gift` before any payment page exists, and the
 * value is taken ("post, then list") after the page and before the holds (card part), or before the bookings (fully covered).
 * Any failure after the take gives it back; a booking written to the calendar whose rollback failed keeps the take, and settling on
 * the next read decides from the calendar.
 */

export const CHECKOUT_BODY_BYTES = 16_384;
const RETURN_PATH = /^\/[a-z0-9/-]{0,120}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TOKEN_KEY = "turnstileToken";
const MAX_TOKEN_LENGTH = 2048;
const KEYS = new Set<string>(["service", "party", "starts", "answers", "item", "returnPath", TOKEN_KEY, honeypot.name]);
/** The two keys a certificate adds; unknown keys while the setting is off, like any other. */
const GIFT_KEYS = ["giftCode", "giftApplied"];
const MAX_GIFT_CODE_LENGTH = 100;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const reply = (body: CheckoutAnswer, status: number): Response => json(status, body);

/** What the page said about a certificate: the code as typed and the figure it showed. Both, or neither. */
type GiftAsk = { code: string; applied: number };
type Shape = { service: string; party: number; starts: number[]; answers: Record<string, unknown>; item: string | null; returnPath: string; gift: GiftAsk | null };

/** The request's shape, or null when no person could have made it through the page. */
function readShape(fields: Record<string, unknown>): Shape | null {
  const { service, party, starts, answers, item, returnPath } = fields;
  if (typeof service !== "string" || typeof party !== "number" || !Number.isInteger(party)) return null;
  if (!Array.isArray(starts) || starts.length < 1 || starts.length > MAX_SESSIONS || !starts.every((start) => Number.isSafeInteger(start))) return null;
  if (!isRecord(answers) || typeof returnPath !== "string" || !RETURN_PATH.test(returnPath)) return null;
  if (item !== undefined && item !== null && typeof item !== "string") return null;
  const { giftCode, giftApplied } = fields;
  let gift: GiftAsk | null = null;
  if (giftCode !== undefined || giftApplied !== undefined) {
    if (typeof giftCode !== "string" || giftCode.length === 0 || giftCode.length > MAX_GIFT_CODE_LENGTH || typeof giftApplied !== "number" || !Number.isSafeInteger(giftApplied) || giftApplied < 1) return null;
    gift = { code: giftCode, applied: giftApplied };
  }
  return { service, party, starts: starts as number[], answers, item: typeof item === "string" && SLUG.test(item) && item.length <= 100 ? item : null, returnPath, gift };
}

/** The name, the email and the first phone field's answer; every other answer is a note. */
function splitAnswers(deps: BookingDeps, value: Record<string, string | boolean>): { name: string; email: string; phone: string; others: { label: string; text: string }[] } {
  const def = deps.form;
  const phoneField = def.fields.find((field) => field.type === "phone");
  const nameField = def.fields.find((field) => field.type === "short-text" && field.purpose === "name");
  const emailField = def.fields.find((field) => field.type === "email");
  const skipped = new Set([phoneField?.label, nameField?.label, emailField?.label]);
  const phone = phoneField ? value[phoneField.id] : "";
  return {
    name: nameOf(def, value),
    email: emailOf(def, value),
    phone: typeof phone === "string" ? phone : "",
    others: answerLines(def, value).filter((line) => !skipped.has(line.label)),
  };
}

/** A certificate that is to pay part or all of this booking, found and checked before the lock. */
interface CertificateUse {
  account: Account;
  code: string;
  /** What the page showed it paying; the Worker's own split inside the lock must agree. */
  applied: number;
}

interface Context {
  deps: BookingDeps;
  service: Service;
  party: number;
  /** Replaced inside the lock when a certificate pays, because its `gift` must be in the metadata before the payment page is created. */
  booking: Booking;
  metadata: Record<string, string>;
  certificate: CertificateUse | null;
  /** The same booking with its certificate written in, or null when that metadata cannot be read back. */
  withGift: (gift: GiftUse) => { booking: Booking; metadata: Record<string, string> } | null;
  calendarId: string;
  provider: PaymentProvider | null;
  cancelUrl: string;
  /** Filled in as each event is written, so the lock remembers the times even when a later step stops early. */
  claims: Claim[];
  /** Proves to the release route that the browser that started this checkout is the one asking (metadata `rt`). */
  releaseToken: string;
}

/** 32 hex characters from the platform's random source. */
export function newReleaseToken(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return Array.from(random(16), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Stripe's one line. After a certificate the card pays only the rest, and the line says so, because the figure is not the price. */
const lineName = (booking: Booking): string => `${booking.serviceName} booking${booking.unit ? `, ${countText(booking.party, booking.unit)}` : ""} (${booking.gift ? bookingEmails.restAfterCertificate : laterMinor(booking) > 0 ? "deposit" : "full payment"})`;

/** The payment page for what the card pays (30 minutes, cards only). Stripe wants a page to stay open at least 30 minutes; one more minute covers the time this request takes. */
async function createPage(ctx: Context, provider: PaymentProvider, currency: PaymentCurrency): Promise<{ ok: true; id: string; url: string; expiresAt: number } | { ok: false; misconfigured: boolean }> {
  const { deps, booking } = ctx;
  const expiresAt = Math.floor(deps.now() / 1000) + CHECKOUT_MINUTES * 60 + 60;
  const created = await provider.createCheckout(
    {
      currency,
      amountMinor: cardMinor(booking),
      productName: lineName(booking),
      customerEmail: booking.email,
      successUrl: `${deps.url.origin}/booking/thanks?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: ctx.cancelUrl,
      metadata: ctx.metadata,
      expiresAt,
      cardOnly: true,
    },
    `book-checkout-${booking.reference}`,
  );
  if (!created.ok) {
    log("checkout_failed", { status: created.status, ...(created.code ? { code: created.code } : {}) });
    return { ok: false, misconfigured: created.code === "bad_credentials" };
  }
  return { ok: true, id: created.value.id, url: created.value.url, expiresAt };
}

/** No page: PayPal refused the keys (PayPal design P12), or the provider could not be reached. Nothing was made either way. */
const noPage = (page: { misconfigured: boolean }): Response => reply({ ok: false, error: page.misconfigured ? "payments_misconfigured" : "unavailable" }, 502);

/**
 * The booking a certificate pays for, inside the lock (G6, G7). The balance is read again and the Worker's own split must equal
 * the page's figure. Card part: page, take (with the page), then holds; fully covered: take (with the events), then the bookings.
 * The metadata is complete (with `gift`) before the page exists. Every failure after the take gives it back, except a covered
 * booking whose events may still exist: that take is left, and settling on the next read decides from the calendar.
 */
async function certificateUnderLock(ctx: Context, lease: Lease, certificate: CertificateUse, sessionClaims: Claim[]): Promise<Response | "free_written"> {
  const { deps, calendarId, provider } = ctx;
  const { config } = deps;
  if (!provider || !config.payments) return reply({ ok: false, error: "failed" }, 502);
  const ledger = ledgerContext(deps, provider);
  const { account } = certificate;
  const fresh = await readBalance(ledger, account.accountId);
  if (!fresh.ok) return reply({ ok: false, error: "unavailable" }, 502);
  const split = redeemSplit({ dueNowMinor: ctx.booking.dueNowMinor, dueLaterMinor: ctx.booking.dueLaterMinor }, fresh.value.availableMinor, CARD_MINIMUM[config.payments.currency]);
  if (split.appliedMinor !== certificate.applied) return reply({ ok: false, error: "gift_changed", balanceMinor: fresh.value.availableMinor }, 409);
  const built = ctx.withGift({ code: certificate.code, appliedMinor: split.appliedMinor, leftMinor: fresh.value.availableMinor - split.appliedMinor, accountId: account.accountId });
  if (!built) {
    log("booking_metadata_invalid");
    return reply({ ok: false, error: "failed" }, 502);
  }
  ctx.booking = built.booking;
  ctx.metadata = built.metadata;
  const { booking } = built;
  const take = (where: { session: string } | { events: string[] }) => takeValue(ledger, account, { ref: booking.reference, valueMinor: split.appliedMinor, description: `Booking ${booking.reference}`, ...where });
  const refuse = async (reason: "insufficient" | "unavailable"): Promise<Response> => {
    if (reason === "unavailable") return reply({ ok: false, error: "unavailable" }, 502);
    // Another booking took it first: nothing was taken here. The page asks again with the balance as it is now.
    const again = await readBalance(ledger, account.accountId);
    return reply({ ok: false, error: "gift_changed", balanceMinor: again.ok ? again.value.availableMinor : 0 }, 409);
  };
  const returnTake = async (): Promise<void> => {
    if (!(await giveBack(ledger, account.accountId, booking.reference))) log("certificate_return_failed");
  };

  if (cardMinor(booking) === 0) {
    // Fully covered: no payment page. The take names the events it is for, so settling can tell from the calendar if it is ever left.
    if (!hasTimeLeft(lease, deps.now())) {
      log("booking_lock_slow");
      return reply({ ok: false, error: "unavailable" }, 502);
    }
    const taken = await take({ events: booking.eventIds });
    if (!taken.ok) return refuse(taken.reason);
    const undo = async (unanswered: boolean): Promise<Response> => {
      // An event that may still exist, or whose write never answered and may still land, keeps the take: giving the value back while
      // a booking stands would let it be spent twice. Settling on the next read asks the calendar after 15 minutes.
      if ((await removeEvents(deps, calendarId, booking.eventIds)) && !unanswered) await returnTake();
      else log("certificate_kept_for_settling");
      return reply({ ok: false, error: "unavailable" }, 502);
    };
    for (let index = 0; index < booking.starts.length; index++) {
      if (!hasTimeLeft(lease, deps.now())) {
        log("booking_lock_slow");
        return undo(false);
      }
      const result = await insertOrAdopt(deps, calendarId, bookingEvent(deps, booking, index));
      if (!result.ok) {
        log("booking_write_failed", { status: result.status });
        return undo(result.status === 0);
      }
      ctx.claims.push(sessionClaims[index] as Claim);
    }
    return "free_written";
  }

  // Part by card: the payment page first (its metadata already names the certificate), then the take with the page, then the holds.
  const page = await createPage(ctx, provider, config.payments.currency);
  if (!page.ok) return noPage(page);
  if (!hasTimeLeft(lease, deps.now())) {
    log("booking_lock_slow");
    await provider.expireSession(page.id);
    return reply({ ok: false, error: "unavailable" }, 502);
  }
  const taken = await take({ session: page.id });
  if (!taken.ok) {
    await provider.expireSession(page.id);
    return refuse(taken.reason);
  }
  for (let index = 0; index < booking.starts.length; index++) {
    const timedOut = !hasTimeLeft(lease, deps.now());
    const result = timedOut ? null : await insertOrAdopt(deps, calendarId, holdEvent(deps, booking, page.id, page.expiresAt, index));
    if (result === null || !result.ok) {
      await removeEvents(deps, calendarId, booking.eventIds);
      await provider.expireSession(page.id);
      await returnTake();
      if (result === null) log("booking_lock_slow");
      else log("hold_write_failed", { status: result.status });
      return reply({ ok: false, error: "unavailable" }, 502);
    }
    ctx.claims.push(sessionClaims[index] as Claim);
  }
  return reply({ ok: true, kind: "checkout", url: page.url, sessionId: page.id, dueNow: cardMinor(booking) / 100, currency: booking.currency.toUpperCase(), releaseToken: ctx.releaseToken }, 200);
}

/** Everything that needs the lock: the fresh check, then the holds or the bookings. */
async function underLock(ctx: Context, lease: Lease): Promise<Response | "free_written"> {
  const { deps, booking, service, calendarId } = ctx;
  const { config, settings } = deps;
  const busy = await loadBusyForBooking(deps, booking, lease.claims);
  if (busy === null) return reply({ ok: false, error: "unavailable" }, 502);
  const fresh = checkSelection(settings, service, ctx.party, booking.starts, busy, deps.now(), config.timeZone);
  if (!fresh.ok) {
    if (fresh.reason === "busy") return reply({ ok: false, error: "taken", index: fresh.index }, 409);
    log("booking_refused", { reason: fresh.reason, index: fresh.index });
    return reply({ ok: false, error: "rejected" }, 400);
  }
  if (!hasTimeLeft(lease, deps.now())) {
    log("booking_lock_slow");
    return reply({ ok: false, error: "unavailable" }, 502);
  }
  const sessionClaims: Claim[] = booking.starts.map((start, index) => ({ start, end: booking.ends[index] as number, ref: booking.eventIds[index] as string }));

  if (ctx.certificate) return certificateUnderLock(ctx, lease, ctx.certificate, sessionClaims);

  if (booking.dueNowMinor === 0) {
    for (let index = 0; index < booking.starts.length; index++) {
      if (!hasTimeLeft(lease, deps.now())) {
        log("booking_lock_slow");
        await removeEvents(deps, calendarId, booking.eventIds);
        return reply({ ok: false, error: "unavailable" }, 502);
      }
      const result = await insertOrAdopt(deps, calendarId, bookingEvent(deps, booking, index));
      if (!result.ok) {
        await removeEvents(deps, calendarId, booking.eventIds);
        log("booking_write_failed", { status: result.status });
        return reply({ ok: false, error: "unavailable" }, 502);
      }
      ctx.claims.push(sessionClaims[index] as Claim);
    }
    return "free_written";
  }

  // Paid: the payment page first, so a hold is never written for a page that does not exist.
  const { provider } = ctx;
  if (!provider || !config.payments) return reply({ ok: false, error: "failed" }, 502);
  const created = await createPage(ctx, provider, config.payments.currency);
  if (!created.ok) return noPage(created);
  const expiresAt = created.expiresAt;
  const sessionId = created.id;
  for (let index = 0; index < booking.starts.length; index++) {
    const timedOut = !hasTimeLeft(lease, deps.now());
    const result = timedOut ? null : await insertOrAdopt(deps, calendarId, holdEvent(deps, booking, sessionId, expiresAt, index));
    if (result === null || !result.ok) {
      await removeEvents(deps, calendarId, booking.eventIds);
      await provider.expireSession(sessionId);
      if (result === null) log("booking_lock_slow");
      else log("hold_write_failed", { status: result.status });
      return reply({ ok: false, error: "unavailable" }, 502);
    }
    ctx.claims.push(sessionClaims[index] as Claim);
  }
  return reply({ ok: true, kind: "checkout", url: created.url, sessionId, dueNow: booking.dueNowMinor / 100, currency: booking.currency.toUpperCase(), releaseToken: ctx.releaseToken }, 200);
}

export async function handleCheckout(request: Request, deps: BookingDeps): Promise<Response> {
  const { config, env, mode, url, settings } = deps;

  // Only the site's own pages may post here; a JSON content type also forces a CORS preflight from anywhere else.
  const fetchSite = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== url.origin || (fetchSite !== null && fetchSite !== "same-origin")) {
    log("rejected_origin");
    return reply({ ok: false, error: "rejected" }, 403);
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return reply({ ok: false, error: "rejected" }, 415);
  if (Number(request.headers.get("content-length") ?? "0") > CHECKOUT_BODY_BYTES) return reply({ ok: false, error: "rejected" }, 413);
  const body = await readBody(request, CHECKOUT_BODY_BYTES);
  if (body === null) return reply({ ok: false, error: "rejected" }, 413);

  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return reply({ ok: false, error: "rejected" }, 400);
  }
  const allowed = config.giftCardRedemption ? new Set([...KEYS, ...GIFT_KEYS]) : KEYS;
  if (!isRecord(data) || Object.keys(data).some((key) => !allowed.has(key))) return reply({ ok: false, error: "rejected" }, 400);
  const fields = data;

  const ip = request.headers.get("cf-connecting-ip");
  if (env.CONTACT_RATE_LIMIT) {
    const { success } = await env.CONTACT_RATE_LIMIT.limit({ key: `booking:${ip ?? "unknown"}` });
    if (!success) {
      log("rate_limited");
      return reply({ ok: false, error: "rate_limited" }, 429);
    }
  } else {
    log("rate_limit_binding_missing");
    // Local development has no binding; anywhere else a missing one must not leave the route open to floods.
    if (mode !== "development") return reply({ ok: false, error: "failed" }, 502);
  }

  const trap = fields[honeypot.name];
  if (trap !== undefined && trap !== "") {
    log("honeypot_filled");
    return reply({ ok: false, error: "rejected" }, 400);
  }

  const shape = readShape(fields);
  if (!shape) return reply({ ok: false, error: "rejected" }, 400);
  const submission = validateSubmission(deps.form, shape.answers);
  if (!submission.ok) {
    return submission.malformed || submission.fields.length === 0 ? reply({ ok: false, error: "rejected" }, 400) : reply({ ok: false, error: "invalid", fields: submission.fields }, 400);
  }
  const person = splitAnswers(deps, submission.value);

  if (!env.TURNSTILE_SECRET_KEY) {
    log("turnstile_config_missing");
    return reply({ ok: false, error: "failed" }, 502);
  }
  const token = fields[TOKEN_KEY];
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    log("turnstile_token_missing");
    return reply({ ok: false, error: "rejected" }, 403);
  }
  const check = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, token, ip);
  if (check.unavailable) {
    log("turnstile_unavailable", { codes: check.errorCodes.join(",") });
    return reply({ ok: false, error: "failed" }, 502);
  }
  // Cloudflare's test keys (local development only) return no action and hostname "example.com".
  const strict = mode !== "development";
  const reason = !check.success ? "not_success" : strict && check.hostname !== url.hostname ? "hostname_mismatch" : strict && check.action !== TURNSTILE_ACTION ? "action_mismatch" : null;
  if (reason) {
    log("turnstile_failed", { reason, codes: check.errorCodes.join(",") });
    return reply({ ok: false, error: "rejected" }, 403);
  }

  // The Worker, not the browser, judges the choice and decides the amount.
  if (!settings.taking) return reply({ ok: false, error: "closed" }, 409);
  const service = findService(settings, shape.service);
  if (!service) {
    log("booking_refused", { reason: "service" });
    return reply({ ok: false, error: "rejected" }, 400);
  }
  const now = deps.now();
  const first = checkSelection(settings, service, shape.party, shape.starts, [], now, config.timeZone);
  if (!first.ok) {
    log("booking_refused", { reason: first.reason, index: first.index });
    return reply({ ok: false, error: "rejected" }, 400);
  }
  const price = bookingPrice(service, shape.party);
  const totalMinor = price?.totalMinor ?? 0;
  const dueNowMinor = price?.dueNowMinor ?? 0;
  const dueLaterMinor = price?.dueLaterMinor ?? 0;
  // Development calls nothing outside, so a code is ignored there like everything else that needs Stripe.
  const ask = mode === "development" ? null : shape.gift;
  if (ask && totalMinor === 0) return reply({ ok: false, error: "gift_refused", problem: "empty" }, 409);
  const giftCode = ask ? normalizeGiftCode(ask.code) : null;
  if (ask && giftCode === null) return reply({ ok: false, error: "gift_refused", problem: "not_found" }, 409);
  if (dueNowMinor > 0 && !config.payments) {
    log("booking_refused", { reason: "payments_off" });
    return reply({ ok: false, error: "rejected" }, 400);
  }
  const currency = config.payments?.currency ?? "usd";
  const cancelUrl = `${url.origin}${shape.returnPath}?checkout=cancelled`;

  const received = new Date(now);
  const receivedAt = received.toISOString();
  const attribution = readAttribution(request.headers.get("cookie"), Math.floor(received.getTime() / 1000));
  const input: BookingInput = {
    reference: newBookingReference(),
    serviceId: service.id,
    serviceName: service.name,
    party: shape.party,
    unit: customUnit(service),
    starts: shape.starts,
    ends: shape.starts.map((start, index) => start + (service.sessions[index]?.minutes ?? 0) * 60_000),
    eventIds: shape.starts.map(() => newEventId()),
    totalMinor,
    dueNowMinor,
    dueLaterMinor,
    currency,
    name: person.name,
    email: person.email,
    phone: person.phone,
    answers: person.others,
    item: null,
    siteMode: mode,
    site: config.workerName,
    releaseToken: newReleaseToken(),
  };

  if (mode === "development") {
    log("dry_run", { booking: true, paid: dueNowMinor > 0 });
    const dev = parseBooking(bookingMetadata(input, attribution, receivedAt));
    if (!dev) return reply({ ok: false, error: "failed" }, 502);
    if (dueNowMinor > 0) return reply({ ok: true, kind: "checkout", url: cancelUrl, sessionId: "dev", dueNow: dueNowMinor / 100, currency: currency.toUpperCase(), releaseToken: input.releaseToken }, 200);
    const summary: BookingSummary = { ...summaryOf(deps, dev), reference: "dev" };
    return reply({ ok: true, kind: "booked", summary }, 200);
  }

  const calendarId = writeCalendarId(deps);
  if (!calendarId) {
    log("preview_calendar_missing");
    return reply({ ok: false, error: "preview_calendar_missing" }, 502);
  }
  const { siteEmail } = config;
  if (!siteEmail || !env.RESEND_API_KEY) {
    log("config_incomplete");
    return reply({ ok: false, error: "failed" }, 502);
  }
  let provider: PaymentProvider | null = null;
  // A certificate needs the provider even when nothing is due online (a service paid on the day, or one the certificate covers).
  if ((dueNowMinor > 0 || ask) && config.payments) {
    const made = paymentProvider(config.payments, env, mode, config);
    if (!made.ok) {
      log("payments_misconfigured", { reason: made.reason });
      return reply({ ok: false, error: "payments_misconfigured" }, 502);
    }
    // Nobody pays into a site that could not deliver: without the webhook secret no booking could be confirmed. With a certificate
    // the secret is needed only when a payment page is created, which is known once the split is.
    if (!ask && deliveryProblem(config.payments, env)) {
      log("payments_misconfigured", { reason: "no_webhook_secret" });
      return reply({ ok: false, error: "payments_misconfigured" }, 502);
    }
    provider = made.provider;
  }

  // The catalog piece is only a label for the emails and the ledger; one the site does not know is dropped, never an error.
  if (shape.item !== null) {
    const catalog = await loadCatalogData(env, url.href);
    const known = catalog !== null && Object.hasOwn(catalog.items, shape.item) ? catalog.items[shape.item] : undefined;
    if (known) input.item = { slug: shape.item, name: known.name };
    else log("booking_item_dropped");
  }
  const metadata = bookingMetadata(input, attribution, receivedAt);
  const booking = parseBooking(metadata);
  if (!booking) {
    log("booking_metadata_invalid");
    return reply({ ok: false, error: "failed" }, 502);
  }

  if (!deps.lock) {
    log("booking_lock_missing");
    return reply({ ok: false, error: "failed" }, 502);
  }
  // The certificate is found and its open takes settled before the lock, so the lock is held for the shortest time.
  let certificate: CertificateUse | null = null;
  if (ask && giftCode !== null) {
    if (!provider) return reply({ ok: false, error: "failed" }, 502);
    const prepared = await prepareCertificate(deps, provider, giftCode);
    if (!prepared.ok) return prepared.problem === "unavailable" ? reply({ ok: false, error: "unavailable" }, 502) : reply({ ok: false, error: "gift_refused", problem: prepared.problem }, 409);
    const split = redeemSplit({ dueNowMinor, dueLaterMinor }, prepared.balance.availableMinor, CARD_MINIMUM[currency]);
    if (split.appliedMinor === 0) return reply({ ok: false, error: "gift_refused", problem: "empty" }, 409);
    if (split.appliedMinor !== ask.applied) return reply({ ok: false, error: "gift_changed", balanceMinor: prepared.balance.availableMinor }, 409);
    if (split.cardMinor > 0 && config.payments && deliveryProblem(config.payments, env)) {
      log("payments_misconfigured", { reason: "no_webhook_secret" });
      return reply({ ok: false, error: "payments_misconfigured" }, 502);
    }
    certificate = { account: prepared.account, code: giftCode, applied: split.appliedMinor };
  }

  const lease = await deps.lock.acquire();
  if (!lease) {
    log("booking_lock_busy");
    return reply({ ok: false, error: "unavailable" }, 502);
  }
  const withGift = (gift: GiftUse): { booking: Booking; metadata: Record<string, string> } | null => {
    const written = bookingMetadata({ ...input, gift }, attribution, receivedAt);
    const read = parseBooking(written);
    return read ? { booking: read, metadata: written } : null;
  };
  const ctx: Context = { deps, service, party: shape.party, booking, metadata, certificate, withGift, calendarId, provider, cancelUrl, claims: [], releaseToken: input.releaseToken };
  let outcome: Response | "free_written";
  try {
    outcome = await underLock(ctx, lease);
  } finally {
    try {
      await deps.lock.release(lease.token, ctx.claims);
    } catch {
      // The lease is taken back on its own after a minute; a failed release must never replace the real outcome.
      log("booking_lock_release_failed");
    }
  }
  if (outcome !== "free_written") return outcome;

  // A booking a certificate covered has its metadata rebuilt inside the lock, so everything after it reads ctx.booking.
  const written = ctx.booking;
  if (ctx.certificate && provider) {
    // The events are written, so the take is final. Only the mark can fail here, and settling on read finishes it.
    if (!(await spendCertificate(deps, provider, written, `Booking ${written.reference}, written to the calendar`))) log("certificate_spend_failed");
  }
  if (!(await finishFree(deps, siteEmail, written))) {
    // The events stay on the calendar: the time is booked even though the owner could not be told.
    log("booking_free_not_recorded");
    // With a certificate the value is spent and the time is on the owner's calendar with every detail, so "nothing was charged,
    // try again" would be false and a second try would spend it twice over. The booking stands and the visitor is told so.
    if (!ctx.certificate) return reply({ ok: false, error: "failed" }, 502);
  }
  return reply({ ok: true, kind: "booked", summary: summaryOf(deps, written) }, 200);
}
