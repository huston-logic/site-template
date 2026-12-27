// The busy owner's quick stage: both sessions on this site's real files, in memory, through the editor's own draft methods, and the
// whole-site validator on what each leaves. It asks one thing: whatever an owner taps, the editor either says no at once or publishes
// something the build accepts. On GitHub the second stage follows (scripts/busy-owner.mjs): the real checks on a real copy of each.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { IS_TEMPLATE, SESSION_NAMES, play, siteFiles, templateStart } from "./busy-owner/session.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
/** Inside one of the busy owner's own copies nothing of it runs again. */
const inCopy = process.env.BUSY_OWNER_COPY === "1";
/** The slow stage runs on GitHub, and not on an owner's own publish (a branch that starts change/): it proves the code, not their words. */
const slow = process.env.GITHUB_ACTIONS === "true" && !(process.env.GITHUB_HEAD_REF ?? "").startsWith("change/");

describe("the busy owner", { skip: inCopy }, () => {
  for (const session of SESSION_NAMES) {
    test(`${session}: every publish is one the site's validator accepts`, async () => {
      const files = siteFiles(root);
      const { player, unused } = await play(session, IS_TEMPLATE ? templateStart(files) : files, { today: new Date(), sample: true });
      assert.deepEqual(await player.problems(), []);
      assert.ok(player.publishes.length > 0, "the session published nothing");
      // The template has one of everything, so there every ability must have been used. A client's site may have no catalog or no events.
      if (IS_TEMPLATE && session === "busy") assert.deepEqual(player.refusals.filter((refusal) => refusal.key === "chat"), []);
      if (IS_TEMPLATE) assert.deepEqual(unused, [], `These taps never landed. What was refused:\n${player.refusals.map((refusal) => `${refusal.key} on ${refusal.what}: ${refusal.why}`).join("\n")}`);
    });
  }

  test("the site's own checks pass on a copy each session leaves", { skip: !slow, timeout: 14 * 60_000 }, () => {
    // The runner's own variable goes: with it, a test run inside would report to this one and print nothing.
    const env = { ...process.env, NODE_TEST_CONTEXT: undefined };
    const run = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/busy-owner.mjs", "--stage", "checks"], { cwd: root, env, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
    console.log(run.stdout);
    assert.equal(run.status, 0, run.stderr);
  });
});
