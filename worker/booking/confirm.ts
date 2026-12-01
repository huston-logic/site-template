import type { ConfirmAnswer } from "../../src/booking/api.ts";
import { log } from "../env.ts";
import { json } from "../gift-cards/respond.ts";
import { readMarks } from "../payments/marks.ts";
import { paymentProvider } from "../payments/provider.ts";
import { SESSION_ID } from "../payments/session-id.ts";
import type { PaymentProvider, PaymentSession } from "../payments/types.ts";
import { releaseCertificate } from "./certificate.ts";
import type { BookingDeps } from "./deps.ts";
import { deleteHolds, summaryOf } from "./events.ts";
import { fulfil, holdsStand, judgeBooking } from "./fulfil.ts";
import { cardMinor, parseBooking, type Booking } from "./metadata.ts";

/**
 * GET /api/booking/confirm?session_id=...: what the thank-you page asks, like the gift card route. The session is read
 * from Stripe (never trusted from the URL) and answered as a `ConfirmAnswer`. When the money is in but the calendar has not
 * been written, or the visitor has not had their email, and the payment is over 90 seconds old (the webhook is late), the
 * same fulfilment runs here: the marks make that safe, and the owner's note says the thank-you page finished it.
 * On a PayPal site this is also where the money is taken (PayPal design P4 to P7): only while the holds still keep the times. If they
 * do not, nothing is captured, the checkout is closed, and the answer is `lapsed`.
 */

export const REPAIR_AFTER_SECONDS = 90;
const reply = (body: ConfirmAnswer, status: number): Response => json(status, body);

/** The checkout is over and is never charged: its holds and what a certificate paid go back (both are safe to repeat). */
async function letGo(deps: BookingDeps, provider: PaymentProvider, session: PaymentSession, booking: Booking): Promise<void> {
  await deleteHolds(deps, session.id, booking.eventIds);
  await releaseCertificate(deps, provider, booking);
}

/** The visitor is back from PayPal with an order that is not captured: takes the money, or says plainly why not. */
async function takePayment(deps: BookingDeps, provider: PaymentProvider, session: PaymentSession): Promise<{ session: PaymentSession; first: boolean } | { status: "lapsed" | "unpaid" | "error" }> {
  const booking = parseBooking(session.metadata);
  if (!booking || !provider.capture) return { status: "error" };
  if (session.status === "expired") {
    await letGo(deps, provider, session, booking);
    return { status: "lapsed" };
  }
  if (!session.approved) return { status: "unpaid" };
  const stand = await holdsStand(deps, booking, session.id);
  if (stand === "unknown") return { status: "error" };
  if (stand === "no") {
    log("booking_hold_lapsed");
    if (!(await provider.expireSession(session.id))) return { status: "error" };
    // Read again: a capture that started in another tab a moment ago wins, and its calendar check then decides.
    const again = await provider.readSession(session.id);
    if (!again.ok || again.value === null || again.value.status !== "expired") return { status: "error" };
    await letGo(deps, provider, session, booking);
    return { status: "lapsed" };
  }
  const taken = await provider.capture(session);
  if (taken.kind === "captured") return { session: taken.session, first: taken.first };
  if (taken.kind === "unclear") return { status: "error" };
  await letGo(deps, provider, session, booking);
  return { status: taken.kind === "closed" ? "lapsed" : "unpaid" };
}

export async function handleConfirm(request: Request, deps: BookingDeps): Promise<Response> {
  const { env, mode, url } = deps;
  const fetchSite = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if ((origin !== null && origin !== url.origin) || (fetchSite !== null && fetchSite !== "same-origin") || (origin === null && fetchSite === null)) {
    log("rejected_origin");
    return reply({ status: "error" }, 403);
  }

  const ip = request.headers.get("cf-connecting-ip");
  if (env.CONTACT_RATE_LIMIT) {
    const { success } = await env.CONTACT_RATE_LIMIT.limit({ key: `booking-confirm:${ip ?? "unknown"}` });
    if (!success) {
      log("rate_limited");
      return reply({ status: "error" }, 429);
    }
  } else {
    log("rate_limit_binding_missing");
  }

  const id = url.searchParams.get("session_id") ?? "";
  if (!SESSION_ID.test(id) || mode === "development" || !deps.payments) return reply({ status: "error" }, 404);

  const made = paymentProvider(deps.payments, env, mode, deps.config);
  if (!made.ok) {
    log("payments_misconfigured", { reason: made.reason });
    return reply({ status: "error" }, 502);
  }
  const read = await made.provider.readSession(id);
  if (!read.ok) return reply({ status: "error" }, 502);
  let session = read.value;
  if (session === null) return reply({ status: "error" }, 404);

  let judged = judgeBooking(deps, session);
  let justTaken = false;
  if (judged.kind === "not_paid" && made.provider.capture && session.status !== "complete") {
    const back = await takePayment(deps, made.provider, session);
    if (!("session" in back)) return reply({ status: back.status }, back.status === "error" ? 502 : 200);
    session = back.session;
    justTaken = back.first;
    judged = judgeBooking(deps, session);
  }
  if (judged.kind === "ignore") return reply({ status: "error" }, 404);
  if (judged.kind === "mismatch") {
    log("payment_mismatch");
    return reply({ status: "error" }, 409);
  }
  if (judged.kind === "not_paid") return reply({ status: judged.pending ? "pending" : "unpaid" }, 200);

  const { booking } = judged;
  const payment = session.payment;
  if (!payment) return reply({ status: "error" }, 409);
  const marks = readMarks(session);
  let calendar: "booked" | "clash" | "waiting" = marks.hl_calendar === "booked" ? "booked" : marks.hl_calendar === "clash" ? "clash" : "waiting";
  let emailed = calendar === "booked" ? marks.hl_buyer !== undefined : marks.hl_wait !== undefined;
  const complete = calendar !== "waiting" && emailed;
  const takenAt = payment.paidAt ?? session.created;
  if (!complete && (justTaken || deps.now() / 1000 - takenAt > REPAIR_AFTER_SECONDS)) {
    if (!justTaken) log("webhook_repair");
    const result = await fulfil(deps, made.provider, session, booking, { webhookMissing: !made.provider.capture });
    calendar = result.calendar;
    emailed = result.emailed;
    if (result.done) await made.provider.finish?.(session.id);
  }
  return reply(
    { status: "paid", booked: calendar, summary: summaryOf(deps, booking), value: cardMinor(booking) / 100, currency: booking.currency.toUpperCase(), transactionId: payment.id, emailed },
    200,
  );
}
