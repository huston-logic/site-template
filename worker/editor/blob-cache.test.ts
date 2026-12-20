import assert from "node:assert/strict";
import { test } from "node:test";
import { gitBlobSha, createBlobCache } from "./blob-cache.ts";
import { FakeGitHub, gitBlobSha as fakeSha } from "./fake-github.ts";
import type { GitHub } from "./github.ts";
import { FakeKv } from "./test-support.ts";

const sha = (text: string): string => fakeSha(text);

/** A GitHub whose blobs() is counted, over some texts by sha. */
function source(texts: string[], extra: Record<string, string | null> = {}) {
  const table = new Map<string, string | null>([...texts.map((text): [string, string | null] => [sha(text), text]), ...Object.entries(extra)]);
  const asked: string[][] = [];
  const github = {
    async blobs(shas: readonly string[]) {
      asked.push([...shas]);
      return new Map(shas.map((s) => [s, table.get(s) ?? null]));
    },
  } as unknown as GitHub;
  return { github, asked };
}

function counted(kv: FakeKv) {
  const ops: string[] = [];
  const wrap = {
    get: async (key: string | string[], type?: "text") => (ops.push(Array.isArray(key) ? `get ${key.length}` : "get 1"), kv.get(key, type)),
    put: async (key: string, value: string, options?: { expirationTtl?: number }) => (ops.push("put"), kv.put(key, value, options)),
  } as unknown as KVNamespace;
  return { kv: wrap, ops };
}

function captureLog<T>(run: () => Promise<T>): Promise<{ value: T; lines: string[] }> {
  const lines: string[] = [];
  const original = console.log;
  console.log = (line: string) => void lines.push(String(line));
  return run().then(
    (value) => ((console.log = original), { value, lines }),
    (error: unknown) => {
      console.log = original;
      throw error;
    },
  );
}

