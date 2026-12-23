import type { Fields } from "../blocks/schema.ts";
import type { Context } from "../blocks/validate.ts";
import { checkFields, isRecord } from "./check.ts";

import { ADDRESS_LINES_MAX, ADDRESS_LINE_MAX, SERVICE_AREA_MAX, SOCIAL_MAX, SOCIAL_NETWORKS, WEEKDAYS, checkHours, checkSocial, formatHours } from "./business-facts.ts";
import type { Hours, SocialNetwork } from "./business-facts.ts";
import { specialHoursShapeProblems, type SpecialHours } from "./special-hours.ts";
import { AREAS } from "../edit-mode/owner-words.ts";

export { SOCIAL_NETWORKS, WEEKDAYS, formatHours };
export type { DayHours, Hours, SocialNetwork, Weekday } from "./business-facts.ts";

export type BusinessData = {
  name: string;
  phone: string;
  email: string;
  address: string[];
  /** Where the business works, for the AI only (up to 120 characters); shown on no page. */
  serviceArea?: string;
  hours: Hours | null;
  /** Days off and days with different hours (special-hours.ts); missing means none. */
  specialHours?: SpecialHours[];
  hoursNote?: string;
  social: { network: SocialNetwork; url: string }[];
  /** https:// links to the business's listings (Google Business Profile, Yelp, Bing Places). */
  listings?: string[];
  /** True only when customers can visit the address during the opening hours with someone there. */
  staffedLocation?: boolean;
};

const WHERE = "business.json";
const KEYS = ["name", "phone", "email", "address", "serviceArea", "hours", "specialHours", "hoursNote", "social", "listings", "staffedLocation"];
const PLACEHOLDER = /\[\[[^\]]+\]\]/;
const PHONE_CHARS = /^[0-9 +()\-.]+$/;
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

/** The plain names of the business fields, shared by the validator's messages and the editor's change list. */
export const BUSINESS_LABELS = {
  name: "Business name",
  phone: "Phone",
  email: "Email",
  address: "Address lines",
  serviceArea: AREAS,
  addressLine: "Address line",
  hours: "Hours",
  opens: "Opens",
  closes: "Closes",
  specialHours: "Days off and different hours",
  hoursNote: "Hours note",
  social: "Social links",
  socialLink: "Social link",
  listings: "Listing links",
  listing: "Listing link",
  staffedLocation: "Staffed location",
  network: "Network",
  url: "Address",
} as const;

const TEXT_FIELDS: Fields = {
  name: { kind: "text", label: BUSINESS_LABELS.name, max: 80 },
  address: { kind: "list", label: BUSINESS_LABELS.address, min: 0, max: ADDRESS_LINES_MAX, of: { kind: "text", label: BUSINESS_LABELS.addressLine, max: ADDRESS_LINE_MAX } },
  serviceArea: { kind: "text", label: BUSINESS_LABELS.serviceArea, max: SERVICE_AREA_MAX, required: false },
  hoursNote: { kind: "text", label: BUSINESS_LABELS.hoursNote, max: 120, required: false },
  listings: { kind: "list", label: BUSINESS_LABELS.listings, min: 0, max: 6, of: { kind: "text", label: BUSINESS_LABELS.listing, max: 300 }, required: false },
  staffedLocation: { kind: "boolean", label: BUSINESS_LABELS.staffedLocation, required: false },
  social: {
    kind: "list",
    label: BUSINESS_LABELS.social,
    min: 0,
    max: SOCIAL_MAX,
    of: {
      kind: "object",
      label: BUSINESS_LABELS.socialLink,
      fields: {
        network: { kind: "choice", label: BUSINESS_LABELS.network, options: SOCIAL_NETWORKS.map((n) => n.id) },
        url: { kind: "link", label: BUSINESS_LABELS.url },
      },
    },
  },
};

const digits = (value: string) => value.replace(/\D/g, "");

/** True for a real phone number: digits, spaces and + ( ) - . only, 7 to 20 characters, at least 7 digits. */
export function isPhone(value: string): boolean {
  return value.length >= 7 && value.length <= 20 && PHONE_CHARS.test(value) && digits(value).length >= 7;
}

/** True for one plain email address. */
export const isEmail = (value: string): boolean => EMAIL_RE.test(value);

