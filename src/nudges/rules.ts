// The questions the site asks its owner (build 12, 8.2): a pure function of the site's own files, the owner's draft and what is remembered.
// No AI, no clock of its own (today is passed in), and a nudge never changes the site by itself. The Worker, the demo and the monthly note
// share it. It imports only import-free rules, and its own names start with "nudge", so scripts/shared-rules.mjs can put these files in one scope (`HLNudges` in the editor).
import { plainText } from "../lib/marks.ts";
import { checkHours, formatHours, type Hours } from "../settings/business-facts.ts";
import { currentSpecialHours, dayAfter, formatDates, isDay, shortDate, weekdayName } from "../settings/special-hours.ts";
import { datesInWords } from "./dates-in-words.ts";
import { holidaysBetween } from "./holidays.ts";

export type NudgeAnswer = "closed" | "open" | "publish" | "take-down" | "show" | "hours-ok" | "change-hours" | "add-photos" | "not-now";

export type Nudge = {
  /** The same for the same question on every visit: "Not now" is remembered under it. */
  id: string;
  question: string;
  /** The same fact as a statement, for the monthly note. */
  note: string;
  answers: { id: NudgeAnswer; label: string }[];
  /** The answers on the owner home, where they differ from the ones in the editor. */
  onHome?: { id: NudgeAnswer; label: string }[];
  data?: Record<string, string>;
};

/** What is remembered for the site (`nudge:site` in EDITOR_KV). Days, and holiday ids with their year ("thanksgiving:2026"). */
export type NudgeFacts = { firstSeen: string; hoursOk?: string; lastPhoto?: string; openOn?: string[] };

export type NudgeInput = {
  /** YYYY-MM-DD in the site's time zone. */
  today: string;
  /** The instant it is now (ISO), for the draft's own clock; without it a waiting draft is not asked about. */
  now?: string;
  /** The holiday list's country, such as "US". */
  country: string;
  /** business.json, with the owner's draft applied when there is one. */
  business: unknown;
  /** notice.json, the same way; null once it has ended and the live pages no longer show it. */
  notice: unknown;
  /** The live events that are still in the site's list: `end` is the end, or the start when there is none. `item` ("events/<slug>") and `page` (where the list is) are passed on in the nudge's data. */
  events: { name: string; end: string; item?: string; page?: string }[];
  /** The live sections with a last day, such as a special offer, that visitors may still see although that day has passed: the page, the section's place on it, and the day. */
  offers?: { page: string; block: number; endsOn: string }[];
  /** The words on the live pages. */
  texts: { page: string; pageName: string; pointer: string; text: string }[];
  /** The page with the site's photo gallery. */
  gallery: { page: string } | null;
  /** The owner's unpublished changes, and the instant (ISO) of the last one. */
  draft?: { count: number; lastChange: string };
  facts?: NudgeFacts;
  /** How far ahead a holiday is asked about; NUDGE_HOLIDAY_DAYS when absent (the demo looks further). */
  holidayDays?: number;
};

export const NUDGE_HOLIDAY_DAYS = 14;
export const NUDGE_DRAFT_HOURS = 24;
export const NUDGE_HOURS_DAYS = 183;
export const NUDGE_PHOTO_DAYS = 90;
/** A date gone longer than this tells a story ("a fire on June 1, 1998") rather than announcing a day. */
const NUDGE_PASSED_DAYS = 365;
const NUDGE_QUOTE_MAX = 60;

/** Words in front of a date that say it is meant to be in the past. */
const NUDGE_HISTORY_RE = /\b(?:since|founded|established|opened|born|started|began|posted|published|updated|revised|reviewed|effective|as of)\b[^.!?]{0,30}$/i;

const nudgeRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const nudgeCapital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
/** Under every question: what an answer does not do. */
export const NUDGE_SMALL = "Nothing goes live until you press Publish.";
/** What is said after an answer that only records something. */
export const NUDGE_SAID: Partial<Record<NudgeAnswer, string>> = { "not-now": "We'll ask again in a month.", open: "Your hours stay as they are.", "hours-ok": "Thanks. Nothing changed." };
const NUDGE_NOT_NOW = { id: "not-now", label: "Not now" } as const;