test("gitBlobSha is git's own blob sha, for ASCII and for UTF-8", async () => {
  assert.equal(await gitBlobSha("hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a");
  assert.equal(await gitBlobSha(""), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
  for (const text of ["Café — open\n", "日本語", '{"a":1}\n']) assert.equal(await gitBlobSha(text), sha(text));
});

test("a cold read asks GitHub once and writes each text under its sha for 30 days; a later request reads only the cache", async () => {
  const texts = ["one\n", "two\n", "three\n"];
  const { github, asked } = source(texts);
  const store = new FakeKv();
  const first = counted(store);
  const got = await createBlobCache({ github, kv: first.kv }).texts(texts.map(sha));
  assert.deepEqual([...got.values()], texts);
  assert.equal(asked.length, 1);
  assert.deepEqual(first.ops, ["get 3", "put", "put", "put"]);
  for (const text of texts) assert.equal(store.ttlOf(`blob:${sha(text)}`), 30 * 24 * 60 * 60);

  const second = counted(store);
  const again = await createBlobCache({ github, kv: second.kv }).texts(texts.map(sha));
  assert.deepEqual([...again.values()], texts);
  assert.equal(asked.length, 1, "GitHub was not asked again");
  assert.deepEqual(second.ops, ["get 3"], "one bulk read, no writes");
});

test("keys are read 100 at a time", async () => {
  const texts = Array.from({ length: 250 }, (_, i) => `file ${i}\n`);
  const { github } = source(texts);
  const store = new FakeKv();
  for (const text of texts) store.store.set(`blob:${sha(text)}`, { value: text, ttl: undefined });
  const run = counted(store);
  const got = await createBlobCache({ github, kv: run.kv }).texts(texts.map(sha));
  assert.equal(got.size, 250);
  assert.deepEqual(run.ops, ["get 100", "get 100", "get 50"]);
});

test("one cache does not ask twice for the same file", async () => {
  const { github, asked } = source(["a\n"]);
  const run = counted(new FakeKv());
  const cache = createBlobCache({ github, kv: run.kv });
  await cache.texts([sha("a\n")]);
  await cache.texts([sha("a\n")]);
  assert.equal(asked.length, 1);
  assert.deepEqual(run.ops, ["get 1", "put"]);
});

test("a cached text that does not match its sha is not used: it is read again, replaced, and logged without the text", async () => {
  const { github, asked } = source(["right\n"]);
  const store = new FakeKv();
  store.store.set(`blob:${sha("right\n")}`, { value: "tampered with SECRET-TEXT\n", ttl: undefined });
  const { value, lines } = await captureLog(() => createBlobCache({ github, kv: store.asNamespace() }).texts([sha("right\n")]));
  assert.equal(value.get(sha("right\n")), "right\n");
  assert.equal(asked.length, 1);
  assert.equal(store.store.get(`blob:${sha("right\n")}`)?.value, "right\n");
  assert.deepEqual(lines.map((line) => JSON.parse(line) as unknown), [{ event: "editor_blob_cache_mismatch", count: 1 }]);
  assert.ok(lines.every((line) => !line.includes("SECRET-TEXT") && !line.includes(sha("right\n"))));
});

test("a binary or missing file is null and is not cached; a text over 1 MiB is used but not cached", async () => {
  const big = "x".repeat(1024 * 1024 + 1);
  const { github } = source([big], { [sha("bin")]: null });
  const store = new FakeKv();
  const got = await createBlobCache({ github, kv: store.asNamespace() }).texts([sha(big), sha("bin"), sha("gone")]);
  assert.equal(got.get(sha(big)), big);
  assert.equal(got.get(sha("bin")), null);
  assert.equal(got.get(sha("gone")), null);
  assert.deepEqual([...store.store.keys()], []);
});

test("a cache that fails to write or to read never fails the read; each is logged once as a fixed event", async () => {
  const { github } = source(["a\n", "b\n"]);
  const broken = {
    get: async () => {
      throw new Error("KV GET failed: 503 secret detail");
    },
    put: async () => {
      throw new Error("KV PUT failed: 429 secret detail");
    },
  } as unknown as KVNamespace;
  const { value, lines } = await captureLog(() => createBlobCache({ github, kv: broken }).texts([sha("a\n"), sha("b\n")]));
  assert.deepEqual([...value.values()], ["a\n", "b\n"]);
  const events = lines.map((line) => (JSON.parse(line) as { event: string }).event);
  assert.deepEqual(events.sort(), ["editor_blob_cache_read_failed", "editor_blob_cache_write_failed"]);
  assert.ok(lines.every((line) => !line.includes("secret detail")));
});

test("with no KV it still reads through GitHub and remembers for the request", async () => {
  const { github, asked } = source(["a\n"]);
  const cache = createBlobCache({ github });
  assert.equal((await cache.texts([sha("a\n")])).get(sha("a\n")), "a\n");
  await cache.texts([sha("a\n")]);
  assert.equal(asked.length, 1);
});

test("it reads FakeGitHub's own files", async () => {
  const github = new FakeGitHub({ "a.json": '{"a":1}\n', "b.json": "[]\n" });
  const entries = (await github.tree((await github.headOfMain()).tree)).filter((entry) => entry.type === "blob");
  const got = await createBlobCache({ github }).texts(entries.map((entry) => entry.sha));
  assert.deepEqual([...got.values()].sort(), ['{"a":1}\n', "[]\n"].sort());
});

test("one request writes at most 200 texts to KV; the next request writes the rest", async () => {
  const texts = Array.from({ length: 300 }, (_, i) => `file ${i}\n`);
  const { github } = source(texts);
  const kv = new FakeKv();
  const first = counted(kv);
  const got = await createBlobCache({ github, kv: first.kv }).texts(texts.map(sha));
  assert.equal(got.size, 300, "every text is still returned");
  assert.equal(first.ops.filter((op) => op === "put").length, 200);
  const second = counted(kv);
  await createBlobCache({ github, kv: second.kv }).texts(texts.map(sha));
  assert.equal(second.ops.filter((op) => op === "put").length, 100);
  const third = counted(kv);
  await createBlobCache({ github, kv: third.kv }).texts(texts.map(sha));
  assert.equal(third.ops.filter((op) => op === "put").length, 0);
});

test("a text from GitHub that does not hash to its sha is used for the request but never cached", async () => {
  const good = "good\n";
  const { github } = source([good], { [sha("other\n")]: "not what that sha names\n" });
  const kv = new FakeKv();
  const { kv: wrapped, ops } = counted(kv);
  const { value, lines } = await captureLog(() => createBlobCache({ github, kv: wrapped }).texts([sha(good), sha("other\n")]));
  assert.equal(value.get(sha("other\n")), "not what that sha names\n");
  assert.equal(ops.filter((op) => op === "put").length, 1, "only the text that matches its sha is written");
  assert.ok(lines.some((line) => line.includes("editor_blob_cache_mismatch")));
  assert.ok(lines.every((line) => !line.includes("not what that sha names")));
});
