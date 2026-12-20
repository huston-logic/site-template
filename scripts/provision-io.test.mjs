import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { childEnv, guardWrangler, hiddenPrompt, loadSiteConfig, readOnly, realIo } from "./provision/io.mjs";

function baseIo(extra = {}) {
  const calls = [];
  const io = {
    env: {},
    calls,
    gh: async (m, p) => (calls.push(["gh", m, p]), { status: 200, json: {} }),
    cf: async (m, p) => (calls.push(["cf", m, p]), { status: 200, json: {} }),
    wrangler: async (args) => (calls.push(["wrangler", args]), { code: 0 }),
    git: async (args) => (calls.push(["git", args]), { code: 0, stdout: "" }),
    run: async (c) => (calls.push(["run", c]), { code: 0, stdout: "", stderr: "" }),
    readFile: () => "text",
    writeFile: () => calls.push(["writeFile"]),
    exists: () => true,
    ask: async () => "",
    askSecret: async () => "x",
    readSecretFile: () => "x",
    log: () => {},
    ...extra,
  };
  return io;
}

test("readOnly lets GET through", async () => {
  const io = readOnly(baseIo());
  assert.equal((await io.gh("GET", "user")).status, 200);
  assert.equal((await io.cf("GET", "/user/tokens/verify")).status, 200);
  assert.equal(io.readFile("a"), "text");
  assert.equal((await io.git(["rev-parse", "HEAD"])).code, 0);
  assert.equal((await io.git(["remote", "get-url", "origin"])).code, 0);
  assert.equal((await io.git(["ls-remote", "--heads", "origin", "x"])).code, 0);
  assert.equal((await io.run("git", ["--version"])).code, 0);
});

test("readOnly refuses git remote add, set-url and remove, and any run but --version", async () => {
  const io = readOnly(baseIo());
  for (const args of [["remote", "add", "x", "https://example.com/x.git"], ["remote", "set-url", "origin", "https://example.com/x.git"], ["remote", "remove", "origin"], ["remote"], ["remote", "-v"], ["fetch", "origin"]]) {
    await assert.rejects(() => io.git(args), /read-only/, args.join(" "));
  }
  await assert.rejects(() => io.run("node", ["-e", "1"]), /read-only/);
  await assert.rejects(() => io.run("node", ["--version", "--other"]), /read-only/);
  await assert.rejects(() => io.run("node"), /read-only/);
});

test("childEnv keeps the two sign-in tokens apart", () => {
  const env = { PATH: "/bin", HOME: "/h", CLOUDFLARE_API_TOKEN: "cf", CLOUDFLARE_ACCOUNT_ID: "acct", GH_TOKEN: "gh", GITHUB_TOKEN: "gh2" };
  assert.deepEqual(childEnv("node", env), { PATH: "/bin", HOME: "/h", CLOUDFLARE_ACCOUNT_ID: "acct" });
  assert.deepEqual(childEnv("gh", env), { PATH: "/bin", HOME: "/h", CLOUDFLARE_ACCOUNT_ID: "acct", GH_TOKEN: "gh", GITHUB_TOKEN: "gh2" });
  assert.deepEqual(childEnv("wrangler", env), { PATH: "/bin", HOME: "/h", CLOUDFLARE_API_TOKEN: "cf", CLOUDFLARE_ACCOUNT_ID: "acct" });
  assert.equal(env.GH_TOKEN, "gh", "the input is not changed");
});

test("the real Wrangler runner uses the site's own binary, writes stdin exactly, and gives it no GitHub token", async () => {
  const dir = mkdtempSync(join(tmpdir(), "prov-wr-"));
  const io = realIo({ env: { PATH: process.env.PATH, GH_TOKEN: "gh-token", CLOUDFLARE_API_TOKEN: "cf-token" }, cwd: dir });
  assert.deepEqual(await io.wrangler(["--version"], { cwd: dir }), { code: 1, missing: true });
  mkdirSync(join(dir, "node_modules", ".bin"), { recursive: true });
  const bin = join(dir, "node_modules", ".bin", "wrangler");
  writeFileSync(bin, '#!/bin/sh\ncat > "$1"\nprintf \'%s|%s\' "$GH_TOKEN" "$CLOUDFLARE_API_TOKEN" > "$2"\n');
  chmodSync(bin, 0o755);
  const out1 = join(dir, "stdin.txt");
  const out2 = join(dir, "env.txt");
  assert.equal((await io.wrangler([out1, out2], { cwd: dir, stdin: "abc" })).code, 0);
  assert.equal(readFileSync(out1, "utf8"), "abc");
  assert.equal(readFileSync(out2, "utf8"), "|cf-token");
});

test("a site's config is read in a child that sees only PATH and HOME", async () => {
  const dir = mkdtempSync(join(tmpdir(), "prov-cfg-"));
  writeFileSync(join(dir, "site.config.ts"), 'export const siteConfig = { name: "x", token: process.env.CLOUDFLARE_API_TOKEN ?? null, other: process.env.PROV_TEST_OTHER ?? null };\n');
  process.env.CLOUDFLARE_API_TOKEN = "cf-token";
  process.env.PROV_TEST_OTHER = "other";
  try {
    assert.deepEqual(await loadSiteConfig(dir), { name: "x", token: null, other: null });
  } finally {
    delete process.env.CLOUDFLARE_API_TOKEN;
    delete process.env.PROV_TEST_OTHER;
  }
  writeFileSync(join(dir, "site.config.ts"), "throw new Error('boom SECRET');\n");
  await assert.rejects(() => loadSiteConfig(dir), (e) => !String(e.message).includes("SECRET"));
});

