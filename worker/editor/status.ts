import type { EditorConfig } from "../config.ts";
import type { CheckRun, GitHub, Pull } from "./github.ts";
import type { AssetsLike } from "./types.ts";
import type { ChangeState, ChangeView } from "./views.ts";
import { AGENCY_NAME } from "./words.ts";

/** Where an editor change stands: checking, stuck, going live, live or stopped. Never says live without proof. */

export const BRANCH_PREFIX = "change/owner-";
export const FAILED = ["failure", "timed_out", "cancelled", "action_required"];
const SLOW_MINUTES = 30;
/** A live time is only a measurement when the first look came this soon after the merge. */
const MEASURED_MINUTES = 60;
/** An open change that shows no check at all after this long has no required checks to wait for. */
const NO_CHECKS_MINUTES = 30;
export const NO_CHECKS = "required checks missing";
/** A check still not finished this long after publishing never will. */
const UNFINISHED_MINUTES = 45;
/** Every check green and the pull request still open this long after the last one finished: it will not merge on its own. */
const UNMERGED_MINUTES = 15;
/** Set before the editor closes a pull request itself (the owner's withdrawal, or a publish it stopped), so it is not read as someone else's doing. */
export const withdrawnKey = (change: number): string => `withdrawn:${change}`;

export type { ChangeState };
export type ChangeStatus = ChangeView;

export const isEditorPull = (pull: Pull, config: EditorConfig): boolean => {
  const bot = config.github.botLogin;
  return pull.headRef.startsWith(BRANCH_PREFIX) && bot !== null && pull.author.toLowerCase() === bot.toLowerCase();
};

/** The branch of a build ("Build it for me", ask/big-runner.ts), which the editor's App opens a pull request from. */
export const BUILD_PREFIX = "build/ask-";
/**
 * A build that has been merged: from then on it is a change like any other, to be shown and undone. Until then it is not one: it is
 * never the change in flight and never keeps an owner from publishing.
 */
export const isMergedBuild = (pull: Pull, config: EditorConfig): boolean => {
  const bot = config.github.botLogin;
  return pull.merged && pull.headRef.startsWith(BUILD_PREFIX) && bot !== null && pull.author.toLowerCase() === bot.toLowerCase();
};
/** The editor's changes and the builds that were merged, newest first: one still being checked, then by when each landed. One list call. */
export async function changePulls(github: GitHub, config: EditorConfig): Promise<Pull[]> {
  const landed = (pull: Pull): number => (pull.state === "open" ? Infinity : Date.parse(pull.mergedAt ?? pull.createdAt));
  const pulls = (await github.listPulls("all")).filter((pull) => isEditorPull(pull, config) || isMergedBuild(pull, config)).sort((a, b) => b.number - a.number);
  return pulls.some((pull) => isMergedBuild(pull, config)) ? pulls.sort((a, b) => landed(b) - landed(a) || b.number - a.number) : pulls;
}

/** The editor's own pull requests, newest first: every open one, or the newest 100 of any state. */
export async function editorPulls(github: GitHub, config: EditorConfig, state: "open" | "all"): Promise<Pull[]> {
  return (await github.listPulls(state)).filter((pull) => isEditorPull(pull, config)).sort((a, b) => b.number - a.number);
}

export const changeTitle = (pull: Pull): string => pull.title.replace(/^(?:change|build): /, "");

/** The deployed site's commit, read once per call through the ASSETS binding; null when it cannot be read or is not named. */
export function deployedReader(assets: AssetsLike, siteUrl: string): () => Promise<string | null> {
  let cached: Promise<string | null> | undefined;
  const read = async (): Promise<string | null> => {
    try {
      const response = await assets.fetch(new Request(`${siteUrl}/site-version.json`));
      if (!response.ok) return null;
      const data: unknown = await response.json();
      const commit = typeof data === "object" && data !== null && "commit" in data ? data.commit : null;
      return typeof commit === "string" && commit !== "" ? commit : null;
    } catch {
      return null;
    }
  };
  return () => (cached ??= read());
}

const minutesBetween = (from: string, to: string): number => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));
const utcTime = (iso: string): string => `${iso.slice(0, 16).replace("T", " ")} UTC`;
const SLOW_NOTE = ` This is taking longer than usual. ${AGENCY_NAME} can see it.`;

