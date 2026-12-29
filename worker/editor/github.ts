import { log, retryable, TIMEOUT_MS } from "../env.ts";
import { thrownReason } from "./fail-reason.ts";
import { isObject, str, type Json } from "./json.ts";

/**
 * The owner chat tools' GitHub client. It signs in as the site's own GitHub App (an RS256 JWT made with Web Crypto,
 * exchanged for a 1-hour installation token limited to this one repository) and makes the few REST and GraphQL calls
 * the editor needs. No library. Errors never carry the token, the key, the URL or the response body.
 */

export type PullState = "open" | "closed";
export interface Pull {
  number: number;
  nodeId: string;
  title: string;
  state: PullState;
  merged: boolean;
  mergedAt: string | null;
  createdAt: string;
  closedAt: string | null;
  headRef: string;
  headSha: string;
  mergeCommitSha: string | null;
  author: string;
  body: string;
  url: string;
}
export interface TreeEntry {
  path: string;
  sha: string;
  type: "blob" | "tree";
}
export interface CheckRun {
  name: string;
  status: "queued" | "in_progress" | "completed";
  conclusion: string | null;
  /** When it finished, and its page on GitHub; absent or null when GitHub does not say. */
  completedAt?: string;
  url?: string;
  /** A later check has a higher id. */
  id?: number;
  /** The short name of the GitHub App that made it: "github-actions" for a workflow's job. */
  app?: string;
}

export interface Issue {
  number: number;
  state: "open" | "closed";
  labels: string[];
}
/** One file of a comparison. `previous` is where a renamed file was. */
export interface ChangedFile {
  path: string;
  status: string;
  previous?: string;
}
/** GitHub lists at most this many files of a comparison, on its first page. */
export const COMPARE_FILES_MAX = 300;

/** A file in a commit: text, or raw bytes (sent as a base64 blob first). */
export type CommitFile = { path: string; content: string } | { path: string; bytes: Uint8Array };

export interface GitHub {
  /** The commit `main` points at and its tree, in one call. */
  headOfMain(): Promise<{ commit: string; tree: string }>;
  tree(treeSha: string): Promise<TreeEntry[]>;
  fileAt(commit: string, path: string): Promise<string | null>;
  /** The tree a commit holds. */
  treeOf(commit: string): Promise<string>;
  /** The text of each blob by its git sha, many to a call (up to 100 per GraphQL query). A binary or missing blob is null. */
  blobs(shas: readonly string[]): Promise<Map<string, string | null>>;
  createCommit(input: { baseCommit: string; files: CommitFile[]; message: string }): Promise<string>;
  setBranch(name: string, sha: string): Promise<void>;
  deleteBranch(name: string): Promise<void>;
  /** The commit a branch points at, or null when there is no such branch. */
  branchHead(name: string): Promise<string | null>;
  /** Branches whose names start with the prefix. */
  listBranches(prefix: string): Promise<{ name: string; sha: string }[]>;
  openPull(input: { head: string; title: string; body: string }): Promise<Pull>;
  /** "clean": no required check is waiting, so GitHub would not queue it. "not_allowed": the repository has auto-merge switched off. */
  enableAutoMerge(nodeId: string): Promise<"queued" | "clean" | "not_allowed">;
  closePull(number: number): Promise<void>;
  getPull(number: number): Promise<Pull | null>;
  /** "open": every open pull request (up to 300). "all": the newest 100 of any state. */
  listPulls(state: "open" | "all"): Promise<Pull[]>;
  pullFiles(number: number): Promise<{ path: string; status: string }[]>;
  checkRuns(sha: string): Promise<CheckRun[]>;
  compare(base: string, head: string): Promise<"identical" | "ahead" | "behind" | "diverged">;
  commitParent(sha: string): Promise<string>;
  openIssue(input: { title: string; body: string; labels: string[] }): Promise<{ number: number; url: string }>;
  /** The newest issues with this label that were opened since then, at most 20, with their text. */
  recentIssues(label: string, since: Date): Promise<{ number: number; url: string; body: string }[]>;
  /** An issue's state and labels, or null when there is none. */
  getIssue(number: number): Promise<Issue | null>;
  /** Adds labels to an issue or a pull request (GitHub numbers them together). A label already there stays as it is. */
  addLabels(number: number, labels: string[]): Promise<void>;
  /** Closes an issue as not planned; closing a closed one changes nothing. */
  closeIssue(number: number): Promise<void>;
  /**
   * What a commit changes since it left the main branch. `complete` is false when GitHub's list may have been cut (it names at
   * most 300 files): a caller that judges the paths must then refuse.
   */
  changedFiles(sha: string): Promise<{ files: ChangedFile[]; complete: boolean }>;
  /**
   * Squash-merges a pull request only if its head is still `sha`. The repository's rules decide: "not_yet" while they do not allow
   * it, "moved" when the head is another commit.
   */
  mergePull(number: number, sha: string): Promise<"merged" | "not_yet" | "moved">;
}

