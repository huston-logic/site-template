// Pure helpers for the events list: which events are still to come and how a start and end read. Import-free so it can
// be unit-tested and shared. Times are written YYYY-MM-DDTHH:MM in the site's time zone, so comparing them as text works; a start
// may be a day alone (YYYY-MM-DD), which sorts before that day's timed events.

/** The date and time (YYYY-MM-DDTHH:MM) it is in `timeZone` at `now`. Throws on an unknown time zone name. */
export function nowIn(timeZone: string, now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

type EventLike = { slug: string; data: Record<string, unknown> };

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const isDayAlone = (iso: string): boolean => !iso.includes("T");

/**
 * The events still to come at `now` (written like an event's own times), soonest first. An event is over once its end has
 * passed, or, with no end, once its start has; one with a day and no time is never over before that day is. The site is static,
 * so a past event leaves the list at the next publish.
 */
export function upcomingEvents<T extends EventLike>(items: readonly T[], now: string): T[] {
  return items
    .filter((item) => {
      const start = text(item.data["start"]);
      const end = text(item.data["end"]);
      return start !== "" && ((end || start) >= now || (isDayAlone(start) && `${start}T23:59` >= now));
    })
    .sort((a, b) => {
      const sa = text(a.data["start"]);
      const sb = text(b.data["start"]);
      return sa === sb ? (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0) : sa < sb ? -1 : 1;
    });
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const day = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  if (!m || !month) return iso;
  const weekday = WEEKDAYS[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()] ?? "";
  return `${weekday}, ${month} ${Number(m[3])}, ${m[1]}`;
};

const clock = (iso: string): string => {
  const m = /T(\d{2}):(\d{2})$/.exec(iso);
  if (!m) return "";
  const hour = Number(m[1]);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${m[2]} ${hour < 12 ? "AM" : "PM"}`;
};

/** "Friday, March 27, 2099, 6:30 PM to 8:00 PM"; an end on another day names that day too. A start with no time shows days only. */
export function formatEventWhen(start: string, end?: string): string {
  if (isDayAlone(start)) return end && end.slice(0, 10) > start ? `${day(start)} to ${day(end)}` : day(start);
  const head = `${day(start)}, ${clock(start)}`;
  if (end === undefined || end === "") return head;
  if (end.slice(0, 10) === start.slice(0, 10)) return `${head} to ${clock(end)}`;
  return `${head} to ${day(end)}, ${clock(end)}`;
}

/** A day, or a day and a time, for the owner's list of changes: "Saturday, December 26", with the year only when it is not `today`'s. */
export function whenWords(iso: string, today: string): string {
  const words = day(iso);
  const near = iso.slice(0, 4) === today.slice(0, 4) ? words.replace(/, \d{4}$/, "") : words;
  return isDayAlone(iso) ? near : `${near}, ${clock(iso)}`;
}

const dayNumber = (iso: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000 : 0;
};
const dayText = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);

/**
 * Sample events moved to the coming weeks (the first a week out, then every two weeks), keeping each one's time of day and length in
 * days, so a section drawn from the examples shows believable dates. `now` is written like an event's own times.
 */
export function shiftSampleEvents<T extends { data: Record<string, unknown> }>(items: readonly T[], now: string): T[] {
  const today = dayNumber(now);
  return items.map((item, at) => {
    const start = text(item.data["start"]);
    if (start === "") return item;
    const first = today + 7 + at * 14;
    const gap = dayNumber(text(item.data["end"]) || start) - dayNumber(start);
    const end = text(item.data["end"]);
    return { ...item, data: { ...item.data, start: `${dayText(first)}${start.slice(10)}`, ...(end === "" ? {} : { end: `${dayText(first + gap)}${end.slice(10)}` }) } };
  });
}

const minutes = (iso: string): number => dayNumber(iso) * 1440 + (isDayAlone(iso) ? 0 : Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16)));

/** The end of an event whose start moves from `was` to `now`: it moves along, so the event is as long as before. A start with no time, before or after, moves it by whole days. */
export function movedEnd(was: string, now: string, end: string): string {
  const timed = !isDayAlone(was) && !isDayAlone(now);
  const at = minutes(end) + (timed ? minutes(now) - minutes(was) : (dayNumber(now) - dayNumber(was)) * 1440);
  const inDay = ((at % 1440) + 1440) % 1440;
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${dayText(Math.floor(at / 1440))}T${two(Math.floor(inDay / 60))}:${two(inDay % 60)}`;
}
