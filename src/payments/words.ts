// What a site's payment company is called, and what its owner does there by hand, for pages, emails and calendar notes (PayPal
// design P13). Import-free except the provider's name. Stripe's words are the ones the site always used.
import type { PaymentProviderName } from "./config.ts";

export interface PayWords {
  /** "Stripe" or "PayPal". */
  name: string;
  /** Where the owner puts a certificate's value back (in brackets in a sentence). */
  giveBackPlace: string;
  /** Who tries again when an email failed. */
  retries: string;
  retriesEmail: string;
}

export const payWords: Record<PaymentProviderName, PayWords> = {
  stripe: {
    name: "Stripe",
    giveBackPlace: "Stripe Dashboard: Customers, find the code, Adjust balance",
    retries: "Stripe will try again for up to three days",
    retriesEmail: "Stripe keeps retrying for up to three days.",
  },
  paypal: {
    name: "PayPal",
    giveBackPlace: "in your Sheet, on the Gift card uses tab, add a row with the code and the amount under Given back",
    retries: "The site will try again every 15 minutes for up to three days",
    retriesEmail: "The site keeps retrying for up to three days.",
  },
};
