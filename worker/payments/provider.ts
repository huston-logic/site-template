import type { PaymentsConfig } from "../../src/payments/config.ts";
import type { ContactEnv, Mode } from "../env.ts";
import type { WorkerConfig } from "../config.ts";
import { createPayPalProvider } from "./paypal-provider.ts";
import { createSheetStore, sheetTabsFor } from "./sheet-store.ts";
import { createStripeLedger } from "./stripe-ledger.ts";
import { createCheckoutSession, expireSession, getSession, markPayment } from "./stripe.ts";
import type { PaymentProvider } from "./types.ts";
import { verifyStripeSignature, type VerifyResult } from "./webhook.ts";

/**
 * THE one place a payment provider is chosen (`payments.provider` in site.config.ts, design R2). Products talk to the
 * small `PaymentProvider` interface (worker/payments/types.ts), never to Stripe. OTHER PROVIDER GOES HERE: add its name
 * to `PaymentsConfig` in src/payments/config.ts and to scripts/config-rules.mjs (its secrets), write its client next to
 * stripe.ts, add a branch in `paymentProvider` and in `verifyPaymentWebhook`, and add tests like stripe.test.ts.
 *
 * The key's mode must match the site's (design R3): a test key only in a preview, a live key only in production. PayPal's keys do not
 * name their mode, so the mode picks PayPal's host and keys of the other mode get no token (PayPal design P12). A development
 * Worker never calls the provider at all.
 */

export type ProviderProblem = "no_key" | "key_mode" | "no_sheet" | "development";
export type ProviderResult = { ok: true; provider: PaymentProvider } | { ok: false; reason: ProviderProblem };

/** Stripe restricted (`rk_`) and secret (`sk_`) keys name their mode: `rk_test_...` or `rk_live_...`. */
export function keyMode(key: string): "test" | "live" | null {
  const match = /^(?:rk|sk)_(test|live)_/.exec(key);
  return match ? (match[1] as "test" | "live") : null;
}

/** The part of the Worker's config a provider may need: PayPal keeps its records in the Sheet, under the site's name. */
export type ProviderSite = Pick<WorkerConfig, "workerName" | "sheetTabs" | "paypalTabs">;

/** Why nobody may pay yet although the key is right: Stripe delivers through its webhook, PayPal needs none. */
export function deliveryProblem(config: PaymentsConfig, env: ContactEnv): "no_webhook_secret" | null {
  return config.provider === "stripe" && !env.STRIPE_WEBHOOK_SECRET ? "no_webhook_secret" : null;
}

export function paymentProvider(config: PaymentsConfig, env: ContactEnv, mode: Mode, site?: ProviderSite): ProviderResult {
  if (mode === "development") return { ok: false, reason: "development" };
  switch (config.provider) {
    case "stripe": {
      const key = env.STRIPE_SECRET_KEY;
      if (!key) return { ok: false, reason: "no_key" };
      if (keyMode(key) !== (mode === "production" ? "live" : "test")) return { ok: false, reason: "key_mode" };
      return {
        ok: true,
        provider: {
          createCheckout: (params, idempotencyKey) => createCheckoutSession(key, params, idempotencyKey),
          readSession: (id) => getSession(key, id),
          writeMarks: (paymentId, marks) => markPayment(key, paymentId, marks),
          expireSession: (sessionId) => expireSession(key, sessionId),
          ledger: createStripeLedger(key),
        },
      };
    }
    case "paypal": {
      const { PAYPAL_CLIENT_ID: clientId, PAYPAL_CLIENT_SECRET: clientSecret } = env;
      if (!clientId || !clientSecret) return { ok: false, reason: "no_key" };
      if (!site || !env.SHEET_WEBHOOK_URL || !env.SHEET_WEBHOOK_SECRET) return { ok: false, reason: "no_sheet" };
      return { ok: true, provider: createPayPalProvider({ keys: { clientId, clientSecret, mode }, store: createSheetStore(env, sheetTabsFor(site, mode)), site: site.workerName, currency: config.currency }) };
    }
    // OTHER PROVIDER GOES HERE (see the comment at the top of this file).
  }
}

/** Checks a webhook's signature with the endpoint secret. Runs before anything else reads the body. */
export async function verifyPaymentWebhook(config: PaymentsConfig, env: ContactEnv, rawBody: string, header: string | null, nowSeconds: number): Promise<VerifyResult | { ok: false; reason: "unconfigured" }> {
  switch (config.provider) {
    case "stripe":
      if (!env.STRIPE_WEBHOOK_SECRET) return { ok: false, reason: "unconfigured" };
      return verifyStripeSignature(rawBody, header, env.STRIPE_WEBHOOK_SECRET, nowSeconds);
    case "paypal":
      // PayPal sites use no webhook (PayPal design P6): the route answers 404 before this.
      return { ok: false, reason: "unconfigured" };
    // OTHER PROVIDER GOES HERE.
  }
}