export function statusLine(status: ChangeStatus): string {
  const n = status.change;
  switch (status.state) {
    case "checking":
      return `Change ${n} is being checked. It is not live yet.`;
    case "stuck":
      return `Change ${n} is stuck (${(status.reasons ?? []).join("; ")}). It is not live, and nothing is needed from you.${status.told === true ? ` ${AGENCY_NAME} has been told.` : ""}`;
    case "going live":
      return `Change ${n} passed its checks and is being published. ${status.unconfirmed ? "I can't confirm it is live yet." : "It is not live yet."}${status.slow ? SLOW_NOTE : ""}`;
    case "live":
      return status.minutesToLive !== undefined
        ? `Change ${n} is live. It went live ${status.minutesToLive} minutes after it was published.`
        : `Change ${n} is live (confirmed ${utcTime(status.liveAt ?? "")}).`;
    case "stopped":
      return `Change ${n} was stopped before it went live. Nothing changed on the site.`;
    case "unknown":
      return `Change ${n}: Status unavailable right now.`;
  }
}

export interface StatusReaderDeps {
  config: EditorConfig;
  github: GitHub;
  kv: KVNamespace;
  now: () => Date;
}

export function createStatusReader({ config, github, kv, now }: StatusReaderDeps) {
  const ignored = (name: string): boolean => config.ignoredChecks.some((entry) => name === entry || name.startsWith(`${entry}:`) || name.startsWith(`${entry} `));

  /** An open pull request: still being checked, or stopped for one of the reasons that mean it will not merge on its own. */
  function openState(pull: Pull, runs: CheckRun[]): Pick<ChangeStatus, "state" | "failedChecks" | "reasons" | "checkUrl"> {
    const at = now().toISOString();
    const age = minutesBetween(pull.createdAt, at);
    const failed = runs.filter((run) => run.status === "completed" && run.conclusion !== null && FAILED.includes(run.conclusion));
    const unfinished = age > UNFINISHED_MINUTES ? runs.filter((run) => run.status !== "completed") : [];
    const stopped = [...failed.map((run) => ({ run, why: `a check failed: ${run.name}` })), ...unfinished.map((run) => ({ run, why: `a check never finished: ${run.name}` }))];
    if (stopped.length > 0) {
      const link = stopped.find((entry) => entry.run.url)?.run.url;
      return { state: "stuck", failedChecks: stopped.map((entry) => entry.run.name), reasons: stopped.map((entry) => entry.why), ...(link ? { checkUrl: link } : {}) };
    }
    if (runs.length === 0) return age > NO_CHECKS_MINUTES ? { state: "stuck", failedChecks: [NO_CHECKS], reasons: ["no check started"] } : { state: "checking" };
    if (runs.every((run) => run.status === "completed")) {
      // A run that does not say when it finished is judged from the publishing time, as late as an unfinished one would be.
      const unknown = runs.some((run) => !run.completedAt);
      const last = runs.map((run) => run.completedAt ?? pull.createdAt).sort().at(-1) ?? pull.createdAt;
      if (unknown ? age > UNFINISHED_MINUTES : minutesBetween(last, at) > UNMERGED_MINUTES) return { state: "stuck", reasons: ["passed but not merged"] };
    }
    return { state: "checking" };
  }

  async function read(pull: Pull, deployed: () => Promise<string | null>): Promise<ChangeStatus> {
    const base = { change: pull.number, title: changeTitle(pull), publishedAt: pull.createdAt };
    if (pull.state === "open") return { ...base, ...openState(pull, (await github.checkRuns(pull.headSha)).filter((run) => !ignored(run.name))) };
    if (!pull.merged) return { ...base, state: "stopped", ...((await kv.get(withdrawnKey(pull.number), "text")) === null ? { closedByOther: true, reasons: ["closed by someone"] } : {}) };

    const mergedAt = pull.mergedAt ?? pull.closedAt ?? pull.createdAt;
    const live = (liveAt: string): ChangeStatus => ({
      ...base,
      state: "live",
      liveAt,
      ...(minutesBetween(mergedAt, liveAt) <= MEASURED_MINUTES ? { minutesToLive: minutesBetween(pull.createdAt, liveAt) } : {}),
    });
    const stored = await kv.get(`live:${pull.number}`, "text");
    if (typeof stored === "string") return live(stored);

    const slow = minutesBetween(mergedAt, now().toISOString()) > SLOW_MINUTES;
    const commit = await deployed();
    if (commit === null || pull.mergeCommitSha === null) return { ...base, state: "going live", unconfirmed: true, ...(slow ? { slow } : {}) };
    const relation = await github.compare(pull.mergeCommitSha, commit);
    if (relation !== "identical" && relation !== "ahead") return { ...base, state: "going live", ...(slow ? { slow } : {}) };
    const liveAt = now().toISOString();
    await kv.put(`live:${pull.number}`, liveAt);
    return live(liveAt);
  }

  return { read };
}
