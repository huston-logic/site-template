// A request sent again because its answer never came (docs/EDITING.md, "A save that was stopped"). The browser gives every POST an id and
// sends a stopped one once more with the same id; the draft keeps the last few ids it has saved, in the same write as the change itself,
// so a change is made once wherever the first request was stopped. Pure: no I/O.
import { isObject } from "../json.ts";

export const REQUEST_ID_HEADER = "x-hl-request";
const REQUEST_ID_RE = /^[A-Za-z0-9-]{12,64}$/;

export function requestIdOf(request: Request): string | null {
  const id = request.headers.get(REQUEST_ID_HEADER) ?? "";
  return REQUEST_ID_RE.test(id) ? id : null;
}

export const SENT_MAX = 8;
const TEXT_MAX = 200;

/** The short facts of an answer (a count, the id of what was made). Everything longer is read from the draft again; long words are kept cut, as a sign the answer had them. */
export type SentFacts = Record<string, string | number | boolean | null>;
export interface SentRequest {
  id: string;
  facts: SentFacts;
}

export function factsOf(answer: Record<string, unknown>): SentFacts {
  const facts: SentFacts = {};
  for (const [key, value] of Object.entries(answer)) {
    if (value === null || typeof value === "number" || typeof value === "boolean") facts[key] = value;
    else if (typeof value === "string") facts[key] = value.slice(0, TEXT_MAX);
  }
  return facts;
}

export function parseSent(value: unknown): SentRequest[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => (isObject(entry) && typeof entry.id === "string" && REQUEST_ID_RE.test(entry.id) && isObject(entry.facts) ? [{ id: entry.id, facts: factsOf(entry.facts) }] : [])).slice(-SENT_MAX);
}
