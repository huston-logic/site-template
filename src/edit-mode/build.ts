// Whether this build carries Edit mode's field markers and its loader (docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md,
// E3). Every build that is not production carries them, as drafts and /blocks are built there; a production build only
// when the owner's editor and Edit mode are both on, or try-it mode is (build 3, T2). Server only.
import { siteConfig } from "../../site.config.ts";
import { isProductionBuild } from "../lib/build-target.ts";

type TryItConfig = { enabled: boolean; previews: boolean };
type EditModeConfig = {
  domain: { productionBranch: string };
  editor: { enabled: boolean; editMode?: { enabled: boolean; tryIt?: TryItConfig } };
};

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

export function editMarkersFor(config: EditModeConfig, env: Record<string, string | undefined>): boolean {
  if (!isProductionBuild(env, config.domain.productionBranch)) return true;
  return (config.editor.enabled === true && config.editor.editMode?.enabled === true) || config.editor.editMode?.tryIt?.enabled === true;
}

export const EDIT_MARKERS: boolean = editMarkersFor(siteConfig, process.env);
export const TRY_IT: boolean = tryItFor(siteConfig, process.env);
