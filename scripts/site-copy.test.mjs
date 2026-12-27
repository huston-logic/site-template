// The one way a copy of the site is made, on a tiny made-up repo in the system's temporary folder.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, beforeEach, describe, test } from "node:test";
import { cleanEnv, copyFolder, linkTree, makeCopy, siteFilesOf } from "./site-copy.mjs";

const work = mkdtempSync(join(tmpdir(), "site-copy-test-"));
after(() => rmSync(work, { recursive: true, force: true }));
let count = 0;
let root = "";
const write = (path, text, base = root) => {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), text);
};
const git = (...args) => assert.equal(spawnSync("git", args, { cwd: root, env: cleanEnv() }).status, 0);

beforeEach(() => {
  root = join(work, `repo-${(count += 1)}`);
  write("package.json", "{}");
  write("src/content/pages/home.json", '{"path":"/"}');
  write("src/content/pages/added.json", '{"path":"/added"}');
  write(".gitignore", "/node_modules\n/out/\n.env*\n");
  write("out/index.html", "built");
  write(".env", "SECRET=1");
  write("node_modules/tool/index.js", "tool");
  write("node_modules/.cache/x", "cache");
  mkdirSync(join(root, "node_modules/.bin"), { recursive: true });
  symlinkSync("../tool/index.js", join(root, "node_modules/.bin/tool"));
});
const fresh = () => join(work, `copy-${count}`);

describe("makeCopy", () => {
  test("copies what git tracks and what is new, never what is ignored or deleted", () => {
    git("init", "-q");
    git("add", "-A");
    write("new.txt", "not added yet");
    rmSync(join(root, "src/content/pages/added.json"));
    assert.deepEqual(siteFilesOf(root).sort(), [".gitignore", "new.txt", "package.json", "src/content/pages/home.json"]);
    const copy = makeCopy({ from: root, to: fresh() });
    assert.equal(readFileSync(join(copy, "new.txt"), "utf8"), "not added yet");
    for (const name of ["out", ".env", ".git", "src/content/pages/added.json"]) assert.equal(existsSync(join(copy, name)), false, name);
  });

  test("works where there is no git, and leaves builds and secrets out there too", () => {
    const copy = makeCopy({ from: root, to: fresh() });
    assert.equal(existsSync(join(copy, "src/content/pages/home.json")), true);
    for (const name of ["out", ".env"]) assert.equal(existsSync(join(copy, name)), false, name);
  });

  test("links the packages, keeps their symlinks and leaves their cache out", () => {
    const copy = makeCopy({ from: root, to: fresh() });
    assert.equal(statSync(join(copy, "node_modules/tool/index.js")).ino, statSync(join(root, "node_modules/tool/index.js")).ino, "one file under two names");
    assert.equal(readlinkSync(join(copy, "node_modules/.bin/tool")), "../tool/index.js");
    assert.equal(existsSync(join(copy, "node_modules/.cache")), false);
    assert.equal(existsSync(join(makeCopy({ from: root, to: join(work, `bare-${count}`), packages: false }), "node_modules")), false);
  });

  test("copies a package's file when it cannot be linked", () => {
    linkTree(join(root, "node_modules"), fresh(), () => {
      throw Object.assign(new Error("another disk"), { code: "EXDEV" });
    });
    assert.equal(readFileSync(join(fresh(), "tool/index.js"), "utf8"), "tool");
    assert.notEqual(statSync(join(fresh(), "tool/index.js")).ino, statSync(join(root, "node_modules/tool/index.js")).ino);
  });

  test("a change in the copy never reaches the site", () => {
    const copy = makeCopy({ from: root, to: fresh() });
    writeFileSync(join(copy, "src/content/pages/home.json"), "changed");
    assert.equal(readFileSync(join(root, "src/content/pages/home.json"), "utf8"), '{"path":"/"}');
  });

  test("lays an overlay over the copy, with nothing showing through from below", () => {
    const overlay = join(work, `overlay-${count}`);
    write("src/content/pages/home.json", '{"path":"/","title":"as it was"}', overlay);
    const copy = makeCopy({ from: root, to: fresh(), overlay, cleared: ["src/content/pages"] });
    assert.match(readFileSync(join(copy, "src/content/pages/home.json"), "utf8"), /as it was/);
    assert.equal(existsSync(join(copy, "src/content/pages/added.json")), false, "a page the owner added later is not in the snapshot");
    assert.equal(existsSync(join(copy, "package.json")), true);
  });

  test("refuses a folder inside the site, and one that is not empty", () => {
    assert.throws(() => makeCopy({ from: root, to: join(root, "copy") }), /goes outside it/);
    assert.throws(() => makeCopy({ from: root, to: join(root, "src") }), /goes outside it/);
    mkdirSync(fresh());
    writeFileSync(join(fresh(), "mine.txt"), "");
    assert.throws(() => makeCopy({ from: root, to: fresh() }), /not empty/);
  });
});

test("copyFolder makes a new empty folder each time; git's own variables never reach a copy", () => {
  const [one, two] = [copyFolder("site-copy-test"), copyFolder("site-copy-test")];
  assert.notEqual(one, two);
  for (const folder of [one, two]) rmSync(folder, { recursive: true });
  process.env.GIT_DIR_FOR_TEST = "x";
  assert.equal("GIT_DIR_FOR_TEST" in cleanEnv(), false);
  delete process.env.GIT_DIR_FOR_TEST;
});
