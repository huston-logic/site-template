import assert from "node:assert/strict";
import { test } from "node:test";
import { registry } from "../../src/blocks/definitions.ts";
import { createBlobCache } from "./blob-cache.ts";
import type { GitHub } from "./github.ts";
import { createSiteReader, readSite, validateSet, type SitePart } from "./site-reader.ts";
import { seedSite, FakeKv } from "./test-support.ts";

/** A GitHub that counts what is asked of it. */
function counted(github: GitHub) {
  const calls: Record<string, number> = {};
  const blobsAsked: string[][] = [];
  const proxy = new Proxy(github, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver) as unknown;
      if (typeof value !== "function" || typeof key !== "string") return value;
      return (...args: unknown[]) => {
        calls[key] = (calls[key] ?? 0) + 1;
        if (key === "blobs") blobsAsked.push([...(args[0] as string[])]);
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  return { github: proxy, calls, blobsAsked };
}

test("a full read gives the same snapshot as before, from one tree read and the blobs", async () => {
  const { github, calls } = counted(seedSite());
  const snapshot = await readSite(github);
  assert.equal(snapshot.partial, undefined);
  assert.ok(snapshot.pages.size >= 5 && snapshot.items.size > 0 && snapshot.forms.size >= 3 && snapshot.settings.size === 8);
  assert.notEqual(snapshot.registryIds, null);
  assert.equal(calls.fileAt ?? 0, 0, "no file is read on its own");
  assert.equal(calls.tree, 1);
  assert.equal(calls.blobs, 1, "every file text in one call");
  assert.deepEqual(validateSet(snapshot, snapshot.pages, registry, []), []);
});

test("only the parts asked for are read; the tree's own facts are always there; the snapshot says it is partial", async () => {
  const full = await readSite(seedSite());
  const cases: SitePart[][] = [["pages"], ["items", "settings"], ["forms", "pages"], [], ["registry"]];
  for (const parts of cases) {
    const { github, blobsAsked } = counted(seedSite());
    const snapshot = await readSite(github, { parts });
    assert.equal(snapshot.partial, true, parts.join());
    assert.equal(snapshot.pages.size > 0, parts.includes("pages"));
    assert.equal(snapshot.items.size > 0, parts.includes("items"));
    assert.equal(snapshot.forms.size > 0, parts.includes("forms"));
    assert.equal(snapshot.settings.size > 0, parts.includes("settings"));
    assert.equal(snapshot.registryIds !== null, parts.includes("registry"));
    for (const field of ["commit", "tree", "pagesTree", "imagesTree", "filesTree", "collectionsTree", "formsTree"] as const) assert.equal(snapshot[field], full[field], field);
    assert.deepEqual(snapshot.settingsShas, full.settingsShas);
    assert.deepEqual([...snapshot.images], [...full.images]);
    assert.deepEqual([...snapshot.files], [...full.files]);
    assert.equal(blobsAsked.flat().length > 0, parts.length > 0, "a tree-only read asks for no file");
  }
});

test("a partial snapshot can never be validated", async () => {
  const snapshot = await readSite(seedSite(), { parts: ["pages"] });
  assert.throws(() => validateSet(snapshot, snapshot.pages, registry, []), /partial/);
});

test("a reader asks for the head every time but reads a tree once and each file once", async () => {
  const { github, calls } = counted(seedSite());
  const reader = createSiteReader(github, new FakeKv().asNamespace());
  await reader.read();
  await reader.read(["pages"]);
  await reader.read([]);
  assert.equal(calls.headOfMain, 3);
  assert.equal(calls.tree, 1, "the same tree sha is not read twice");
  assert.equal(calls.blobs, 1, "the same files are not read twice");
});

test("a reader sees a new head after a commit, and reads only the files that changed", async () => {
  const base = seedSite();
  const { github, calls, blobsAsked } = counted(base);
  const kv = new FakeKv();
  const reader = createSiteReader(github, kv.asNamespace());
  const before = await reader.read();
  base.commitToMain({ "src/content/pages/hours.json": JSON.stringify({ ...(before.pages.get("/hours") as object), title: "Changed hours" }) + "\n" });
  const after = await reader.read();
  assert.notEqual(after.commit, before.commit);
  assert.equal((after.pages.get("/hours") as { title: string }).title, "Changed hours");
  assert.equal(calls.tree, 2);
  assert.equal(blobsAsked.length, 2);
  assert.equal(blobsAsked[1].length, 1, "one new file");
});

test("a failed tree read is not remembered", async () => {
  const base = seedSite();
  let fail = true;
  const flaky = new Proxy(base, {
    get(target, key) {
      const value = Reflect.get(target, key) as unknown;
      if (key === "tree") return async (sha: string) => (fail ? Promise.reject(new Error("down")) : target.tree(sha));
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as GitHub;
  const reader = createSiteReader(flaky);
  await assert.rejects(reader.read(), /down/);
  fail = false;
  assert.ok((await reader.read()).pages.size > 0);
});

test("readSite uses a cache it is given", async () => {
  const { github, calls } = counted(seedSite());
  const cache = createBlobCache({ github });
  await readSite(github, { cache });
  await readSite(github, { cache });
  assert.equal(calls.blobs, 1);
});

test("filesAt reads many files at several commits in a fixed number of calls; a path a commit lacks is null", async () => {
  const base = seedSite();
  const first = (await base.headOfMain()).commit;
  base.commitToMain({ "src/content/pages/hours.json": '{"path":"/hours","changed":true}\n' });
  const { github, calls } = counted(base);
  const reader = createSiteReader(github);
  const wanted = ["src/content/pages/hours.json", "src/content/pages/home.json", "src/content/pages/nothing.json"].flatMap((path) => [{ commit: first, path }, { commit: "main", path }]);
  const got = await reader.filesAt(wanted);
  assert.equal(got[0], (await base.fileAt(first, "src/content/pages/hours.json")));
  assert.equal(got[1], '{"path":"/hours","changed":true}\n');
  assert.equal(got[2], got[3], "an untouched file is the same at both");
  assert.equal(got[4], null);
  assert.equal(got[5], null);
  assert.equal(calls.treeOf, 2, "one per commit, not per file");
  assert.equal(calls.tree, 2);
  assert.equal(calls.blobs, 1);
  assert.equal(calls.fileAt ?? 0, 0);
});
