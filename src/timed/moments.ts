// When the site's own pages would next look different with nobody publishing (build 12, 6.4): the end of the announcement's last day, of
// each day off or different hours, of each event, and of each section with a last day. The build writes the list to out/_timed.json
// (scripts/finish-build.mjs) and the Worker's timer (worker/timed.ts) asks for a rebuild when one has passed. It imports only import-free rules.
import { dayAfter, isDay } from "../settings/special-hours.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** The timer's own step (`crons` in wrangler.jsonc). */
export const TICK_MS = 15 * MINUTE;
/** A second try this long after the first, for a rebuild that failed. */
export const RETRY_MS = 6 * HOUR;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The first instant at which the clock on the wall in `timeZone` shows `local` (YYYY-MM-DDTHH:MM) or later. A time the clocks skip gives the instant they jump. */
function firstInstant(local: string, timeZone: string): number {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const wall = (ms: number): string => {
    const parts = format.formatToParts(new Date(ms));
    const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
  };
  // Every zone is within 15 hours of UTC, so the answer is between these two; both ends and every change of the clocks are on whole minutes.
  const middle = Date.parse(`${local}:00Z`);
  let before = middle - 15 * HOUR;
  let after = middle + 15 * HOUR;
  while (after - before > MINUTE) {
    const half = before + Math.floor((after - before) / MINUTE / 2) * MINUTE;
    if (wall(half) >= local) after = half;
    else before = half;
  }
  return after;
}

/** The instant (ms) the day `date` ends in `timeZone`: the start of the next one. */
export function endOfDay(date: string, timeZone: string): number {
  return firstInstant(`${dayAfter(date, 1)}T00:00`, timeZone);
}

export interface MomentsInput {
  /** notice.json. */
  notice: unknown;
  /** `specialHours` of business.json. */
  specialHours: unknown;
  /** The event files' data. */
  events: readonly unknown[];
  /** The page files. */
  pages: readonly unknown[];
  /** The block definitions: one with `endsOn` names the content field that holds its last day. */
  registry: readonly { type: string; endsOn?: string }[];
  timeZone: string;
}

const EVENT_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** The instants after `now` at which this content would look different, soonest first, each once. Only what a visitor can see counts, so nothing unpublished is given away. */
export function moments(input: MomentsInput, now: number): number[] {
  const { timeZone } = input;
  const found = new Set<number>();
  const lastDay = (date: unknown): void => {
    if (isDay(date)) found.add(endOfDay(date, timeZone));
  };
  if (isRecord(input.notice) && typeof input.notice.text === "string" && input.notice.text.trim() !== "") lastDay(input.notice.endsOn);
  if (Array.isArray(input.specialHours)) for (const entry of input.specialHours) if (isRecord(entry)) lastDay(entry.to);
  for (const event of input.events) {
    if (!isRecord(event) || event.status !== "live") continue;
    const end = typeof event.end === "string" && event.end !== "" ? event.end : event.start;
    // An event is on the page through its last minute (src/blocks/event-time.ts), so the page changes one minute later.
    const last = typeof end === "string" && EVENT_TIME_RE.test(end) ? Date.parse(`${end}:00Z`) : NaN;
    if (!Number.isNaN(last)) found.add(firstInstant(new Date(last + MINUTE).toISOString().slice(0, 16), timeZone));
  }
  const dated = new Map(input.registry.flatMap((definition) => (definition.endsOn === undefined ? [] : [[definition.type, definition.endsOn] as const])));
  for (const page of input.pages) {
    if (!isRecord(page) || page.status !== "live" || !Array.isArray(page.blocks)) continue;
    for (const block of page.blocks) {
      const field = isRecord(block) && block.hidden !== true && typeof block.type === "string" ? dated.get(block.type) : undefined;
      if (field !== undefined && isRecord(block) && isRecord(block.content)) lastDay(block.content[field]);
    }
  }
  return [...found].filter((moment) => moment > now).sort((a, b) => a - b);
}

/** Whether the tick at `scheduledTime` asks for a rebuild: a moment fell in the 15 minutes up to it, or in the same window six hours before. So a moment gets two tries and never more, with nothing kept between ticks. */
export function rebuildDue(next: readonly number[], scheduledTime: number): boolean {
  return next.some((moment) => [scheduledTime, scheduledTime - RETRY_MS].some((tick) => moment <= tick && moment > tick - TICK_MS));
}
