// The browser suite's runner: which specs run where, on a made-up repo with a snapshot. No browser is started.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { siteConfig } from "../site.config.ts";
import { SITE_SPECS, SITE_SPEC_RE, groupOf } from "../tests/a11y/groups.ts";
import { scansInCheck } from "./busy-owner/run.mjs";
import { cleanEnv, makeCopy } from "./site-copy.mjs";
import { SNAPSHOT_DIR, SNAPSHOT_PLACES, writeSnapshot } from "./site-snapshot.mjs";
import { argsIn, choosesTests, copiesToScan, hasSnapshot, readList, runParts, secondsForScans, shardEnv, withoutShard } from "./test-a11y.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
const work = mkdtempSync(join(tmpdir(), "test-a11y-test-"));
after(() => rmSync(work, { recursive: true, force: true }));

describe("the two groups of specs", () => {
  const specs = readdirSync(join(repo, "tests/a11y"), { recursive: true }).map(String).filter((name) => name.endsWith(".spec.ts"));

  test("every spec is a site spec or an editor spec, and every site spec is there", () => {
    assert.deepEqual(SITE_SPECS.filter((name) => !specs.includes(name)), [], "tests/a11y/groups.ts names a spec that is gone");
    for (const name of specs) assert.equal(SITE_SPEC_RE.test(join(repo, "tests/a11y", name)), groupOf(name) === "site", name);
    assert.ok(specs.some((name) => groupOf(name) === "editor"));
  });

  test("a site spec runs on whatever the owner has published, so it reads no page file and uses no helper that does", () => {
    for (const name of SITE_SPECS) {
      const text = readFileSync(join(repo, "tests/a11y", name), "utf8");
      assert.doesNotMatch(text, /edit-sheet-support|src\/content\/|page-files|collections\//, `${name} leans on the site's content: make it an editor spec (tests/a11y/groups.ts) or take the reading out`);
    }
  });
});

describe("the arguments", () => {
  test("knows which arguments choose tests", () => {
    for (const args of [[], ["--shard=1/3"], ["--shard", "1/3"], ["--trace", "off"], ["--repeat-each=12", "--workers=8"]]) assert.equal(choosesTests(args), false, args.join(" "));
    for (const args of [["--project=mobile"], ["--grep", "menu"], ["tests/a11y/try-it.spec.ts"], ["--trace", "off", "try-it"], ["--shard=1/3", "try-it"], ["--last-failed"]]) assert.equal(choosesTests(args), true, args.join(" "));
  });

  test("asks about a part without the shard, and points a path in the repo at the copy", () => {
    assert.deepEqual(withoutShard(["--shard=1/3", "--grep", "x"]), ["--grep", "x"]);
    assert.deepEqual(withoutShard(["--shard", "1/3", "x"]), ["x"]);
    assert.deepEqual(argsIn(["/repo/tests/a11y/x.spec.ts", "tests/a11y/y.spec.ts"], "/repo", "/copy"), ["/copy/tests/a11y/x.spec.ts", "tests/a11y/y.spec.ts"]);
  });
});

describe("runParts", () => {
  const parts = ({ args = [], lists = () => 5, codes = {}, copy = "/copy" } = {}) => {
    const ran = [];
    const code = runParts({
      root: "/repo",
      args,
      env: { PW_PORT: "4850" },
      list: (_cwd, _args, env) => {
        const found = lists(env.A11Y_GROUP);
        return typeof found === "number" ? { tests: found } : found;
      },
      run: (cwd, given, env) => {
        ran.push({ cwd, args: given, group: env.A11Y_GROUP, reports: env.A11Y_REPORTS, port: env.PW_PORT });
        return codes[env.A11Y_GROUP] ?? 0;
      },
      snapshotCopy: () => copy,
    });
    return { code, ran };
  };

  test("runs the site specs on the site and the others in the copy, each with a report folder CI uploads", () => {
    const { code, ran } = parts({ args: ["--shard=2/3"] });
    assert.equal(code, 0);
    assert.deepEqual(ran, [
      { cwd: "/repo", args: ["--shard=2/3"], group: "site", reports: "/repo/playwright-report/site", port: "4850" },
      { cwd: "/copy", args: ["--shard=2/3"], group: "editor", reports: "/repo/playwright-report/snapshot", port: "4850" },
    ]);
  });

  test("fails when either part does, and still runs the other", () => {
    assert.deepEqual([parts({ codes: { site: 1 } }).code, parts({ codes: { site: 1 } }).ran.length], [1, 2]);
    assert.equal(parts({ codes: { editor: 130 } }).code, 130);
    assert.equal(parts({ copy: null }).code, 1, "a copy that does not build is a failure");
  });

  test("runs only the part that has the tests asked for; with none in either, Playwright says so itself", () => {
    const args = ["tests/a11y/try-it.spec.ts"];
    assert.deepEqual(parts({ args, lists: (group) => (group === "editor" ? 2 : 0) }).ran.map((run) => run.group), ["editor"]);
    assert.deepEqual(parts({ args, lists: (group) => (group === "site" ? 2 : 0) }).ran.map((run) => run.group), ["site"]);
    const none = parts({ args: ["no-such"], lists: () => 0, codes: { site: 1 } });
    assert.deepEqual([none.code, none.ran.map((run) => run.group)], [1, ["site"]]);
  });

  test("a part whose list fails is a failure with Playwright's words, never a part with no tests", (t) => {
    const said = t.mock.method(console, "error", () => {});
    for (const broken of ["site", "editor"]) {
      const { code, ran } = parts({ args: ["--grep", "menu"], lists: (group) => (group === broken ? { error: "Cannot find module './gone'" } : 3) });
      assert.deepEqual([code, ran], [1, []], broken);
      assert.match(said.mock.calls.at(-1).arguments[0], new RegExp(`list the ${broken} specs[\\s\\S]*Cannot find module`));
    }
  });
});

describe("Playwright's list", () => {
  test("only a clean list of none is no tests", () => {
    assert.deepEqual(readList({ status: 0, stdout: "Listing tests:\nTotal: 0 tests in 0 files\n" }), { tests: 0 });
    assert.deepEqual(readList({ status: 0, stdout: "Listing tests:\n  x\nTotal: 1 test in 1 file\n" }), { tests: 1 });
    // What a spec that cannot be loaded gives: the same total, and exit code 1.
    assert.match(readList({ status: 1, stdout: "Listing tests:\nTotal: 0 tests in 0 files\n", stderr: "Error: Cannot find module './gone'" }).error, /Cannot find module/);
    assert.match(readList({ status: 0, stdout: "" }).error, /said nothing/);
    assert.match(readList({ status: null, error: new Error("spawn npx ENOENT") }).error, /ENOENT/);
  });

  test("the installed Playwright says it that way", () => {
    const folder = join(work, "project");
    mkdirSync(join(folder, "node_modules"), { recursive: true });
    for (const name of ["@playwright", "playwright", "playwright-core"]) symlinkSync(join(repo, "node_modules", name), join(folder, "node_modules", name));
    writeFileSync(join(folder, "package.json"), "{}");
    writeFileSync(join(folder, "fine.spec.ts"), 'import { test } from "@playwright/test"; test("menu", () => {});');
    const list = (...args) => readList(spawnSync(process.execPath, [join(repo, "node_modules/@playwright/test/cli.js"), "test", "--list", "--pass-with-no-tests", ...args], { cwd: folder, encoding: "utf8" }));
    assert.deepEqual([list("--grep", "menu"), list("--grep", "nothing")], [{ tests: 1 }, { tests: 0 }]);
    writeFileSync(join(folder, "broken.spec.ts"), 'import "./gone";');
    assert.match(list("--grep", "nothing").error, /gone/);
  });
});

describe("the busy owner's page scans", () => {
  const code = { GITHUB_ACTIONS: "true", GITHUB_HEAD_REF: "feat/x" };

  test("are shared between the first two shards on GitHub where the shards have the time, for code only, and never follow a run of chosen tests", () => {
    const inShards = (args, env) => copiesToScan(args, env, false);
    // One copy a shard: with both in the first, that shard took 13 min 54 s of its 15 (pull request 152's own run).
    assert.deepEqual(inShards(["--shard=1/5"], code), ["spare"]);
    assert.deepEqual(inShards(["--shard", "1/6"], code), ["spare"]);
    assert.deepEqual(inShards(["--shard=2/5"], code), ["busy"]);
    assert.deepEqual(inShards(["--shard", "2/6"], code), ["busy"]);
    // The whole suite in one go, or a suite of one shard, scans both.
    assert.deepEqual(inShards([], code), ["busy", "spare"]);
    assert.deepEqual(inShards(["--shard=1/1"], code), ["busy", "spare"]);
    for (const args of [["--shard=3/5"], ["--shard", "6/6"], ["--shard=1/5", "--grep", "x"], ["--shard=2/5", "tests/a11y/site.a11y.spec.ts"]]) assert.deepEqual(inShards(args, code), [], args.join(" "));
    assert.deepEqual(inShards(["--shard=1/5"], { ...code, GITHUB_HEAD_REF: "change/owner-x" }), []);
    assert.deepEqual(inShards(["--shard=2/5"], { ...code, A11Y_GROUP: "site" }), []);
    assert.deepEqual(inShards(["--shard=1/5"], {}), []);
  });

  test("run in the check job, and in no shard, where the workflow has three shards or fewer", () => {
    const workflow = (list) => `jobs:\n  a11y-shard:\n    strategy:\n      matrix:\n        shard: [${list}]\n`;
    assert.deepEqual([scansInCheck(workflow("1, 2, 3")), scansInCheck(workflow("1, 2, 3, 4")), scansInCheck(workflow("1, 2, 3, 4, 5, 6")), scansInCheck("jobs: {}")], [true, false, false, true]);
    for (const args of [["--shard=1/3"], ["--shard=2/3"], ["--shard=3/3"], []]) assert.deepEqual(copiesToScan(args, code, true), [], args.join(" "));
    // The two jobs ask one question of one file, so the scans always run in exactly one of them.
    assert.match(readFileSync(join(repo, "worker/editor/busy-owner.test.ts"), "utf8"), /"--stage", "check-job"/);
  });

  test("get what the job has left, and at most seven minutes", () => {
    assert.deepEqual([secondsForScans(480), secondsForScans(60), secondsForScans(900)], [320, 420, 1]);
  });
});

describe("the snapshot", () => {
  test("holds what the owner can change, and hides what the owner did since", () => {
    const root = join(work, "site");
    const write = (path, text) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    write("src/content/pages/home.json", "then");
    assert.equal(spawnSync("git", ["init", "-q"], { cwd: root, env: cleanEnv() }).status, 0);
    write("src/content/forms/contact.json", "form");
    write("src/content/notice.json", "then");
    write("src/content/nav.ts", "code");
    write("src/app/palette.css", "generated");
    assert.equal(hasSnapshot(root), false);
    assert.equal(writeSnapshot(root), 3);
    assert.equal(hasSnapshot(root), true);
    write("src/content/pages/home.json", "now");
    write("src/content/pages/owner-added.json", "now");
    write("src/content/notice.json", "now");
    const copy = makeCopy({ from: root, to: join(work, "copy"), packages: false, overlay: join(root, SNAPSHOT_DIR), cleared: SNAPSHOT_PLACES });
    assert.equal(readFileSync(join(copy, "src/content/pages/home.json"), "utf8"), "then");
    assert.equal(readFileSync(join(copy, "src/content/notice.json"), "utf8"), "then");
    assert.equal(readFileSync(join(copy, "src/content/nav.ts"), "utf8"), "code");
    assert.equal(existsSync(join(copy, "src/content/pages/owner-added.json")), false);
  });

  test("a client site has one; the template, whose content is no owner's, has none", () => {
    assert.equal(hasSnapshot(repo), siteConfig.domain.url !== "https://example.com", "run `npm run snapshot:site` and commit tests/site-snapshot/");
  });
});

describe("the shards", () => {
  test("share the tests as the file says, for the number of shards it names, and evenly for any other", () => {
    const env = { A: "1" };
    assert.deepEqual(shardEnv(["--shard=2/3"], env, { 3: [2, 1, 1] }), { A: "1", PWTEST_SHARD_WEIGHTS: "2:1:1" });
    assert.deepEqual(shardEnv(["--shard", "2/3"], env, { 3: [2, 1, 1] }), { A: "1", PWTEST_SHARD_WEIGHTS: "2:1:1" });
    for (const args of [["--shard=2/6"], [], ["--grep", "x"]]) assert.deepEqual(shardEnv(args, env, { 3: [2, 1, 1] }), env, args.join(" "));
  });

  test("name as many shares as shards", () => {
    for (const [total, share] of Object.entries(JSON.parse(readFileSync(join(repo, "tests", "a11y", "shards.json"), "utf8")))) {
      assert.equal(share.length, Number(total));
      assert.ok(share.every((n) => Number.isInteger(n) && n > 0));
    }
  });

  // Playwright does not document the variable, so a version that no longer reads it is found here and not by a job that runs late.
  test("Playwright still shares by them, and every test is in exactly one shard", (t) => {
    const folder = mkdtempSync(join(tmpdir(), "shards-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    symlinkSync(join(repo, "node_modules"), join(folder, "node_modules"));
    writeFileSync(join(folder, "package.json"), "{}");
    writeFileSync(join(folder, "playwright.config.cjs"), "module.exports = { fullyParallel: true };");
    writeFileSync(join(folder, "a.spec.cjs"), 'const { test } = require("@playwright/test"); for (let n = 0; n < 8; n += 1) test(`number ${n}`, () => {});');
    const listed = [1, 2, 3].map((n) => {
      const args = [`--shard=${n}/3`];
      const said = spawnSync("npx", ["--no-install", "playwright", "test", "--list", ...args], { cwd: folder, env: shardEnv(args, process.env, { 3: [4, 1, 3] }), encoding: "utf8" });
      return [...said.stdout.matchAll(/number (\d)/g)].map((m) => Number(m[1]));
    });
    assert.deepEqual(listed.map((all) => all.length), [4, 1, 3]);
    assert.deepEqual(listed.flat().sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  });
});
