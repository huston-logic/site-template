import { log } from "../env.ts";
import type { GiftCardDeps } from "../gift-cards/deps.ts";
import { settleSession } from "../gift-cards/routes.ts";
import { paymentProvider } from "./provider.ts";

/**
 * A PayPal site's timer (every 15 minutes, production only; PayPal design P6). It never takes money: for each order that was being
 * captured and is not marked done, it asks PayPal, and a paid one gets the same fulfilment as the thank-you page (the marks make that safe).
 * Reading an order past its deadline also closes it. Errors are logged, never thrown, so one bad order never stops the rest.
 */

/** Left alone this long after the money was taken: the visitor's own request is probably still working on it. */
const LEAVE_SECONDS = 90;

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
      if (session === null || session.paymentStatus !== "paid") continue;
      if (deps.now() / 1000 - (session.payment?.paidAt ?? 0) < LEAVE_SECONDS) continue;
      if (await settleSession(deps, provider, "checkout.session.completed", session)) {
        await provider.finish?.(reference);
        done += 1;
      }
    } catch {
      log("finish_payment_failed");
    }
  }
  if (references.length > 0) log("finish_payments", { found: references.length, done });
}
