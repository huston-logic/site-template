// `npm run test:lighthouse`: Lighthouse CI on the built site, as ever (lighthouserc.cjs; arguments pass through). On GitHub, unless the
// branch is an owner's own publish (change/...), the busy owner's stage follows: the same audit, with the same thresholds and three
// runs, of the four heaviest pages of a copy of the site where the owner has added everything (scripts/busy-owner.mjs).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { main as busyOwner, onGitHubForCode } from "./busy-owner.mjs";

const normal = spawnSync("npx", ["--no-install", "lhci", "autorun", ...process.argv.slice(2)], { stdio: "inherit" }).status ?? 1;
process.exitCode = normal;
if (onGitHubForCode()) {
  // Its reports go beside the normal run's, in a folder of their own, so the job uploads both.
  const code = await busyOwner(["--stage", "lighthouse", "--limit", "480"], { reports: ({ folder }) => existsSync(`${folder}/.lighthouseci`) && cpSync(`${folder}/.lighthouseci`, ".lighthouseci/busy-owner", { recursive: true }) });
  process.exitCode = normal === 0 ? code : normal;
}
