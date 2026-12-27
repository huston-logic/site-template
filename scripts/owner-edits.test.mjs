// An owner publishes through this repo's own checks, so no test may depend on the words, colors, hours or announcement the
// site has today. A copy of the site gets every kind of edit the editor allows (owner-edits.mjs); the content check must
// accept them, and every test that reads the live content must still pass. A test that needs exact content uses the
// template's own examples (worker/editor/fixtures), or a literal of its own.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { siteConfig } from "../site.config.ts";
import { applyOwnerEdits } from "./owner-edits.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
/** Left out of the copy: history, builds and the runs' own output. Everything else is copied, never linked, so a test that writes stays inside it. */
const LEFT_OUT = new Set([".git", ".next", "out", "node_modules", "test-results", "playwright-report", "incoming", ".lighthouseci", ".wrangler"]);
/** A line that opens a file of the live content: an import of its JSON, or a read or a copy of a path in it. */
const READS_CONTENT = /^(?!.*fixtures).*(from "[./]+(src\/)?content\/[\w/-]+\.json"|(readFileSync|readdirSync|cpSync|new URL)\(.*(src|\.\.)\/content\b)/m;
/** One editor test is always in: the editor's seed site (worker/editor/test-support.ts) must not come from the live content. */
const ALWAYS = ["worker/editor/edit-mode-hours.test.ts"];

const testFiles = () => {
  const found = ["src", "worker", "scripts"].flatMap((folder) =>
    readdirSync(join(repo, folder), { recursive: true })
      .map((name) => join(folder, String(name)))
      .filter((path) => /\.test\.(ts|mjs)$/.test(path) && path !== "scripts/owner-edits.test.mjs" && READS_CONTENT.test(readFileSync(join(repo, path), "utf8"))),
  );
  return [...new Set([...found, ...ALWAYS])];
};

describe("a site whose owner has changed everything the editor allows", () => {
  const root = mkdtempSync(join(tmpdir(), "owner-edits-"));
  // The runner's own variable goes: with it, the inner run would report to this one and print nothing. Git's go too, so git works
  // on the copy even when this runs from a git hook.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "NODE_TEST_CONTEXT" && !name.startsWith("GIT_")));
  const spawn = (command, args) => {
    const { status, signal, error, stdout, stderr } = spawnSync(command, args, { cwd: root, env, encoding: "utf8", timeout: 240_000, maxBuffer: 64 * 1024 * 1024 });
    return { status, stdout: stdout ?? "", trouble: [error?.message, signal, stderr].filter(Boolean).join("\n") };
  };
  const node = (args) => spawn(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--disable-warning=ExperimentalWarning", ...args]);

  before(() => {
    for (const name of readdirSync(repo)) if (!LEFT_OUT.has(name) && !name.startsWith("out-") && !name.startsWith(".env")) cpSync(join(repo, name), join(root, name), { recursive: true });
    symlinkSync(join(repo, "node_modules"), join(root, "node_modules"));
    applyOwnerEdits(root, siteConfig);
    // A test may ask git which files the site has; the copy answers for itself, never for this repo.
    for (const args of [["init", "-q"], ["add", "-A"]]) assert.equal(spawn("git", args).status, 0);
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  test("the content check accepts the edits", () => {
    const { status, stdout, trouble } = node(["scripts/check-content.mjs"]);
    assert.equal(status, 0, stdout + trouble);
  });

  test("every test that reads the live content still passes", () => {
    const files = testFiles();
    assert.ok(files.includes("scripts/brand-files.test.mjs"), "the tests that read the live content were found");
    const { status, stdout, trouble } = node(["--test", "--test-reporter=tap", ...files]);
    const failed = stdout.split("\n").filter((line) => /^\s*not ok/.test(line));
    assert.equal(status, 0, `These expect today's content. Give them their own example instead:\n${failed.join("\n")}\n${trouble}`);
  });
});
