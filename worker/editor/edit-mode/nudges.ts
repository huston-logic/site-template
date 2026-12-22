// The site asks, the owner says yes (build 12, 8.2): which questions an owner is asked now, and what each answer does. The rules are
// src/nudges/; this adds what is remembered. No AI, and no answer publishes anything. EDITOR_KV holds `nudge:site` (days and holiday ids,
// shared by the site's owners) and `nudge:<ownerKey>` (what that owner hid, and until when); nothing personal is in either.
import { nudgesFor, pickNudges, type Nudge, type NudgeAnswer, type NudgeFacts, type NudgeInput } from "../../../src/nudges/rules.ts";
import { dayAfter, isDay } from "../../../src/settings/special-hours.ts";
import { isObject } from "../json.ts";
import { ownerKey } from "../owner-id.ts";
import type { Owner, ToolResult } from "../types.ts";
import type { ClosureSaveData, DraftKv, DraftMethods } from "./drafts.ts";

/** What the site and the owner's draft give the rules; the country and the memory are added here. */
export type NudgeSite = Omit<NudgeInput, "country" | "facts">;

export const NUDGE_SITE_KEY = "nudge:site";
export const nudgeOwnerKey = async (owner: Owner): Promise<string> => `nudge:${await ownerKey(owner.email)}`;
/** "Not now" hides a question for this many days. */
export const NOT_NOW_DAYS = 30;
const SETTLED = "That question is already settled.";

/** Where the browser goes to carry out an answer: a screen, a page and the thing on it, and the job (src/edit-mode/jobs.ts) that opens the same place. */
export interface NudgeGo {
  screen?: "changes" | "announcement" | "hours";
  page?: string;
  /** On `page`, a pointer in the page file; else the full key of a document's field ("settings:notice/text", "item:events/<slug>/name"). */
  pointer?: string;
  job?: string;
}

export type NudgeReply =
  | { ok: true; nudges: Nudge[]; go?: NudgeGo; closure?: ClosureSaveData }
  /** `settled`: the question is not being asked any more (or never was), so nothing was done. */
  | { ok: false; message: string; settled: true; nudges: Nudge[] }
  | { ok: false; message: string; settled: false; problems: string[] };

function parseFacts(value: unknown): NudgeFacts | null {
  if (!isObject(value) || !isDay(value.firstSeen)) return null;
  const openOn = Array.isArray(value.openOn) ? value.openOn.filter((entry): entry is string => typeof entry === "string") : [];
  return { firstSeen: value.firstSeen, ...(isDay(value.hoursOk) ? { hoursOk: value.hoursOk } : {}), ...(isDay(value.lastPhoto) ? { lastPhoto: value.lastPhoto } : {}), ...(openOn.length > 0 ? { openOn } : {}) };
}

/** What `nudge:site` becomes when a photo goes into a gallery on `today`; null when it already says so. */
export function withPhotoDay(stored: unknown, today: string): NudgeFacts | null {
  const facts = parseFacts(stored) ?? { firstSeen: today };
  return facts.lastPhoto === today ? null : { ...facts, lastPhoto: today };
}

const parseSnoozes = (value: unknown): Record<string, string> => (isObject(value) ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => isDay(entry[1]))) : {});

function goFor(nudge: Nudge, answer: NudgeAnswer): NudgeGo {
  const { page, pointer, item } = nudge.data ?? {};
  if (answer === "publish") return { screen: "changes" };
  if (answer === "change-hours") return { screen: "hours", job: "regular-hours" };
  if (answer === "add-photos") return { page, job: "gallery-photos" };
  if (nudge.id.startsWith("ended:notice:")) return { screen: "announcement", pointer: "settings:notice/text", job: "announcement" };
  if (item !== undefined) return { page, pointer: `item:${item}/name` };
  return { page, pointer };
}

export interface NudgeDesk {
  /** The questions to show this owner now, at most two. Remembers the day the first time it runs on a site. */
  list(owner: Owner): Promise<ToolResult<Nudge[] | null>>;
  answer(owner: Owner, id: unknown, answer: unknown): Promise<NudgeReply>;
}

