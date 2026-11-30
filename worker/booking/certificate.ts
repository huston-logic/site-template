import type { GiftCertificateAnswer } from "../../src/booking/api.ts";
import { normalizeGiftCode } from "../../src/gift-cards/code.ts";
import { log } from "../env.ts";
import { copyCertificateUse } from "../gift-cards/sheet-copy.ts";
import { json } from "../gift-cards/respond.ts";
import { findAccount, giveBack, markSpent, readBalance, settleTakes, type Account, type Balance, type CodeProblem, type LedgerContext, type SettleHooks } from "../gift-cards/redemption.ts";
import { paymentProvider } from "../payments/provider.ts";
import type { PaymentProvider } from "../payments/types.ts";
import { readBody } from "../read-body.ts";
import type { BookingDeps } from "./deps.ts";
import { writeCalendarId } from "./events.ts";
import type { Booking } from "./metadata.ts";

/**
 * The booking side of gift certificate redemption (design G5 to G11). `worker/gift-cards/redemption.ts` is the only code that
 * takes or gives value; this file gives it the booking's facts (which site and mode, which currency, how to ask Stripe and the
 * calendar whether a take is still wanted) and answers the lookup route. Nothing here logs a code, an account id or an amount.
 */

const LOOKUP_BODY_BYTES = 1024;

const reply = (body: GiftCertificateAnswer, status: number): Response => json(status, body);

/** The ledger's view of this site: its name, its mode, its currency and its zone. */
export function ledgerContext(deps: BookingDeps, provider: PaymentProvider): LedgerContext {
  return { ledger: provider.ledger, site: deps.config.workerName, mode: deps.mode, currency: deps.payments?.currency ?? "usd", timeZone: deps.config.timeZone, now: deps.now };
}

/**
 * How a take that nobody gave back is judged (G8). A payment page is asked of Stripe; a take with no page is asked of the
 * calendar: any event of the booking that exists and is not cancelled means it was booked. Any read that fails is "unknown", so
 * nothing is given back on a guess.
 */
export function settleHooks(deps: BookingDeps, provider: PaymentProvider): SettleHooks {
  return {
    async session(id) {
      const read = await provider.readSession(id);
      if (!read.ok || read.value === null) return "unknown";
      const { status } = read.value;
      return status === "open" || status === "complete" || status === "expired" ? status : "unknown";
    },
    async eventsExist(ids) {
      const calendarId = writeCalendarId(deps);
      if (!calendarId) return null;
      let any = false;
      let failed = false;
      for (const id of ids) {
        const found = await deps.calendar.getEvent(calendarId, id);
        if (!found.ok) failed = true;
        else if (found.value !== null && found.value.status !== "cancelled") any = true;
      }
      return failed ? null : any;
    },
  };
}

/** The certificate a visitor's code names, after open takes are settled: its account and what it has left now. Used by the lookup route and by checkout, before the lock. */
export async function prepareCertificate(deps: BookingDeps, provider: PaymentProvider, code: string): Promise<{ ok: true; account: Account; balance: Balance } | { ok: false; problem: CodeProblem }> {
  const ctx = ledgerContext(deps, provider);
  const found = await findAccount(ctx, code);
  if (!found.ok) return found;
  await settleTakes(ctx, found.account.accountId, settleHooks(deps, provider));
  const balance = await readBalance(ctx, found.account.accountId);
  if (!balance.ok) return { ok: false, problem: "unavailable" };
  return { ok: true, account: found.account, balance: balance.value };
}

/**
 * Gives back what a booking's certificate paid, once its payment page is really over (G8). Keys on the booking's own metadata,
 * never on the setting (G1), so a certificate is still returned after the setting is turned off. True when no take of this booking
 * stands now (no certificate, never taken, or given back); false asks the caller to try again.
 */
export async function releaseCertificate(deps: BookingDeps, provider: PaymentProvider, booking: Booking): Promise<boolean> {
  if (!booking.gift) return true;
  const back = await giveBack(ledgerContext(deps, provider), booking.gift.accountId, booking.reference);
  if (!back) log("certificate_return_failed");
  return back;
}

