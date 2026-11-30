// What a service counts: people by default, or a word the owner sets ("ring", "ticket"). Import-free, shared by the page, the
// content check, the Worker and the editor's change list (design G17).

export interface UnitFields {
  unit?: string;
  unitPlural?: string;
}

export interface UnitWords {
  one: string;
  many: string;
  /** False for the default (people) and for a unit written as "person" ("people"). */
  custom: boolean;
}

/** Lower-case letters, spaces and hyphens, 2 to 20 characters, a letter at both ends. */
export const UNIT_PATTERN = /^[a-z][a-z -]{0,18}[a-z]$/;

/** A plural read back from a booking: two longer than a unit, because the longest unit still gets its "s" or "es". */
const PLURAL_PATTERN = /^[a-z][a-z -]{0,20}[a-z]$/;

/** "ring" -> "rings", "box" -> "boxes", "baby" -> "babies", "day" -> "days". */
export function pluralOf(word: string): string {
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/.test(word)) return `${word}es`;
  return `${word}s`;
}

export function unitWords(service: UnitFields): UnitWords {
  const unit = service.unit;
  if (unit === undefined || (unit === "person" && (service.unitPlural === undefined || service.unitPlural === "people"))) return { one: "person", many: "people", custom: false };
  return { one: unit, many: service.unitPlural ?? pluralOf(unit), custom: true };
}

/** The unit a booking carries: null for people. */
export function customUnit(service: UnitFields): { one: string; many: string } | null {
  const words = unitWords(service);
  return words.custom ? { one: words.one, many: words.many } : null;
}

/** The count with its word: "1 ring", "2 rings". */
export function countText(count: number, words: Pick<UnitWords, "one" | "many">): string {
  return `${count} ${count === 1 ? words.one : words.many}`;
}

/** "Rings". */
export function capitalised(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** Why a unit or plural is not acceptable, in the owner's words, or null. `what` is "unit" or "unitPlural". */
export function unitProblem(value: unknown, what: "unit" | "unitPlural"): string | null {
  if (typeof value !== "string") return `"${what}" must be text, like "ring".`;
  if (!UNIT_PATTERN.test(value)) return `"${what}" must be 2 to 20 lower-case letters, spaces or hyphens, starting and ending with a letter (like "ring" or "gift box").`;
  return null;
}

/** Reads "ring|rings" back; anything else is null (the default). */
export function unitFromText(text: unknown): { one: string; many: string } | null {
  if (typeof text !== "string") return null;
  const parts = text.split("|");
  const [one, many] = parts;
  if (parts.length !== 2 || one === undefined || many === undefined || !UNIT_PATTERN.test(one) || !PLURAL_PATTERN.test(many)) return null;
  return { one, many };
}
