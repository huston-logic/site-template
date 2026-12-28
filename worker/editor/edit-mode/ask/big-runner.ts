// The real runner of a big build (design 2026-12-27, section 9, on 2026-12-13-edit-mode-big-asks-design.md, B1 to B9): one issue starts the
// repository's own workflow, which writes the section on a branch; everything after that is decided here. The editor checks the branch
// against the fence, opens the pull request itself (so every required check starts), checks the fence again at the exact head before it
// says ready, and merges nothing but that head. It works through the editor's GitHub App and needs no permission it does not have.
// Its record of a build is one KV key, written at most once a call. The owner's words go into the issue as data (big-issue.ts), never
// into a log, a key or a pull request's body.
import { pathForFile } from "../../../../src/blocks/schema.ts";
import type { EditorConfig } from "../../../config.ts";
import { log } from "../../../env.ts";
import type { BigMail, BigNotify } from "../../big-email.ts";
import { GitHubError, type CheckRun, type GitHub, type Pull } from "../../github.ts";
import { isObject } from "../../json.ts";
import { ownerKey } from "../../owner-id.ts";
import { FAILED } from "../../status.ts";
import { readEntries, RUNS_KEY, type AcceptResult, type BigBuildRunner, type BigStatus } from "./big-build.ts";
import { BIG_ASK_FENCE, fenceProblems } from "./big-fence.ts";
import { ISSUE_TITLE, issueBody, pullText, pullTitle } from "./big-issue.ts";
import { createBigReady, REVIEW_CHECK, SCOPE_CHECK } from "./big-ready.ts";

export const BIG_LABELS = { ask: "big-ask", running: "big-ask-running", built: "big-ask-built", failed: "big-ask-failed", dropped: "big-ask-dropped", accepted: "owner-accepted" } as const;
export const BUILD_BRANCH = (issue: number | string): string => `build/ask-${issue}`;

/** What must be green before a build is ready (`editor.requiredChecks`): the ruleset's own, CodeQL's and the design review. */
export const DEFAULT_REQUIRED_CHECKS = ["check", "a11y", "lighthouse", "dependency-review", "CodeQL", "design-review"] as const;
/** With `selfServe` on nobody looks before the merge, so the repository's own copy of the fence must have passed too. */
export const SELF_SERVE_CHECK = SCOPE_CHECK;

/** No big-ask-running label this long after the start, with nothing in the way: GitHub never started the workflow. */
export const START_MINUTES = 10;
/** No big-ask-built label this long after the start: the workflow never ran, or never ended. */
export const BUILD_MINUTES = 60;
/** Checks and preview not all there this long after the pull request opened. */
export const CHECK_MINUTES = 120;
/** An accepted build the rules still do not let in this long after the owner accepted it. */
export const MERGE_MINUTES = 60;
/** An email that failed is tried again for as long as Resend remembers its key. */
const MAIL_MINUTES = 24 * 60;
export const BIG_RECORD_TTL = 90 * 86_400;

const PHASES = ["building", "checks", "ready", "accepted", "held", "live", "failed", "dropped"] as const;
type Phase = (typeof PHASES)[number];

interface Rec {
  phase: Phase;
  /** The workflow has labelled the issue as running. */
  running?: boolean;
  /** The first words of the ask, plain (pullTitle), for the emails. */
  title: string;
  owner: string;
  issueUrl: string;
  startedAt: string;
  pull?: number;
  pullUrl?: string;
  openedAt?: string;
  /** The exact commit that was ready. */
  head?: string;
  /** The page of the preview the section is on. */
  path?: string;
  /** It has been ready once: a failure from then on keeps the month's count. */
  wasReady?: boolean;
  acceptedAt?: string;
  next?: "review" | "merged" | "waiting";
  reasons?: string[];
  /** When this phase began, and its emails that have not gone. */
  since: string;
  unsent?: BigMail[];
}

