// The business facts the editor and the AI share: opening hours, social links, address lines and the service area. No
// imports at all, so the Worker, the build, the demo bundle (window.HLFacts) and the tests all run one copy.

export const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type DayHours = "closed" | { opens: string; closes: string };
export type Hours = Record<Weekday, DayHours>;

export const SOCIAL_NETWORKS = [
  { id: "instagram", label: "Instagram", hosts: ["instagram.com"] },
  { id: "facebook", label: "Facebook", hosts: ["facebook.com", "fb.com"] },
  { id: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"] },
  { id: "youtube", label: "YouTube", hosts: ["youtube.com", "youtu.be"] },
  { id: "tiktok", label: "TikTok", hosts: ["tiktok.com"] },
  { id: "x", label: "X", hosts: ["x.com", "twitter.com"] },
  { id: "pinterest", label: "Pinterest", hosts: ["pinterest.com", "pin.it"] },
  { id: "threads", label: "Threads", hosts: ["threads.net", "threads.com"] },
] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number]["id"];

export const SERVICE_AREA_MAX = 120;
export const ADDRESS_LINES_MAX = 4;
export const ADDRESS_LINE_MAX = 80;
export const SOCIAL_MAX = 8;

/** One email address, as the business file's check reads it (business.ts). */
export const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

const PHONE_CHARS = /^[0-9 +()\-.]+$/;

/** True for a real phone number: digits, spaces and + ( ) - . only, 7 to 20 characters, at least 7 digits. */
export function isPhone(value: string): boolean {
  return value.length >= 7 && value.length <= 20 && PHONE_CHARS.test(value) && value.replace(/\D/g, "").length >= 7;
}

/** True for one plain email address. */
export const isEmail = (value: string): boolean => EMAIL_RE.test(value);

const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export function hostMatches(url: string, hosts: readonly string[]): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return hosts.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** "an Instagram address", "an X address", "a Facebook address". */
const addressProblem = (network: { label: string; hosts: readonly string[] }): string =>
  `That is not ${network.label === "Instagram" || network.label === "X" ? "an" : "a"} ${network.label} address. It looks like ${network.hosts[0]}/yourname.`;

const DAY_NAMES: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

/** "9 am", "2:30 pm": a time written HH:MM as the site words it. */
export function clockWords(time: string): string {
  const hour = Number(time.slice(0, 2));
  const minute = time.slice(3);
  const suffix = hour < 12 ? "am" : "pm";
  const shown = hour % 12 === 0 ? 12 : hour % 12;
  return minute === "00" ? `${shown} ${suffix}` : `${shown}:${minute} ${suffix}`;
}

const sameDay = (a: DayHours, b: DayHours) => (a === "closed" || b === "closed" ? a === b : a.opens === b.opens && a.closes === b.closes);

/** The week as the visitor reads it: runs of days with the same hours, in order, such as "Monday to Thursday" / "9 am to 5 pm". */
export function formatHours(hours: Hours | null): { days: string; time: string }[] {
  if (hours === null) return [];
  const runs: { first: Weekday; last: Weekday; count: number; value: DayHours }[] = [];
  for (const day of WEEKDAYS) {
    const value = hours[day];
    const run = runs[runs.length - 1];
    if (run !== undefined && sameDay(run.value, value)) {
      run.last = day;
      run.count += 1;
    } else {
      runs.push({ first: day, last: day, count: 1, value });
    }
  }
  return runs.map((run) => ({
    days:
      run.count === 1
        ? DAY_NAMES[run.first]
        : run.count === 2
          ? `${DAY_NAMES[run.first]} and ${DAY_NAMES[run.last]}`
          : `${DAY_NAMES[run.first]} to ${DAY_NAMES[run.last]}`,
    time: run.value === "closed" ? "closed" : `${clockWords(run.value.opens)} to ${clockWords(run.value.closes)}`,
  }));
}

/** Why these opening hours cannot be saved, in words for the owner; null when they are fine. `null` hours (none shown) are fine. */
export function checkHours(value: unknown): string | null {
  if (value === null) return null;
  if (!isRecord(value)) return "The opening hours must list all seven days, or be left off.";
  for (const key of Object.keys(value)) {
    if (!(WEEKDAYS as readonly string[]).includes(key)) return `"${key.slice(0, 30)}" is not a day of the week.`;
  }
  for (const day of WEEKDAYS) {
    const name = DAY_NAMES[day];
    const entry = value[day];
    if (entry === undefined) return `${name} is missing. Give every day its times, or mark it closed.`;
    if (entry === "closed") continue;
    if (!isRecord(entry) || Object.keys(entry).some((k) => k !== "opens" && k !== "closes")) return `${name} must be closed or have an opening and a closing time.`;
    const { opens, closes } = entry;
    if (typeof opens !== "string" || !TIME_RE.test(opens) || typeof closes !== "string" || !TIME_RE.test(closes)) {
      return `${name} needs real times, like 09:00 and 17:00.`;
    }
    if (minutes(closes) <= minutes(opens)) return `${name} closes at or before it opens. Pick a later closing time.`;
  }
  return null;
}

/** Why these social links cannot be saved; null when they are fine. At most 8, one per network, each an https:// address on that network. */
export function checkSocial(value: unknown): string | null {
  if (!Array.isArray(value)) return "The social links must be a list.";
  if (value.length > SOCIAL_MAX) return `Add at most ${SOCIAL_MAX} social links.`;
  const seen = new Set<string>();
  for (const entry of value) {
    if (!isRecord(entry) || Object.keys(entry).some((k) => k !== "network" && k !== "url") || typeof entry.network !== "string" || typeof entry.url !== "string") {
      return "Each social link needs a network and an address.";
    }
    const network = SOCIAL_NETWORKS.find((n) => n.id === entry.network);
    if (network === undefined) return `"${entry.network.slice(0, 30)}" is not a network the site can show.`;
    if (seen.has(network.id)) return `${network.label} is there twice. Keep one ${network.label} link.`;
    seen.add(network.id);
    if (/^http:/i.test(entry.url)) return `The ${network.label} link must start with https://.`;
    if (!entry.url.startsWith("https://") || /[\s\u0000-\u001f]/.test(entry.url) || !hostMatches(entry.url, network.hosts)) return addressProblem(network);
  }
  return null;
}

/** Why these address lines cannot be saved; null when they are fine. Up to 4 lines of at most 80 characters each, no line breaks. */
export function checkAddress(value: unknown): string | null {
  if (!Array.isArray(value)) return "The address must be a list of lines.";
  if (value.length > ADDRESS_LINES_MAX) return `Use at most ${ADDRESS_LINES_MAX} address lines.`;
  for (const [index, line] of value.entries()) {
    if (typeof line !== "string") return `Address line ${index + 1} must be text.`;
    if (/[\r\n]/.test(line)) return `Address line ${index + 1} must be one line.`;
    if (line.length > ADDRESS_LINE_MAX) return `Address line ${index + 1} is too long. Use at most ${ADDRESS_LINE_MAX} characters.`;
  }
  return null;
}
