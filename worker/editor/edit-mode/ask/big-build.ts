// Big builds (docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md, B9): a big ask built as a preview the owner accepts or drops.
// This file is the thin, switched-off front: the BigBuildRunner interface, a scripted mock runner (used by every test and by no site), and
// the desk that counts the month's builds in EDITOR_KV and answers the four routes. The real runner (issue, label, pull request and
// checks through the editor's GitHub App) is not built here, and production injects none, so every route is a 404 until one exists.
// The owner's words go to the runner as data only; the desk never puts them in a log, a key or an answer.
import { log } from "../../../env.ts";
import { isObject } from "../../json.ts";
import { ownerKey } from "../../owner-id.ts";
import type { Owner } from "../../types.ts";
import { BIG_STATES, type BigAnswer, type BigAsksSettings, type BigState } from "./contract.ts";
import { monthStamp } from "./meter.ts";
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
  state: BigState;
  /** ready: where the preview is. The desk accepts only an https address. */
  previewUrl?: string;
  message?: string;
}

/** accept and drop must be safe to repeat for the same id (a retry after a failed save): a second call is a no-op success. */
export interface BigBuildRunner {
  start(input: BigStartInput): Promise<{ id: string }>;
  status(id: string): Promise<BigStatus>;
  accept(id: string): Promise<void>;
  drop(id: string): Promise<void>;
}

export interface MockRunnerOptions {
  /** The states `status` walks through, one per call; the last repeats. Default: building, checks, ready. */
  script?: BigStatus[];
  /** `start` throws. */
  failStart?: boolean;
  /** `accept` and `drop` throw. */
  failAct?: boolean;
}

export interface MockRunner extends BigBuildRunner {
  /** Every call, in order, as "start", "status:<id>", "accept:<id>" or "drop:<id>". */
  calls: string[];
  /** What each start was given. */
  started: BigStartInput[];
  /** Replaces the status script and starts it again. */
  script(states: BigStatus[]): void;
}

export const MOCK_PREVIEW_URL = "https://preview.example.test/build-ask-1";

