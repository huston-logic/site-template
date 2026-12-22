// Things that end on a date come down on their own (build 12, 6.4): on the 15-minute timer the live Worker reads the build's own list of
// moments (/_timed.json, src/timed/moments.ts) and, when one has just passed, asks Workers Builds for a new build through a deploy hook.
// It keeps no memory: the tick's own scheduled time decides. The hook's address is a secret; it is never logged and never sent anywhere else.
import { rebuildDue } from "../src/timed/moments.ts";
import type { WorkerConfig } from "./config.ts";
import { resolveMode, TIMEOUT_MS, type ContactEnv, type log } from "./env.ts";

/** Where the build writes the list (scripts/finish-build.mjs). No page links it. */
export const TIMED_PATH = "/_timed.json";

const HOOK_RE = /^https:\/\/api\.cloudflare\.com\/client\/v4\/workers\/builds\/deploy_hooks\/[0-9a-f-]{16,64}$/;

/** Whether a value is a Workers Builds deploy hook's address, the only thing the timer will post to. */
export const isRebuildHook = (value: unknown): value is string => typeof value === "string" && HOOK_RE.test(value);

/** Whether this site's dated things come down on their own: the setting is on and the hook is set and usable. */
export const comesDownOnItsOwn = (config: Pick<WorkerConfig, "timed">, env: Pick<ContactEnv, "REBUILD_HOOK_URL">): boolean => config.timed?.rebuild === true && isRebuildHook(env.REBUILD_HOOK_URL);

export interface TimedDeps {
  config: Pick<WorkerConfig, "timed" | "editor" | "workerName" | "previewHostSuffix">;
  env: Pick<ContactEnv, "SITE_ENV" | "REBUILD_HOOK_URL">;
  assets: Pick<Fetcher, "fetch"> | undefined;
  fetch: typeof fetch;
  log: typeof log;
  /** The tick's own time (`controller.scheduledTime`), in ms. */
  scheduledTime: number;
}

/** The build's moments; null when the file is missing or is not one this code wrote. */
export async function readMoments(assets: { fetch(request: Request): Promise<Response> } | undefined, siteUrl: string): Promise<number[] | null> {
  try {
    const response = await assets?.fetch(new Request(new URL(TIMED_PATH, siteUrl)));
    if (!response?.ok) return null;
    const data: unknown = await response.json();
    const next = typeof data === "object" && data !== null && "v" in data && data.v === 1 && "next" in data ? data.next : null;
    return Array.isArray(next) ? next.filter((moment): moment is number => typeof moment === "number" && Number.isFinite(moment)) : null;
  } catch {
    return null;
  }
}

export async function runTimed(deps: TimedDeps): Promise<void> {
  // Called as a plain function: the runtime refuses its global fetch when it is called as a method of something else.
  const { config, env, fetch: post } = deps;
  if (config.timed?.rebuild !== true || !env.REBUILD_HOOK_URL) return;
  const { siteUrl } = config.editor;
  if (resolveMode(env.SITE_ENV, new URL(siteUrl).hostname, config.workerName, config.previewHostSuffix) !== "production") return;
  if (!rebuildDue((await readMoments(deps.assets, siteUrl)) ?? [], deps.scheduledTime)) return;
  if (!isRebuildHook(env.REBUILD_HOOK_URL)) {
    deps.log("rebuild_bad_hook");
    return;
  }
  try {
    // A redirect is not followed: the address goes to Cloudflare's API and nowhere else.
    const response = await post(env.REBUILD_HOOK_URL, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.ok) deps.log("rebuild_started");
    else deps.log("rebuild_failed", { status: response.status });
  } catch {
    deps.log("rebuild_failed", { status: 0 });
  }
}
