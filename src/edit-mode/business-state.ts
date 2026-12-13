// What the Business screen shows (build 8, V2 and V3): the facts and the voice with the draft applied. The Worker's state answer and the
// demo's docs.json carry this shape; the demo's tab recomputes `hoursRows` from its own draft with the same `formatHours`.
import { SOCIAL_NETWORKS, formatHours, type Hours } from "../settings/business-facts.ts";
import { VOICE_HINTS, VOICE_KEYS, VOICE_LABELS, VOICE_MAX, type VoiceKey } from "../settings/voice.ts";

export interface BusinessFacts {
  name: string;
  phone: string;
  email: string;
  address: string[];
  serviceArea: string;
  hours: Hours | null;
  hoursNote: string;
  social: { network: string; url: string }[];
}

export interface BusinessState {
  facts: BusinessFacts;
  /** The opening hours as the site words them (empty when no hours are shown). */
  hoursRows: { days: string; time: string }[];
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

/** The facts of a business settings file (with a draft applied), whatever shape the file has. */
export function factsOf(business: unknown): BusinessFacts {
  const file = isRecord(business) ? business : {};
  return {
    name: text(file.name),
    phone: text(file.phone),
    email: text(file.email),
    address: Array.isArray(file.address) ? file.address.filter((line): line is string => typeof line === "string") : [],
    serviceArea: text(file.serviceArea),
    hours: isRecord(file.hours) ? (file.hours as Hours) : null,
    hoursNote: text(file.hoursNote),
    social: Array.isArray(file.social) ? file.social.flatMap((entry) => (isRecord(entry) && typeof entry.network === "string" && typeof entry.url === "string" ? [{ network: entry.network, url: entry.url }] : [])) : [],
  };
}

export function voiceOf(voice: unknown): Record<VoiceKey, string> {
  const file = isRecord(voice) ? voice : {};
  return { tone: text(file.tone), speaks: text(file.speaks), use: text(file.use), avoid: text(file.avoid), example: text(file.example) };
}

export function businessState(business: unknown, voice: unknown): BusinessState {
  const facts = factsOf(business);
  return {
    facts,
    hoursRows: facts.hours === null ? [] : formatHours(facts.hours),
    networks: SOCIAL_NETWORKS.map((n) => ({ id: n.id, label: n.label })),
    every: [...EVERY_PAGE_FACTS],
    voice: voiceOf(voice),
    voiceFields: VOICE_KEYS.map((key) => ({ key, label: VOICE_LABELS[key], max: VOICE_MAX[key], hint: VOICE_HINTS[key] })),
  };
}
