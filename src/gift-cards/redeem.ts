// What a gift certificate pays of a booking (docs/superpowers/specs/2026-11-30-gift-certificate-redemption-design.md, G4).
// Import-free apart from a type, so the booking page and the Worker work out the same figures from the same rule.
import type { PaymentCurrency } from "../payments/config.ts";

/** Stripe's smallest card charge in each supported currency, in minor units (https://docs.stripe.com/currencies#minimum-and-maximum-charge-amounts). */
export const CARD_MINIMUM: Record<PaymentCurrency, number> = { usd: 50, cad: 50, eur: 50, aud: 50, nzd: 50, gbp: 30 };

export interface Split {
  /** What the certificate pays now and later together. */
  appliedMinor: number;
  /** What the card pays now: 0, or at least the minimum. */
  cardMinor: number;
  /** What is still due later, after the certificate. */
  laterMinor: number;
}

/**
 * The certificate comes off what is due now first, then off what is due later. If that would leave the card owing more than 0
 * and less than Stripe's minimum, the certificate pays that much less so the card pays exactly the minimum. A price whose own
 * card share is under the minimum cannot be fixed here and is left as it is (the certificate then applies nothing it did not already).
 */
export function redeemSplit(price: { dueNowMinor: number; dueLaterMinor: number }, balanceMinor: number, minimumMinor: number): Split {
  const now = Math.max(0, Math.floor(price.dueNowMinor));
  const later = Math.max(0, Math.floor(price.dueLaterMinor));
  const balance = Math.max(0, Math.floor(balanceMinor));
  const toNow = Math.min(balance, now);
  const toLater = Math.min(balance - toNow, later);
  let applied = toNow + toLater;
  let card = now - toNow;
  if (card > 0 && card < minimumMinor) {
    const give = Math.min(applied, minimumMinor - card);
    applied -= give;
    card += give;
  }
  return { appliedMinor: applied, cardMinor: card, laterMinor: later - Math.max(0, applied - Math.min(applied, now - card)) };
}
