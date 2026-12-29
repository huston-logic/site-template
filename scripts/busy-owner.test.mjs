// The busy owner's script around its sessions: the arguments, what it says when a check breaks, which pages are the heaviest. The sessions
// themselves are played by worker/editor/busy-owner.test.ts. No browser, no build.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { cleanWebp } from "../worker/uploads/webp-clean.ts";
import { MAX_CARD_BYTES, MAX_SMALL_BYTES, MAX_WEB_BYTES, SMALL_WIDTH } from "../worker/uploads/convert.ts";
import { PICTURE } from "../worker/editor/busy-owner/player.ts";
import { heaviest, main, onGitHubForCode, parseArgs, pictureFor } from "./busy-owner.mjs";
import { browserEnv, copyEnv, essence, failureText, freePorts, runIn, tapsNamed } from "./busy-owner/run.mjs";

const work = mkdtempSync(join(tmpdir(), "busy-owner-test-"));
after(() => rmSync(work, { recursive: true, force: true }));

test("the arguments: everything by default, one stage or one copy when asked, never a guess", () => {
  assert.deepEqual(parseArgs([]), { stages: ["checks", "scans", "lighthouse"], copies: ["busy", "spare"], keep: false, allPages: false, find: null, limit: 3600 });
  assert.deepEqual(parseArgs(["--stage", "checks,scans", "--copy", "spare", "--keep", "--limit", "9"]), { stages: ["checks", "scans"], copies: ["spare"], keep: true, allPages: false, find: null, limit: 9 });
  assert.equal(parseArgs(["--copy", "busy", "--find", "npm run build"]).find, "npm run build");
  // The check job: with the page scans where the browser suite has no time for them, and more seconds for them.
  const job = (scans) => { const { stages, limit } = parseArgs(["--stage", "check-job"], () => scans); return [stages.join(), limit]; };
  assert.deepEqual([job(true), job(false)], [["checks,scans", 600], ["checks", 540]]);
  for (const wrong of [["--stage", "fast"], ["--stage", "checks,fast"], ["--limit", "soon"], ["--copy"], ["--all"]]) assert.throws(() => parseArgs(wrong), /Not understood/);
});

test("the slow stages run on GitHub for code, never on an owner's publish or inside a copy", () => {
  assert.equal(onGitHubForCode({ GITHUB_ACTIONS: "true", GITHUB_HEAD_REF: "feat/x" }), true);
  assert.equal(onGitHubForCode({ GITHUB_ACTIONS: "true" }), true, "a push to main");
  assert.equal(onGitHubForCode({ GITHUB_ACTIONS: "true", GITHUB_HEAD_REF: "change/owner-pvhdck9k" }), false);
  assert.equal(onGitHubForCode({ GITHUB_ACTIONS: "true", BUSY_OWNER_COPY: "1" }), false);
  assert.equal(onGitHubForCode({}), false);
});

test("a copy is marked, so nothing in it makes copies of its own", () => {
  assert.equal(copyEnv().BUSY_OWNER_COPY, "1");
  assert.equal("NODE_TEST_CONTEXT" in copyEnv(), false);
  assert.equal(copyEnv({ PW_PORT: "4850" }).PW_PORT, "4850");
});

test("a command's output and exit code come back, and one that is not there is a failure", async () => {
  const ok = await runIn(work, [process.execPath, "-e", "console.log('a; b $HOME')"], process.env);
  assert.deepEqual([ok.code, ok.output], [0, "a; b $HOME\n"]);
  assert.equal((await runIn(work, [process.execPath, "-e", "process.exit(3)"], process.env)).code, 3);
  assert.equal((await runIn(work, ["no-such-command"], process.env)).code, 1);
});

/** Waits for something another process does. */
const until = async (true_) => {
  for (let tries = 0; tries < 1200 && !true_(); tries += 1) await new Promise((done) => setTimeout(done, 50));
  assert.ok(true_(), "it never happened");
};
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    // A killed process nobody has collected yet still answers.
    return !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, "utf8"));
  } catch {
    return false;
  }
};

