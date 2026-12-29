// The site asks, the owner says yes (build 12, 8.2): which questions an owner is asked now, and what each answer does. The rules are
// src/nudges/; this adds what is remembered. No AI, and no answer publishes anything. EDITOR_KV holds `nudge:site` (days and holiday ids,
// shared by the site's owners) and `nudge:<ownerKey>` (what that owner hid, and until when); nothing personal is in either.
import { CANT } from "../../../src/edit-mode/limits.ts";
import { nudgesFor, pickNudges, type Nudge, type NudgeAnswer, type NudgeFacts, type NudgeInput } from "../../../src/nudges/rules.ts";
import { dayAfter, isDay } from "../../../src/settings/special-hours.ts";
import type { QuickJob } from "../../../src/edit-mode/capabilities.ts";
import { isObject } from "../json.ts";
import { ownerKey } from "../owner-id.ts";
import type { Owner, ToolResult } from "../types.ts";
import type { ClosureSaveData, DraftKv, DraftMethods } from "./drafts.ts";

/** What the site and the owner's draft give the rules; the country and the memory are added here. */
export type NudgeSite = Omit<NudgeInput, "country" | "facts"> & {
  /** Whether a live page shows the opening hours; without one a closure is said by the announcement (`saveClosure`). */
  showsHours: boolean;
  /** The Quick changes jobs, from the same read of the site, for the owner home's other card. */
  jobs: QuickJob[];
};

export const NUDGE_SITE_KEY = "nudge:site";
export const nudgeOwnerKey = async (owner: Owner): Promise<string> => `nudge:${await ownerKey(owner.email)}`;
/** "Not now" hides a question for this many days. */
export const NOT_NOW_DAYS = 30;
export const SETTLED = "That question is already settled.";
const NOT_KEPT = CANT.answer;

/** Where the browser goes to carry out an answer: a screen, a page and the thing on it, and the job that opens the same place: one of src/edit-mode/jobs.ts, or "publish" (the review before publishing), "item" (`item`, "<kind>/<slug>", with its sheet open) or "closure" (Closed or different hours, on `date`). */
export interface NudgeGo {
  screen?: "publish" | "announcement" | "hours" | "closure";
  page?: string;
  /** On `page`, a pointer in the page file; else the full key of a document's field ("settings:notice/text", "item:events/<slug>/name"). */
  pointer?: string;
  job?: string;
  /** With "closure": the day to fill in, YYYY-MM-DD. */
  date?: string;
  /** With "item": "<kind>/<slug>". */
  item?: string;
}

export type NudgeReply =
  | { ok: true; nudges: Nudge[]; go?: NudgeGo; closure?: ClosureSaveData; /** The answer made a draft change: how many now wait. */ count?: number }
  /** `settled`: the question is not being asked any more (or never was), so nothing was done. */
  | { ok: false; message: string; settled: true; nudges: Nudge[] }
  | { ok: false; message: string; settled: false; problems: string[] };

function parseFacts(value: unknown): NudgeFacts | null {
  if (!isObject(value) || !isDay(value.firstSeen)) return null;
  const openOn = Array.isArray(value.openOn) ? value.openOn.filter((entry): entry is string => typeof entry === "string") : [];
  return { firstSeen: value.firstSeen, ...(isDay(value.hoursOk) ? { hoursOk: value.hoursOk } : {}), ...(isDay(value.lastPhoto) ? { lastPhoto: value.lastPhoto } : {}), ...(openOn.length > 0 ? { openOn } : {}) };
}

/** Whether an announcement is on the site, or is about to be: it has words, and its last day, if any, has not passed. */
const announcing = ({ notice, today }: NudgeSite): boolean => isObject(notice) && typeof notice.text === "string" && notice.text.trim() !== "" && !(isDay(notice.endsOn) && notice.endsOn < today);

/** What `nudge:site` becomes when a photo goes into a gallery on `today`; null when it already says so. */
export function withPhotoDay(stored: unknown, today: string): NudgeFacts | null {
  const facts = parseFacts(stored) ?? { firstSeen: today };
  return facts.lastPhoto === today ? null : { ...facts, lastPhoto: today };
}

const parseSnoozes = (value: unknown): Record<string, string> => (isObject(value) ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => isDay(entry[1]))) : {});

function goFor(nudge: Nudge, answer: NudgeAnswer): NudgeGo {
  const { page, pointer, item } = nudge.data ?? {};
  if (answer === "publish") return { screen: "publish", job: "publish" };
  if (answer === "change-hours") return { screen: "hours", job: "regular-hours" };
  if (answer === "add-photos") return { page, job: "gallery-photos" };
  if (item !== undefined) return { page, pointer: `item:${item}/name`, job: "item", item };
  return { page, pointer };
}

export interface NudgeDesk {
  /** The questions to show this owner now, at most two, and how many of their changes are not published. Remembers the day the first time it runs on a site. */
  list(owner: Owner): Promise<ToolResult<{ nudges: Nudge[]; waiting: number; jobs: QuickJob[] } | null>>;
  answer(owner: Owner, id: unknown, answer: unknown): Promise<NudgeReply>;
}

