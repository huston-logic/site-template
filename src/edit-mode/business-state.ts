// What the Business screen shows (build 8, V2 and V3): the facts and the voice with the draft applied. The Worker's state answer and the
// demo's docs.json carry this shape; the demo's tab recomputes `hoursRows` from its own draft with the same `formatHours`.
import { SOCIAL_NETWORKS, formatHours, hostMatches, type Hours } from "../settings/business-facts.ts";
import { currentSpecialHours, formatSpecialHours, type SpecialHours } from "../settings/special-hours.ts";
import { VOICE_HINTS, VOICE_KEYS, VOICE_LABELS, VOICE_MAX, type VoiceKey } from "../settings/voice.ts";

export interface BusinessFacts {
  name: string;
  phone: string;
  email: string;
  address: string[];
  serviceArea: string;
  hours: Hours | null;
  /** Days off and different hours that have not ended, soonest first. */
  specialHours: SpecialHours[];
  hoursNote: string;
  social: { network: string; url: string }[];
}

export interface BusinessState {
  facts: BusinessFacts;
  /** The opening hours as the site words them (empty when no hours are shown). */
  hoursRows: { days: string; time: string }[];
  /** `facts.specialHours` as the site words them, in the same order. */
  specialRows: { days: string; time: string }[];
  networks: { id: string; label: string }[];
  /** The facts every page shows (the footer): the screen says so next to them. */
  every: string[];
  voice: Record<VoiceKey, string>;
  voiceFields: { key: VoiceKey; label: string; max: number; hint: string }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** The facts the footer shows on every page. */
export const EVERY_PAGE_FACTS: readonly string[] = ["name", "phone", "email", "social"];

/** The site's Google listing from the listing links, else the page where every owner finds theirs (build 12, 6.5). */
export function googleProfile(business: unknown): string {
  const listings = isRecord(business) && Array.isArray(business.listings) ? business.listings : [];
  const found = listings.find((link): link is string => typeof link === "string" && link.startsWith("https://") && hostMatches(link, ["google.com", "g.page"]));
  return found ?? "https://business.google.com/";
}

/** Whether a section draws the business's opening hours: the business details section, or a site's own that says it serves "hours". `sections` is the block registry. */
export const drawsHours = (type: unknown, sections: readonly { type: string; serves?: readonly string[] }[] = []): boolean => type === "business-details" || sections.some((section) => section.type === type && section.serves?.includes("hours") === true);
/** Whether a page's blocks show opening hours: such a section is there and not hidden. */
export const blocksShowHours = (blocks: unknown, sections: readonly { type: string; serves?: readonly string[] }[] = []): boolean => Array.isArray(blocks) && blocks.some((block) => isRecord(block) && drawsHours(block.type, sections) && block.hidden !== true);

/** The facts of a business settings file (with a draft applied) on `today`, whatever shape the file has. */
export function factsOf(business: unknown, today: string): BusinessFacts {
  const file = isRecord(business) ? business : {};
  return {
    name: text(file.name),
    phone: text(file.phone),
    email: text(file.email),
    address: Array.isArray(file.address) ? file.address.filter((line): line is string => typeof line === "string") : [],
    serviceArea: text(file.serviceArea),
    hours: isRecord(file.hours) ? (file.hours as Hours) : null,
    specialHours: currentSpecialHours(file.specialHours, today),
    hoursNote: text(file.hoursNote),
    social: Array.isArray(file.social) ? file.social.flatMap((entry) => (isRecord(entry) && typeof entry.network === "string" && typeof entry.url === "string" ? [{ network: entry.network, url: entry.url }] : [])) : [],
  };
}

export function voiceOf(voice: unknown): Record<VoiceKey, string> {
  const file = isRecord(voice) ? voice : {};
  return { tone: text(file.tone), speaks: text(file.speaks), use: text(file.use), avoid: text(file.avoid), example: text(file.example) };
}

export function businessState(business: unknown, voice: unknown, today: string): BusinessState {
  const facts = factsOf(business, today);
  return {
    facts,
    hoursRows: facts.hours === null ? [] : formatHours(facts.hours),
    specialRows: facts.specialHours.map((entry) => formatSpecialHours(entry, today)),
    networks: SOCIAL_NETWORKS.map((n) => ({ id: n.id, label: n.label })),
    every: [...EVERY_PAGE_FACTS],
    voice: voiceOf(voice),
    voiceFields: VOICE_KEYS.map((key) => ({ key, label: VOICE_LABELS[key], max: VOICE_MAX[key], hint: VOICE_HINTS[key] })),
  };
}