test("a command that outlasts its limit is ended with all it started, and has failed", async () => {
  const note = join(work, "grandchild");
  // The program is fixed text; where to write comes in through the environment, never built into the code.
  const code = 'const c = require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"]); require("fs").writeFileSync(process.env.BUSY_TEST_NOTE, String(c.pid)); console.log("under way"); setTimeout(() => {}, 60000)';
  const { code: ended, late, output, seconds } = await runIn(work, [process.execPath, "-e", code], { ...process.env, BUSY_TEST_NOTE: note }, { limit: 2 });
  assert.deepEqual([ended, late, output], [1, true, "under way\n"]);
  assert.ok(seconds < 20, `${seconds} s`);
  await until(() => !alive(Number(readFileSync(note, "utf8"))));
});

test("the ports are free and different", async () => {
  const ports = await freePorts(3);
  assert.equal(new Set(ports).size, 3);
  assert.ok(ports.every((port) => port > 1023));
});

test("the page scans take the browser asked for, then Playwright's own, then an installed Chrome where the system keeps it", async () => {
  const { chromium } = await import("@playwright/test");
  const own = chromium.executablePath();
  const found = (platform, ...there) => browserEnv({}, (path) => there.includes(path), platform, "/home/someone");
  assert.deepEqual(await browserEnv({ PW_CHROME: "/mine" }, () => true, "linux", "/home/someone"), { PW_CHROME: "/mine" });
  const lists = {
    darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/home/someone/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
    linux: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
  };
  for (const [platform, paths] of Object.entries(lists)) {
    assert.deepEqual(await found(platform, own, ...paths), {});
    for (const [at, path] of paths.entries()) assert.deepEqual(await found(platform, ...paths.slice(at)), { PW_CHROME: path });
  }
});

test("with no browser the page scans are an error that says what to do, never a pass", async () => {
  for (const platform of ["darwin", "linux", "win32"]) {
    await assert.rejects(browserEnv({}, () => false, platform, "/home/someone"), (error) => {
      assert.match(error.message, /There is no browser to scan the pages with\. Install Google Chrome \(on a Mac, in Applications; on Linux, the google-chrome or chromium package\), or set PW_CHROME to a Chrome or Chromium program\./);
      assert.doesNotMatch(error.message, /playwright install/);
      return true;
    });
  }
});

test("the proposed short lane for an owner's publish opens for the site editor's own App and no other", () => {
  const lane = readFileSync(new URL("../docs/proposals/build-13/ci.yml.proposed", import.meta.url), "utf8").match(/id: lane\n\s+if: (.*)/)?.[1] ?? "";
  for (const part of ["startsWith(github.head_ref, 'change/')", "vars.SITE_EDITOR_BOT != ''", "github.event.pull_request.user.login == vars.SITE_EDITOR_BOT"]) assert.ok(lane.split(" && ").includes(part), part);
  assert.doesNotMatch(lane, /endsWith|\|\|/);
});