/**
 * The booking the take paid for is final (booked, or a clash the owner will settle): marks the take spent and copies the use to
 * the owner's Sheet. True when the take is marked; false leaves it for the next run, or for settling on read. The copy is best effort.
 */
export async function spendCertificate(deps: BookingDeps, provider: PaymentProvider, booking: Booking, description: string): Promise<boolean> {
  const { gift } = booking;
  if (!gift) return true;
  const ctx = ledgerContext(deps, provider);
  if (!(await markSpent(ctx, gift.accountId, booking.reference, description))) return false;
  const balance = await readBalance(ctx, gift.accountId);
  if (!balance.ok) {
    log("certificate_copy_failed");
    return true;
  }
  const { availableMinor, heldMinor, faceMinor } = balance.value;
  await copyCertificateUse(deps.config, deps.env, deps.mode, { code: gift.code, usedMinor: Math.max(0, faceMinor - availableMinor - heldMinor), balanceMinor: availableMinor + heldMinor, currency: booking.currency });
  return true;
}

/**
 * POST /api/booking/gift-certificate { code } (G11): what a certificate can pay. Same-origin, JSON, 1 KB, rate limited per IP, no
 * Turnstile (a code is 12 characters of 30, and checkout still has Turnstile). Answers only the last four characters of the code.
 * A 404 while the setting is off is answered by the caller before this runs; the check here is the second lock on the same door.
 */
export async function handleLookup(request: Request, deps: BookingDeps): Promise<Response> {
  const { env, mode, url } = deps;
  if (!deps.config.giftCardRedemption) return json(404, { error: "not_found" });
  const fetchSite = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== url.origin || (fetchSite !== null && fetchSite !== "same-origin")) {
    log("rejected_origin");
    return reply({ ok: false, error: "rejected" }, 403);
  }
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return reply({ ok: false, error: "rejected" }, 415);
  const text = await readBody(request, LOOKUP_BODY_BYTES);
  if (text === null) return reply({ ok: false, error: "rejected" }, 413);

  const ip = request.headers.get("cf-connecting-ip");
  if (env.CONTACT_RATE_LIMIT) {
    const { success } = await env.CONTACT_RATE_LIMIT.limit({ key: `booking-gift:${ip ?? "unknown"}` });
    if (!success) {
      log("rate_limited");
      return reply({ ok: false, error: "rate_limited" }, 429);
    }
  } else {
    log("rate_limit_binding_missing");
    // Local development has no binding; anywhere else a missing one must not leave a code guessable at will.
    if (mode !== "development") return reply({ ok: false, error: "unavailable" }, 502);
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return reply({ ok: false, error: "rejected" }, 400);
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return reply({ ok: false, error: "rejected" }, 400);
  const fields = data as Record<string, unknown>;
  if (Object.keys(fields).some((key) => key !== "code") || typeof fields["code"] !== "string") return reply({ ok: false, error: "rejected" }, 400);

  // Development calls no outside service.
  if (mode === "development" || !deps.payments) return reply({ ok: false, error: "unavailable" }, 502);
  const code = normalizeGiftCode(fields["code"]);
  if (code === null) return reply({ ok: false, error: "not_found" }, 200);

  const made = paymentProvider(deps.payments, env, mode);
  if (!made.ok) {
    log("payments_misconfigured", { reason: made.reason });
    return reply({ ok: false, error: "unavailable" }, 502);
  }
  const prepared = await prepareCertificate(deps, made.provider, code);
  if (!prepared.ok) return prepared.problem === "unavailable" ? reply({ ok: false, error: "unavailable" }, 502) : reply({ ok: false, error: prepared.problem }, 200);
  if (prepared.balance.availableMinor <= 0) return reply({ ok: false, error: "empty" }, 200);
  return reply({ ok: true, ending: code.slice(-4), balanceMinor: prepared.balance.availableMinor, currency: deps.payments.currency.toUpperCase() }, 200);
}
