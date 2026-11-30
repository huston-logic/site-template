// Whether a build ships gift certificate redemption at booking checkout (`giftCardRedemption` in site.config.ts, design G1).
// Import-free except the two build rules it combines, so the Next build and scripts read one answer.
import { bookingForBuild } from "../booking/config.ts";
import type { BookingConfig } from "../booking/schema.ts";
import { paymentsForBuild, type PaymentsConfig } from "../payments/config.ts";

interface BuildSiteConfig {
  /** Missing means off. */
  giftCardRedemption?: boolean;
  payments: PaymentsConfig | null;
  booking?: BookingConfig | null;
  domain: { productionBranch: string };
}

/**
 * True when the setting is on and the build ships both payments and booking (redemption needs both: a certificate is bought
 * with payments and spent on a booking). The two fixtures only supply those two settings for a local test build; they never turn
 * redemption on by themselves.
 */
export function redemptionForBuild(config: BuildSiteConfig, env: Record<string, string | undefined>): boolean {
  return config.giftCardRedemption === true && paymentsForBuild(config, env) !== null && bookingForBuild(config, env) !== null;
}
