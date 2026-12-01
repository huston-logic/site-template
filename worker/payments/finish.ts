import { sendEmail } from "../email.ts";
import { log } from "../env.ts";
import { stuckPaymentEmail } from "../../src/content/stuck-payment-email.ts";
import type { GiftCardDeps } from "../gift-cards/deps.ts";
import { settleSession } from "../gift-cards/routes.ts";
import { paymentProvider } from "./provider.ts";
import type { PaymentProvider, PaymentSession } from "./types.ts";

/**
 * A PayPal site's timer (every 15 minutes, production only; PayPal design P6). It never takes money: for each order that was being
 * captured and is not marked done, it asks PayPal, and a paid one gets the same fulfilment as the thank-you page (the marks make that safe)
 * for three days. One still not done after a day is told to the owner once, whatever the reason (a pending payment, a step that keeps
 * failing). Reading an order past its deadline also closes it. Errors are logged, never thrown, so one bad order never stops the rest.
 */

/** Left alone this long after the money was taken: the visitor's own request is probably still working on it. */
const LEAVE_SECONDS = 90;
const TRY_SECONDS = 3 * 86_400;
const TELL_SECONDS = 86_400;
const TOLD_MARK = "hl_stuck";

async function tellOwner(deps: GiftCardDeps, provider: PaymentProvider, session: PaymentSession): Promise<void> {
  const { siteEmail, fromName } = deps.config;
  const payment = session.payment;
  if (!siteEmail || !payment || payment.metadata[TOLD_MARK] !== undefined || deps.now() / 1000 - session.created < TELL_SECONDS) return;
  const { metadata } = session;
  const { subject, text } = stuckPaymentEmail({ order: payment.id, what: metadata["kind"] === "booking" ? `Booking ${metadata["ref"] ?? ""}`.trim() : "Gift card", who: `${metadata["name"] ?? metadata["buyer_name"] ?? ""} <${metadata["email"] ?? metadata["buyer_email"] ?? ""}>`, paid: session.paymentStatus === "paid" });
  if (await sendEmail(deps.env.RESEND_API_KEY, { from: `${fromName} <${siteEmail}>`, to: siteEmail, replyTo: siteEmail, subject, text }, `pay-${payment.id}-stuck`, "payment_stuck")) await provider.writeMarks(payment.id, { [TOLD_MARK]: "sent" });
}

export async function finishPayments(deps: GiftCardDeps): Promise<void> {
  if (deps.mode !== "production" || deps.payments.provider === "stripe") return;
  const made = paymentProvider(deps.payments, deps.env, deps.mode, deps.config);
  if (!made.ok) {
    log("payments_misconfigured", { reason: made.reason });
    return;
  }
  const { provider } = made;
  const references = (await provider.unfinished?.()) ?? [];
  let done = 0;
  for (const reference of references) {
    try {
      const read = await provider.readSession(reference);
      const session = read.ok ? read.value : null;
      // Another site's order is not this one's to finish, and one that is closed needs nothing.
      if (session === null || session.status === "expired" || session.metadata["site"] !== deps.config.workerName || session.metadata["site_mode"] !== deps.mode) continue;
      const age = deps.now() / 1000 - (session.payment?.paidAt ?? 0);
      if (session.paymentStatus === "paid" && age >= LEAVE_SECONDS && age < TRY_SECONDS && (await settleSession(deps, provider, "checkout.session.completed", session))) {
        await provider.finish?.(reference);
        done += 1;
        continue;
      }
      await tellOwner(deps, provider, session);
    } catch {
      log("finish_payment_failed");
    }
  }
  if (references.length > 0) log("finish_payments", { found: references.length, done });
}
