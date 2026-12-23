import { siteConfig } from "@/content/site";
import { todayIn } from "../settings/notice";
import { siteConfig as base } from "../../site.config";
import { getBrand, getBusiness } from "./settings";
import { buildOrganizationJsonLd, type OrganizationJsonLd } from "./organization-jsonld";

/**
 * Feeds the builder from the business details (business.json: name, email, social and listing links, and for a staffed
 * location the address and hours), the brand logo (brand.json) and site.config.ts (through site.ts, for the
 * NEXT_PUBLIC_SITE_URL override). Each optional field is passed only when the site shows it: the public email is in the
 * footer, the founder's name is in the footer brand line. The owner role is not shown anywhere on the site, so it is not
 * passed (no jobTitle). The address and hours go in only when `staffedLocation` is true: customers can visit then, and
 * the type becomes LocalBusiness.
 */
export function organizationJsonLd(): OrganizationJsonLd | null {
  const business = getBusiness();
  const staffed = business.staffedLocation === true;
  return buildOrganizationJsonLd({
    name: business.name,
    url: siteConfig.url,
    description: siteConfig.oneLiner,
    email: business.email,
    logoPath: getBrand().logo?.src ?? null,
    founderName: siteConfig.founder,
    sameAs: [...business.social.map((link) => link.url), ...(business.listings ?? [])],
    address: staffed ? business.address : null,
    hours: staffed ? business.hours : null,
    specialHours: staffed && business.specialHours ? { list: business.specialHours, today: todayIn(base.business.timeZone, new Date()) } : null,
  });
}
