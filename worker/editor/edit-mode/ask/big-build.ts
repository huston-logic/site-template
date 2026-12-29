// Build it for me (docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md, B9, and 2026-12-27-edit-mode-build-13-design.md, section
// 9): something new built as a preview the owner accepts or drops. Off while `bigAsks.perMonth` is 0, and not offered
// until the site's GitHub setup is proved (big-ready.ts). This file is the desk: the
// BigBuildRunner interface, a scripted mock runner for the tests, and the counts, the lines and the four routes' answers, kept in
// EDITOR_KV. The real runner is big-runner.ts. The owner's words go to the runner as data only; the desk never puts them in a log, a
// key or an answer.
import { CANT } from "../../../../src/edit-mode/limits.ts";
import { log } from "../../../env.ts";
import { isObject } from "../../json.ts";
import { ownerKey } from "../../owner-id.ts";
import type { Owner } from "../../types.ts";
import { BIG_STATES, type BigAllowance, type BigAnswer, type BigAsksSettings, type BigNow, type BigState } from "./contract.ts";
import { monthStamp } from "./meter.ts";
import type { BigReady } from "./big-ready.ts";
import { RequestKv } from "./request-kv.ts";

/** What the runner is given: the owner's words and what the AI understood, as data. */
export interface BigStartInput {
  owner: Owner;
  page: string;
  ask: string;
  understood: string[];
  needs: string;
}

export interface BigStatus {
  /** "live": it was merged on GitHub. "dropped": it was dropped, and this desk had not heard. */
  state: BigState | "live" | "dropped";
  /** ready: where the preview is. The desk accepts only an https address. */
  previewUrl?: string;
  /** ready: the exact commit the preview was made from. Accept is for this one. */
  head?: string;
  /** Nothing will move, but the timer should ask once more: an email has not gone. */
  again?: true;
}

/**
 * accepted: a person merges it. waiting: it goes live once the rules allow it (`selfServe`). merged: it is on its way. held: it could not
 * go live by itself, and Huston Logic has been told. moved: it is not what the owner looked at, so nothing was accepted. failed and
 * dropped: it had ended already.
 */
export interface AcceptResult {
  state: "accepted" | "waiting" | "merged" | "held" | "moved" | "failed" | "dropped";
}

/** accept and drop must be safe to repeat for the same id (a retry after a failed save): a second call is a no-op success. */
export interface BigBuildRunner {
  /** Whether a build could start: asked before one is offered and before one starts, never about one already going. */
  ready: BigReady;
  start(input: BigStartInput): Promise<{ id: string }>;
  status(id: string): Promise<BigStatus>;
  /** `head`: the commit the owner was shown; another one, or none, is "moved" (but not when it was accepted before). No answer means accepted. */
  accept(id: string, head?: string): Promise<AcceptResult | void>;
  /** "live" when it can no longer be dropped: it is on the site. */
  drop(id: string): Promise<{ state: "live" } | void>;
}

export interface MockRunnerOptions {
  /** The states `status` walks through, one per call; the last repeats. Default: building, checks, ready. */
  script?: BigStatus[];
  /** `start` throws. */
  failStart?: boolean;
  /** `accept` and `drop` throw. */
  failAct?: boolean;
  /** The site's GitHub setup is not there: nothing is offered and no build starts. */
  notReady?: boolean;
}

export interface MockRunner extends BigBuildRunner {
  /** Every call, in order, as "start", "status:<id>", "accept:<id>" or "drop:<id>". */
  calls: string[];
  /** What each start was given. */
  started: BigStartInput[];
  /** Replaces the status script and starts it again. */
  script(states: BigStatus[]): void;
  /** Whether the site's GitHub setup is there. Default: it is. */
  setup: { there: boolean };
}

export const MOCK_HEAD = "a".repeat(40);
export const MOCK_PREVIEW_URL = "https://preview.example.test/build-ask-1";

