// Is GitHub set up for Build it for me? The site editor's App can read files and checks, and nothing about secrets or variables, so the
// repository proves its own setup: .github/workflows/big-ask-ready.yml (docs/proposals/big-ask-files/) runs on every push to main and is
// green only when builds are switched on there, the variable names this site's own App and the key can pay for the builds' model. This reads that check at the head of main, and that the workflows a build
// needs are there and filled in. Until it says yes nothing about builds is offered. Asked only for a signed-in owner's own request, never
// by the timer, and it says nothing about a build already going.
import { log } from "../../../env.ts";
import type { CheckRun, GitHub } from "../../github.ts";
import { isObject } from "../../json.ts";
import type { RequestKv } from "./request-kv.ts";

export const READY_CHECK = "big-ask-ready";
export const READY_KEY = "bigready";
export const BUILD_WORKFLOW = ".github/workflows/big-ask.yml";
/** Its check is one of those a build waits for: without the file every build would end at the time limit. */
export const REVIEW_WORKFLOW = ".github/workflows/design-review.yml";
export const REVIEW_CHECK = "design-review";
/** With `selfServe` a build waits for this job too, which a site adds to its own ci.yml (README, step 7). */
export const SCOPE_WORKFLOW = ".github/workflows/ci.yml";
export const SCOPE_CHECK = "big-ask-scope";
const SCOPE_JOB = /^ {2}big-ask-scope:[ \t]*(?:#.*)?\r?$/m;
/** The login behind GitHub's own workflows: a check another App made proves nothing. */
const ACTIONS_APP = "github-actions";
/** An answer is used again for this long. */
export const KEEP_MINUTES = 10;
/** A new commit on main has no finished check for a moment: a site that was ready stays so for this long from when the commit was first seen. */
export const CARRY_MINUTES = 30;
const STORE_TTL = 90 * 86_400;

interface Stored {
  ready: boolean;
  /** When this was looked up. */
  at: string;
  /** The commit it is about, when that was first seen, and whether the site was ready then. */
  head: string;
  seen: string;
  before: boolean;
  /** The id of the last green proof seen, and of one that turned out wrong: only a newer one counts after that. */
  proof?: number;
  spent?: number;
}

type Kv = Pick<RequestKv, "get" | "put">;

export interface BigReady {
  /** The stored answer while it is fresh, else a new look. Writes the key at most once. */
  known(kv: Kv): Promise<boolean>;
  /** A new look, whatever is stored. */
  fresh(kv: Kv): Promise<boolean>;
  /** The proof was green and GitHub started nothing: not ready until there is a newer green proof than the one trusted. */
  lost(kv: Kv): Promise<void>;
}

const ids = (stored: { proof?: unknown; spent?: unknown } | null): Pick<Stored, "proof" | "spent"> => ({
  ...(typeof stored?.proof === "number" ? { proof: stored.proof } : {}),
  ...(typeof stored?.spent === "number" ? { spent: stored.spent } : {}),
});
const readStored = (value: unknown): Stored | null =>
  isObject(value) && typeof value.at === "string" && typeof value.head === "string" && typeof value.seen === "string"
    ? { ready: value.ready === true, at: value.at, head: value.head, seen: value.seen, before: value.before === true, ...ids(value) }
    : null;

/** On main, and no value left to fill in. */
const filledIn = (text: string | null): boolean => text !== null && !text.includes("[[");

/** The last one GitHub's own workflows made: a workflow run again by hand adds another at the same commit, with a higher id. */
function newest(runs: CheckRun[]): CheckRun | undefined {
  return runs.filter((run) => run.name === READY_CHECK && run.app === ACTIONS_APP).reduce<CheckRun | undefined>((last, run) => (last === undefined || (run.id ?? 0) > (last.id ?? 0) ? run : last), undefined);
}

export function createBigReady({ github, now, review, scope = false }: { github: Pick<GitHub, "headOfMain" | "fileAt" | "checkRuns">; now: () => Date; /** Builds wait for the design review's check. */ review: boolean; /** And for the job big-ask-scope. */ scope?: boolean }): BigReady {
  const within = (iso: string, minutes: number): boolean => now().getTime() - Date.parse(iso) < minutes * 60_000;
  const stored = async (kv: Kv): Promise<Stored | null> => readStored(await kv.get(READY_KEY, "json"));
  const store = (kv: Kv, value: Stored): Promise<void> => kv.put(READY_KEY, JSON.stringify(value), { expirationTtl: STORE_TTL });

  async function look(kv: Kv, last: Stored | null): Promise<boolean> {
    const at = now().toISOString();
    let next: Stored;
    try {
      const { commit } = await github.headOfMain();
      const same = last !== null && last.head === commit;
      next = { ready: false, at, head: commit, seen: same ? last.seen : at, before: same ? last.before : last?.ready === true, ...ids(last) };
      if (filledIn(await github.fileAt(commit, BUILD_WORKFLOW))) {
        const run = newest(await github.checkRuns(commit));
        const green = run?.status === "completed" && run.conclusion === "success";
        if (green && run.id !== undefined) next.proof = run.id;
        const proved = run?.status === "completed" ? green && (next.spent === undefined || (run.id ?? 0) > next.spent) : next.before && within(next.seen, CARRY_MINUTES);
        next.ready = proved && (!review || filledIn(await github.fileAt(commit, REVIEW_WORKFLOW))) && (!scope || SCOPE_JOB.test((await github.fileAt(commit, SCOPE_WORKFLOW)) ?? ""));
      }
    } catch {
      // Nothing was learned: no offer this time, and the stored answer stays as it was.
      log("big_ready_failed");
      return false;
    }
    await store(kv, next);
    return next.ready;
  }

  return {
    async known(kv) {
      const last = await stored(kv);
      return last !== null && within(last.at, KEEP_MINUTES) ? last.ready : look(kv, last);
    },
    fresh: async (kv) => look(kv, await stored(kv)),
    async lost(kv) {
      const last = await stored(kv);
      const at = now().toISOString();
      await store(kv, { ready: false, at, head: last?.head ?? "", seen: last?.seen ?? at, before: false, ...ids(last), ...(last?.proof === undefined ? {} : { spent: last.proof }) });
    },
  };
}
