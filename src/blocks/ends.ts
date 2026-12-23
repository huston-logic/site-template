// A section with a last day (build 12, the special offer): it shows through that day in the site's time zone and is left out of
// the page after it. Import-free apart from the block types, so the renderer, the checks and the tests share it.
import type { AnyBlockDefinition } from "./schema.ts";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The section's last day (YYYY-MM-DD), or null when its design has none or the owner set none. */
function lastDay(def: AnyBlockDefinition | undefined, content: unknown): string | null {
  if (def?.endsOn === undefined || !isRecord(content)) return null;
  const value = content[def.endsOn];
  return typeof value === "string" && value !== "" ? value : null;
}

/** Whether the section's last day has passed on `today` (YYYY-MM-DD in the site's time zone). It still shows on the day itself. */
export function blockEnded(def: AnyBlockDefinition, content: unknown, today: string): boolean {
  const day = lastDay(def, content);
  return day !== null && day < today;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "December 26", or "January 3, 2027" when `today` is given and in another year. */
export function dayWords(date: string, today?: string): string {
  const [year = "", month = "", day = ""] = date.split("-");
  const words = `${MONTHS[Number(month) - 1] ?? month} ${Number(day)}`;
  return today !== undefined && today.slice(0, 4) !== year ? `${words}, ${year}` : words;
}

/** The line a visitor reads, "Ends December 26"; `word` is the site's own (chrome.endsWord). */
export function endLine(word: string, date: string, today?: string): string {
  return `${word} ${dayWords(date, today)}`;
}

/**
 * Why the page leaves this section out, or null when it shows: `name` is what a build that carries Edit mode marks writes on its
 * empty stand-in, and `ended` is the last day of a section that is out only because that day has passed. A section the owner hid
 * is hidden first, whatever its last day. `endedWord` is the site's own (chrome.endedWord).
 */
export function leftOutAs(block: { type: string; hidden?: unknown; content: unknown }, def: AnyBlockDefinition | undefined, today: string, endedWord: string): { name: string; ended?: string } | null {
  const title = def?.title ?? block.type;
  if (block.hidden === true) return { name: title };
  const day = lastDay(def, block.content);
  if (def === undefined || day === null || !blockEnded(def, block.content, today)) return null;
  return { name: `${endedWord} ${dayWords(day, today)}: ${title}`, ended: day };
}