describe("the copies", () => {
  /** A session that taps nothing, a copy that is one file, and one check, so a run takes no time. */
  const played = { player: { landed: new Map(), publishes: [], refusals: [], changedFiles: () => new Map() } };
  const folders = [];
  const makeCopy = ({ to }) => {
    folders.push(to);
    writeFileSync(join(to, "a-file"), "");
  };
  const quiet = (t) => {
    t.mock.method(console, "log", () => {});
    return t.mock.method(console, "error", () => {});
  };
  const gone = () => folders.splice(0).map((folder) => existsSync(folder));
  const slow = [{ name: "a check that hangs", command: [process.execPath, "-e", "setTimeout(() => {}, 60000)"] }];

  test("go when a session throws, when a copy cannot be made and when a check fails", async (t) => {
    quiet(t);
    const spareThrows = (name) => {
      if (name === "spare") throw new Error("the session broke");
      return played;
    };
    await assert.rejects(main(["--stage", "checks"], { tools: { play: spareThrows, makeCopy } }), /the session broke/);
    assert.deepEqual(gone(), [false]);
    const failsMidway = (options) => {
      makeCopy(options);
      throw new Error("the disk is full");
    };
    await assert.rejects(main(["--stage", "checks"], { tools: { play: () => played, makeCopy: failsMidway } }), /the disk is full/);
    assert.deepEqual(gone(), [false]);
    assert.equal(await main(["--stage", "checks"], { tools: { play: () => played, makeCopy, checks: [{ name: "x", command: [process.execPath, "-e", "process.exit(1)"] }] } }), 1);
    assert.deepEqual(gone(), [false, false]);
  });

  test("stay only with --keep", async (t) => {
    quiet(t);
    assert.equal(await main(["--stage", "checks", "--copy", "busy", "--keep"], { tools: { play: () => played, makeCopy, checks: [{ name: "x", command: [process.execPath, "-e", ""] }] } }), 0);
    const [kept] = folders;
    assert.deepEqual(gone(), [true]);
    rmSync(kept, { recursive: true, force: true });
  });

  test("the time limit is a failure that names the copy, the check and the seconds", async (t) => {
    const errors = quiet(t);
    const started = Date.now();
    assert.equal(await main(["--stage", "checks", "--copy", "busy", "--limit", "3"], { tools: { play: () => played, makeCopy, checks: slow } }), 1);
    assert.ok(Date.now() - started < 30_000);
    assert.match(errors.mock.calls.map((call) => call.arguments[0]).join("\n"), /RAN OUT OF TIME, and that is a failure\. The whole run may take 3 s\. It was stopped in: busy: a check that hangs, after \d+ s/);
    assert.deepEqual(gone(), [false]);
  });

  test("go when the run is interrupted, and so do the checks under way", async () => {
    for (const [signal, ended] of [["SIGTERM", 143], ["SIGINT", 130]]) {
      const temp = mkdtempSync(join(work, "tmp-"));
      const pid = join(work, `pid-${signal}`);
      const hangs = [process.execPath, "-e", `require("fs").writeFileSync(${JSON.stringify(pid)}, String(process.pid)); setTimeout(() => {}, 60000)`];
      const text = `
        import { writeFileSync } from "node:fs";
        const { main } = await import(${JSON.stringify(new URL("./busy-owner.mjs", import.meta.url).href)});
        const played = { player: { landed: new Map(), publishes: [], refusals: [], changedFiles: () => new Map() } };
        await main(["--stage", "checks", "--copy", "busy"], { tools: { play: () => played, makeCopy: ({ to }) => writeFileSync(to + "/a-file", ""), checks: [{ name: "x", command: ${JSON.stringify(hangs)} }] } });`;
      const child = spawn(process.execPath, ["--input-type=module", "-e", text], { cwd: fileURLToPath(new URL("..", import.meta.url)), env: { ...process.env, TMPDIR: temp }, stdio: "ignore" });
      const over = new Promise((done) => child.on("close", done));
      await until(() => existsSync(pid) && readFileSync(pid, "utf8") !== "");
      assert.equal(readdirSync(temp).filter((name) => name.startsWith("busy-owner-")).length, 1);
      child.kill(signal);
      assert.equal(await over, ended);
      assert.deepEqual(readdirSync(temp).filter((name) => name.startsWith("busy-owner-")), []);
      await until(() => !alive(Number(readFileSync(pid, "utf8"))));
    }
  });
});

describe("what it says when a check breaks", () => {
  const publishes = [
    { change: 1, taps: [{ key: "set section text", what: "/about /blocks/0/content/title" }] },
    { change: 2, taps: [{ key: "layout add", what: "faq (default) on /about" }, { key: "set notice /text", what: "settings:notice /text" }, { key: "layout add-doc", what: "posts" }] },
  ];

  test("shows a test run's failures, not its passes", () => {
    const shown = essence(["ok 1 - fine", "not ok 2 - the shipped notice is empty", "  error: |-", "    true !== false", "ok 3 - fine", "not ok 4 - later # SKIP"].join("\n"));
    assert.match(shown, /not ok 2 - the shipped notice is empty\n {2}error/);
    assert.doesNotMatch(shown, /ok 1 - fine|later/);
    assert.equal(essence("\u001b[31mred\u001b[0m"), "red");
  });

  test("names the owner's changes to what the output names, the last first", () => {
    assert.deepEqual(tapsNamed("about.json, block 2 (faq): too many", publishes), ["change 2: layout add (faq (default) on /about)", "change 1: set section text (/about /blocks/0/content/title)"]);
    assert.deepEqual(tapsNamed("src/content/notice.json is not empty", publishes), ["change 2: set notice /text (settings:notice /text)"]);
    assert.deepEqual(tapsNamed("Accessibility violations on /about (top of page)", publishes).length, 2);
    assert.deepEqual(tapsNamed("nothing known", publishes), []);
  });

  test("names the copy, the check, the change and how to find the one that broke it", () => {
    const text = failureText({ copy: "busy", step: "npm run build", output: "about.json, block 2: wrong", publishes, kept: "/tmp/x" });
    for (const part of ["Copy: busy. Check: npm run build.", "about.json, block 2: wrong", "change 2: layout add", "/tmp/x", '--copy busy --find "npm run build"']) assert.ok(text.includes(part), part);
    assert.match(failureText({ copy: "busy", step: "x", output: "?", publishes }), /To keep the copy for a look: npm run check:busy -- --copy busy --keep/);
    assert.match(failureText({ copy: "busy", step: "x", output: "?", publishes }), /The last change of the session: layout add-doc \(posts\)/);
  });
});