/** A runner that walks a script of states and touches nothing. */
export function mockRunner(options: MockRunnerOptions = {}): MockRunner {
  let states: BigStatus[] = options.script ?? [{ state: "building" }, { state: "checks" }, { state: "ready", previewUrl: MOCK_PREVIEW_URL }];
  let shown: string | undefined;
  let at = 0;
  let count = 0;
  const calls: string[] = [];
  const started: BigStartInput[] = [];
  /** accept and drop are safe to repeat: a second one for a build already accepted or dropped is a no-op success. */
  const acted = new Set<string>();
  const setup = { there: options.notReady !== true };
  return {
    calls,
    started,
    setup,
    ready: { known: async () => setup.there, fresh: async () => setup.there, lost: async () => void (setup.there = false) },
    script(next) {
      states = next;
      at = 0;
    },
    async start(input) {
      calls.push("start");
      if (options.failStart) throw new Error("mock start failed");
      started.push(input);
      count += 1;
      at = 0;
      return { id: `mock-${count}` };
    },
    async status(id) {
      calls.push(`status:${id}`);
      const found = states[Math.min(at, states.length - 1)] ?? { state: "failed" as const };
      at += 1;
      if (found.state !== "ready") return found;
      shown = found.head ?? MOCK_HEAD;
      return { ...found, head: shown };
    },
    async accept(id, head) {
      calls.push(`accept:${id}`);
      if (acted.has(id)) return;
      if (options.failAct) throw new Error("mock accept failed");
      if (head !== shown) return { state: "moved" };
      acted.add(id);
    },
    async drop(id) {
      calls.push(`drop:${id}`);
      if (acted.has(id)) return;
      if (options.failAct) throw new Error("mock drop failed");
      acted.add(id);
    },
  };
}

/** The progress lines the owner reads. */
export const BIG_LINES: Record<BigState, string> = {
  queued: "Queued",
  building: "Building",
  checks: "Checks running",
  ready: "Ready: open the preview",
  failed: "Couldn't finish. Nothing changed and it wasn't counted.",
};
/** A build that was ready and then stopped keeps its place in the month's count, so its line does not say otherwise. */
export const FAILED_COUNTED = "This build was stopped. Nothing changed on your site.";
const DROPPED = "Dropped. Nothing changed on your site.";
const ACCEPTED_REVIEW = "Sent to Huston Logic for a final look";
const ACCEPTED_LIVE = "Will go live once every check passes";
const ACCEPTED_NOW = "Accepted. It goes live in a few minutes.";
const HELD = "Accepted, but it couldn't go live by itself. Huston Logic has been told.";
const LIVE = "This build is on your site, or will be in a few minutes. To take it off, use Undo last change.";
/** Ready again, and not the one the owner was shown before. */
export const READY_CHANGED = "Ready, and changed since the last preview. Open the new one before you accept.";
const MOVED = "The preview changed after you opened it. Look at the new one before you accept.";
const NONE = "There is no build in progress.";
const GONE = "Builds aren't available on this site right now. Nothing was counted. Use Send to a person instead.";

/** An https address with no sign-in part, no spaces and at most 300 characters; anything else is not shown as a link. */
export function safePreviewUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300 || /[\s<>"'\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.username === "" && url.password === "" && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

/** Starts a month above `perMonth`: a build that fails gives its count back but has cost money, so starts have a limit of their own. */
export const EXTRA_STARTS = 2;
const COUNT_TTL = 400 * 86_400;
const RUN_TTL = 90 * 86_400;
/** The site's builds the timer looks after, and the one place that says another owner has one going. */
export const RUNS_KEY = "bigruns";

const ENDS = ["accepted", "dropped", "failed", "live"] as const;
type End = (typeof ENDS)[number];

interface Run {
  id: string;
  month: string;
  page: string;
  /** Where the runner last said it is. */
  state: BigState;
  previewUrl?: string;
  /** The commit of the last preview that was ready, and whether it replaced one the owner had been shown. */
  head?: string;
  changed?: boolean;
  /** The runner has reported ready: from then on a failure is not given back. */
  ready: boolean;
  /** The build has ended: accepted, dropped, failed or live. */
  done: boolean;
  end?: End;
  /** accepted, with `selfServe`: not merged yet, or handed to a person. */
  after?: "waiting" | "held" | undefined;
  /** The owner has read how it ended. */
  seen?: boolean;
}

/** One build in flight: whose it is. `rests`: it waits for its owner, or only an email is left, so it does not keep another from starting. */
interface Entry {
  id: string;
  owner: string;
  rests?: true;
}

function readRun(value: unknown): Run | null {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.month !== "string" || typeof value.page !== "string") return null;
  const end = ENDS.find((name) => name === value.end);
  const state = BIG_STATES.find((name) => name === value.state) ?? "queued";
  const preview = safePreviewUrl(value.previewUrl);
  return {
    id: value.id, month: value.month, page: value.page, state, ready: value.ready === true, done: value.done === true,
    ...(preview ? { previewUrl: preview } : {}), ...(typeof value.head === "string" ? { head: value.head } : {}), ...(value.changed === true ? { changed: true } : {}), ...(end ? { end } : {}), ...(value.after === "waiting" || value.after === "held" ? { after: value.after } : {}), ...(value.seen === true ? { seen: true } : {}),
  };
}