export class GitHubError extends Error {
  readonly status: number;
  readonly operation: string;
  /** One fixed word for the log (see `httpReason` and `thrownReason`); never the error's own text. */
  readonly reason: string;
  constructor(status: number, operation: string, reason = httpReason(status)) {
    super(`GitHub ${operation} failed (${status})`);
    this.name = "GitHubError";
    this.status = status;
    this.operation = operation;
    this.reason = reason;
  }
}

/** A failed reply as one word. Rate limits are told from other 403s by the headers GitHub sets on them. */
function httpReason(status: number, headers?: Headers): string {
  if (status === 401) return "auth";
  if (status === 403 || status === 429) {
    return headers && (headers.get("x-ratelimit-remaining") === "0" || headers.has("retry-after")) ? "rate_limit" : "http";
  }
  if (status === 404) return "not_found";
  if (status === 409 || status === 422) return "conflict";
  if (status >= 500) return "server";
  return "http";
}

/** The one log line of a GitHub failure: fixed words and a status, and the platform's call limit named plainly. */
function logFailure(operation: string, status: number, reason: string): void {
  log("github_error", { operation, status, reason });
  if (reason === "limit") log("platform_call_limit", { where: "github" });
}

export interface GitHubOptions {
  appId: string;
  installationId: string;
  owner: string;
  repo: string;
  branch?: string;
  privateKeyPem: string;
  userAgent: string;
  fetch?: typeof fetch;
  now?: () => number;
}

const API = "https://api.github.com";
const SHA_RE = /^[0-9a-f]{40}$/;
/** GraphQL allows many aliases in one query; 100 files a call keeps each answer well under its size limits. */
const BLOB_BATCH = 100;
/** Reads that are POSTs only because GraphQL is: safe to send twice, like a GET. */
const REPEATABLE = new Set(["installation token", "read branch", "read blobs"]);
const PERMISSIONS = { contents: "write", pull_requests: "write", issues: "write", checks: "read", metadata: "read" };
const OPEN_PAGES = 3;
const TOKEN_MARGIN_MS = 5 * 60 * 1000;

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlJson(value: object): string {
  return base64url(new TextEncoder().encode(JSON.stringify(value)));
}

function derLength(length: number): number[] {
  if (length < 128) return [length];
  if (length < 256) return [0x81, length];
  return [0x82, length >> 8, length & 0xff];
}