const recordKey = (id: string): string => `bigbuild:${id}`;
/** There for as long as a build dropped while it was being written may still be running on GitHub, where one at a time runs. */
const BUSY_KEY = "bigbusy";
const NOT_STARTED = "GitHub did not start the build. Check the variables BIG_ASKS and EDITOR_BOT_LOGIN and that big-ask.yml is on main. Then run big-ask-ready under Actions: the offer stays hidden until it passes again.";
const isPhase = (value: unknown): value is Phase => PHASES.some((phase) => phase === value);
const PASSED = (run: CheckRun): boolean => run.status === "completed" && (run.conclusion === "success" || (run.conclusion === "neutral" && run.name === "CodeQL"));
const BROKEN = (run: CheckRun): boolean => run.status === "completed" && run.conclusion !== null && [...FAILED, "startup_failure", "stale"].includes(run.conclusion);

export interface BigRunnerDeps {
  github: GitHub;
  config: EditorConfig;
  kv: KVNamespace;
  now: () => Date;
  selfServe: boolean;
  fetch?: typeof fetch;
  /** Sends one email (big-email.ts). Absent: none is sent. */
  notify?: BigNotify;
}

export function createBigRunner({ github, config, kv, now, selfServe, fetch: given, notify }: BigRunnerDeps): BigBuildRunner {
  const doFetch = given ?? fetch;
  const required = [...new Set([...(config.requiredChecks ?? DEFAULT_REQUIRED_CHECKS), ...(selfServe ? [SELF_SERVE_CHECK] : [])])];
  // `ignoredChecks` is for an owner's ordinary change. On a build's branch change-scope reads the code the build wrote (check-change-scope.mjs
  // --big-ask), so it always counts here.
  const readsBuilds = (name: string): boolean => name === "change-scope" || name.startsWith("change-scope:") || name.startsWith("change-scope ");
  const ignored = (name: string): boolean => !readsBuilds(name) && config.ignoredChecks.some((entry) => name === entry || name.startsWith(`${entry}:`) || name.startsWith(`${entry} `));
  const ready = createBigReady({ github, now, review: required.includes(REVIEW_CHECK), scope: required.includes(SCOPE_CHECK) });
  const minutesSince = (iso: string | undefined): number => (iso === undefined ? 0 : (now().getTime() - Date.parse(iso)) / 60_000);
  const previewOrigin = (id: string): string => `https://build-ask-${id}-${config.workerName}.${config.workersSubdomain}.workers.dev`;
  const previewUrl = (id: string, rec: Rec): string => `${previewOrigin(id)}${rec.path ?? "/"}`;

  async function load(id: string): Promise<Rec> {
    const value = /^[1-9]\d{0,9}$/.test(id) ? await kv.get(recordKey(id), "json") : null;
    if (!isObject(value) || !isPhase(value.phase) || typeof value.startedAt !== "string" || typeof value.owner !== "string") throw new Error("There is no such build.");
    return value as unknown as Rec;
  }
  const save = (id: string, rec: Rec): Promise<void> => kv.put(recordKey(id), JSON.stringify(rec), { expirationTtl: BIG_RECORD_TTL });

  /** Sends these emails and answers the ones that did not go. */
  async function mail(id: string, rec: Rec, kinds: readonly BigMail[]): Promise<BigMail[]> {
    const left: BigMail[] = [];
    if (!notify) return left;
    for (const kind of kinds) {
      const sent = await notify(kind, {
        build: id,
        owner: rec.owner,
        title: rec.title,
        issueUrl: rec.issueUrl,
        ...(rec.pullUrl ? { pullUrl: rec.pullUrl } : {}),
        ...(rec.wasReady ? { previewUrl: previewUrl(id, rec) } : {}),
        reasons: rec.reasons ?? [],
        counted: rec.wasReady === true,
        next: rec.next ?? "review",
      }).catch(() => false);
      if (!sent) left.push(kind);
    }
    return left;
  }

  /**
   * A build moves to a phase: its emails go, then the record is written once. Were the write to fail after an email went, the next look
   * sends it again under the same key, and Resend drops it.
   */
  async function enter(id: string, rec: Rec, change: Partial<Rec> & { phase: Phase }, kinds: readonly BigMail[] = []): Promise<Rec> {
    const next: Rec = { ...rec, ...change, since: now().toISOString() };
    const unsent = await mail(id, next, kinds);
    if (unsent.length > 0) next.unsent = unsent;
    else delete next.unsent;
    await save(id, next);
    log("big_build", { build: Number(id), phase: next.phase });
    return next;
  }

  const waitsForMail = (rec: Rec): boolean => rec.unsent !== undefined && rec.unsent.length > 0 && minutesSince(rec.since) < MAIL_MINUTES;
  /** The answer for a build as recorded. `again` asks the timer to look once more though nothing will move: an email has not gone. */
  function told(id: string, rec: Rec): BigStatus {
    const again = waitsForMail(rec) ? { again: true as const } : {};
    if (rec.phase === "building") return { state: rec.running ? "building" : "queued" };
    if (rec.phase === "ready" || rec.phase === "accepted" || rec.phase === "held") return { state: "ready", previewUrl: previewUrl(id, rec), ...(rec.head ? { head: rec.head } : {}), ...again };
    return { state: rec.phase, ...again };
  }
  async function retried(id: string, rec: Rec): Promise<BigStatus> {
    if (!waitsForMail(rec)) return told(id, rec);
    const unsent = await mail(id, rec, rec.unsent ?? []);
    const next = { ...rec, unsent };
    await save(id, next);
    return told(id, next);
  }

  /** Ends a build. What it left on GitHub goes first: were GitHub to fail there, the build is as it was and the next look tries again. */
  async function fail(id: string, rec: Rec, reasons: string[], left: { pull?: Pull; branch?: boolean } = {}): Promise<Rec> {
    if (left.pull?.state === "open") await github.closePull(left.pull.number);
    if (left.branch) await github.deleteBranch(BUILD_BRANCH(id));
    await github.closeIssue(Number(id));
    return enter(id, rec, { phase: "failed", reasons }, ["failed"]);
  }

  /** Whether a commit stays inside the fence, and the page its section is on. */
  async function fence(sha: string): Promise<{ reasons: string[]; path: string }> {
    const { files, complete } = await github.changedFiles(sha);
    const problems = fenceProblems(files, complete);
    const page = files.find((file) => BIG_ASK_FENCE.page.test(file.path))?.path;
    const shown = problems.slice(0, 5).map((problem) => `${problem.path}: ${problem.reason}`);
    return {
      reasons: problems.length === 0 ? [] : ["it changed more than a build may change", ...shown, ...(problems.length > 5 ? [`and ${problems.length - 5} more`] : [])],
      path: page === undefined ? "/" : pathForFile(page),
    };
  }

  /** The checks at a commit: a broken one ends the build, and all of the required ones, with nothing else running or broken, let it on. */
  async function judge(sha: string): Promise<{ broken: string[]; green: boolean }> {
    const runs = (await github.checkRuns(sha)).filter((run) => !ignored(run.name));
    const broken = [...new Set(runs.filter(BROKEN).map((run) => run.name))];
    const passed = (name: string): boolean => runs.some((run) => run.name === name) && runs.every((run) => run.name !== name || PASSED(run));
    return { broken, green: broken.length === 0 && runs.every((run) => run.status === "completed") && required.every(passed) };
  }

  /** Whether the preview is up and was made from this very commit. */
  async function previewIs(id: string, sha: string): Promise<boolean> {
    try {
      const response = await doFetch(`${previewOrigin(id)}/site-version.json`, { signal: AbortSignal.timeout(5000), redirect: "manual" });
      const data: unknown = response.ok ? await response.json() : null;
      return isObject(data) && data.commit === sha;
    } catch {
      return false;
    }
  }

  /** Opens the pull request, or finds it when an earlier look opened it and could not write that down. */
  async function open(id: string, title: string): Promise<Pull> {
    const head = BUILD_BRANCH(id);
    try {
      return await github.openPull({ head, title: `build: ${title}`, body: pullText(Number(id)) });
    } catch (caught) {
      if (!(caught instanceof GitHubError) || caught.status !== 422) throw caught;
      const found = (await github.listPulls("open")).find((pull) => pull.headRef === head);
      if (!found) throw caught;
      return found;
    }
  }

  const byEditor = (pull: Pull): boolean => config.github.botLogin !== null && pull.author.toLowerCase() === config.github.botLogin.toLowerCase();

  /** Closed on GitHub: dropped here (the label says so, whatever this record remembers), or by someone else. */
  async function closed(id: string, rec: Rec, labels?: string[]): Promise<Rec> {
    const known = labels ?? (await github.getIssue(Number(id)))?.labels ?? [];
    if (known.includes(BIG_LABELS.dropped)) return enter(id, rec, { phase: "dropped" });
    return fail(id, rec, ["someone closed it on GitHub"]);
  }

  /** Another build has the workflow, or may have: this one waits its turn. */
  async function inTheWay(id: string): Promise<boolean> {
    return (await kv.get(BUSY_KEY, "text")) !== null || readEntries(await kv.get(RUNS_KEY, "json")).some((entry) => entry.id !== id && !entry.rests);
  }

  /** From the start to the pull request. */
  async function building(id: string, rec: Rec): Promise<Rec> {
    const issue = await github.getIssue(Number(id));
    if (issue === null || issue.state === "closed") return closed(id, rec, issue?.labels ?? []);
    if (issue.labels.includes(BIG_LABELS.failed)) return fail(id, rec, ["the build itself failed: see the big-ask run under Actions"], { branch: true });
    if (!issue.labels.includes(BIG_LABELS.built)) {
      if (minutesSince(rec.startedAt) > BUILD_MINUTES) return fail(id, rec, [`it was not built within ${BUILD_MINUTES} minutes`], { branch: true });
      if (rec.running) return rec;
      if (!issue.labels.includes(BIG_LABELS.running)) {
        if (minutesSince(rec.startedAt) <= START_MINUTES || (await inTheWay(id))) return rec;
        // The issue is closed with it, so a workflow that starts after all stops at its first step.
        const ended = await fail(id, rec, [NOT_STARTED], { branch: true });
        await ready.lost(kv).catch(() => log("big_save_failed"));
        return ended;
      }
      const next = { ...rec, running: true };
      await save(id, next);
      return next;
    }
    const sha = await github.branchHead(BUILD_BRANCH(id));
    if (sha === null) return fail(id, rec, ["it was said to be built, but its branch is not there"]);
    const { reasons, path } = await fence(sha);
    if (reasons.length > 0) return fail(id, rec, reasons, { branch: true });
    const pull = await open(id, rec.title);
    // Only a pull request of the editor's own can be undone by the owner later; another author means the editor's settings are wrong.
    if (!byEditor(pull)) return fail(id, { ...rec, pullUrl: pull.url }, ["the site editor's settings don't match its GitHub App"], { pull, branch: true });
    return enter(id, rec, { phase: "checks", pull: pull.number, pullUrl: pull.url, openedAt: pull.createdAt, path });
  }

  /** From the pull request to the preview, and again on every look while the owner has it: what is shown is what was checked. */
  async function checking(id: string, rec: Rec): Promise<Rec> {
    const pull = await github.getPull(rec.pull ?? 0);
    if (pull?.merged) return enter(id, rec, { phase: "live" });
    if (pull === null || pull.state !== "open") return closed(id, rec);
    const { broken, green } = await judge(pull.headSha);
    if (broken.length > 0) return fail(id, rec, broken.map((name) => `a check failed: ${name}`), { pull });
    if (green) {
      const { reasons, path } = await fence(pull.headSha);
      if (reasons.length > 0) return fail(id, rec, reasons, { pull, branch: true });
      if (rec.phase === "ready" && rec.head === pull.headSha) return rec;
      if (await previewIs(id, pull.headSha)) return enter(id, rec, { phase: "ready", head: pull.headSha, path, wasReady: true }, rec.wasReady ? [] : ["ready", "ready-owner"]);
    }
    if (rec.phase === "ready") return enter(id, rec, { phase: "checks", openedAt: now().toISOString() });
    if (minutesSince(rec.openedAt) > CHECK_MINUTES) return fail(id, rec, [green ? "its preview never came up" : `its checks did not all pass within ${CHECK_MINUTES} minutes`], { pull });
    return rec;
  }

  /** An accepted build that cannot go live by itself goes to a person. */
  const hold = async (id: string, rec: Rec, reasons: string[]): Promise<AcceptResult> => {
    await enter(id, rec, { phase: "held", reasons }, ["held"]);
    return { state: "held" };
  };

  return {
    ready,

    async start(input) {
      const issue = await github.openIssue({ title: ISSUE_TITLE, body: issueBody(input), labels: [] });
      const id = String(issue.number);
      try {
        const at = now().toISOString();
        await save(id, { phase: "building", title: pullTitle(input.ask).slice("build: ".length), owner: await ownerKey(input.owner.email), issueUrl: issue.url, startedAt: at, since: at });
        // On its own, and last: this label is what starts the workflow, so nothing runs that is not on record.
        await github.addLabels(issue.number, [BIG_LABELS.ask]);
      } catch (caught) {
        await github.closeIssue(issue.number).catch(() => undefined);
        throw caught;
      }
      return { id };
    },

    async status(id) {
      const rec = await load(id);
      if (rec.phase === "building") return told(id, await building(id, rec));
      if (rec.phase === "checks" || rec.phase === "ready") {
        const next = await checking(id, rec);
        return next === rec ? retried(id, rec) : told(id, next);
      }
      return retried(id, rec);
    },

    async accept(id, head) {
      const rec = await load(id);
      if (rec.phase === "live") return { state: "merged" };
      if (rec.phase === "held") return { state: "held" };
      const again = rec.phase === "accepted";
      if (again && !selfServe) return { state: "accepted" };
      // `head` is the commit whose preview the owner was shown; the timer, which only tries an accepted build again, has none.
      if (!again && (rec.phase !== "ready" || head === undefined || head !== rec.head)) return { state: "moved" };
      const pull = await github.getPull(rec.pull ?? 0);
      if (pull?.merged) {
        await enter(id, rec, { phase: "live", next: "merged" }, again ? [] : ["accepted"]);
        return { state: "merged" };
      }
      if (pull === null || pull.state !== "open") {
        if (again) return hold(id, rec, ["its pull request was closed"]);
        return { state: (await closed(id, rec)).phase === "dropped" ? "dropped" : "failed" };
      }
      // The owner said yes to one commit. Another one is not what they saw.
      if (pull.headSha !== rec.head) {
        if (again) return hold(id, rec, ["it was changed after the owner accepted it"]);
        await enter(id, rec, { phase: "checks", openedAt: now().toISOString() });
        return { state: "moved" };
      }
      if (!selfServe) {
        await github.addLabels(pull.number, [BIG_LABELS.accepted]);
        await enter(id, rec, { phase: "accepted", acceptedAt: now().toISOString(), next: "review" }, ["accepted"]);
        return { state: "accepted" };
      }
      const [{ broken, green }, { reasons }] = [await judge(pull.headSha), await fence(pull.headSha)];
      const stops = [...broken.map((name) => `a check failed: ${name}`), ...reasons];
      if (stops.length > 0) {
        if (again) return hold(id, rec, stops);
        await fail(id, rec, stops, { pull, branch: reasons.length > 0 });
        return { state: "failed" };
      }
      if (!again) await github.addLabels(pull.number, [BIG_LABELS.accepted]);
      const merged = green ? await github.mergePull(pull.number, pull.headSha) : "not_yet";
      if (merged === "merged") {
        await enter(id, rec, { phase: "live", next: "merged" }, again ? [] : ["accepted"]);
        return { state: "merged" };
      }
      if (again) {
        if (merged === "moved") return hold(id, rec, ["it was changed after the owner accepted it"]);
        if (minutesSince(rec.acceptedAt) > MERGE_MINUTES) return hold(id, rec, [`the repository's rules did not let it in within ${MERGE_MINUTES} minutes`]);
        return { state: "waiting" };
      }
      await enter(id, rec, { phase: "accepted", acceptedAt: now().toISOString(), next: "waiting" }, ["accepted"]);
      return { state: "waiting" };
    },

    async drop(id) {
      const rec = await load(id);
      if (rec.phase === "dropped" || rec.phase === "failed") return;
      const pull = rec.pull === undefined ? null : await github.getPull(rec.pull);
      if (rec.phase === "live" || pull?.merged) return { state: "live" };
      // The issue first: the workflow looks at it before it pushes, so a build still being written stops there.
      await github.addLabels(Number(id), [BIG_LABELS.dropped]);
      await github.closeIssue(Number(id));
      if (pull?.state === "open") await github.closePull(pull.number);
      await github.deleteBranch(BUILD_BRANCH(id));
      if (rec.phase === "building") await kv.put(BUSY_KEY, id, { expirationTtl: BUILD_MINUTES * 60 });
      await enter(id, rec, { phase: "dropped" });
    },
  };
}
