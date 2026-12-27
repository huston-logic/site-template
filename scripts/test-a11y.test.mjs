// The browser suite's runner: which specs run where, on a made-up repo with a snapshot. No browser is started.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { siteConfig } from "../site.config.ts";
import { SITE_SPECS, SITE_SPEC_RE, groupOf } from "../tests/a11y/groups.ts";
import { makeCopy } from "./site-copy.mjs";
import { SNAPSHOT_DIR, SNAPSHOT_PLACES, writeSnapshot } from "./site-snapshot.mjs";
import { argsIn, choosesTests, hasSnapshot, runParts, withoutShard } from "./test-a11y.mjs";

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
  const parts = ({ args = [], lists = () => true, codes = {}, copy = "/copy" } = {}) => {
    const ran = [];
    const code = runParts({
      root: "/repo",
      args,
      env: { PW_PORT: "4850" },
      list: (_cwd, _args, env) => lists(env.A11Y_GROUP),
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
    assert.deepEqual(parts({ args, lists: (group) => group === "editor" }).ran.map((run) => run.group), ["editor"]);
    assert.deepEqual(parts({ args, lists: (group) => group === "site" }).ran.map((run) => run.group), ["site"]);
    const none = parts({ args: ["no-such"], lists: () => false, codes: { site: 1 } });
    assert.deepEqual([none.code, none.ran.map((run) => run.group)], [1, ["site"]]);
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