/** Wraps a PKCS#1 RSAPrivateKey (what GitHub gives out) in the PKCS#8 envelope Web Crypto imports. */
function pkcs1ToPkcs8(pkcs1: Uint8Array): Uint8Array {
  const algorithm = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const octets = [0x04, ...derLength(pkcs1.length)];
  const inner = [0x02, 0x01, 0x00, ...algorithm, ...octets];
  const total = inner.length + pkcs1.length;
  return Uint8Array.from([0x30, ...derLength(total), ...inner, ...pkcs1]);
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const isPkcs1 = pem.includes("BEGIN RSA PRIVATE KEY");
  const body = pem.replace(/-----(BEGIN|END)( RSA)? PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", isPkcs1 ? pkcs1ToPkcs8(der) : der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

/** The App JWT: GitHub allows at most 10 minutes; iat is set back a minute for clock drift. */
export async function signAppJwt(appId: string, privateKeyPem: string, nowMs: number): Promise<string> {
  const seconds = Math.floor(nowMs / 1000);
  const header = base64urlJson({ alg: "RS256", typ: "JWT" });
  const claims = base64urlJson({ iat: seconds - 60, exp: seconds + 540, iss: appId });
  const key = await importPrivateKey(privateKeyPem);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${base64url(new Uint8Array(signature))}`;
}

function asJson(value: unknown): Json {
  return isObject(value) ? value : {};
}
const strOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

function mapPull(raw: unknown): Pull {
  const pull = asJson(raw);
  const head = asJson(pull.head);
  const mergedAt = strOrNull(pull.merged_at);
  const merged = pull.merged === true || mergedAt !== null;
  return {
    number: typeof pull.number === "number" ? pull.number : 0,
    nodeId: str(pull.node_id),
    title: str(pull.title),
    state: pull.state === "closed" ? "closed" : "open",
    merged,
    mergedAt,
    createdAt: str(pull.created_at),
    closedAt: strOrNull(pull.closed_at),
    headRef: str(head.ref),
    headSha: str(head.sha),
    // For an open PR GitHub fills this with a temporary test-merge commit; only a merged PR has a real one.
    mergeCommitSha: merged ? strOrNull(pull.merge_commit_sha) : null,
    author: str(asJson(pull.user).login),
    body: str(pull.body),
    url: str(pull.html_url),
  };
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function decodeBase64Utf8(content: string): string {
  const binary = atob(content.replace(/\s+/g, ""));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** Base64 of bytes, built in chunks so a large file never spreads into one huge argument list. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const HEAD_QUERY =
  "query HeadOfMain($owner: String!, $name: String!, $ref: String!) { repository(owner: $owner, name: $name) { ref(qualifiedName: $ref) { target { oid ... on Commit { tree { oid } } } } } }";

/** One query for `count` blobs: oids are variables (never part of the text) of the type GitHub names for them. */
function blobsQuery(count: number): string {
  const indexes = Array.from({ length: count }, (_, i) => i);
  const declared = indexes.map((i) => `$o${i}: GitObjectID!`).join(", ");
  const fields = indexes.map((i) => `b${i}: object(oid: $o${i}) { ... on Blob { text isBinary isTruncated } }`).join(" ");
  return `query ReadBlobs($owner: String!, $name: String!, ${declared}) { repository(owner: $owner, name: $name) { ${fields} } }`;
}

const AUTO_MERGE_MUTATION =
  "mutation($pullRequestId: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $pullRequestId, mergeMethod: SQUASH }) { pullRequest { number } } }";

export function createGitHub(opts: GitHubOptions): GitHub {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const main = opts.branch ?? "main";
  const repoPath = `/repos/${encodeURIComponent(opts.owner)}/${encodeURIComponent(opts.repo)}`;
  let cached: { value: string; expiresAt: number } | null = null;

  function headers(bearer: string): Record<string, string> {
    return {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": opts.userAgent,
      authorization: `Bearer ${bearer}`,
    };
  }

  async function raw(operation: string, url: string, init: RequestInit): Promise<Response> {
    let last = 0;
    let reason = "network";
    // Only reads (and the token exchange) are safe to send twice; a repeated write could open a second pull request.
    const attempts = (init.method ?? "GET") === "GET" || REPEATABLE.has(operation) ? 2 : 1;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const response = await doFetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!retryable(response.status) || attempt === attempts) return response;
        last = response.status;
        reason = httpReason(response.status, response.headers);
      } catch (caught) {
        last = 0;
        reason = thrownReason(caught);
        if (attempt === attempts) break;
      }
    }
    logFailure(operation, last, reason);
    throw new GitHubError(last, operation, reason);
  }

  async function installationToken(): Promise<string> {
    if (cached && cached.expiresAt - TOKEN_MARGIN_MS > now()) return cached.value;
    let jwt: string;
    try {
      jwt = await signAppJwt(opts.appId, opts.privateKeyPem, now());
    } catch {
      logFailure("app key", 0, "key");
      throw new GitHubError(0, "app key", "key");
    }
    const response = await raw("installation token", `${API}/app/installations/${encodeURIComponent(opts.installationId)}/access_tokens`, {
      method: "POST",
      headers: { ...headers(jwt), "content-type": "application/json" },
      body: JSON.stringify({ repositories: [opts.repo], permissions: PERMISSIONS }),
    });
    const data = response.ok ? asJson(await response.json().catch(() => null)) : {};
    const token = str(data.token);
    if (!token) {
      const reason = httpReason(response.status, response.headers);
      logFailure("installation token", response.status, reason);
      throw new GitHubError(response.status, "installation token", reason);
    }
    const expires = Date.parse(str(data.expires_at));
    cached = { value: token, expiresAt: Number.isNaN(expires) ? now() + 3600_000 : expires };
    return token;
  }

  /** One authorised call. A 401 clears the cached token and retries once; 404 returns null when `allow404`. */
  async function call(operation: string, method: string, path: string, body?: unknown, allow: readonly number[] = []): Promise<{ status: number; data: unknown }> {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const token = await installationToken();
      const response = await raw(operation, `${API}${path}`, {
        method,
        headers: { ...headers(token), ...(body === undefined ? {} : { "content-type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (response.status === 401 && attempt === 1) {
        cached = null;
        continue;
      }
      if (response.ok || allow.includes(response.status)) {
        const data: unknown = response.status === 204 ? null : await response.json().catch(() => null);
        return { status: response.status, data };
      }
      const reason = httpReason(response.status, response.headers);
      logFailure(operation, response.status, reason);
      throw new GitHubError(response.status, operation, reason);
    }
    logFailure(operation, 401, "auth");
    throw new GitHubError(401, operation, "auth");
  }

  const get = async (operation: string, path: string) => asJson((await call(operation, "GET", `${repoPath}${path}`)).data);

  /** A GraphQL read. HTTP 200 can still carry errors: they become a GitHubError that names the operation only, never their text. */
  async function graphql(operation: string, query: string, variables: Record<string, string>): Promise<Json> {
    const { data } = await call(operation, "POST", "/graphql", { query, variables });
    const body = asJson(data);
    if (Array.isArray(body.errors) && body.errors.length > 0) {
      const types = body.errors.map((error) => asJson(error).type);
      const missing = types.every((type) => type === "NOT_FOUND");
      const status = missing ? 404 : 502;
      // The error's type is matched against fixed names only; its message is never read.
      const reason = missing ? "not_found" : types.includes("RATE_LIMITED") ? "rate_limit" : "graphql";
      logFailure(operation, status, reason);
      throw new GitHubError(status, operation, reason);
    }
    return asJson(body.data);
  }

  async function blobByRest(sha: string): Promise<string | null> {
    const { status, data } = await call("read blob", "GET", `${repoPath}/git/blobs/${sha}`, undefined, [404]);
    const blob = asJson(data);
    return status === 404 || typeof blob.content !== "string" ? null : decodeBase64Utf8(blob.content);
  }
  const commitTree = async (commit: string) => str(asJson((await get("read commit", `/git/commits/${encodeURIComponent(commit)}`)).tree).sha);
  const refPath = (name: string) => `/git/refs/heads/${encodePath(name)}`;

  return {
    async headOfMain() {
      const data = await graphql("read branch", HEAD_QUERY, { owner: opts.owner, name: opts.repo, ref: `refs/heads/${main}` });
      const target = asJson(asJson(asJson(data.repository).ref).target);
      const commit = str(target.oid);
      const tree = str(asJson(target.tree).oid);
      if (commit === "" || tree === "") {
        logFailure("read branch", 404, "not_found");
        throw new GitHubError(404, "read branch", "not_found");
      }
      return { commit, tree };
    },

    treeOf: commitTree,

    async blobs(shas) {
      const unique = [...new Set(shas)];
      // The oid goes in as a variable, but a value that is not a sha is a bug or an attack either way: nothing is sent.
      if (unique.some((sha) => !SHA_RE.test(sha))) {
        logFailure("read blobs", 400, "request");
        throw new GitHubError(400, "read blobs", "request");
      }
      const found = new Map<string, string | null>();
      for (let from = 0; from < unique.length; from += BLOB_BATCH) {
        const batch = unique.slice(from, from + BLOB_BATCH);
        const variables: Record<string, string> = { owner: opts.owner, name: opts.repo };
        batch.forEach((sha, i) => (variables[`o${i}`] = sha));
        const repository = asJson((await graphql("read blobs", blobsQuery(batch.length), variables)).repository);
        const again: string[] = [];
        batch.forEach((sha, i) => {
          const blob = repository[`b${i}`];
          if (!isObject(blob)) again.push(sha);
          else if (blob.isTruncated === true) again.push(sha);
          else found.set(sha, blob.isBinary === true || typeof blob.text !== "string" ? null : blob.text);
        });
        // A file GraphQL cut short or did not return is asked for once more, whole, over REST.
        await Promise.all(again.map(async (sha) => void found.set(sha, await blobByRest(sha))));
      }
      return found;
    },

    async tree(treeSha) {
      const data = await get("read tree", `/git/trees/${encodeURIComponent(treeSha)}?recursive=1`);
      // On a very large repository GitHub lists only part of the tree: a file missing from a short list would read as deleted.
      if (data.truncated === true) {
        logFailure("read tree", 413, "truncated");
        throw new GitHubError(413, "read tree", "truncated");
      }
      const entries = Array.isArray(data.tree) ? data.tree : [];
      return entries.flatMap((item): TreeEntry[] => {
        const entry = asJson(item);
        return entry.type === "blob" || entry.type === "tree" ? [{ path: str(entry.path), sha: str(entry.sha), type: entry.type }] : [];
      });
    },

    async fileAt(commit, path) {
      const { status, data } = await call("read file", "GET", `${repoPath}/contents/${encodePath(path)}?ref=${encodeURIComponent(commit)}`, undefined, [404]);
      if (status === 404) return null;
      const file = asJson(data);
      return typeof file.content === "string" ? decodeBase64Utf8(file.content) : null;
    },

    async createCommit({ baseCommit, files, message }) {
      const baseTree = await commitTree(baseCommit);
      const entries: Record<string, string>[] = [];
      for (const file of files) {
        if ("bytes" in file) {
          const blob = asJson((await call("create blob", "POST", `${repoPath}/git/blobs`, { content: toBase64(file.bytes), encoding: "base64" })).data);
          entries.push({ path: file.path, mode: "100644", type: "blob", sha: str(blob.sha) });
        } else {
          entries.push({ path: file.path, mode: "100644", type: "blob", content: file.content });
        }
      }
      const tree = asJson((await call("create tree", "POST", `${repoPath}/git/trees`, { base_tree: baseTree, tree: entries })).data);
      const commit = asJson((await call("create commit", "POST", `${repoPath}/git/commits`, { message, tree: str(tree.sha), parents: [baseCommit] })).data);
      return str(commit.sha);
    },

    async setBranch(name, sha) {
      const created = await call("create branch", "POST", `${repoPath}/git/refs`, { ref: `refs/heads/${name}`, sha }, [422]);
      if (created.status === 422) await call("update branch", "PATCH", `${repoPath}${refPath(name)}`, { sha, force: true });
    },

    async deleteBranch(name) {
      await call("delete branch", "DELETE", `${repoPath}${refPath(name)}`, undefined, [404, 422]);
    },

    async branchHead(name) {
      const { status, data } = await call("read branch", "GET", `${repoPath}/git/ref/heads/${encodePath(name)}`, undefined, [404]);
      return status === 404 ? null : str(asJson(asJson(data).object).sha) || null;
    },

    async listBranches(prefix) {
      const { data } = await call("list branches", "GET", `${repoPath}/git/matching-refs/heads/${encodePath(prefix)}`);
      return Array.isArray(data)
        ? data.flatMap((item) => {
            const ref = asJson(item);
            const name = str(ref.ref).replace(/^refs\/heads\//, "");
            const sha = str(asJson(ref.object).sha);
            return name !== "" && sha !== "" ? [{ name, sha }] : [];
          })
        : [];
    },

    async openPull({ head, title, body }) {
      return mapPull((await call("open pull request", "POST", `${repoPath}/pulls`, { title, head, base: main, body })).data);
    },

    async enableAutoMerge(nodeId) {
      const { data } = await call("enable auto-merge", "POST", "/graphql", { query: AUTO_MERGE_MUTATION, variables: { pullRequestId: nodeId } });
      const errors = asJson(data).errors;
      if (!Array.isArray(errors) || errors.length === 0) return "queued";
      const messages = errors.map((error) => str(asJson(error).message));
      if (messages.some((message) => /auto[- ]merge is not allowed/i.test(message))) return "not_allowed";
      if (messages.some((message) => message.includes("clean status"))) return "clean";
      logFailure("enable auto-merge", 422, "conflict");
      throw new GitHubError(422, "enable auto-merge");
    },

    async closePull(number) {
      await call("close pull request", "PATCH", `${repoPath}/pulls/${number}`, { state: "closed" });
    },

    async getPull(number) {
      const { status, data } = await call("read pull request", "GET", `${repoPath}/pulls/${number}`, undefined, [404]);
      return status === 404 ? null : mapPull(data);
    },

    async listPulls(state) {
      const pulls: Pull[] = [];
      for (let page = 1; page <= (state === "open" ? OPEN_PAGES : 1); page++) {
        const { data } = await call("list pull requests", "GET", `${repoPath}/pulls?state=${state}&sort=created&direction=desc&per_page=100&page=${page}`);
        const batch = Array.isArray(data) ? data.map(mapPull) : [];
        pulls.push(...batch);
        if (batch.length < 100) break;
      }
      return pulls;
    },

    async pullFiles(number) {
      const { data } = await call("read pull request files", "GET", `${repoPath}/pulls/${number}/files?per_page=100`);
      return Array.isArray(data) ? data.map((item) => ({ path: str(asJson(item).filename), status: str(asJson(item).status) })) : [];
    },

    async checkRuns(sha) {
      const data = await get("read check runs", `/commits/${encodeURIComponent(sha)}/check-runs?per_page=100`);
      const runs = Array.isArray(data.check_runs) ? data.check_runs : [];
      return runs.map((item): CheckRun => {
        const run = asJson(item);
        return {
          name: str(run.name),
          status: run.status === "completed" || run.status === "in_progress" ? run.status : "queued",
          conclusion: strOrNull(run.conclusion),
          ...(typeof run.completed_at === "string" ? { completedAt: run.completed_at } : {}),
          ...(typeof run.html_url === "string" ? { url: run.html_url } : {}),
          ...(typeof run.id === "number" ? { id: run.id } : {}),
          ...(typeof asJson(run.app).slug === "string" ? { app: str(asJson(run.app).slug) } : {}),
        };
      });
    },

    async compare(base, head) {
      const data = await get("compare commits", `/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`);
      return data.status === "identical" || data.status === "ahead" || data.status === "behind" ? data.status : "diverged";
    },

    async commitParent(sha) {
      const parents = (await get("read commit", `/git/commits/${encodeURIComponent(sha)}`)).parents;
      const first = Array.isArray(parents) ? str(asJson(parents[0]).sha) : "";
      if (!first) throw new GitHubError(404, "read commit parent");
      return first;
    },

    async openIssue({ title, body, labels }) {
      const issue = asJson((await call("open issue", "POST", `${repoPath}/issues`, { title, body, labels })).data);
      return { number: typeof issue.number === "number" ? issue.number : 0, url: str(issue.html_url) };
    },

    async recentIssues(label, since) {
      const { data } = await call("list issues", "GET", `${repoPath}/issues?labels=${encodeURIComponent(label)}&state=all&since=${encodeURIComponent(since.toISOString())}&sort=created&direction=desc&per_page=20`);
      const listed = Array.isArray(data) ? data.map(asJson) : [];
      return listed
        .filter((issue) => issue.pull_request === undefined && Date.parse(str(issue.created_at)) >= since.getTime())
        .map((issue) => ({ number: typeof issue.number === "number" ? issue.number : 0, url: str(issue.html_url), body: str(issue.body) }));
    },

    async getIssue(number) {
      const { status, data } = await call("read issue", "GET", `${repoPath}/issues/${number}`, undefined, [404, 410]);
      if (status !== 200) return null;
      const issue = asJson(data);
      const labels = Array.isArray(issue.labels) ? issue.labels.map((label) => (typeof label === "string" ? label : str(asJson(label).name))) : [];
      return { number, state: issue.state === "open" ? "open" : "closed", labels };
    },

    async addLabels(number, labels) {
      await call("add labels", "POST", `${repoPath}/issues/${number}/labels`, { labels });
    },

    async closeIssue(number) {
      await call("close issue", "PATCH", `${repoPath}/issues/${number}`, { state: "closed", state_reason: "not_planned" });
    },

    async changedFiles(sha) {
      const data = await get("compare commits", `/compare/${encodeURIComponent(main)}...${encodeURIComponent(sha)}`);
      const listed = Array.isArray(data.files) ? data.files : null;
      const files = (listed ?? []).map((item): ChangedFile => {
        const file = asJson(item);
        const previous = str(file.previous_filename);
        return { path: str(file.filename), status: str(file.status), ...(previous === "" ? {} : { previous }) };
      });
      return { files, complete: listed !== null && listed.length < COMPARE_FILES_MAX };
    },

    async mergePull(number, sha) {
      const { status } = await call("merge pull request", "PUT", `${repoPath}/pulls/${number}/merge`, { sha, merge_method: "squash" }, [405, 409]);
      return status === 405 ? "not_yet" : status === 409 ? "moved" : "merged";
    },
  };
}