test("a Cloudflare call has a timeout, and a failed or timed-out call is status 0", async () => {
  const realFetch = globalThis.fetch;
  let signal = null;
  try {
    globalThis.fetch = async (_url, init) => {
      signal = init.signal;
      throw new DOMException("timed out", "TimeoutError");
    };
    const r = await realIo({ env: { CLOUDFLARE_API_TOKEN: "t" } }).cf("GET", "/user/tokens/verify");
    assert.deepEqual(r, { status: 0, json: null });
    assert.ok(signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("readOnly throws on every write", async () => {
  const io = readOnly(baseIo());
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    await assert.rejects(() => io.gh(method, "repos/a/b"), /read-only: .*repos\/a\/b/);
    await assert.rejects(() => io.cf(method, "/accounts/1/x"), /read-only/);
  }
  await assert.rejects(() => io.wrangler(["secret", "put", "X"], {}), /read-only/);
  await assert.rejects(() => io.git(["push"], {}), /read-only/);
  await assert.rejects(() => io.run("npm", ["ci"], {}), /read-only/);
  assert.throws(() => io.writeFile("x", "y"), /read-only/);
  await assert.rejects(() => io.askSecret("q"), /read-only/);
});

test("guardWrangler restores a changed wrangler.jsonc and throws", async () => {
  const dir = mkdtempSync(join(tmpdir(), "prov-io-"));
  const file = join(dir, "wrangler.jsonc");
  writeFileSync(file, "ORIGINAL");
  const real = baseIo({
    readFile: (p) => readFileSync(p, "utf8"),
    writeFile: (p, t) => writeFileSync(p, t),
    wrangler: async () => (writeFileSync(file, "CHANGED"), { code: 0 }),
  });
  const io = guardWrangler(real, file);
  await assert.rejects(() => io.wrangler(["secret", "put", "X"], {}), /Wrangler changed wrangler\.jsonc; it was put back\. Stopping\./);
  assert.equal(readFileSync(file, "utf8"), "ORIGINAL");
});

test("guardWrangler passes when the file is unchanged", async () => {
  const dir = mkdtempSync(join(tmpdir(), "prov-io-"));
  const file = join(dir, "wrangler.jsonc");
  writeFileSync(file, "SAME");
  const real = baseIo({ readFile: (p) => readFileSync(p, "utf8"), writeFile: (p, t) => writeFileSync(p, t) });
  const io = guardWrangler(real, file);
  assert.equal((await io.wrangler(["secret", "put", "X"], {})).code, 0);
});

function fakeTty() {
  const handlers = [];
  const byEvent = { data: [], end: [], close: [] };
  return {
    isRaw: false,
    raw: [],
    setRawMode(v) { this.raw.push(v); this.isRaw = v; },
    resume() {},
    pause() {},
    setEncoding() {},
    on(e, h) { byEvent[e].push(h); handlers.push(h); },
    removeListener(e, h) { byEvent[e].splice(byEvent[e].indexOf(h), 1); handlers.splice(handlers.indexOf(h), 1); },
    send(text) { for (const h of [...byEvent.data]) h(text); },
    finish(e = "end") { for (const h of [...byEvent[e]]) h(); },
    handlers,
  };
}

test("hiddenPrompt reads without echo and restores raw mode", async () => {
  const input = fakeTty();
  const written = [];
  const p = hiddenPrompt("Key?", { input, output: { write: (t) => written.push(t) }, exit: () => assert.fail("no exit") });
  input.send("ab");
  input.send("c\x7f");
  input.send("d\r");
  assert.equal(await p, "abd");
  assert.deepEqual(input.raw, [true, false]);
  assert.ok(!written.join("").includes("abd"));
});

test("hiddenPrompt on Ctrl-C restores the terminal and exits 130", () => {
  const input = fakeTty();
  let code = null;
  hiddenPrompt("Key?", { input, output: { write() {} }, exit: (c) => { code = c; } });
  input.send("ab\x03");
  assert.equal(code, 130);
  assert.deepEqual(input.raw, [true, false]);
  assert.equal(input.handlers.length, 0);
});

test("hiddenPrompt when the input ends answers empty, restores the terminal and leaves nothing listening", async () => {
  for (const event of ["end", "close"]) {
    const input = fakeTty();
    const p = hiddenPrompt("Key?", { input, output: { write() {} }, exit: () => assert.fail("no exit") });
    input.send("ab");
    input.finish(event);
    assert.equal(await p, "");
    assert.deepEqual(input.raw, [true, false]);
    assert.equal(input.handlers.length, 0);
  }
});

test("hiddenPrompt ignores arrow keys and other escape sequences, also split across chunks", async () => {
  const input = fakeTty();
  const p = hiddenPrompt("Key?", { input, output: { write() {} }, exit: () => assert.fail("no exit") });
  input.send("a\u001b[A\u001b[1;5Cb");
  input.send("\u001bOA");
  input.send("\u001b");
  input.send("[");
  input.send("Bc\r");
  assert.equal(await p, "abc");
});