export function readEntries(value: unknown): Entry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): Entry[] => (isObject(entry) && typeof entry.id === "string" && typeof entry.owner === "string" ? [{ id: entry.id, owner: entry.owner, ...(entry.rests === true ? { rests: true } : {}) }] : []));
}

const whole = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

export interface BigDeskDeps {
  kv: KVNamespace;
  runner: BigBuildRunner;
  settings: BigAsksSettings;
  timeZone: string;
  now: () => Date;
}

type Reply = { status: number; body: BigAnswer };

export interface BigDesk {
  /** The month's allowance, for the offer, or null while no build could start: then nothing about builds is said. */
  allowance(): Promise<BigAllowance | null>;
  /** Where the owner's build was when last looked at, or null. Reads EDITOR_KV only: the state answer asks this on every page. */
  current(owner: Owner): Promise<BigNow | null>;
  start(owner: Owner): Promise<Reply>;
  status(owner: Owner): Promise<Reply>;
  /** `head`: the commit of the preview the owner's screen showed, as the ready answer named it. */
  accept(owner: Owner, head?: unknown): Promise<Reply>;
  /** Drops a build, or puts away the line of one that has ended. */
  drop(owner: Owner): Promise<Reply>;
  /** The 5-minute timer: moves every build in flight along, with nobody watching. Asks the runner nothing when there is none. */
  advance(): Promise<void>;
}

