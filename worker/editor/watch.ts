// The 5-minute timer's look (build 13, 4.4): a stopped change is told to Huston Logic with nobody watching. Its own file, so the
// editor (which looks at every state it reads, stopped-watch.ts) does not import the factory that builds it.
import type { WorkerConfig } from "../config.ts";
import { log, type EditorEnv } from "../env.ts";
import { buildEditor } from "./factory.ts";
import { missingBindings } from "./gate.ts";
import { FLIGHT_KEY, OWED_KEY } from "./stopped-watch.ts";

/** The timer's own expression (wrangler.jsonc, written by scripts/config-rules.mjs): the only way `scheduled` tells the two timers apart. */
export const WATCH_CRON = "*/5 * * * *";

/**
 * The timer's look. Production only, and only with the editor on: GitHub is asked only while a change is in flight (one call for
 * the pull request, one for its checks while it is open). Emails still owed for earlier changes are sent again (at most OWED_A_LOOK).
 */
export async function watchChanges(env: EditorEnv, config: WorkerConfig, deps: { fetch?: typeof fetch; now?: () => Date } = {}): Promise<void> {
  if (!config.editor.enabled || env.SITE_ENV !== "production" || !env.EDITOR_KV || missingBindings(config, env).length > 0) return;
  try {
    const waiting = await env.EDITOR_KV.get([FLIGHT_KEY, OWED_KEY], "text");
    if ([...waiting.values()].every((value) => value === null)) return;
    await buildEditor(config, env, deps).watchChange();
  } catch {
    log("editor_watch_failed");
  }
}

/**
 * Two timers, told apart by their own expression: the 5-minute one only looks at a change in flight; every other tick is the
 * site's 15-minute jobs (`jobs`), as often as before.
 */
export async function scheduledTick(controller: ScheduledController, env: EditorEnv, config: WorkerConfig, jobs: () => Promise<void>): Promise<void> {
  if (controller.cron === WATCH_CRON) return watchChanges(env, config);
  await jobs();
}
