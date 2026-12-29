// The busy owner's quick stage: both sessions on this site's real files, in memory, through the editor's own draft methods, and the
// whole-site validator on what each leaves. It asks one thing: whatever an owner taps, the editor either says no at once or publishes
// something the build accepts. On GitHub the second stage follows (scripts/busy-owner.mjs): the real checks on a real copy of each,
// and, where the browser suite has too few shards to take them, the page scans too, with the Google Chrome GitHub's machines carry
// (`scansInCheck` in scripts/busy-owner/run.mjs; with more shards they run in the `a11y` job, scripts/test-a11y.mjs).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { IS_TEMPLATE, SESSION_NAMES, play, siteFiles, templateStart } from "./busy-owner/session.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
/** Inside one of the busy owner's own copies nothing of it runs again. */
const inCopy = process.env.BUSY_OWNER_COPY === "1";
/** The slow stage runs on GitHub, and not on an owner's own publish (a branch that starts change/): it proves the code, not their words. */
const slow = process.env.GITHUB_ACTIONS === "true" && !(process.env.GITHUB_HEAD_REF ?? "").startsWith("change/");

/** The most seconds the slow stage gives itself (`--stage check-job` in scripts/busy-owner.mjs). */
const LIMIT = 600;

describe("the busy owner", { skip: inCopy }, () => {
  for (const session of SESSION_NAMES) {
    test(`${session}: every publish is one the site's validator accepts`, async () => {
      const files = siteFiles(root);
      const { player, unused } = await play(session, IS_TEMPLATE ? templateStart(files) : files, { today: new Date(), sample: true });
      assert.deepEqual(await player.problems(), []);
      assert.ok(player.publishes.length > 0, "the session published nothing");
      // Whatever was tapped, or taken back, Undo and Redo say it in the owner's words.
      assert.deepEqual([...player.unnamed], []);
      assert.ok(player.takenBack.size > 0, "no change was taken back");
      // The template has one of everything, so there every ability must have been used. A client's site may have no catalog or no events.
      if (IS_TEMPLATE && session === "busy") assert.deepEqual(player.refusals.filter((refusal) => refusal.key === "chat"), []);
      if (IS_TEMPLATE) assert.deepEqual(unused, [], `These taps never landed. What was refused:\n${player.refusals.map((refusal) => `${refusal.key} on ${refusal.what}: ${refusal.why}`).join("\n")}`);
    });
  }

  test("the site's own checks, and the page scans where they run here, pass on a copy each session leaves", { skip: !slow }, async () => {
    // The runner's own variable goes: with it, a test run inside would report to this one and print nothing.
    const env = { ...process.env, NODE_TEST_CONTEXT: undefined };
    const args = ["--disable-warning=ExperimentalWarning", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/busy-owner.mjs", "--stage", "check-job"];
    const child = spawn(process.execPath, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
    let said = "";
    // Each line as it comes, so the log of a run that is stopped still says how far it got.
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text: string) => {
      said += text;
      process.stdout.write(text);
    });
    // The script stops itself at its limit and says in what. This is for a script that no longer can: asked first, so it clears up, then made to.
    let forced = false;
    const stop = (signal: NodeJS.Signals) => {
      forced = true;
      if (child.pid !== undefined && child.exitCode === null) process.kill(-child.pid, signal);
    };
    const timers = [setTimeout(stop, (LIMIT + 20) * 1000, "SIGTERM"), setTimeout(stop, (LIMIT + 30) * 1000, "SIGKILL")];
    const code = await new Promise<number | null>((done, fail) => child.on("error", fail).on("close", done));
    timers.forEach(clearTimeout);
    assert.ok(!forced, `The busy owner did not stop at its limit of ${LIMIT} s and was made to. The last it said:\n${said.slice(-2000)}`);
    assert.equal(code, 0, "A check failed on a copy, or the time ran out: the lines above say which and where.");
  });
});