/** A runner that walks a script of states and touches nothing. */
export function mockRunner(options: MockRunnerOptions = {}): MockRunner {
  let states: BigStatus[] = options.script ?? [{ state: "building" }, { state: "checks" }, { state: "ready", previewUrl: MOCK_PREVIEW_URL }];
  let at = 0;
  let count = 0;
  const calls: string[] = [];
  const started: BigStartInput[] = [];
  /** accept and drop are safe to repeat: a second one for a build already accepted or dropped is a no-op success. */
  const acted = new Set<string>();
  return {
    calls,
    started,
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
      return found;
    },
    async accept(id) {
      calls.push(`accept:${id}`);
      if (acted.has(id)) return;
      if (options.failAct) throw new Error("mock accept failed");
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

/** The progress lines the owner reads (B9). */
export const BIG_LINES: Record<BigState, string> = {
  queued: "Queued",
  building: "Building",
  checks: "Checks running",
  ready: "Ready: open the preview",
  failed: "Couldn't finish: nothing was changed",
};
const DROPPED = "Dropped. Nothing changed on your site.";
const ACCEPTED_REVIEW = "Sent to Huston Logic for a final look";
const ACCEPTED_LIVE = "Will go live once every check passes";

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

const COUNT_TTL = 400 * 86_400;
const RUN_TTL = 7 * 86_400;

interface Run {
  id: string;
  month: string;
  page: string;
  /** The runner has reported ready: from then on a failure is not given back. */
  ready: boolean;
  /** The build has ended: accepted, dropped or failed. */
  done: boolean;
  end?: "accepted" | "dropped" | "failed";
}

function readRun(value: unknown): Run | null {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.month !== "string" || typeof value.page !== "string") return null;
  const end = value.end === "accepted" || value.end === "dropped" || value.end === "failed" ? value.end : undefined;
  return { id: value.id, month: value.month, page: value.page, ready: value.ready === true, done: value.done === true, ...(end ? { end } : {}) };
}

const whole = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

export interface BigDeskDeps {
  kv: KVNamespace;
  runner: BigBuildRunner;
  settings: BigAsksSettings;
  timeZone: string;
  now: () => Date;
}

export interface BigDesk {
  /** The month's allowance, for the say-back of a big ask. Reads only. */
  allowance(): Promise<{ perMonth: number; left: number; renews: string }>;
  start(owner: Owner): Promise<{ status: number; body: BigAnswer }>;
  status(owner: Owner): Promise<{ status: number; body: BigAnswer }>;
  accept(owner: Owner): Promise<{ status: number; body: BigAnswer }>;
  drop(owner: Owner): Promise<{ status: number; body: BigAnswer }>;
}

/** The big build desk, or undefined while `perMonth` is 0 or no runner was injected. */
export function createBigDesk(deps: BigDeskDeps | (Omit<BigDeskDeps, "runner"> & { runner?: BigBuildRunner | undefined })): BigDesk | undefined {
  const { runner } = deps;
  if (!runner || deps.settings.perMonth < 1) return undefined;
  const { settings } = deps;
  const live: BigDeskDeps = { ...deps, runner };

  /**
   * One request, one buffer: each key is written once, at the end, whether the request answered or threw. A write that fails at the end
   * answers "try again": accept and drop are safe to repeat, so the retry finds the run as it was.
   */
  async function within(run: (kv: RequestKv) => Promise<{ status: number; body: BigAnswer }>): Promise<{ status: number; body: BigAnswer }> {
    const buffer = new RequestKv(live.kv);
    let result: { status: number; body: BigAnswer };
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
      return { status: 503, body: { ok: false, message: "Couldn't save that just now. Try again in a moment." } };
    }
    return result;
  }

  const monthNow = (): string => monthStamp(live.now(), live.timeZone).month;
  const usedIn = async (kv: RequestKv, month: string): Promise<number> => whole(await kv.get(`bigcount:${month}`, "text").then((raw) => (typeof raw === "string" ? Number(raw) : 0)));
  const renewsOn = (month: string): string => {
    const [year, number] = month.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric" }).format(new Date(Date.UTC(year ?? 1970, number ?? 1, 1)));
  };
  const allowanceFor = (month: string, used: number) => ({ perMonth: settings.perMonth, left: Math.max(0, settings.perMonth - used), renews: renewsOn(month) });
  const allowanceOf = async (kv: RequestKv, month: string) => allowanceFor(month, await usedIn(kv, month));
  const reply = (status: number, body: BigAnswer) => ({ status, body });
  const no = (status: number, message: string) => reply(status, { ok: false, message });

  async function start(owner: Owner) {
    return within(async (kv) => {
      const key = await ownerKey(owner.email);
      const month = monthNow();
      const current = readRun(await kv.get(`bigrun:${key}`, "json"));
      if (current && !current.done) return no(409, "A big build is already running. Accept or drop it first.");
      const held = await kv.get(`askout:${key}`, "json");
      if (!isObject(held) || typeof held.ask !== "string" || typeof held.page !== "string") return no(400, "There is nothing to build. Ask again first.");
      const used = await usedIn(kv, month);
      if (used >= settings.perMonth) return no(429, `You have used all ${settings.perMonth} big builds this month. They renew on ${renewsOn(month)}.`);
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
      await kv.put(`bigcount:${month}`, String(used + 1), { expirationTtl: COUNT_TTL });
      await kv.put(`bigrun:${key}`, JSON.stringify({ id, month, page: held.page, ready: false, done: false } satisfies Run), { expirationTtl: RUN_TTL });
      await kv.delete(`askout:${key}`);
      return reply(200, { ok: true, state: "queued", message: BIG_LINES.queued, bigBuild: allowanceFor(month, used + 1) });
    });
  }

  async function status(owner: Owner) {
    return within(async (kv) => {
      const key = await ownerKey(owner.email);
      const run = readRun(await kv.get(`bigrun:${key}`, "json"));
      if (!run) return reply(200, { ok: true, state: "none", message: "There is no big build in progress." });
      const left = await allowanceOf(kv, run.month);
      if (run.done) {
        return reply(200, { ok: true, state: run.end === "failed" ? "failed" : "none", message: run.end === "failed" ? BIG_LINES.failed : "That build is finished.", bigBuild: left });
      }
      let found: BigStatus;
      try {
        found = await live.runner.status(run.id);
      } catch {
        log("big_status_failed");
        return no(502, "Couldn't check on the build just now. It is still going; try again in a moment.");
      }
      if (!BIG_STATES.includes(found.state)) return no(502, "Couldn't check on the build just now. It is still going; try again in a moment.");
      const link = found.state === "ready" ? safePreviewUrl(found.previewUrl) : null;
      if (found.state === "failed" || (found.state === "ready" && link === null)) {
        // A build that fails before the runner said ready gives its count back (a ready answer whose link cannot be shown never counts as ready); one that fails after ready keeps it.
        if (found.state === "ready") await live.runner.drop(run.id).catch(() => undefined);
        await kv.put(`bigrun:${key}`, JSON.stringify({ ...run, done: true, end: "failed" } satisfies Run), { expirationTtl: RUN_TTL });
        let used = await usedIn(kv, run.month);
        if (!run.ready) {
          used = Math.max(0, used - 1);
          await kv.put(`bigcount:${run.month}`, String(used), { expirationTtl: COUNT_TTL });
        }
        return reply(200, { ok: true, state: "failed", message: BIG_LINES.failed, bigBuild: allowanceFor(run.month, used) });
      }
      if (found.state === "ready" && !run.ready) await kv.put(`bigrun:${key}`, JSON.stringify({ ...run, ready: true } satisfies Run), { expirationTtl: RUN_TTL });
      return reply(200, { ok: true, state: found.state, message: BIG_LINES[found.state], ...(link ? { previewUrl: link } : {}), bigBuild: left });
    });
  }

  async function finish(owner: Owner, act: "accept" | "drop") {
    return within(async (kv) => {
      const key = await ownerKey(owner.email);
      const run = readRun(await kv.get(`bigrun:${key}`, "json"));
      if (!run || run.done) return no(400, act === "accept" ? "There is no build to accept." : "There is no build to drop.");
      if (act === "accept" && !run.ready) return no(409, "That build isn't ready yet.");
      try {
        if (act === "accept") await live.runner.accept(run.id);
        else await live.runner.drop(run.id);
      } catch {
        log(`big_${act}_failed`);
        return no(502, act === "accept" ? "Couldn't accept it just now. Nothing was changed. Try again." : "Couldn't drop it just now. Nothing was changed on your site. Try again.");
      }
      await kv.put(`bigrun:${key}`, JSON.stringify({ ...run, done: true, end: act === "accept" ? "accepted" : "dropped" } satisfies Run), { expirationTtl: RUN_TTL });
      const bigBuild = await allowanceOf(kv, run.month);
      return reply(200, { ok: true, state: "none", message: act === "drop" ? DROPPED : settings.selfServe ? ACCEPTED_LIVE : ACCEPTED_REVIEW, bigBuild });
    });
  }

  return {
    allowance: () => allowanceOf(new RequestKv(live.kv), monthNow()),
    start,
    status,
    accept: (owner) => finish(owner, "accept"),
    drop: (owner) => finish(owner, "drop"),
  };
}