function nudgeHours(business: unknown): Hours | null {
  const hours = nudgeRecord(business) ? business.hours : null;
  return nudgeRecord(hours) && checkHours(hours) === null ? (hours as Hours) : null;
}

function nudgeHolidays({ today, country, business, facts, holidayDays = NUDGE_HOLIDAY_DAYS }: NudgeInput): Nudge[] {
  const hours = nudgeHours(business);
  const special = currentSpecialHours(nudgeRecord(business) ? business.specialHours : undefined, today);
  return holidaysBetween(country, today, dayAfter(today, holidayDays)).flatMap(({ id, name, date }) => {
    const year = date.slice(0, 4);
    if (special.some((entry) => entry.from <= date && date <= entry.to)) return [];
    if (facts?.openOn?.includes(`${id}:${year}`)) return [];
    if (hours !== null && hours[weekdayName(date).toLowerCase() as keyof Hours] === "closed") return [];
    const when = date === today ? "Today" : date === dayAfter(today, 1) ? "Tomorrow" : date <= dayAfter(today, 7) ? weekdayName(date) : formatDates(date, date);
    return [
      {
        id: `holiday:${id}:${year}`,
        question: `${when} is ${name}. Are you closed?`,
        note: `${name} is ${formatDates(date, date)}, and the site has no different hours for it.`,
        answers: [{ id: "closed", label: "Yes, closed" }, { id: "open", label: "No, open as usual" }, NUDGE_NOT_NOW],
        data: { holiday: id, date, name },
      },
    ];
  });
}

function nudgeDraft({ now, draft }: NudgeInput): Nudge[] {
  if (now === undefined || draft === undefined || draft.count < 1) return [];
  // An unreadable time compares false, so it never asks.
  if (!(Date.parse(now) - Date.parse(draft.lastChange) >= NUDGE_DRAFT_HOURS * 3_600_000)) return [];
  const one = draft.count === 1;
  const changes = `${draft.count} ${one ? "change" : "changes"}`;
  return [
    {
      id: "draft",
      question: `You have ${changes} waiting to be published.`,
      note: `${changes} ${one ? "is" : "are"} waiting to be published.`,
      answers: [{ id: "publish", label: one ? "Publish it" : "Publish them" }, NUDGE_NOT_NOW],
      data: { count: String(draft.count) },
    },
  ];
}

/** The words around the date, short enough for one question: whole when they are short, else cut at a space on each side. */
function nudgeQuote(text: string, words: string): string {
  const tidy = (value: string): string => plainText(value).replace(/\s+/g, " ").trim();
  const whole = tidy(text);
  const date = tidy(words);
  const at = whole.indexOf(date);
  if (whole.length <= NUDGE_QUOTE_MAX || at === -1) return (whole.length <= NUDGE_QUOTE_MAX ? whole : date).replace(/\.$/, "");
  const room = Math.max(0, NUDGE_QUOTE_MAX - date.length);
  let from = Math.max(0, at - Math.ceil(room / 2));
  let to = Math.min(whole.length, from + NUDGE_QUOTE_MAX);
  from = Math.max(0, Math.min(from, to - NUDGE_QUOTE_MAX));
  if (from > 0) {
    const space = whole.indexOf(" ", from);
    from = space !== -1 && space < at ? space + 1 : at;
  }
  if (to < whole.length) {
    const space = whole.lastIndexOf(" ", to);
    to = space >= at + date.length ? space : at + date.length;
  }
  const cut = whole.slice(from, to).replace(/[\s.,;:]+$/, "");
  return `${from > 0 ? "\u2026" : ""}${cut}${to < whole.length ? "\u2026" : ""}`;
}

