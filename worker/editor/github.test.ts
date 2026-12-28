import assert from "node:assert/strict";
import { test } from "node:test";
import { FakeGitHub } from "./fake-github.ts";
import { createGitHub, GitHubError, signAppJwt } from "./github.ts";

const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) } as const;
const NOW = Date.parse("2026-11-25T12:00:00.000Z");

function pem(label: string, der: Uint8Array): string {
  const body = Buffer.from(der).toString("base64").replace(/(.{64})/g, "$1\n");
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----\n`;
}

/** Strips the PKCS#8 envelope (header up to and including the OCTET STRING length) to get the PKCS#1 key. */
function pkcs1From(pkcs8: Uint8Array): Uint8Array {
  const marker = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00, 0x04];
  let at = 0;
  for (let i = 0; i < pkcs8.length; i++) if (marker.every((byte, j) => pkcs8[i + j] === byte)) at = i + marker.length;
  const lengthBytes = pkcs8[at] === 0x82 ? 3 : pkcs8[at] === 0x81 ? 2 : 1;
  return pkcs8.slice(at + lengthBytes);
}

const pair = (await crypto.subtle.generateKey(RS256, true, ["sign", "verify"])) as CryptoKeyPair;
const pkcs8 = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
const PKCS8_PEM = pem("PRIVATE KEY", pkcs8);
const PKCS1_PEM = pem("RSA PRIVATE KEY", pkcs1From(pkcs8));

interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}
type Reply = { status?: number; json?: unknown };

function mock(routes: Record<string, Reply | Reply[]>) {
  const calls: Call[] = [];
  const queues = new Map(Object.entries(routes).map(([key, value]) => [key, Array.isArray(value) ? [...value] : [value]]));
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>));
    calls.push({ method, url, headers, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    const key = `${method} ${url.replace("https://api.github.com", "")}`;
    const queue = queues.get(key);
    const reply = queue && (queue.length > 1 ? queue.shift() : queue[0]);
    if (!reply) return new Response(JSON.stringify({ message: "unrouted secret-body" }), { status: 599 });
    return new Response(reply.status === 204 ? null : JSON.stringify(reply.json ?? {}), { status: reply.status ?? 200 });
  };
  return { calls, fetcher };
}

const TOKEN_ROUTE = { "POST /app/installations/77/access_tokens": { status: 201, json: { token: "ghs_secrettoken", expires_at: "2026-11-25T13:00:00Z" } } };
/** What GitHub's GraphQL answers to the head-of-branch query. */
const HEAD = (commit: string, tree: string) => ({ data: { repository: { ref: { target: { oid: commit, tree: { oid: tree } } } } } });
const BASE = { appId: "123", installationId: "77", owner: "acme", repo: "site", userAgent: "site-editor", now: () => NOW };

test("signAppJwt signs RS256 with iat now-60 and exp +540, for PKCS#8 and PKCS#1 keys", async () => {
  for (const key of [PKCS8_PEM, PKCS1_PEM]) {
    const jwt = await signAppJwt("123", key, NOW);
    const [head, claims, sig] = jwt.split(".");
    assert.deepEqual(JSON.parse(Buffer.from(head, "base64url").toString()), { alg: "RS256", typ: "JWT" });
    const body = JSON.parse(Buffer.from(claims, "base64url").toString());
    assert.deepEqual(body, { iat: NOW / 1000 - 60, exp: NOW / 1000 + 540, iss: "123" });
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pair.publicKey, Buffer.from(sig, "base64url"), new TextEncoder().encode(`${head}.${claims}`));
    assert.equal(ok, true);
  }
});

test("token request names the one repo and permissions; the token is reused", async () => {
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "POST /graphql": { json: HEAD("c1", "t1") },
    "GET /repos/acme/site/git/commits/c1": { json: { tree: { sha: "t1" }, parents: [{ sha: "c0" }] } },
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS1_PEM, fetch: fetcher });
  assert.deepEqual(await gh.headOfMain(), { commit: "c1", tree: "t1" });
  assert.equal(await gh.commitParent("c1"), "c0");
  const tokenCalls = calls.filter((c) => c.url.endsWith("/access_tokens"));
  assert.equal(tokenCalls.length, 1);
  assert.deepEqual(tokenCalls[0].body, {
    repositories: ["site"],
    permissions: { contents: "write", pull_requests: "write", issues: "write", checks: "read", metadata: "read" },
  });
  assert.match(tokenCalls[0].headers.authorization, /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  const api = calls.find((c) => c.url.endsWith("/graphql"));
  assert.equal(api?.headers.authorization, "Bearer ghs_secrettoken");
  assert.equal(api?.headers.accept, "application/vnd.github+json");
  assert.equal(api?.headers["x-github-api-version"], "2022-11-28");
  assert.equal(api?.headers["user-agent"], "site-editor");
});

test("a token within five minutes of expiry is replaced", async () => {
  let clock = NOW;
  const { calls, fetcher } = mock({ ...TOKEN_ROUTE, "GET /repos/acme/site/git/commits/c1": { json: { parents: [{ sha: "c0" }] } } });
  const gh = createGitHub({ ...BASE, now: () => clock, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  await gh.commitParent("c1");
  clock = NOW + 54 * 60 * 1000;
  await gh.commitParent("c1");
  assert.equal(calls.filter((c) => c.url.endsWith("/access_tokens")).length, 1);
  clock = NOW + 56 * 60 * 1000;
  await gh.commitParent("c1");
  assert.equal(calls.filter((c) => c.url.endsWith("/access_tokens")).length, 2);
});

test("enableAutoMerge sends the squash mutation and maps the clean-status answer", async () => {
  const queued = mock({ ...TOKEN_ROUTE, "POST /graphql": { json: { data: {} } } });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: queued.fetcher });
  assert.equal(await gh.enableAutoMerge("PR_node"), "queued");
  const sent = queued.calls.find((c) => c.url.endsWith("/graphql"))?.body as { query: string; variables: unknown };
  assert.match(sent.query, /enablePullRequestAutoMerge\(input: \{ pullRequestId: \$pullRequestId, mergeMethod: SQUASH \}\)/);
  assert.deepEqual(sent.variables, { pullRequestId: "PR_node" });

  const clean = mock({ ...TOKEN_ROUTE, "POST /graphql": { json: { errors: [{ message: "Pull request is in clean status" }] } } });
  const gh2 = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: clean.fetcher });
  assert.equal(await gh2.enableAutoMerge("PR_node"), "clean");

  const off = mock({ ...TOKEN_ROUTE, "POST /graphql": { json: { errors: [{ message: "Auto merge is not allowed for this repository" }] } } });
  const gh4 = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: off.fetcher });
  assert.equal(await gh4.enableAutoMerge("PR_node"), "not_allowed");

  const other = mock({ ...TOKEN_ROUTE, "POST /graphql": { json: { errors: [{ message: "Something else went wrong" }] } } });
  const gh3 = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: other.fetcher });
  await assert.rejects(gh3.enableAutoMerge("PR_node"), (e: unknown) => e instanceof GitHubError && !e.message.includes("wrong"));
});

test("a 404 becomes a GitHubError whose message holds no secret, URL or body", async () => {
  const { fetcher } = mock({ ...TOKEN_ROUTE, "GET /repos/acme/site/git/commits/c1": { status: 404, json: { message: "Not Found secret-body" } } });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  await assert.rejects(gh.commitParent("c1"), (e: unknown) => {
    assert.ok(e instanceof GitHubError);
    assert.equal(e.status, 404);
    assert.equal(e.message, "GitHub read commit failed (404)");
    for (const secret of ["ghs_secrettoken", "PRIVATE KEY", "secret-body", "api.github.com", "acme"]) assert.ok(!e.message.includes(secret));
    return true;
  });
});

test("a failed token request throws without leaking", async () => {
  const { fetcher } = mock({ "POST /app/installations/77/access_tokens": { status: 401, json: { message: "Bad credentials" } } });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  await assert.rejects(gh.headOfMain(), (e: unknown) => e instanceof GitHubError && e.message === "GitHub installation token failed (401)");
});

test("one retry on a server error, then success", async () => {
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "GET /repos/acme/site/git/commits/c1": [{ status: 502 }, { json: { parents: [{ sha: "c0" }] } }],
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.equal(await gh.commitParent("c1"), "c0");
  assert.equal(calls.filter((c) => c.url.includes("/git/commits/c1")).length, 2);
});

test("a write is never sent twice: a 5xx on POST /pulls is tried once", async () => {
  const { calls, fetcher } = mock({ ...TOKEN_ROUTE, "POST /repos/acme/site/pulls": [{ status: 502 }, { status: 201, json: { number: 4 } }] });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  await assert.rejects(gh.openPull({ head: "change/owner-a", title: "t", body: "b" }), (e: unknown) => e instanceof GitHubError && e.status === 502);
  assert.equal(calls.filter((c) => c.url.endsWith("/pulls")).length, 1);
});

test("the token request is retried like a read", async () => {
  const { calls, fetcher } = mock({
    "POST /app/installations/77/access_tokens": [{ status: 502 }, { status: 201, json: { token: "ghs_x", expires_at: "2026-11-25T13:00:00Z" } }],
    "GET /repos/acme/site/git/commits/c1": { json: { parents: [{ sha: "c0" }] } },
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.equal(await gh.commitParent("c1"), "c0");
  assert.equal(calls.filter((c) => c.url.endsWith("/access_tokens")).length, 2);
});

test("branchHead and listBranches read refs; listPulls reads 100 a page and up to 3 pages of open ones", async () => {
  const hundred = Array.from({ length: 100 }, (_, i) => ({ number: i + 1, state: "open" }));
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "GET /repos/acme/site/git/ref/heads/change/owner-a": { json: { object: { sha: "s1" } } },
    "GET /repos/acme/site/git/ref/heads/change/owner-b": { status: 404 },
    "GET /repos/acme/site/git/matching-refs/heads/change/owner-": { json: [{ ref: "refs/heads/change/owner-a", object: { sha: "s1" } }, { ref: "refs/heads/change/owner-c", object: { sha: "s2" } }] },
    "GET /repos/acme/site/pulls?state=open&sort=created&direction=desc&per_page=100&page=1": { json: hundred },
    "GET /repos/acme/site/pulls?state=open&sort=created&direction=desc&per_page=100&page=2": { json: hundred },
    "GET /repos/acme/site/pulls?state=open&sort=created&direction=desc&per_page=100&page=3": { json: hundred },
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.equal(await gh.branchHead("change/owner-a"), "s1");
  assert.equal(await gh.branchHead("change/owner-b"), null);
  assert.deepEqual(await gh.listBranches("change/owner-"), [
    { name: "change/owner-a", sha: "s1" },
    { name: "change/owner-c", sha: "s2" },
  ]);
  assert.equal((await gh.listPulls("open")).length, 300);
  assert.equal(calls.filter((c) => c.url.includes("/pulls?state=open")).length, 3);
});

test("fileAt decodes UTF-8 base64 and returns null on 404", async () => {
  const content = Buffer.from('{"title":"Café — open"}\n').toString("base64").replace(/(.{20})/g, "$1\n");
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "GET /repos/acme/site/contents/src/content/pages/home.json?ref=c1": { json: { content, encoding: "base64" } },
    "GET /repos/acme/site/contents/src/content/pages/gone.json?ref=c1": { status: 404 },
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.equal(await gh.fileAt("c1", "src/content/pages/home.json"), '{"title":"Café — open"}\n');
  assert.equal(await gh.fileAt("c1", "src/content/pages/gone.json"), null);
  assert.equal(calls.length, 3);
});

test("createCommit builds a tree on the base tree, then the commit; setBranch falls back to a forced update", async () => {
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "GET /repos/acme/site/git/commits/c1": { json: { tree: { sha: "t1" } } },
    "POST /repos/acme/site/git/trees": { status: 201, json: { sha: "t2" } },
    "POST /repos/acme/site/git/commits": { status: 201, json: { sha: "c2" } },
    "POST /repos/acme/site/git/refs": { status: 422, json: { message: "Reference already exists" } },
    "PATCH /repos/acme/site/git/refs/heads/change/owner-1": { json: {} },
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  const sha = await gh.createCommit({ baseCommit: "c1", files: [{ path: "a/b.json", content: "{}" }], message: "content: x" });
  assert.equal(sha, "c2");
  assert.deepEqual(calls.find((c) => c.url.endsWith("/git/trees"))?.body, {
    base_tree: "t1",
    tree: [{ path: "a/b.json", mode: "100644", type: "blob", content: "{}" }],
  });
  assert.deepEqual(calls.find((c) => c.url.endsWith("/git/commits") && c.method === "POST")?.body, { message: "content: x", tree: "t2", parents: ["c1"] });
  await gh.setBranch("change/owner-1", "c2");
  assert.deepEqual(calls.find((c) => c.method === "PATCH")?.body, { sha: "c2", force: true });
});

test("openPull maps fields and a merged pull request keeps its merge commit", async () => {
  const raw = {
    number: 5,
    node_id: "PR_5",
    title: "change: hours",
    state: "closed",
    merged_at: "2026-11-25T10:00:00Z",
    created_at: "2026-11-25T09:00:00Z",
    closed_at: "2026-11-25T10:00:00Z",
    head: { ref: "change/owner-1", sha: "h1" },
    merge_commit_sha: "m1",
    user: { login: "editor[bot]" },
    body: null,
    html_url: "https://github.com/acme/site/pull/5",
  };
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "POST /repos/acme/site/pulls": { status: 201, json: { ...raw, state: "open", merged_at: null, merge_commit_sha: "test-merge" } },
    "GET /repos/acme/site/pulls/5": { json: raw },
    "GET /repos/acme/site/pulls/6": { status: 404 },
  });
  const gh = createGitHub({ ...BASE, branch: "trunk", privateKeyPem: PKCS8_PEM, fetch: fetcher });
  const opened = await gh.openPull({ head: "change/owner-1", title: "change: hours", body: "b" });
  assert.equal(opened.mergeCommitSha, null);
  assert.equal(opened.merged, false);
  assert.deepEqual(calls.find((c) => c.url.endsWith("/pulls"))?.body, { title: "change: hours", head: "change/owner-1", base: "trunk", body: "b" });
  const merged = await gh.getPull(5);
  assert.equal(merged?.merged, true);
  assert.equal(merged?.mergeCommitSha, "m1");
  assert.equal(merged?.body, "");
  assert.equal(await gh.getPull(6), null);
});

test("compare, checkRuns, pullFiles, listPulls and openIssue use the right requests", async () => {
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "GET /repos/acme/site/compare/a...b": { json: { status: "ahead" } },
    "GET /repos/acme/site/commits/b/check-runs?per_page=100": { json: { check_runs: [{ name: "check", status: "completed", conclusion: "success" }, { name: "a11y", status: "in_progress", conclusion: null, id: 7, app: { slug: "github-actions" } }] } },
    "GET /repos/acme/site/pulls/5/files?per_page=100": { json: [{ filename: "x.json", status: "modified" }] },
    "GET /repos/acme/site/pulls?state=all&sort=created&direction=desc&per_page=100&page=1": { json: [] },
    "POST /repos/acme/site/issues": { status: 201, json: { number: 9, html_url: "https://github.com/acme/site/issues/9" } },
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.equal(await gh.compare("a", "b"), "ahead");
  assert.deepEqual(await gh.checkRuns("b"), [
    { name: "check", status: "completed", conclusion: "success" },
    { name: "a11y", status: "in_progress", conclusion: null, id: 7, app: "github-actions" },
  ]);
  assert.deepEqual(await gh.pullFiles(5), [{ path: "x.json", status: "modified" }]);
  assert.deepEqual(await gh.listPulls("all"), []);
  assert.deepEqual(await gh.openIssue({ title: "t", body: "b", labels: ["owner-request"] }), { number: 9, url: "https://github.com/acme/site/issues/9" });
  assert.deepEqual(calls.find((c) => c.url.endsWith("/issues"))?.body, { title: "t", body: "b", labels: ["owner-request"] });
});

test("tree lists blobs and folders; headOfMain reads the configured branch", async () => {
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "POST /graphql": { json: HEAD("c1", "t1") },
    "GET /repos/acme/site/git/trees/t1?recursive=1": { json: { tree: [{ path: "src", sha: "s", type: "tree" }, { path: "src/a.json", sha: "b", type: "blob" }, { path: "sub", sha: "x", type: "commit" }] } },
  });
  const gh = createGitHub({ ...BASE, branch: "trunk", privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.equal((await gh.headOfMain()).tree, "t1");
  assert.deepEqual(calls.find((c) => c.url.endsWith("/graphql"))?.body, {
    query: (calls.find((c) => c.url.endsWith("/graphql"))?.body as { query: string }).query,
    variables: { owner: "acme", name: "site", ref: "refs/heads/trunk" },
  });
  assert.deepEqual(await gh.tree("t1"), [
    { path: "src", sha: "s", type: "tree" },
    { path: "src/a.json", sha: "b", type: "blob" },
  ]);
  assert.ok(calls.length > 0);
});

test("FakeGitHub: folder tree SHAs change exactly when a file under them changes", async () => {
  const fake = new FakeGitHub({ "src/content/pages/home.json": "{}", "public/images/a.png": "img", "README.md": "hi" });
  const shaOf = async (commit: string, path: string) => (await fake.tree(`tree:${commit}`)).find((e) => e.path === path)?.sha;
  const { commit } = await fake.headOfMain();
  const next = await fake.createCommit({ baseCommit: commit, files: [{ path: "src/content/pages/home.json", content: '{"a":1}' }], message: "m" });
  assert.notEqual(await shaOf(next, "src/content/pages"), await shaOf(commit, "src/content/pages"));
  assert.notEqual(await shaOf(next, "src"), await shaOf(commit, "src"));
  assert.equal(await shaOf(next, "public/images"), await shaOf(commit, "public/images"));
  assert.equal((await fake.tree(`tree:${commit}`)).find((e) => e.path === "README.md")?.type, "blob");
});

test("FakeGitHub: pull request lifecycle, merge, status and compare", async () => {
  const fake = new FakeGitHub({ "src/content/pages/home.json": "{}", "src/content/pages/faq.json": "[]" });
  const { commit } = await fake.headOfMain();
  const next = await fake.createCommit({ baseCommit: commit, files: [{ path: "src/content/pages/home.json", content: '{"a":1}' }], message: "content: a" });
  await fake.setBranch("change/owner-1", next);
  const pull = await fake.openPull({ head: "change/owner-1", title: "change: a", body: "b" });
  assert.equal(pull.headSha, next);
  assert.deepEqual(await fake.pullFiles(pull.number), [{ path: "src/content/pages/home.json", status: "modified" }]);
  assert.equal(await fake.enableAutoMerge(pull.nodeId), "queued");
  fake.setChecks(next, [{ name: "check", status: "completed", conclusion: "success" }]);
  assert.equal((await fake.checkRuns(next)).length, 1);
  assert.equal(await fake.compare(commit, next), "ahead");

  fake.merge(pull.number);
  const merged = await fake.getPull(pull.number);
  assert.equal(merged?.merged, true);
  assert.equal(merged?.state, "closed");
  assert.ok(merged?.mergeCommitSha);
  assert.equal(await fake.fileAt(merged.mergeCommitSha, "src/content/pages/home.json"), '{"a":1}');
  assert.equal(await fake.fileAt(merged.mergeCommitSha, "src/content/pages/faq.json"), "[]");
  assert.equal(await fake.commitParent(merged.mergeCommitSha), commit);
  assert.equal(await fake.compare(merged.mergeCommitSha, commit), "behind");
  assert.equal(await fake.compare(commit, commit), "identical");
  assert.equal(await fake.compare(next, merged.mergeCommitSha), "diverged");
  assert.equal(fake.filesOn("main")["src/content/pages/home.json"], '{"a":1}');
  assert.deepEqual((await fake.listPulls("open")).length, 0);
  assert.equal((await fake.listPulls("all")).length, 1);
  assert.equal(await fake.getPull(99), null);
});

test("FakeGitHub: close, issues and the clean auto-merge answer", async () => {
  const fake = new FakeGitHub({ "a.json": "1" });
  const { commit } = await fake.headOfMain();
  await fake.setBranch("change/owner-2", commit);
  const pull = await fake.openPull({ head: "change/owner-2", title: "t", body: "" });
  fake.autoMergeClean = true;
  assert.equal(await fake.enableAutoMerge(pull.nodeId), "clean");
  await fake.closePull(pull.number);
  assert.equal((await fake.getPull(pull.number))?.state, "closed");
  assert.equal((await fake.getPull(pull.number))?.merged, false);
  await fake.deleteBranch("change/owner-2");
  assert.deepEqual(await fake.openIssue({ title: "Owner request: x", body: "b", labels: ["owner-request"] }), { number: 2, url: "https://github.com/fake/fake/issues/2" });
  assert.equal(fake.issues[0].labels[0], "owner-request");
});

test("createCommit sends a binary file as a base64 blob first and puts its sha in the tree", async () => {
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "GET /repos/acme/site/git/commits/c1": { json: { tree: { sha: "t1" } } },
    "POST /repos/acme/site/git/blobs": { status: 201, json: { sha: "b1" } },
    "POST /repos/acme/site/git/trees": { status: 201, json: { sha: "t2" } },
    "POST /repos/acme/site/git/commits": { status: 201, json: { sha: "c2" } },
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  const bytes = Uint8Array.from({ length: 300_000 }, (_, i) => i % 251);
  await gh.createCommit({ baseCommit: "c1", files: [{ path: "a.json", content: "{}" }, { path: "public/images/uploads/x.webp", bytes }], message: "m" });
  const order = calls.filter((c) => c.method === "POST" && /\/git\/(blobs|trees|commits)$/.test(c.url)).map((c) => c.url.split("/").pop());
  assert.deepEqual(order, ["blobs", "trees", "commits"]);
  const blob = calls.find((c) => c.url.endsWith("/git/blobs"))?.body as { content: string; encoding: string };
  assert.equal(blob.encoding, "base64");
  assert.deepEqual(new Uint8Array(Buffer.from(blob.content, "base64")), bytes, "a large file survives the chunked base64");
  assert.deepEqual(calls.find((c) => c.url.endsWith("/git/trees"))?.body, {
    base_tree: "t1",
    tree: [
      { path: "a.json", mode: "100644", type: "blob", content: "{}" },
      { path: "public/images/uploads/x.webp", mode: "100644", type: "blob", sha: "b1" },
    ],
  });
});

test("a failed blob upload fails the commit without a tree", async () => {
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "GET /repos/acme/site/git/commits/c1": { json: { tree: { sha: "t1" } } },
    "POST /repos/acme/site/git/blobs": { status: 422, json: {} },
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  await assert.rejects(gh.createCommit({ baseCommit: "c1", files: [{ path: "x.webp", bytes: Uint8Array.of(1) }], message: "m" }), /create blob failed/);
  assert.ok(!calls.some((c) => c.url.endsWith("/git/trees")));
});

/** A fetch that answers GraphQL blob reads from a table of texts, and records every call. */
function blobFetch(texts: Record<string, string | { binary: true } | { truncated: true }>, rest: Record<string, string> = {}) {
  const calls: { url: string; method: string; body: { query: string; variables: Record<string, string> } | null }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as { query: string; variables: Record<string, string> }) : null;
    calls.push({ url, method, body });
    if (url.endsWith("/access_tokens")) return Response.json({ token: "ghs_secrettoken", expires_at: "2026-11-25T13:00:00Z" }, { status: 201 });
    if (url.endsWith("/graphql") && body) {
      const repository: Record<string, unknown> = {};
      for (const key of Object.keys(body.variables).filter((name) => /^o\d+$/.test(name))) {
        const found = texts[body.variables[key]];
        repository[`b${key.slice(1)}`] =
          found === undefined ? null : typeof found === "string" ? { text: found, isBinary: false, isTruncated: false } : "binary" in found ? { text: null, isBinary: true, isTruncated: false } : { text: "cut", isBinary: false, isTruncated: true };
      }
      return Response.json({ data: { repository } });
    }
    const blob = /\/git\/blobs\/([0-9a-f]{40})$/.exec(url)?.[1];
    if (blob) return blob in rest ? Response.json({ encoding: "base64", content: Buffer.from(rest[blob], "utf8").toString("base64") }) : Response.json({ message: "Not Found" }, { status: 404 });
    return new Response("{}", { status: 599 });
  };
  return { calls, fetcher };
}

const sha = (n: number): string => n.toString(16).padStart(40, "0");

test("blobs reads many files in one GraphQL call, passing each oid as a typed variable", async () => {
  const { calls, fetcher } = blobFetch({ [sha(1)]: "one\n", [sha(2)]: "Café — two\n" });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  const got = await gh.blobs([sha(1), sha(2), sha(1)]);
  assert.deepEqual([...got], [[sha(1), "one\n"], [sha(2), "Café — two\n"]]);
  const graph = calls.filter((c) => c.url.endsWith("/graphql"));
  assert.equal(graph.length, 1, "one call for both files");
  const sent = graph[0].body;
  assert.deepEqual(sent?.variables, { owner: "acme", name: "site", o0: sha(1), o1: sha(2) });
  assert.match(sent?.query ?? "", /\$o0: GitObjectID!/);
  assert.ok(!(sent?.query ?? "").includes(sha(1)), "an oid is never written into the query text");
});

test("blobs sends at most 100 files in one call", async () => {
  const texts = Object.fromEntries(Array.from({ length: 250 }, (_, i) => [sha(i + 1), `file ${i + 1}`]));
  const { calls, fetcher } = blobFetch(texts);
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  const got = await gh.blobs(Object.keys(texts));
  assert.equal(got.size, 250);
  assert.equal(got.get(sha(250)), "file 250");
  const sizes = calls.filter((c) => c.url.endsWith("/graphql")).map((c) => Object.keys(c.body?.variables ?? {}).filter((name) => /^o\d+$/.test(name)).length);
  assert.deepEqual(sizes, [100, 100, 50]);
});

test("blobs: a binary file is null, a truncated or missing one is read by REST", async () => {
  const { calls, fetcher } = blobFetch({ [sha(1)]: { binary: true }, [sha(2)]: { truncated: true } }, { [sha(2)]: "the whole text", [sha(3)]: "found only by REST" });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  const got = await gh.blobs([sha(1), sha(2), sha(3), sha(4)]);
  assert.deepEqual([...got], [[sha(1), null], [sha(2), "the whole text"], [sha(3), "found only by REST"], [sha(4), null]]);
  const rest = calls.filter((c) => c.url.includes("/git/blobs/")).map((c) => c.url.slice(-40));
  assert.deepEqual(rest.sort(), [sha(2), sha(3), sha(4)].sort(), "not the binary one");
});

test("blobs refuses anything that is not a 40-character sha before it calls GitHub", async () => {
  const { calls, fetcher } = blobFetch({});
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  for (const bad of ["abc", "x".repeat(40), `${sha(1)}"), evil: object(oid: "`, sha(255).toUpperCase()]) {
    await assert.rejects(gh.blobs([sha(1), bad]), (e: unknown) => e instanceof GitHubError && e.operation === "read blobs");
  }
  assert.equal(calls.length, 0);
});

test("a GraphQL answer with errors becomes a GitHubError that holds no error text", async () => {
  const fetcher: typeof fetch = async (input) =>
    String(input).endsWith("/access_tokens")
      ? Response.json({ token: "ghs_secrettoken", expires_at: "2026-11-25T13:00:00Z" }, { status: 201 })
      : Response.json({ data: null, errors: [{ type: "RATE_LIMITED", message: "secret-body from graphql" }] });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  const lines: string[] = [];
  const original = console.log;
  console.log = (line: string) => void lines.push(String(line));
  try {
    for (const run of [() => gh.blobs([sha(1)]), () => gh.headOfMain()]) {
      await assert.rejects(run(), (e: unknown) => {
        assert.ok(e instanceof GitHubError);
        assert.ok(!e.message.includes("secret-body"));
        assert.ok(["read blobs", "read branch"].includes(e.operation));
        assert.equal(e.reason, "rate_limit");
        return true;
      });
    }
  } finally {
    console.log = original;
  }
  assert.ok(lines.every((line) => !line.includes("secret-body") && !line.includes("ghs_secrettoken")));
  assert.ok(lines.some((line) => line.includes('"reason":"rate_limit"')));
});

test("GraphQL errors of another type are reason graphql; NOT_FOUND alone is not_found", async () => {
  for (const [errors, status, reason] of [[[{ type: "SOMETHING", message: "secret-body" }], 502, "graphql"], [[{ type: "NOT_FOUND", message: "secret-body" }], 404, "not_found"]] as const) {
    const fetcher: typeof fetch = async (input) =>
      String(input).endsWith("/access_tokens") ? Response.json({ token: "ghs_secrettoken", expires_at: "2026-11-25T13:00:00Z" }, { status: 201 }) : Response.json({ data: null, errors });
    const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
    await assert.rejects(gh.blobs([sha(1)]), (e: unknown) => e instanceof GitHubError && e.status === status && e.reason === reason && !e.message.includes("secret"));
  }
});

test("headOfMain: no such branch is a 404, and a missing repository too", async () => {
  for (const data of [{ repository: { ref: null } }, { repository: null }]) {
    const { fetcher } = mock({ ...TOKEN_ROUTE, "POST /graphql": { json: { data } } });
    const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
    await assert.rejects(gh.headOfMain(), (e: unknown) => e instanceof GitHubError && e.status === 404 && e.message === "GitHub read branch failed (404)");
  }
});

test("the read-only GraphQL queries are tried twice on a server error; the writes are not", async () => {
  const { calls, fetcher } = mock({ ...TOKEN_ROUTE, "POST /graphql": [{ status: 502 }, { json: HEAD("c1", "t1") }] });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.deepEqual(await gh.headOfMain(), { commit: "c1", tree: "t1" });
  assert.equal(calls.filter((c) => c.url.endsWith("/graphql")).length, 2);
});

test("treeOf reads the tree a commit holds", async () => {
  const { fetcher } = mock({ ...TOKEN_ROUTE, "GET /repos/acme/site/git/commits/c9": { json: { tree: { sha: "t9" } } } });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.equal(await gh.treeOf("c9"), "t9");
});

async function failureOf(fetcher: typeof fetch, key = PKCS8_PEM): Promise<{ error: GitHubError; lines: string }> {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
  try {
    const github = createGitHub({ ...BASE, privateKeyPem: key, fetch: fetcher });
    await github.headOfMain();
    throw new Error("expected a failure");
  } catch (caught) {
    assert.ok(caught instanceof GitHubError, String(caught));
    return { error: caught, lines: lines.join("\n") };
  } finally {
    console.log = original;
  }
}

const tokenThen = (reply: () => Response | Promise<Response>): typeof fetch => (async (input: string | URL | Request) =>
  String(input).includes("access_tokens") ? new Response(JSON.stringify({ token: "ghs_secrettoken", expires_at: "2026-11-25T13:00:00Z" }), { status: 201 }) : reply()) as typeof fetch;

test("a GitHub failure logs one fixed reason word and never the error's text, the body or the token", async () => {
  const cases: [string, typeof fetch, string][] = [
    ["401", tokenThen(() => new Response("{}", { status: 401 })), "auth"],
    ["404", tokenThen(() => new Response("{}", { status: 404 })), "not_found"],
    ["409", tokenThen(() => new Response("{}", { status: 409 })), "conflict"],
    ["422", tokenThen(() => new Response("{}", { status: 422 })), "conflict"],
    ["500", tokenThen(() => new Response("secret-body", { status: 500 })), "server"],
    ["403 plain", tokenThen(() => new Response("{}", { status: 403 })), "http"],
    ["403 limit", tokenThen(() => new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0" } })), "rate_limit"],
    ["429 retry-after", tokenThen(() => new Response("{}", { status: 429, headers: { "retry-after": "30" } })), "rate_limit"],
    ["timeout", tokenThen(() => { throw Object.assign(new Error("secret-body"), { name: "TimeoutError" }); }), "timeout"],
    ["network", tokenThen(() => { throw new Error("secret-body ghs_secrettoken"); }), "network"],
    ["request", tokenThen(() => { throw new TypeError("secret-body"); }), "request"],
    ["limit", tokenThen(() => { throw new Error("Too many subrequests by single Worker invocation."); }), "limit"],
  ];
  for (const [name, fetcher, reason] of cases) {
    const { error, lines } = await failureOf(fetcher);
    assert.equal(error.reason, reason, name);
    assert.match(lines, new RegExp(`"reason":\\s*"${reason}"`), name);
    assert.doesNotMatch(lines, /secret|ghs_|api\.github/, name);
    assert.equal(/platform_call_limit/.test(lines), reason === "limit", name);
  }
});

test("a key that cannot be read is reason key; the last attempt's reason is kept after a retry", async () => {
  const bad = await failureOf(tokenThen(() => new Response("{}")), "not a key");
  assert.equal(bad.error.reason, "key");
  let calls = 0;
  const retried = await failureOf(tokenThen(() => (++calls === 1 ? new Response("{}", { status: 503 }) : (() => { throw new TypeError("x"); })())));
  assert.equal(retried.error.reason, "request");
});

test("a tree listing GitHub cut short is an error, never a short list of files", async () => {
  const { fetcher } = mock({ ...TOKEN_ROUTE, "GET /repos/acme/site/git/trees/t1?recursive=1": { json: { tree: [{ path: "a.json", sha: sha(1), type: "blob" }], truncated: true } } });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  await assert.rejects(gh.tree("t1"), (e: unknown) => e instanceof GitHubError && e.operation === "read tree" && e.reason === "truncated");
});

test("the big build's calls: an issue's state and labels, labels added, an issue closed, what a commit changed, and a merge pinned to a head", async () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ filename: `public/images/${i}.webp`, status: "added" }));
  const { calls, fetcher } = mock({
    ...TOKEN_ROUTE,
    "GET /repos/acme/site/issues/7": { json: { number: 7, state: "open", labels: [{ name: "big-ask" }, "big-ask-built"] } },
    "GET /repos/acme/site/issues/8": { status: 410 },
    "POST /repos/acme/site/issues/7/labels": { json: [] },
    "PATCH /repos/acme/site/issues/7": { json: {} },
    "GET /repos/acme/site/compare/main...c9": { json: { status: "ahead", files: [{ filename: "src/site-blocks/x/definition.ts", status: "renamed", previous_filename: "worker/contact.ts" }] } },
    "GET /repos/acme/site/compare/main...c10": { json: { status: "ahead", files: many } },
    "GET /repos/acme/site/compare/main...c11": { json: { status: "ahead" } },
    "PUT /repos/acme/site/pulls/9/merge": [{ status: 405, json: {} }, { status: 409, json: {} }, { json: { merged: true } }],
  });
  const gh = createGitHub({ ...BASE, privateKeyPem: PKCS8_PEM, fetch: fetcher });
  assert.deepEqual(await gh.getIssue(7), { number: 7, state: "open", labels: ["big-ask", "big-ask-built"] });
  assert.equal(await gh.getIssue(8), null);
  await gh.addLabels(7, ["owner-accepted"]);
  assert.deepEqual(calls.at(-1)?.body, { labels: ["owner-accepted"] });
  await gh.closeIssue(7);
  assert.deepEqual(calls.at(-1)?.body, { state: "closed", state_reason: "not_planned" });
  assert.deepEqual(await gh.changedFiles("c9"), { files: [{ path: "src/site-blocks/x/definition.ts", status: "renamed", previous: "worker/contact.ts" }], complete: true });
  // GitHub's list may be cut at 300, and an answer without one says nothing: neither is taken as the whole change.
  assert.equal((await gh.changedFiles("c10")).complete, false);
  assert.equal((await gh.changedFiles("c11")).complete, false);
  assert.equal(await gh.mergePull(9, "c9"), "not_yet");
  assert.equal(await gh.mergePull(9, "c9"), "moved");
  assert.equal(await gh.mergePull(9, "c9"), "merged");
  assert.deepEqual(calls.at(-1)?.body, { sha: "c9", merge_method: "squash" });
  // The App asks for nothing new.
  assert.deepEqual((calls[0].body as { permissions: unknown }).permissions, { contents: "write", pull_requests: "write", issues: "write", checks: "read", metadata: "read" });
});
