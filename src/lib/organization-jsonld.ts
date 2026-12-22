// Imports only the special hours' rules (import-free themselves): Node's test runner loads this file directly (src/lib/organization-jsonld.test.ts).
// src/lib/site-organization.ts feeds it from the site settings.
import { specialHoursLd, type SpecialHours, type SpecialOpeningHours } from "../settings/special-hours.ts";

export type OrganizationJsonLdInput = {
  name?: string | null;
  /** Site origin, no path. */
  url?: string | null;
  description?: string | null;
  email?: string | null;
  /** Site-relative path to the logo, such as "/brand/logo.png". */
  logoPath?: string | null;
  founderName?: string | null;
  founderJobTitle?: string | null;
  /** Social and listing links, in the order to publish them. Only https:// links without a [[placeholder]] are kept. */
  sameAs?: string[] | null;
  /** Address lines of a staffed location. Pass only when customers can visit during the opening hours. */
  address?: string[] | null;
  /** Opening hours of a staffed location; used only together with a usable address. */
  hours?: Partial<Record<Weekday, "closed" | { opens: string; closes: string }>> | null;
  /** Days off and different hours, published only beside the opening hours; `today` (YYYY-MM-DD, the site's time zone) leaves out what has ended. */
  specialHours?: { list: SpecialHours[]; today: string } | null;
};

export type Weekday = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";

const WEEK: readonly Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_NAMES: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

export type OpeningHoursSpecification = { "@type": "OpeningHoursSpecification"; dayOfWeek: string[]; opens: string; closes: string };

export type OrganizationJsonLd = {
  "@context": "https://schema.org";
  "@type": "Organization" | "LocalBusiness";
  "@id": string;
  name: string;
  url: string;
  logo?: string;
  description?: string;
  email?: string;
  founder?: { "@type": "Person"; name: string; jobTitle?: string };
  sameAs?: string[];
  address?: { "@type": "PostalAddress"; streetAddress: string };
  openingHoursSpecification?: OpeningHoursSpecification[];
  specialOpeningHoursSpecification?: SpecialOpeningHours[];
};

const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** Days with the same opening and closing times become one entry; closed days are left out. */
function openingHours(hours: NonNullable<OrganizationJsonLdInput["hours"]>): OpeningHoursSpecification[] {
  const groups = new Map<string, OpeningHoursSpecification>();
  for (const day of WEEK) {
    const value = hours[day];
    if (typeof value !== "object" || value === null || !TIME_RE.test(value.opens) || !TIME_RE.test(value.closes)) continue;
    const key = `${value.opens}-${value.closes}`;
    const group = groups.get(key) ?? { "@type": "OpeningHoursSpecification", dayOfWeek: [], opens: value.opens, closes: value.closes };
    group.dayOfWeek.push(DAY_NAMES[day]);
    groups.set(key, group);
  }
  return [...groups.values()];
}

function httpsLinks(links: unknown): string[] {
  if (!Array.isArray(links)) return [];
  const out: string[] = [];
  for (const link of links) {
    if (typeof link !== "string" || !usable(link)) continue;
    const text = link.trim();
    if (/^https:\/\/[^/\s]+/.test(text) && !out.includes(text)) out.push(text);
  }
  return out;
}

/** A value is usable when it is a non-empty string with no [[placeholder]] in it. */
function usable(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim() !== "" && !value.includes("[[");
}

/**
 * Pure builder: plain strings in, a schema.org Organization out. Any field that is empty or still a placeholder is
 * left out. Returns null when the name or the URL is not usable, so the page renders no script at all.
 */
export function buildOrganizationJsonLd(input: OrganizationJsonLdInput): OrganizationJsonLd | null {
  const { name, description, email, logoPath, founderName, founderJobTitle } = input;
  const rawUrl = input.url;
  if (!usable(name) || !usable(rawUrl)) return null;
  const url = rawUrl.trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+/.test(url)) return null;

  const data: OrganizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${url}/#organization`,
    name: name.trim(),
    url,
  };
  if (usable(logoPath) && logoPath.trim().startsWith("/")) data.logo = `${url}${logoPath.trim()}`;
  if (usable(description)) data.description = description.trim();
  if (usable(email)) data.email = email.trim();
  if (usable(founderName)) {
    data.founder = { "@type": "Person", name: founderName.trim() };
    if (usable(founderJobTitle)) data.founder.jobTitle = founderJobTitle.trim();
  }
  const sameAs = httpsLinks(input.sameAs);
  if (sameAs.length > 0) data.sameAs = sameAs;
  // A line still holding a placeholder withholds the whole address: a partial address would send visitors to the wrong place.
  const given = Array.isArray(input.address) ? input.address.filter((line): line is string => typeof line === "string" && line.trim() !== "") : [];
  const lines = given.every(usable) ? given.map((line) => line.trim()) : [];
  if (lines.length > 0) {
    data["@type"] = "LocalBusiness";
    data.address = { "@type": "PostalAddress", streetAddress: lines.join(", ") };
    const hours = typeof input.hours === "object" && input.hours !== null ? openingHours(input.hours) : [];
    if (hours.length > 0) {
      data.openingHoursSpecification = hours;
      const special = input.specialHours ? specialHoursLd(input.specialHours.list, input.specialHours.today) : [];
      if (special.length > 0) data.specialOpeningHoursSpecification = special;
    }
  }
  return data;
}
