import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { guardWrangler, hiddenPrompt, readOnly } from "./provision/io.mjs";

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
  assert.equal((await io.git(["remote", "-v"])).code, 0);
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
  return {
    isRaw: false,
    raw: [],
    setRawMode(v) { this.raw.push(v); this.isRaw = v; },
    resume() {},
    pause() {},
    setEncoding() {},
    on(_e, h) { handlers.push(h); },
    removeListener(_e, h) { handlers.splice(handlers.indexOf(h), 1); },
    send(text) { for (const h of [...handlers]) h(text); },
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