/** The desk, or undefined while `perMonth` is 0 or no runner was injected. */
export function createBigDesk(deps: BigDeskDeps | (Omit<BigDeskDeps, "runner"> & { runner?: BigBuildRunner | undefined })): BigDesk | undefined {
  const { runner } = deps;
  if (!runner || deps.settings.perMonth < 1) return undefined;
  const { settings } = deps;
  const live: BigDeskDeps = { ...deps, runner };

  /**
   * One request, one buffer: each key is written once, at the end, whether the request answered or threw. A write that fails at the end
   * answers "try again": accept and drop are safe to repeat, so the retry finds the run as it was.
   */
  async function within(run: (kv: RequestKv) => Promise<Reply>): Promise<Reply> {
    const buffer = new RequestKv(live.kv);
    let result: Reply;
    try {
      result = await run(buffer);
    } catch (error) {
      await buffer.flush().catch(() => undefined);
      throw error;
    }
    try {
      await buffer.flush();
    } catch {
      log("big_save_failed");
      return { status: 503, body: { ok: false, message: CANT.answer } };
    }
    return result;
  }

  const monthNow = (): string => monthStamp(live.now(), live.timeZone).month;
  const usedIn = async (kv: RequestKv, month: string): Promise<number> => whole(await kv.get(`bigcount:${month}`, "text").then((raw) => (typeof raw === "string" ? Number(raw) : 0)));
  const renewsOn = (month: string): string => {
    const [year, number] = month.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric" }).format(new Date(Date.UTC(year ?? 1970, number ?? 1, 1)));
  };
  const startsAtMost = settings.perMonth + EXTRA_STARTS;
  /** Every start of the month, never given back. */
  const startsIn = async (kv: RequestKv, month: string): Promise<number> => whole(await kv.get(`bigtries:${month}`, "text").then((raw) => (typeof raw === "string" ? Number(raw) : 0)));
  const stopped = (month: string): string => `${startsAtMost} builds were started this month, and that is the most, even when some couldn't finish. You can start one again on ${renewsOn(month)}. Until then, use Send to a person.`;
  /** What is left as the request has it: the smaller of the month's builds and its starts. */
  async function allowanceOf(kv: RequestKv, month: string): Promise<BigAllowance> {
    const [used, starts] = [await usedIn(kv, month), await startsIn(kv, month)];
    const builds = Math.max(0, settings.perMonth - used);
    const left = Math.min(builds, Math.max(0, startsAtMost - starts));
    const short = left === builds ? {} : left === 0 ? { stopped: stopped(month) } : { fewer: true as const };
    return { perMonth: settings.perMonth, left, renews: renewsOn(month), ...short };
  }
  const reply = (status: number, body: BigAnswer): Reply => ({ status, body });
  const no = (status: number, message: string) => reply(status, { ok: false, message });
  const spent = (month: string): string => (settings.perMonth === 1 ? `You have used this month's build. It renews on ${renewsOn(month)}.` : `You have used all ${settings.perMonth} of this month's builds. They renew on ${renewsOn(month)}.`);

  const runOf = async (kv: Pick<RequestKv, "get">, key: string): Promise<Run | null> => readRun(await kv.get(`bigrun:${key}`, "json"));
  const saveRun = (kv: RequestKv, key: string, run: Run): Promise<void> => kv.put(`bigrun:${key}`, JSON.stringify(run), { expirationTtl: RUN_TTL });
  /** Puts a build's line in the timer's list, or takes it out (`entry` null). Written only when it changes. */
  async function list(kv: RequestKv, id: string, entry: Entry | null): Promise<void> {
    const before = readEntries(await kv.get(RUNS_KEY, "json"));
    const after = [...before.filter((other) => other.id !== id), ...(entry ? [entry] : [])];
    if (after.length === before.length && before.every((other) => after.some((one) => one.id === other.id && one.rests === other.rests))) return;
    if (after.length === 0) await kv.delete(RUNS_KEY);
    else await kv.put(RUNS_KEY, JSON.stringify(after), { expirationTtl: RUN_TTL });
  }

  const lineOf = (run: Run): string => (run.state === "ready" && run.changed ? READY_CHANGED : BIG_LINES[run.state]);
  /** ready: the preview's link and its commit, which Accept sends back. */
  const shownOf = (run: Run) => (run.state === "ready" && run.previewUrl ? { previewUrl: run.previewUrl, ...(run.head ? { head: run.head } : {}) } : {});
  /** What the owner reads about a build as last known, and nothing once an ended one has been read. */
  function now(run: Run | null): BigNow | null {
    if (!run || (run.done && run.seen === true)) return null;
    if (!run.done) return { state: run.state, message: lineOf(run), ...shownOf(run) };
    if (run.end === "failed") return { state: "failed", message: run.ready ? FAILED_COUNTED : BIG_LINES.failed };
    if (run.end === "live") return { state: "live", message: LIVE };
    if (run.end === "accepted" && run.after) return { state: "accepted", message: run.after === "held" ? HELD : ACCEPTED_LIVE };
    return null;
  }

  /** Asks the runner where a build is and writes down what changed: the one place a build moves, for the owner's look and the timer's. */
  async function look(kv: RequestKv, key: string, run: Run): Promise<Reply> {
    const left = await allowanceOf(kv, run.month);
    let found: BigStatus;
    try {
      found = await live.runner.status(run.id);
    } catch {
      log("big_status_failed");
      return no(502, "Couldn't check on the build just now. It is still going; try again in a moment.");
    }
    const mail: Entry | null = found.again ? { id: run.id, owner: key, rests: true } : null;
    if (found.state === "live" || found.state === "dropped") {
      const ended: Run = { ...run, done: true, end: found.state, ...(found.state === "dropped" ? { seen: true } : {}) };
      await saveRun(kv, key, ended);
      await list(kv, run.id, mail);
      const said = now(ended);
      return reply(200, { ok: true, state: said?.state ?? "none", message: said?.message ?? DROPPED, bigBuild: left });
    }
    const state = BIG_STATES.find((name) => name === found.state);
    if (state === undefined) return no(502, "Couldn't check on the build just now. It is still going; try again in a moment.");
    const link = state === "ready" ? safePreviewUrl(found.previewUrl) : null;
    if (state === "failed" || (state === "ready" && link === null)) {
      // A build that fails before the runner said ready gives its count back (a ready answer whose link cannot be shown never counts as ready); one that fails after ready keeps it.
      if (state === "ready") await live.runner.drop(run.id).catch(() => undefined);
      const ended: Run = { ...run, state: "failed", done: true, end: "failed" };
      await saveRun(kv, key, ended);
      await list(kv, run.id, mail);
      if (!run.ready) await kv.put(`bigcount:${run.month}`, String(Math.max(0, (await usedIn(kv, run.month)) - 1)), { expirationTtl: COUNT_TTL });
      return reply(200, { ok: true, state: "failed", message: now(ended)?.message ?? BIG_LINES.failed, bigBuild: await allowanceOf(kv, run.month) });
    }
    const head = state === "ready" ? found.head : undefined;
    const next: Run = { ...run, state, ready: run.ready || state === "ready", ...(link ? { previewUrl: link } : {}), ...(head ? { head, changed: run.changed === true || (run.head !== undefined && run.head !== head) } : {}) };
    if (next.state !== run.state || next.head !== run.head || next.ready !== run.ready || next.previewUrl !== run.previewUrl) await saveRun(kv, key, next);
    // A ready build waits for its owner: the timer leaves it alone, unless an email is still to go.
    await list(kv, run.id, { id: run.id, owner: key, ...(state === "ready" && !found.again ? { rests: true } : {}) });
    return reply(200, { ok: true, state, message: lineOf(next), ...shownOf(next), bigBuild: left });
  }

  async function start(owner: Owner) {
    let started: string | undefined;
    const result = await within(async (kv) => {
      const key = await ownerKey(owner.email);
      const month = monthNow();
      const current = await runOf(kv, key);
      if (current && !current.done) return no(409, "You already have a build. Accept or drop it first.");
      if (readEntries(await kv.get(RUNS_KEY, "json")).some((entry) => !entry.rests && entry.owner !== key)) return no(409, "Another build on this site is still going. Try again when it is ready.");
      const held = await kv.get(`askout:${key}`, "json");
      // `build` marks an ask that needs something new built; one that needs accounts or an outside system is a person's to do.
      if (!isObject(held) || held.build !== true || typeof held.ask !== "string" || typeof held.page !== "string") return no(400, "There is nothing to build. Ask again first.");
      const used = await usedIn(kv, month);
      if (used >= settings.perMonth) return no(429, spent(month));
      const starts = await startsIn(kv, month);
      if (starts >= startsAtMost) return no(429, stopped(month));
      if (!(await live.runner.ready.fresh(kv))) return reply(409, { ok: false, gone: true, message: GONE });
      const understood = Array.isArray(held.understood) ? held.understood.filter((line): line is string => typeof line === "string") : [];
      const needs = typeof held.needs === "string" ? held.needs : "";
      let id: string;
      try {
        // The count is held with the run and written once, below, only after the runner has accepted the build; a start that fails costs nothing.
        id = (await live.runner.start({ owner, page: held.page, ask: held.ask, understood, needs })).id;
      } catch {
        log("big_start_failed");
        return no(502, "Couldn't start the build. Nothing was changed and it wasn't counted.");
      }
      if (typeof id !== "string" || id === "") return no(502, "Couldn't start the build. Nothing was changed and it wasn't counted.");
      started = id;
      await kv.put(`bigcount:${month}`, String(used + 1), { expirationTtl: COUNT_TTL });
      await kv.put(`bigtries:${month}`, String(starts + 1), { expirationTtl: COUNT_TTL });
      await saveRun(kv, key, { id, month, page: held.page, state: "queued", ready: false, done: false });
      await list(kv, id, { id, owner: key });
      await kv.delete(`askout:${key}`);
      return reply(200, { ok: true, state: "queued", message: BIG_LINES.queued, bigBuild: await allowanceOf(kv, month) });
    });
    // A build nobody has on record could never be accepted or dropped: it is stopped.
    if (result.status === 503 && started !== undefined) await live.runner.drop(started).catch(() => log("big_start_orphan"));
    return result;
  }

  async function status(owner: Owner) {
    return within(async (kv) => {
      const key = await ownerKey(owner.email);
      const run = await runOf(kv, key);
      if (!run) return reply(200, { ok: true, state: "none", message: NONE });
      if (!run.done) return look(kv, key, run);
      const said = now(run);
      return reply(200, { ok: true, state: said?.state ?? "none", message: said?.message ?? NONE, bigBuild: await allowanceOf(kv, run.month) });
    });
  }

  /** A build's end after Accept: what the owner reads, and what is left for the timer. */
  async function accepted(kv: RequestKv, key: string, run: Run, state: AcceptResult["state"]): Promise<Reply> {
    const bigBuild = await allowanceOf(kv, run.month);
    if (state === "moved") {
      await saveRun(kv, key, { ...run, state: "checks" });
      await list(kv, run.id, { id: run.id, owner: key });
      return reply(409, { ok: false, state: "checks", message: MOVED, bigBuild });
    }
    if (state === "failed" || state === "dropped") {
      await saveRun(kv, key, { ...run, state: "failed", done: true, end: state, ...(state === "dropped" ? { seen: true } : {}) });
      await list(kv, run.id, null);
      return reply(200, { ok: true, state: state === "failed" ? "failed" : "none", message: state === "failed" ? FAILED_COUNTED : DROPPED, bigBuild });
    }
    const after = state === "waiting" || state === "held" ? { after: state } : {};
    await saveRun(kv, key, { ...run, done: true, end: "accepted", ...after });
    // The timer looks once more: at the merge still to come, or at the email about this.
    await list(kv, run.id, { id: run.id, owner: key, rests: true });
    const message = { accepted: settings.selfServe ? ACCEPTED_LIVE : ACCEPTED_REVIEW, waiting: ACCEPTED_LIVE, merged: ACCEPTED_NOW, held: HELD }[state];
    return reply(200, { ok: true, state: "none", message, bigBuild });
  }

  async function finish(owner: Owner, act: "accept" | "drop", head?: unknown) {
    return within(async (kv) => {
      const key = await ownerKey(owner.email);
      const run = await runOf(kv, key);
      if (act === "drop" && run?.done && now(run)) {
        await saveRun(kv, key, { ...run, seen: true });
        return reply(200, { ok: true, state: "none", message: NONE, bigBuild: await allowanceOf(kv, run.month) });
      }
      if (!run || run.done) return no(400, act === "accept" ? "There is no build to accept." : "There is no build to drop.");
      if (act === "accept" && run.state !== "ready") return no(409, "That build isn't ready yet.");
      try {
        if (act === "accept") return await accepted(kv, key, run, (await live.runner.accept(run.id, typeof head === "string" ? head : undefined))?.state ?? "accepted");
        const dropped = await live.runner.drop(run.id);
        const ended: Run = dropped?.state === "live" ? { ...run, done: true, end: "live" } : { ...run, done: true, end: "dropped" };
        await saveRun(kv, key, ended);
        await list(kv, run.id, null);
        const said = now(ended);
        return reply(200, { ok: true, state: said?.state ?? "none", message: said?.message ?? DROPPED, bigBuild: await allowanceOf(kv, run.month) });
      } catch {
        log(`big_${act}_failed`);
        return no(502, act === "accept" ? "Couldn't accept it just now. Nothing was changed. Try again." : "Couldn't drop it just now. Nothing was changed on your site. Try again.");
      }
    });
  }

  /** One build of the timer's list. */
  async function tend(kv: RequestKv, entry: Entry): Promise<void> {
    const run = await runOf(kv, entry.owner);
    // The owner has another build by now, or this one's record ran out.
    if (!run || run.id !== entry.id) return list(kv, entry.id, null);
    if (!run.done) {
      // Ready, and told: nothing moves until its owner does.
      if (!entry.rests) await look(kv, entry.owner, run);
      return;
    }
    if (run.end === "accepted" && run.after === "waiting") {
      const state = (await live.runner.accept(run.id))?.state ?? "accepted";
      if (state === "waiting") return;
      // Its email is looked at on the next tick.
      await saveRun(kv, entry.owner, state === "merged" || state === "accepted" ? { ...run, after: undefined, seen: true } : { ...run, after: "held" });
      return;
    }
    // It has ended, and only an email is left.
    if (!(await live.runner.status(run.id)).again) await list(kv, entry.id, null);
  }

  async function advance(): Promise<void> {
    const buffer = new RequestKv(live.kv);
    for (const entry of readEntries(await buffer.get(RUNS_KEY, "json"))) {
      try {
        await tend(buffer, entry);
      } catch {
        log("big_advance_failed");
      }
    }
    await buffer.flush().catch(() => log("big_save_failed"));
  }

  async function allowance() {
    const kv = new RequestKv(live.kv);
    const ready = await live.runner.ready.known(kv);
    await kv.flush().catch(() => log("big_save_failed"));
    return ready ? allowanceOf(kv, monthNow()) : null;
  }

  return {
    allowance,
    current: async (owner) => now(await runOf(new RequestKv(live.kv), await ownerKey(owner.email))),
    start,
    status,
    accept: (owner, head) => finish(owner, "accept", head),
    drop: (owner) => finish(owner, "drop"),
    advance,
  };
}