export function createNudges({ editor, kv, country }: { editor: Pick<DraftMethods, "nudgeSite" | "saveClosure" | "editSave" | "itemSave">; kv: DraftKv; country: string }): NudgeDesk {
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
      return { text: "The site's questions.", data: { nudges: pickNudges(every(seen.site, seen.facts), seen.snoozes, seen.site.today), waiting: seen.site.draft?.count ?? 0, jobs: seen.site.jobs } };
    },

    async answer(owner, id, answer) {
      const seen = await look(owner);
      if (!seen.ok) return { ok: false, settled: false, message: seen.message, problems: [seen.message] };
      const { site, fresh } = seen;
      const { today } = site;
      let { facts, snoozes } = seen;
      // The question is worked out again, so an answer can only ever be to one the site is asking, about the day it asked about.
      const nudge = every(site, facts).find((entry) => entry.id === id);
      const offered = [...(nudge?.answers ?? []), ...(nudge?.onHome ?? [])].find((entry) => entry.id === answer);
      if (nudge === undefined || offered === undefined) return { ok: false, settled: true, message: SETTLED, nudges: pickNudges(every(site, facts), snoozes, today) };
      const data = nudge.data ?? {};

      /** The questions left once a change is saved. Nothing in here may turn the answer into an error. */
      const afterSave = async (): Promise<Nudge[]> => {
        if (fresh) await remember(facts).catch(() => undefined);
        // The draft has just changed, so the site is looked at again; the question answered is left out whatever that read says.
        const after = await editor.nudgeSite(owner).catch(() => null);
        const rest = after === null || after.isError || after.data === null ? every(site, facts) : every(after.data, facts);
        return pickNudges(rest.filter((entry) => entry.id !== nudge.id), snoozes, today);
      };

      if (offered.id === "closed" && !site.showsHours && announcing(site)) {
        // The announcement is the only place such a site can say it, and there is one: the closure screen shows what would be replaced first.
        return { ok: true, nudges: pickNudges(every(site, facts), snoozes, today), go: { screen: "closure", job: "closure", date: data.date } };
      }

      if (offered.id === "closed") {
        const saved = await editor.saveClosure(owner, { entry: { from: data.date, to: data.date, label: data.name, closed: true }, announce: null });
        if (saved.isError || saved.data === null || "problems" in saved.data) {
          const problems = saved.data !== null && "problems" in saved.data ? saved.data.problems : [saved.text];
          return { ok: false, settled: false, message: saved.text, problems };
        }
        return { ok: true, closure: saved.data, count: saved.data.count, nudges: await afterSave() };
      }

      // An announcement or an event comes down in one tap. An offer goes by itself at the next publish, so with nothing else to publish it is hidden: that is the change to publish.
      const offer = nudge.id.startsWith("ended:offer:");
      if (offered.id === "take-down" || (offer && offered.id === "publish" && (site.draft?.count ?? 0) === 0)) {
        const saved = data.item !== undefined
          ? await editor.itemSave(owner, { action: "remove-doc", item: data.item })
          : await editor.editSave(owner, offer ? { page: data.page, pointer: `/blocks/${data.block}/hidden`, value: true } : { page: "settings:notice", pointer: "/text", value: "" });
        if (saved.isError || saved.data === null || "problems" in saved.data) {
          const problems = saved.data !== null && "problems" in saved.data ? saved.data.problems : [saved.text];
          return { ok: false, settled: false, message: saved.text, problems };
        }
        return { ok: true, count: saved.data.count, nudges: await afterSave(), ...(offer ? { go: goFor(nudge, offered.id) } : {}) };
      }

      const recorded = offered.id === "open" || offered.id === "hours-ok" || offered.id === "not-now";
      if (offered.id === "open") {
        // Last year's answers are over.
        facts = { ...facts, openOn: [...(facts.openOn ?? []).filter((entry) => entry.slice(-4) >= today.slice(0, 4)), `${data.holiday}:${data.date.slice(0, 4)}`] };
      } else if (offered.id === "hours-ok") {
        facts = { ...facts, hoursOk: today };
      } else if (offered.id === "not-now") {
        snoozes = { ...Object.fromEntries(Object.entries(snoozes).filter(([, last]) => last >= today)), [nudge.id]: dayAfter(today, NOT_NOW_DAYS) };
      }
      // KV refuses a second write to a key within a second, so a quick second answer can be lost: the owner is told, never shown an error page.
      try {
        if (offered.id === "not-now") await kv.put(seen.snoozeKey, JSON.stringify(snoozes), { expirationTtl: (NOT_NOW_DAYS + 2) * 86_400 });
        else if (recorded) await remember(facts);
      } catch {
        return { ok: false, settled: false, message: NOT_KEPT, problems: [NOT_KEPT] };
      }
      // The first day alone can wait for the next look.
      if (fresh && facts === seen.facts) await remember(facts).catch(() => undefined);
      const nudges = pickNudges(every(site, facts), snoozes, today);
      return { ok: true, nudges, ...(recorded ? {} : { go: goFor(nudge, offered.id) }) };
    },
  };
}