function isHttpsAddress(value: string): boolean {
  if (/[\s\u0000-\u001f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname !== "" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

/** Why `business.json` is not acceptable, in plain words; empty when it is. */
export function validateBusiness(data: unknown, ctx: Context): string[] {
  if (!isRecord(data)) return [`${WHERE}: the file must be an object.`];
  const out: string[] = [];
  for (const key of Object.keys(data)) {
    if (!KEYS.includes(key)) out.push(`${WHERE}: "${key}" is not a business detail. It accepts: ${KEYS.join(", ")}.`);
  }
  for (const key of ["phone", "email", "hours"]) {
    if (data[key] === undefined) out.push(`${WHERE}: "${key}" is required (use "" for none${key === "hours" ? ", or null" : ""}).`);
  }

  const { phone, email } = data;
  if (phone !== undefined) {
    if (typeof phone !== "string") out.push(`${WHERE}: "phone" must be text.`);
    else if (phone !== "" && !PLACEHOLDER.test(phone) && !isPhone(phone)) {
      out.push(`${WHERE}: "phone" is "${phone.slice(0, 30)}"; use 7 to 20 digits, spaces and + ( ) - . only, like "555 0142" or "+1 (555) 014-2000".`);
    }
  }
  if (email !== undefined) {
    if (typeof email !== "string") out.push(`${WHERE}: "email" must be text.`);
    else if (email !== "" && !PLACEHOLDER.test(email) && !isEmail(email)) {
      out.push(`${WHERE}: "email" is "${email.slice(0, 60)}", which is not one email address like name@example.com.`);
    }
  }

  const text: Record<string, unknown> = {};
  for (const key of ["name", "address", "serviceArea", "hoursNote", "social", "listings", "staffedLocation"]) if (data[key] !== undefined) text[key] = data[key];
  out.push(...checkFields(TEXT_FIELDS, text, WHERE, ctx));

  if (Array.isArray(data["social"])) {
    // The draft route's rules, so a link the build accepts is one the editor could have saved (a [[placeholder]] address is left to the launch check).
    const real = data["social"].filter((entry: unknown) => !(isRecord(entry) && typeof entry["url"] === "string" && PLACEHOLDER.test(entry["url"])));
    const problem = checkSocial(real);
    if (problem !== null && !out.some((m) => m.includes(problem))) out.push(`${WHERE}: ${problem}`);
  }

  if (Array.isArray(data["listings"])) {
    data["listings"].forEach((entry: unknown, index) => {
      if (typeof entry !== "string" || PLACEHOLDER.test(entry)) return;
      if (!isHttpsAddress(entry)) out.push(`${WHERE}: "listings" entry ${index + 1}: "${entry.slice(0, 60)}" is not an https:// address. ${BUSINESS_LABELS.listings} must start with https://, like https://www.yelp.com/biz/your-business.`);
    });
  }

  if (data["staffedLocation"] === true) {
    const address = (Array.isArray(data["address"]) ? data["address"] : []).filter((line) => typeof line !== "string" || line.trim() !== "");
    if (address.length === 0) {
      out.push(`${WHERE}: "staffedLocation" is true, but ${BUSINESS_LABELS.address.toLowerCase()} has no real address. Add the street address, or set ${BUSINESS_LABELS.staffedLocation.toLowerCase()} to false.`);
    } else if (address.some((line) => typeof line === "string" && PLACEHOLDER.test(line))) {
      out.push(`${WHERE}: "staffedLocation" is true, but ${BUSINESS_LABELS.address.toLowerCase()} still has a [[placeholder]], so the address is not real yet. Fill in every address line, or set ${BUSINESS_LABELS.staffedLocation.toLowerCase()} to false.`);
    }
  }

  if (data["hours"] !== undefined) {
    const problem = checkHours(data["hours"]);
    if (problem !== null) out.push(`${WHERE}: ${problem}`);
  }
  if (data["specialHours"] !== undefined) out.push(...specialHoursShapeProblems(data["specialHours"]).map((problem) => `${WHERE}: "specialHours": ${problem}`));
  return out;
}

/** A `tel:` link for a real phone number, or null (empty, a [[placeholder]] or not a phone number). Keeps a leading +. */
export function telHref(phone: string): string | null {
  if (typeof phone !== "string" || PLACEHOLDER.test(phone) || !isPhone(phone)) return null;
  return `tel:${phone.trim().startsWith("+") ? "+" : ""}${digits(phone)}`;
}