test("the heaviest pages count what they name: a page with a big picture comes before a long one", () => {
  const out = join(work, "out");
  mkdirSync(join(out, "images"), { recursive: true });
  writeFileSync(join(out, "images/big.webp"), "x".repeat(5000));
  writeFileSync(join(out, "index.html"), "x".repeat(900));
  writeFileSync(join(out, "about.html"), '<img src="/images/big.webp"/><a href="/gone.pdf">');
  writeFileSync(join(out, "contact.html"), "x".repeat(100));
  assert.deepEqual(heaviest(out, ["/", "/about", "/contact", "/missing"], 2), ["/about", "/"]);
  assert.deepEqual(heaviest(out, ["/", "/about", "/blog/new", "/blog/page/2"], 2), ["/blog/new", "/about"], "the newest post is always one");
  // A phone never loads the big picture that has a file for phones beside it.
  writeFileSync(join(out, "images/big-small.webp"), "x".repeat(500));
  writeFileSync(join(out, "phone.html"), '<picture><source srcSet="/images/big-small.webp" media="(max-width: 767px)" width="800"/><img src="/images/big.webp"/></picture>');
  writeFileSync(join(out, "wide.html"), '<picture><source media="(min-width: 768px)" srcSet="/images/big-small.webp"/><img src="/images/big.webp"/></picture>');
  assert.deepEqual(heaviest(out, ["/phone", "/", "/wide", "/about"], 4), ["/wide", "/about", "/", "/phone"]);
});

test("the pictures are what the site's converter would store: real WebP files, inside its limits, with nothing hidden in them", () => {
  const picture = (name) => fileURLToPath(new URL(`../tests/fixtures/pictures/${name}`, import.meta.url));
  for (const [name, most] of [["photo.webp", MAX_WEB_BYTES], ["small.webp", MAX_WEB_BYTES], ["photo-card.webp", MAX_CARD_BYTES], ["photo-small.webp", MAX_SMALL_BYTES]]) {
    const bytes = new Uint8Array(readFileSync(picture(name)));
    assert.ok(statSync(picture(name)).size <= most, name);
    assert.deepEqual(cleanWebp(bytes), bytes, name);
  }
  // A lossy WebP's own header: 14 bits each, after the frame's start code.
  const sizeOf = (name) => {
    const bytes = readFileSync(picture(name));
    const at = bytes.indexOf(Buffer.from([0x9d, 0x01, 0x2a]));
    return { width: bytes.readUInt16LE(at + 3) & 0x3fff, height: bytes.readUInt16LE(at + 5) & 0x3fff };
  };
  assert.deepEqual(sizeOf("photo.webp"), { ...PICTURE });
  assert.deepEqual(sizeOf("photo-small.webp"), { width: SMALL_WIDTH, height: Math.round((PICTURE.height * SMALL_WIDTH) / PICTURE.width) });
});

test("each file an upload brings is stood in for by a picture of its own size: the photo, its card and its phone copy", () => {
  const upload = (suffix) => pictureFor(`public/images/uploads/busy0004${suffix}.webp`, "");
  assert.deepEqual(["", "-card", "-small"].map(upload), ["photo.webp", "photo-card.webp", "photo-small.webp"]);
  assert.equal(pictureFor("public/images/uploads/busy0005.webp", ""), "small.webp");
  assert.equal(pictureFor("public/images/uploads/busy0005.webp", "/images/uploads/busy0005.webp"), "photo.webp", "the logo keeps its size");
});