function nudgeEnded({ today, notice, events, offers = [], texts }: NudgeInput): Nudge[] {
  const out: Nudge[] = [];
  const takeDown = [{ id: "take-down", label: "Take it down" }, NUDGE_NOT_NOW] as Nudge["answers"];
  if (nudgeRecord(notice) && typeof notice.text === "string" && notice.text.trim() !== "" && isDay(notice.endsOn) && notice.endsOn < today) {
    const ended = `ended on ${shortDate(notice.endsOn, today)} and still shows.`;
    out.push({ id: `ended:notice:${notice.endsOn}`, question: `Your announcement ${ended}`, note: `The announcement ${ended}`, answers: takeDown, data: { endsOn: notice.endsOn } });
  }
  for (const { page, block, endsOn } of offers) {
    if (!isDay(endsOn) || endsOn >= today) continue;
    const ended = `offer ended on ${shortDate(endsOn, today)} and still shows.`;
    // A build leaves an ended offer out by itself, so publishing is all it takes.
    out.push({ id: `ended:offer:${page}:${block}:${endsOn}`, question: `Your ${ended} Publish to take it down?`, note: `The ${ended}`, answers: [{ id: "publish", label: "Yes" }, NUDGE_NOT_NOW], data: { page, block: String(block), endsOn } });
  }
  for (const { name, end, item, page } of events) {
    if (!isDay(end.slice(0, 10)) || end.slice(0, 10) >= today) continue;
    const over = `event '${name}' is over and still shows.`;
    out.push({ id: `ended:event:${item ?? name}:${end}`, question: `Your ${over}`, note: `The ${over}`, answers: takeDown, onHome: [{ id: "show", label: "Show me" }, NUDGE_NOT_NOW], data: { name, ...(item === undefined ? {} : { item }), ...(page === undefined ? {} : { page }) } });
  }
  for (const { page, pageName, pointer, text } of texts) {
    for (const { words, date, hasYear } of datesInWords(text, today)) {
      // With no year the words may be true every year ("We are closed July 4"), so they are never called passed.
      if (!hasYear || date >= today || date < dayAfter(today, -NUDGE_PASSED_DAYS) || NUDGE_HISTORY_RE.test(text.slice(0, text.indexOf(words)))) continue;
      const says = `${pageName} page says '${nudgeQuote(text, words)}'. That date has passed.`;
      out.push({ id: `passed:${page}:${pointer}:${date}`, question: `Your ${says}`, note: `The ${says}`, answers: [{ id: "show", label: "Show me" }, NUDGE_NOT_NOW], data: { page, pointer, date } });
    }
  }
  return out;
}

function nudgeClocks({ today, business, gallery, facts }: NudgeInput): Nudge[] {
  if (facts === undefined) return [];
  const out: Nudge[] = [];
  const hours = nudgeHours(business);
  if (hours !== null && (facts.hoursOk ?? facts.firstSeen) <= dayAfter(today, -NUDGE_HOURS_DAYS)) {
    out.push({
      id: "hours",
      question: "Are these hours still right?",
      note: "Nobody has checked the opening hours in six months.",
      answers: [{ id: "hours-ok", label: "Yes" }, { id: "change-hours", label: "Change them" }, NUDGE_NOT_NOW],
      data: { hours: formatHours(hours).map(({ days, time }) => `${nudgeCapital(days)}: ${time}`).join("\n") },
    });
  }
  if (gallery !== null && (facts.lastPhoto ?? facts.firstSeen) <= dayAfter(today, -NUDGE_PHOTO_DAYS)) {
    out.push({ id: "photos", question: "Got a photo of recent work?", note: "The gallery has had no new photo in 90 days.", answers: [{ id: "add-photos", label: "Add photos" }, NUDGE_NOT_NOW], data: { page: gallery.page } });
  }
  return out;
}

/** Every question the site could ask today, most pressing first: a holiday, a waiting draft, something ended or passed, the hours, a photo. */
export function nudgesFor(input: NudgeInput): Nudge[] {
  return [...nudgeHolidays(input), ...nudgeDraft(input), ...nudgeEnded(input), ...nudgeClocks(input)];
}

const nudgeIsEnded = (nudge: Nudge): boolean => /^(?:ended|passed):/.test(nudge.id);

/** The questions to show: the first two not hidden (`snoozed` maps an id to its last hidden day), with at most one thing that ended or passed. */
export function pickNudges(all: readonly Nudge[], snoozed: Record<string, string>, today: string): Nudge[] {
  const open = all.filter(({ id }) => !(Object.hasOwn(snoozed, id) && snoozed[id] >= today));
  const firstEnded = open.find(nudgeIsEnded);
  return open.filter((nudge) => !nudgeIsEnded(nudge) || nudge === firstEnded).slice(0, 2);
}
