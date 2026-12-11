// Whether this build carries try-it mode (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T2). Its own module,
// apart from build.ts: build.ts reaches the browser through the field markers, and this rule has no business there. Server only.
import { siteConfig } from "../../site.config.ts";
import { isProductionBuild } from "../lib/build-target.ts";
import type { EditModeConfig } from "./build.ts";

/**
 * Try-it mode (build 3, T2): production carries it when `tryIt.enabled`; a Workers Builds build that is not production (a
 * branch preview) when `tryIt.previews`; every other build (local, and GitHub CI, which is how the a11y job tests it) always.
 */
export function tryItFor(config: EditModeConfig, env: Record<string, string | undefined>): boolean {
  const tryIt = config.editor.editMode?.tryIt;
  if (isProductionBuild(env, config.domain.productionBranch)) return tryIt?.enabled === true;
  if (env["WORKERS_CI"]) return tryIt?.previews === true;
  return true;
}

export const TRY_IT: boolean = tryItFor(siteConfig, process.env);