export function createNudges({ editor, kv, country }: { editor: Pick<DraftMethods, "nudgeSite" | "saveClosure">; kv: DraftKv; country: string }): NudgeDesk {
  /** One read of the site and of both keys. `fresh` when the site had never been seen. */
  async function look(owner: Owner) {
    const snoozeKey = await nudgeOwnerKey(owner);
    const [site, storedFacts, storedSnoozes] = await Promise.all([editor.nudgeSite(owner), kv.get(NUDGE_SITE_KEY, "json"), kv.get(snoozeKey, "json")]);
    if (site.isError || site.data === null) return { ok: false as const, message: site.text };
    const kept = parseFacts(storedFacts);
    return { ok: true as const, site: site.data, facts: kept ?? { firstSeen: site.data.today }, fresh: kept === null, snoozes: parseSnoozes(storedSnoozes), snoozeKey };
  }
  const every = (site: NudgeSite, facts: NudgeFacts): Nudge[] => nudgesFor({ ...site, country, facts });
  const remember = (facts: NudgeFacts): Promise<void> => kv.put(NUDGE_SITE_KEY, JSON.stringify(facts));

  return {
    async list(owner) {
      const seen = await look(owner);
      if (!seen.ok) return { text: seen.message, data: null, isError: true };
      // Two pages opened in the same second may both write it, and KV can refuse the second: the first one stands.
      if (seen.fresh) await remember(seen.facts).catch(() => undefined);
      return { text: "The site's questions.", data: pickNudges(every(seen.site, seen.facts), seen.snoozes, seen.site.today) };
    },

    async answer(owner, id, answer) {
      const seen = await look(owner);
      if (!seen.ok) return { ok: false, settled: false, message: seen.message, problems: [seen.message] };
      const { site, fresh } = seen;
      const { today } = site;
      let { facts, snoozes } = seen;
      // The question is worked out again, so an answer can only ever be to one the site is asking, about the day it asked about.
      const nudge = every(site, facts).find((entry) => entry.id === id);
      const offered = nudge?.answers.find((entry) => entry.id === answer);
      if (nudge === undefined || offered === undefined) return { ok: false, settled: true, message: SETTLED, nudges: pickNudges(every(site, facts), snoozes, today) };
      const data = nudge.data ?? {};

      if (offered.id === "closed") {
        const saved = await editor.saveClosure(owner, { entry: { from: data.date, to: data.date, label: data.name, closed: true }, announce: null });
        if (saved.isError || saved.data === null || "problems" in saved.data) {
          const problems = saved.data !== null && "problems" in saved.data ? saved.data.problems : [saved.text];
          return { ok: false, settled: false, message: saved.text, problems };
        }
        if (fresh) await remember(facts);
        // The draft has just changed, so the site is looked at again; the question answered is left out whatever that read says.
        const after = await editor.nudgeSite(owner);
        const rest = after.isError || after.data === null ? every(site, facts) : every(after.data, facts);
        return { ok: true, closure: saved.data, nudges: pickNudges(rest.filter((entry) => entry.id !== nudge.id), snoozes, today) };
      }

      let changed = fresh;
      if (offered.id === "open") {
        // Last year's answers are over.
        facts = { ...facts, openOn: [...(facts.openOn ?? []).filter((entry) => entry.slice(-4) >= today.slice(0, 4)), `${data.holiday}:${data.date.slice(0, 4)}`] };
        changed = true;
      } else if (offered.id === "hours-ok") {
        facts = { ...facts, hoursOk: today };
        changed = true;
      } else if (offered.id === "not-now") {
        snoozes = { ...Object.fromEntries(Object.entries(snoozes).filter(([, last]) => last >= today)), [nudge.id]: dayAfter(today, NOT_NOW_DAYS) };
        await kv.put(seen.snoozeKey, JSON.stringify(snoozes), { expirationTtl: (NOT_NOW_DAYS + 2) * 86_400 });
      }
      if (changed) await remember(facts);
      const nudges = pickNudges(every(site, facts), snoozes, today);
      const recorded = offered.id === "open" || offered.id === "hours-ok" || offered.id === "not-now";
      return { ok: true, nudges, ...(recorded ? {} : { go: goFor(nudge, offered.id) }) };
    },
  };
}
