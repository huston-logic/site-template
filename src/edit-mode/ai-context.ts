// What the AI is told about the business and how it should sound (build 8, V4). Both are built from the settings with the
// owner's draft applied and travel as data in the user message. Import-free apart from the shared facts and the voice caps, so
// the Worker, the demo's in-tab script (window.HLFacts) and the tests run one copy.
import { SOCIAL_NETWORKS, checkHours, formatHours, type Hours } from "../settings/business-facts.ts";
import { VOICE_KEYS, VOICE_MAX } from "../settings/voice-keys.ts";

/** The most characters the facts may take as JSON; fields are dropped from the end until they fit. */
export const FACTS_MAX_CHARS = 1200;

const isMap = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const usable = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && !value.includes("[[");

/** The voice fields that are not empty, trimmed and cut to their caps; null when none is. */
export function aiVoice(voice: unknown): Record<string, string> | null {
  if (!isMap(voice)) return null;
  const out: Record<string, string> = {};
  for (const key of VOICE_KEYS) {
    const value = voice[key];
    if (typeof value === "string" && value.trim() !== "") out[key] = value.trim().slice(0, VOICE_MAX[key]);
  }
  return Object.keys(out).length === 0 ? null : out;
}

/** The facts with fields dropped from the end until `JSON.stringify` is at most `FACTS_MAX_CHARS`; null when nothing is left. */
export function cutFacts(facts: Record<string, unknown>): Record<string, unknown> | null {
  const keys = Object.keys(facts);
  while (keys.length > 0 && JSON.stringify(Object.fromEntries(keys.map((key) => [key, facts[key]]))).length > FACTS_MAX_CHARS) keys.pop();
  return keys.length === 0 ? null : Object.fromEntries(keys.map((key) => [key, facts[key]]));
}

/** The business details the AI may use, in the words a visitor reads them. Social links are the networks' names, never an address. */
export function aiFacts(business: unknown): Record<string, unknown> | null {
  if (!isMap(business)) return null;
  const facts: Record<string, unknown> = {};
  for (const key of ["name", "phone", "email"] as const) {
    const value = business[key];
    if (usable(value)) facts[key] = value.trim();
  }
  const address = Array.isArray(business.address) ? business.address.filter(usable).map((line) => line.trim()) : [];
  if (address.length > 0) facts.address = address;
  if (usable(business.serviceArea)) facts.serviceArea = business.serviceArea.trim();
  if (business.hours !== null && business.hours !== undefined && checkHours(business.hours) === null) {
    const rows = formatHours(business.hours as Hours).map((row) => `${row.days}: ${row.time}`);
    if (rows.length > 0) facts.hours = rows;
  }
  if (usable(business.hoursNote)) facts.hoursNote = business.hoursNote.trim();
  if (Array.isArray(business.social)) {
    const labels = business.social.flatMap((entry) => {
      const network = isMap(entry) ? SOCIAL_NETWORKS.find((n) => n.id === entry.network) : undefined;
      return network ? [network.label] : [];
    });
    if (labels.length > 0) facts.social = labels;
  }
  return cutFacts(facts);
}
