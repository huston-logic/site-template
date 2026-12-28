// The 5-minute timer's look, with nobody watching (build 13): a stopped change is told to Huston Logic (4.4), and a build in flight is
// moved along (section 9). Its own file, so the editor (which looks at every state it reads, stopped-watch.ts) does not import the
// factory that builds it.
import type { WorkerConfig } from "../config.ts";
import { log, type EditorEnv } from "../env.ts";
import { RUNS_KEY } from "./edit-mode/ask/big-build.ts";
import { buildBigDesk, buildEditor } from "./factory.ts";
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
 * Moves the builds in flight along (Build it for me): opens a pull request that is due, notes ready or failed, merges an accepted one.
 * Where no build could run (builds off, the ask box off, a setting missing) it does nothing at all; with none in flight it reads one key
 * and asks GitHub nothing. It never asks whether the site's GitHub setup is there (ask/big-ready.ts): that is asked for an owner only.
 */
export async function advanceBigRuns(env: EditorEnv, config: WorkerConfig, deps: { fetch?: typeof fetch; now?: () => Date } = {}): Promise<void> {
  if (!config.editor.enabled || env.SITE_ENV !== "production" || !env.EDITOR_KV || missingBindings(config, env).length > 0) return;
  try {
    const desk = buildBigDesk(config, env, deps);
    if (!desk || (await env.EDITOR_KV.get(RUNS_KEY, "text")) === null) return;
    await desk.advance();
  } catch {
    log("big_advance_failed");
  }
}

/**
 * Two timers, told apart by their own expression: the 5-minute one looks at a change in flight and moves builds along; every other tick is the
 * site's 15-minute jobs (`jobs`), as often as before.
 */
export async function scheduledTick(controller: ScheduledController, env: EditorEnv, config: WorkerConfig, jobs: () => Promise<void>): Promise<void> {
  if (controller.cron === WATCH_CRON) {
    await watchChanges(env, config);
    await advanceBigRuns(env, config);
    return;
  }
  await jobs();
}
