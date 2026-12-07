import { siteConfig as base } from "../../site.config";
import { providers } from "./providers";

export const siteConfig = {
  name: base.business.name,
  founder: base.owner.name,
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? base.domain.url).replace(/\/+$/, ""),
  /** The one-line positioning. Feeds the JSON-LD description. */
  oneLiner: base.business.oneLiner,
  copyrightYear: base.business.copyrightYear,
  tagline: base.business.tagline,
  footerBrandLine: `${base.owner.name} · ${base.owner.regionLine}`,
  /** Provider-dependent values, set in `site.config.ts` and re-exported by `providers.ts`. */
  email: providers.email,
  schedulerUrl: providers.schedulerUrl,
  turnstileSiteKey: providers.turnstileSiteKey,
} as const;

/** Where the booking button goes while no scheduler is set (`contact.bookingFallbackPath`, which check:config keeps on the contact page). */
export const SCHEDULER_FALLBACK_HREF: string = base.contact.bookingFallbackPath;
