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
  write("pages/home.json", '{"path":"/"}');
  write("pages/added.json", '{"path":"/added"}');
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
    rmSync(join(root, "pages/added.json"));
    assert.deepEqual(siteFilesOf(root).sort(), [".gitignore", "new.txt", "package.json", "pages/home.json"]);
    const copy = makeCopy({ from: root, to: fresh() });
    assert.equal(readFileSync(join(copy, "new.txt"), "utf8"), "not added yet");
    for (const name of ["out", ".env", ".git", "pages/added.json"]) assert.equal(existsSync(join(copy, name)), false, name);
  });

  test("without git's list it copies nothing and says why, unless the caller says the folder is made up", () => {
    assert.throws(() => makeCopy({ from: root, to: fresh() }), /no \.git folder.*only \.gitignore says which files are secret/);
    assert.equal(existsSync(join(fresh(), ".env")), false);
    // A folder git refuses, such as one another user owns: git fails, and the flag does not get round it.
    write(".git", "not a repository");
    for (const withoutGit of [false, true]) assert.throws(() => makeCopy({ from: root, to: fresh(), withoutGit }), /Git could not list the files/);
  });

  test("a made-up folder is walked, and nothing private or built is taken, at any depth", () => {
    const secret = [".env.local", ".dev.vars", ".dev.vars.preview", "secrets/a.json", "site.pem", "site.key"];
    const made = [".wrangler/state", ".next/build.json", "node_modules/x.js", "npm.log"];
    for (const name of [...secret, ...made]) for (const folder of ["", "worker/deep/"]) write(`${folder}${name}`, "private");
    for (const name of ["out-taps/x.json", "incoming/raw.jpg", "playwright-report/x"]) write(name, "made");
    write(".env.example", "NAME=");
    write("src/out/kept.ts", "code");
    const files = siteFilesOf(root, { withoutGit: true });
    assert.deepEqual(files.sort(), [".env.example", ".gitignore", "package.json", "pages/added.json", "pages/home.json", "src/out/kept.ts"]);
  });

  test("links the packages, keeps their symlinks and leaves their cache out", () => {
    const copy = makeCopy({ withoutGit: true, from: root, to: fresh() });
    assert.equal(statSync(join(copy, "node_modules/tool/index.js")).ino, statSync(join(root, "node_modules/tool/index.js")).ino, "one file under two names");
    assert.equal(readlinkSync(join(copy, "node_modules/.bin/tool")), "../tool/index.js");
    assert.equal(existsSync(join(copy, "node_modules/.cache")), false);
    assert.equal(existsSync(join(makeCopy({ withoutGit: true, from: root, to: join(work, `bare-${count}`), packages: false }), "node_modules")), false);
  });

  test("copies a package's file when it cannot be linked", () => {
    linkTree(join(root, "node_modules"), fresh(), () => {
      throw Object.assign(new Error("another disk"), { code: "EXDEV" });
    });
    assert.equal(readFileSync(join(fresh(), "tool/index.js"), "utf8"), "tool");
    assert.notEqual(statSync(join(fresh(), "tool/index.js")).ino, statSync(join(root, "node_modules/tool/index.js")).ino);
  });

  test("a change in the copy never reaches the site", () => {
    const copy = makeCopy({ withoutGit: true, from: root, to: fresh() });
    writeFileSync(join(copy, "pages/home.json"), "changed");
    assert.equal(readFileSync(join(root, "pages/home.json"), "utf8"), '{"path":"/"}');
  });

  test("lays an overlay over the copy, with nothing showing through from below", () => {
    const overlay = join(work, `overlay-${count}`);
    write("pages/home.json", '{"path":"/","title":"as it was"}', overlay);
    const copy = makeCopy({ withoutGit: true, from: root, to: fresh(), overlay, cleared: ["pages"] });
    assert.match(readFileSync(join(copy, "pages/home.json"), "utf8"), /as it was/);
    assert.equal(existsSync(join(copy, "pages/added.json")), false, "a page the owner added later is not in the snapshot");
    assert.equal(existsSync(join(copy, "package.json")), true);
  });

  test("refuses a folder inside the site, and one that is not empty", () => {
    assert.throws(() => makeCopy({ withoutGit: true, from: root, to: join(root, "copy") }), /goes outside it/);
    assert.throws(() => makeCopy({ withoutGit: true, from: root, to: join(root, "src") }), /goes outside it/);
    mkdirSync(fresh());
    writeFileSync(join(fresh(), "mine.txt"), "");
    assert.throws(() => makeCopy({ withoutGit: true, from: root, to: fresh() }), /not empty/);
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
