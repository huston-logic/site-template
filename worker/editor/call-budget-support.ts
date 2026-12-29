// Test support for the call budget (call-budget.test.ts). Not production code; nothing in the Worker imports it.
//
// Why it exists: on the Workers Free plan one request may make 50 outgoing calls (fetch) and 1,000 calls to Cloudflare's own
// services (KV, R2, ...). This makes a fake internet behind the REAL GitHub client (worker/editor/github.ts), counts every call
// per request, and builds a fresh editor for each request the way worker/index.ts does. It also holds `bigSite()`, a site of
// 40 pages, 60 items and 10 forms with every settings file, and the table of routes the budget test drives.
import { createHash } from "node:crypto";
import { requestNotifier } from "./request-email.ts";
import { COLLECTION_KINDS } from "../../src/collections/schema.ts";
import { REGISTRY_PATH, registrySource } from "../../src/forms/registry.ts";
import type { WorkerConfig } from "../config.ts";
import { DEFAULT_UPLOADS } from "../config.ts";
import type { EditorEnv } from "../env.ts";
import { createFakeImages } from "../uploads/fake-images.ts";
import { createFakeR2 } from "../uploads/fake-r2.ts";
import { refusalOf } from "./anthropic-rules.ts";
import { DEFAULT_ASK_SETTINGS } from "./edit-mode/ask/contract.ts";
import type { AskService } from "./edit-mode/ask/service.ts";
import { accessToken, RIG_AUD, RIG_SITE, RIG_TEAM, rigAccessJwk, scripted } from "./edit-mode-rig.ts";
import { resetAccessKeyCache } from "./access.ts";
import { buildAsk, buildEditor } from "./factory.ts";
import { FakeGitHub } from "./fake-github.ts";
import { handleMcp } from "./mcp.ts";
import { handleOwner, type OAuthHelpersLike } from "./owner-routes.ts";
import type { AnyBlockDefinition } from "../../src/blocks/schema.ts";
import { blogFiles, FakeAssets, FakeKv, registry, seedFiles, TEST_NOW, testEditorConfig } from "./test-support.ts";
import { phoneSections } from "./uploads-test-support.ts";
import type { Editor } from "./types.ts";

export const OWNER_EMAIL = "owner@example.test";
export const BUDGET = 25;

// ---------------------------------------------------------------------------------------------------------------- the site

const json = (value: unknown): string => JSON.stringify(value, null, 2) + "\n";

/** A page of the fixture site: a hero and a paragraph. Page N also shows the owner form `form-N` when N is 1 to 7. */
function fixturePage(n: number): string {
  const blocks: unknown[] = [
    { type: "hero", content: { title: `Page ${n} headline` } },
    { type: "prose", content: { heading: `About page ${n}`, paragraphs: [{ text: `Some words for page ${n}.` }, { text: "A second paragraph." }] } },
  ];
  if (n >= 1 && n <= 7) blocks.push({ type: "form", content: { form: `form-${n}` } });
  return json({
    path: `/page-${n}`,
    title: `Page ${n}`,
    description: `The words that describe page ${n} of the shop, in a sentence or so.`,
    status: "live",
    ...(n <= 3 ? { menu: { label: `Page ${n}`, order: 100 + n, places: ["footer"] } } : {}),
    blocks,
  });
}

function ownerForm(n: number): string {
  return json({
    name: `Form ${n}`,
    status: "live",
    fields: [
      { id: "name", type: "short-text", label: "Your name", purpose: "name", max: 100, required: true, error: "Please add your name." },
      { id: "email", type: "email", label: "Email", required: true, error: "That email doesn't look quite right." },
      { id: "message", type: "long-text", label: "Your message", max: 2000, required: false },
    ],
    button: "Send",
    thanks: "Thanks. I have your note.",
  });
}

/**
 * The fixture site: 40 pages, 60 collection items (ten each of posts, videos, episodes, testimonials, team and events), 10 forms
 * (contact, quote, booking and seven of the owner's own), the registry that lists them, every settings file, the two guides and
 * a few images. It passes the editor's own validation (the test checks it).
 */
export function bigSiteFiles(): Record<string, string> {
  const files: Record<string, string> = { ...seedFiles(), ...blogFiles() };
  // The thank-you page links to /about. 5 seeded pages + the blog + /about = 7; 33 more makes 40.
  files["src/content/pages/about.json"] = json({
    path: "/about",
    title: "About the shop",
    description: "Who runs the shop, how long it has been here and what it does well.",
    status: "live",
    blocks: [
      { type: "hero", content: { title: "About the shop" } },
      { type: "prose", content: { heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } },
    ],
  });
  for (let n = 1; n <= 33; n++) files[`src/content/pages/page-${n}.json`] = fixturePage(n);
  for (let n = 1; n <= 7; n++) files[`src/content/forms/form-${n}.json`] = ownerForm(n);
  files[REGISTRY_PATH] = registrySource(["booking", "contact", "quote", ...[1, 2, 3, 4, 5, 6, 7].map((n) => `form-${n}`)]);
  // Ten items of each kind, cloned from the template's own example of the kind, each with its own slug and label.
  for (const kind of COLLECTION_KINDS) {
    if (kind === "catalog") continue;
    const dir = `src/content/collections/${kind}`;
    const examplePath = `${dir}/example.json`;
    const example = files[examplePath] ?? JSON.stringify({});
    const data = JSON.parse(example) as Record<string, unknown>;
    for (let n = 1; n <= 10; n++) {
      const item: Record<string, unknown> = { ...data, status: "live" };
      // Posts need their own title and description, as pages do.
      if (kind === "posts") Object.assign(item, { title: `Post number ${n}`, description: `What post number ${n} is about, in a sentence.`, date: `2026-03-${String(n).padStart(2, "0")}` });
      files[`${dir}/item-${n}.json`] = json(item);
    }
    delete files[examplePath];
    if (kind === "posts") {
      // The blog files already carry the template's own posts; ten more under their own names make ten of the kind.
      for (const path of Object.keys(files)) if (path.startsWith(`${dir}/`) && !/item-\d+\.json$/.test(path)) delete files[path];
    }
  }
  return files;
}

export const countOf = (files: Record<string, string>, prefix: string): number => Object.keys(files).filter((path) => path.startsWith(prefix) && path.endsWith(".json")).length;

// ---------------------------------------------------------------------------------------------------------------- counting

export interface CallRecord {
  host: string;
  op: string;
}

/** Everything one editor request called: fetches by host and operation, and calls to Cloudflare's own services. */
export class CallCounter {
  paused = false;
  readonly external: CallRecord[] = [];
  readonly binding: Record<string, number> = {};

  reset(): void {
    this.external.length = 0;
    for (const key of Object.keys(this.binding)) delete this.binding[key];
  }

  fetched(host: string, op: string): void {
    if (!this.paused) this.external.push({ host, op });
  }

  bound(kind: string): void {
    if (!this.paused) this.binding[kind] = (this.binding[kind] ?? 0) + 1;
  }

  get externalTotal(): number {
    return this.external.length;
  }

  byHost(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const call of this.external) out[call.host] = (out[call.host] ?? 0) + 1;
    return out;
  }

  get bindingTotal(): number {
    return Object.values(this.binding).reduce((a, b) => a + b, 0);
  }
}

/** EDITOR_KV that counts each operation (a bulk read of an array is one). */
export class CountingKv extends FakeKv {
  private readonly counter: CallCounter;
  constructor(counter: CallCounter) {
    super();
    this.counter = counter;
  }
  override async get(key: string | string[], type?: "json" | "text"): Promise<unknown> {
    this.counter.bound("kv");
    return super.get(key, type);
  }
  override async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    this.counter.bound("kv");
    return super.put(key, value, options);
  }
  override async delete(key: string): Promise<void> {
    this.counter.bound("kv");
    return super.delete(key);
  }
  override async list(options?: { prefix?: string }): Promise<{ keys: { name: string }[]; list_complete: true }> {
    this.counter.bound("kv");
    return super.list(options);
  }
}

class CountingAssets extends FakeAssets {
  private readonly counter: CallCounter;
  constructor(counter: CallCounter) {
    super();
    this.counter = counter;
  }
  override async fetch(request: Request): Promise<Response> {
    this.counter.bound("assets");
    return super.fetch(request);
  }
}

/** Counts every function call made on a binding object (its own methods, not what they return). */
function counted<T extends object>(target: T, counter: CallCounter, kind: string): T {
  return new Proxy(target, {
    get(object, key, receiver) {
      const value = Reflect.get(object, key, receiver) as unknown;
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        counter.bound(kind);
        return (value as (...a: unknown[]) => unknown).apply(object, args);
      };
    },
  });
}

// ---------------------------------------------------------------------------------------------------------------- fake internet

const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) } as const;
const appKey = (await crypto.subtle.generateKey(RS256, true, ["sign", "verify"])) as CryptoKeyPair;
const APP_KEY_PEM = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(new Uint8Array((await crypto.subtle.exportKey("pkcs8", appKey.privateKey)) as ArrayBuffer)).toString("base64")}\n-----END PRIVATE KEY-----\n`;
const ACCESS_JWK = await rigAccessJwk();
const REPO = "/repos/example/site";
const gitSha1 = (bytes: Uint8Array): string => createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

const reply = (status: number, body?: unknown): Response => (status === 204 ? new Response(null, { status }) : Response.json(body ?? {}, { status }));

/** GitHub's REST and GraphQL as the real client calls them, answered from a FakeGitHub. Anything else is recorded as a problem. */
class GitHubHttp {
  private readonly blobs = new Map<string, Uint8Array>();
  private readonly trees = new Map<string, { entries: Record<string, unknown>[] }>();
  private treeCount = 0;
  private readonly github: FakeGitHub;
  private readonly problems: string[];
  private readonly record: (op: string) => void;

  constructor(github: FakeGitHub, problems: string[], record: (op: string) => void) {
    this.github = github;
    this.problems = problems;
    this.record = record;
  }

  private pullJson(pull: Awaited<ReturnType<FakeGitHub["getPull"]>>): Record<string, unknown> {
    if (!pull) return {};
    return {
      number: pull.number,
      node_id: pull.nodeId,
      title: pull.title,
      state: pull.state,
      merged: pull.merged,
      merged_at: pull.mergedAt,
      created_at: pull.createdAt,
      closed_at: pull.closedAt,
      head: { ref: pull.headRef, sha: pull.headSha },
      merge_commit_sha: pull.mergeCommitSha,
      user: { login: pull.author },
      body: pull.body,
      html_url: pull.url,
    };
  }

  async handle(method: string, url: URL, bearer: string | null, body: unknown): Promise<Response> {
    const path = url.pathname;
    const op = (name: string): void => this.record(`${method} ${name}`);
    if (method === "POST" && /^\/app\/installations\/2\/access_tokens$/.test(path)) {
      op("access token");
      if (!bearer || bearer.split(".").length !== 3) return this.problem(method, path, "no app JWT");
      return reply(201, { token: "ghs_test_token", expires_at: "2026-01-01T13:00:00Z" });
    }
    if (bearer !== "ghs_test_token") return this.problem(method, path, "no installation token");
    if (method === "POST" && path === "/graphql") return this.graphql(body, op);
    if (!path.startsWith(`${REPO}/`)) return this.problem(method, path, "outside the one repository");
    const rest = path.slice(REPO.length);
    let m: RegExpExecArray | null;

    if (method === "GET" && (m = /^\/git\/ref\/heads\/(.+)$/.exec(rest))) {
      op("ref");
      const sha = await this.github.branchHead(decodeURIComponent(m[1]));
      return sha ? reply(200, { object: { sha } }) : reply(404, { message: "Not Found" });
    }
    if (method === "GET" && (m = /^\/git\/commits\/([^/]+)$/.exec(rest))) {
      op("commit");
      const sha = decodeURIComponent(m[1]);
      try {
        this.github.filesOn(sha);
      } catch {
        return reply(404, { message: "Not Found" });
      }
      const parents = await this.github.commitParent(sha).then(
        (parent) => [{ sha: parent }],
        () => [],
      );
      return reply(200, { sha, tree: { sha: `tree:${sha}` }, parents });
    }
    if (method === "GET" && (m = /^\/git\/trees\/([^/]+)$/.exec(rest))) {
      op("tree");
      if (url.searchParams.get("recursive") !== "1") return this.problem(method, path, "a tree read without recursive=1");
      try {
        return reply(200, { sha: decodeURIComponent(m[1]), tree: await this.github.tree(decodeURIComponent(m[1])), truncated: false });
      } catch {
        return reply(404, { message: "Not Found" });
      }
    }
    if (method === "GET" && (m = /^\/contents\/(.+)$/.exec(rest))) {
      op("file");
      const text = await this.github.fileAt(url.searchParams.get("ref") ?? "", m[1].split("/").map(decodeURIComponent).join("/")).catch(() => null);
      return text === null ? reply(404, { message: "Not Found" }) : reply(200, { encoding: "base64", content: Buffer.from(text, "utf8").toString("base64") });
    }
    if (method === "GET" && (m = /^\/git\/blobs\/([0-9a-f]{40})$/.exec(rest))) {
      op("blob");
      const text = [...(await this.github.blobs([m[1]])).values()][0] ?? null;
      return text === null ? reply(404, { message: "Not Found" }) : reply(200, { encoding: "base64", content: Buffer.from(text, "utf8").toString("base64") });
    }
    if (method === "POST" && rest === "/git/blobs") {
      op("create blob");
      const bytes = new Uint8Array(Buffer.from(String((body as Record<string, unknown>).content), "base64"));
      const sha = gitSha1(bytes);
      this.blobs.set(sha, bytes);
      return reply(201, { sha });
    }
    if (method === "POST" && rest === "/git/trees") {
      op("create tree");
      const input = body as { base_tree: string; tree: Record<string, unknown>[] };
      const id = `ptree:${++this.treeCount}:${input.base_tree}`;
      this.trees.set(id, { entries: input.tree });
      return reply(201, { sha: id });
    }
    if (method === "POST" && rest === "/git/commits") {
      op("create commit");
      const input = body as { message: string; tree: string; parents: string[] };
      const tree = this.trees.get(input.tree);
      if (!tree) return this.problem(method, path, "a commit for a tree that was never made");
      const files = tree.entries.map((entry) => {
        const path = String(entry.path);
        if (typeof entry.content === "string") return { path, content: entry.content };
        const bytes = this.blobs.get(String(entry.sha));
        if (!bytes) throw new Error(`a tree entry names a blob that was never made: ${path}`);
        return { path, bytes };
      });
      const sha = await this.github.createCommit({ baseCommit: input.parents[0], files, message: input.message });
      return reply(201, { sha });
    }
    if (method === "POST" && rest === "/git/refs") {
      op("create branch");
      const input = body as { ref: string; sha: string };
      const name = input.ref.replace(/^refs\/heads\//, "");
      if ((await this.github.branchHead(name)) !== null) return reply(422, { message: "Reference already exists" });
      await this.github.setBranch(name, input.sha);
      return reply(201, { ref: input.ref });
    }
    if (method === "PATCH" && (m = /^\/git\/refs\/heads\/(.+)$/.exec(rest))) {
      op("update branch");
      await this.github.setBranch(decodeURIComponent(m[1]), String((body as Record<string, unknown>).sha));
      return reply(200, {});
    }
    if (method === "DELETE" && (m = /^\/git\/refs\/heads\/(.+)$/.exec(rest))) {
      op("delete branch");
      await this.github.deleteBranch(decodeURIComponent(m[1]));
      return reply(204);
    }
    if (method === "GET" && (m = /^\/git\/matching-refs\/heads\/(.*)$/.exec(rest))) {
      op("list branches");
      const found = await this.github.listBranches(decodeURIComponent(m[1]));
      return reply(200, found.map((branch) => ({ ref: `refs/heads/${branch.name}`, object: { sha: branch.sha } })));
    }
    if (method === "POST" && rest === "/pulls") {
      op("open pull");
      const input = body as { head: string; title: string; body: string };
      return reply(201, this.pullJson(await this.github.openPull({ head: input.head, title: input.title, body: input.body })));
    }
    if (method === "GET" && rest === "/pulls") {
      op("list pulls");
      const all = await this.github.listPulls(url.searchParams.get("state") === "open" ? "open" : "all");
      const page = Number(url.searchParams.get("page") ?? "1");
      return reply(200, all.slice((page - 1) * 100, page * 100).map((pull) => this.pullJson(pull)));
    }
    if (method === "GET" && (m = /^\/pulls\/(\d+)$/.exec(rest))) {
      op("pull");
      const pull = await this.github.getPull(Number(m[1]));
      return pull ? reply(200, this.pullJson(pull)) : reply(404, { message: "Not Found" });
    }
    if (method === "PATCH" && (m = /^\/pulls\/(\d+)$/.exec(rest))) {
      op("close pull");
      await this.github.closePull(Number(m[1]));
      return reply(200, {});
    }
    if (method === "GET" && (m = /^\/pulls\/(\d+)\/files$/.exec(rest))) {
      op("pull files");
      return reply(200, (await this.github.pullFiles(Number(m[1]))).map((file) => ({ filename: file.path, status: file.status })));
    }
    if (method === "GET" && (m = /^\/commits\/([^/]+)\/check-runs$/.exec(rest))) {
      op("check runs");
      return reply(200, { check_runs: (await this.github.checkRuns(decodeURIComponent(m[1]))).map(({ app, ...run }) => ({ ...run, app: { slug: app ?? "github-actions" } })) });
    }
    if (method === "GET" && (m = /^\/compare\/(.+)\.\.\.(.+)$/.exec(rest))) {
      op("compare");
      const { files } = await this.github.changedFiles(decodeURIComponent(m[2]));
      return reply(200, { status: await this.github.compare(decodeURIComponent(m[1]), decodeURIComponent(m[2])), files: files.map((file) => ({ filename: file.path, status: file.status })) });
    }
    if (method === "POST" && rest === "/issues") {
      op("open issue");
      const input = body as { title: string; body: string; labels: string[] };
      const issue = await this.github.openIssue(input);
      return reply(201, { number: issue.number, html_url: issue.url });
    }
    if (method === "GET" && (m = /^\/issues\/(\d+)$/.exec(rest))) {
      op("issue");
      const issue = await this.github.getIssue(Number(m[1]));
      return issue ? reply(200, { number: issue.number, state: issue.state, labels: issue.labels.map((name) => ({ name })) }) : reply(404, { message: "Not Found" });
    }
    if (method === "POST" && (m = /^\/issues\/(\d+)\/labels$/.exec(rest))) {
      op("add labels");
      await this.github.addLabels(Number(m[1]), (body as { labels: string[] }).labels);
      return reply(200, []);
    }
    if (method === "PATCH" && (m = /^\/issues\/(\d+)$/.exec(rest))) {
      op("close issue");
      await this.github.closeIssue(Number(m[1]));
      return reply(200, {});
    }
    if (method === "PUT" && (m = /^\/pulls\/(\d+)\/merge$/.exec(rest))) {
      op("merge pull");
      const outcome = await this.github.mergePull(Number(m[1]), (body as { sha: string }).sha);
      return outcome === "merged" ? reply(200, { merged: true }) : reply(outcome === "moved" ? 409 : 405, { message: "not merged" });
    }
    return this.problem(method, path, "a route the fake does not serve");
  }

  private async graphql(body: unknown, op: (name: string) => void): Promise<Response> {
    const query = String((body as Record<string, unknown>).query ?? "");
    const variables = ((body as Record<string, unknown>).variables ?? {}) as Record<string, unknown>;
    if (query.includes("enablePullRequestAutoMerge")) {
      op("graphql auto-merge");
      const outcome = await this.github.enableAutoMerge(String(variables.pullRequestId)).catch(() => "missing" as const);
      if (outcome === "queued") return reply(200, { data: { enablePullRequestAutoMerge: { pullRequest: { number: 1 } } } });
      if (outcome === "clean") return reply(200, { errors: [{ message: "Pull request is in clean status" }] });
      return reply(200, { errors: [{ message: "Auto merge is not allowed for this repository" }] });
    }
    if (/^\s*query\s+HeadOfMain\b/.test(query)) {
      op("graphql head");
      const head = await this.github.headOfMain();
      return reply(200, { data: { repository: { ref: { target: { oid: head.commit, tree: { oid: head.tree } } } } } });
    }
    if (/^\s*query\s+ReadBlobs\b/.test(query)) {
      op("graphql blobs");
      const names = Object.keys(variables).filter((key) => /^o\d+$/.test(key));
      if (names.length === 0 || names.length > 100) return this.problem("POST", "/graphql", "a blob read of 0 or more than 100 aliases");
      const texts = await this.github.blobs(names.map((key) => String(variables[key])));
      const repository: Record<string, unknown> = {};
      for (const key of names) {
        const sha = String(variables[key]);
        if (!/^[0-9a-f]{40}$/.test(sha)) return this.problem("POST", "/graphql", "a blob oid that is not 40 hex characters");
        const text = texts.get(sha) ?? null;
        repository[`b${key.slice(1)}`] = text === null ? null : { text, isBinary: false, isTruncated: false };
      }
      return reply(200, { data: { repository } });
    }
    return this.problem("POST", "/graphql", "a GraphQL operation the fake does not serve");
  }

  private problem(method: string, path: string, why: string): Response {
    this.problems.push(`${method} ${path}: ${why}`);
    return reply(599, { message: "the fake does not serve this" });
  }
}

// ---------------------------------------------------------------------------------------------------------------- the world

export interface WorldOptions {
  /** The site has the two sections that ask for phone copies (uploads-test-support.ts). */
  phoneSections?: boolean;
  /** An accepted build is merged by the editor (`bigAsks.selfServe`). */
  selfServe?: boolean;
  /** Catalog editing on (its routes exist; the site holds a few pieces). */
  catalog?: boolean;
  /** The owner may add a review (`editor.editMode.reviews`). */
  reviews?: boolean;
  /** What the email service answers with (200 by default). The site always has its key and address, as in production. */
  mail?: number;
  /** Turns the editor's cache of blob texts off, so a request starts with nothing cached (the default: cold). */
  files?: Record<string, string>;
}

export interface Settled {
  status: number;
  body: unknown;
}

const THEME = { white: "#ffffff", ink: "#1c1917", ink2: "#44403c", silver: "#f5f5f4", silver2: "#e7e5e4", green: "#1e4fa3", greenDeep: "#173b7a", rust: "#9a3412", line: "#d6d3d1", tint: "#e8eefa" };

/** One site, its fake internet, its counting bindings and the clock. `request` runs one editor request the way production does. */
export class World {
  readonly counter = new CallCounter();
  readonly github: FakeGitHub;
  readonly kv: CountingKv;
  readonly assets: CountingAssets;
  readonly problems: string[] = [];
  readonly now = { value: new Date(TEST_NOW) };
  /** The commit every preview's site-version.json names; null while none is built. */
  previewCommit: string | null = null;
  readonly config: WorkerConfig;
  readonly env: EditorEnv;
  readonly fetch: typeof fetch;
  private readonly http: GitHubHttp;
  private readonly mail: number;
  private readonly files: Record<string, string>;
  private readonly registry: readonly AnyBlockDefinition[];

  constructor(options: WorldOptions = {}) {
    this.registry = options.phoneSections === true ? [...registry, ...phoneSections] : registry;
    this.files = options.files ?? bigSiteFiles();
    this.github = new FakeGitHub(this.files);
    this.github.useClock(() => this.now.value.getTime());
    this.kv = new CountingKv(this.counter);
    // Not strict: Edit mode's review writes the draft twice in one request, which real KV can refuse within a second; that is not what is measured here.
    this.assets = new CountingAssets(this.counter);
    const r2 = createFakeR2();
    const images = createFakeImages({ webpSizes: [100 * 1024] });
    const editor = testEditorConfig({
      access: { teamDomain: RIG_TEAM, aud: RIG_AUD },
      uploads: { ...DEFAULT_UPLOADS, enabled: true, bucket: "example-site-uploads" },
      editMode: true,
      catalog: options.catalog === true,
      reviews: options.reviews === true,
      nudges: { enabled: true, country: "US" },
      ask: { ...DEFAULT_ASK_SETTINGS, enabled: true, bigAsks: { perMonth: 2, selfServe: options.selfServe === true } },
      workersSubdomain: "acct",
      dailyChangeLimit: 50,
    });
    this.mail = options.mail ?? 200;
    this.config = { workerName: "example-site", timeZone: "UTC", siteEmail: "hello@fake.example", fromName: "Example Site", editor } as unknown as WorkerConfig;
    this.env = {
      EDITOR_KV: this.kv.asNamespace(),
      ASSETS: this.assets as unknown as Fetcher,
      GITHUB_APP_PRIVATE_KEY: APP_KEY_PEM,
      ANTHROPIC_API_KEY: "sk-test-key",
      // Requests, stopped changes and builds send emails in production only.
      SITE_ENV: "production",
      RESEND_API_KEY: "re_test",
      UPLOADS: counted(r2.bucket, this.counter, "r2"),
      IMAGES: counted(images.images, this.counter, "images"),
    };
    this.http = new GitHubHttp(this.github, this.problems, (op) => this.counter.fetched("api.github.com", op));
    this.fetch = this.makeFetch();
  }

  private makeFetch(): typeof fetch {
    return (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input as RequestInfo, init);
      const url = new URL(request.url);
      const text = request.method === "GET" || request.method === "HEAD" || request.method === "DELETE" ? "" : await request.text();
      if (url.host === "api.github.com") {
        const bearer = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
        return this.http.handle(request.method, url, bearer, text === "" ? undefined : (JSON.parse(text) as unknown));
      }
      if (url.host === "api.resend.com") {
        this.counter.fetched(url.host, "emails");
        return Response.json({ id: "sent" }, { status: this.mail });
      }
      if (url.host === "api.anthropic.com") {
        this.counter.fetched(url.host, "messages");
        const body: unknown = JSON.parse(text);
        return refusalOf(body) ?? scripted(body);
      }
      if (url.host === RIG_TEAM) {
        this.counter.fetched("cloudflare access", "certs");
        return Response.json({ keys: [ACCESS_JWK] });
      }
      if (url.host.endsWith(".workers.dev")) {
        this.counter.fetched("preview (workers.dev)", "site-version.json");
        return this.previewCommit === null ? new Response("not built yet", { status: 404 }) : Response.json({ commit: this.previewCommit });
      }
      // An owner's own link, for the link check: HEAD refused, so GET is asked too.
      if (url.host === "links.example.org") {
        this.counter.fetched("outside links", request.method);
        return new Response(null, { status: request.method === "HEAD" ? 405 : 200 });
      }
      this.counter.fetched(url.host, "unexpected");
      this.problems.push(`${request.method} ${url.host}${url.pathname}: a host the harness does not know`);
      return new Response("unknown", { status: 599 });
    }) as typeof fetch;
  }

  /** Runs work with the fake internet as the runtime's own `fetch`, which the email sender uses (email.ts). */
  async asRuntime<T>(work: () => Promise<T>): Promise<T> {
    const own = globalThis.fetch;
    globalThis.fetch = this.fetch;
    try {
      return await work();
    } finally {
      globalThis.fetch = own;
    }
  }

  /** Runs work without counting it (state a route needs before it is measured). */
  async quietly<T>(work: () => Promise<T>): Promise<T> {
    const was = this.counter.paused;
    this.counter.paused = true;
    try {
      return await work();
    } finally {
      this.counter.paused = was;
    }
  }

  /** Starts a request: empties the counts, and the fake KV's one-write-per-key-per-second rule starts over. */
  begin(): void {
    this.counter.reset();
    this.kv.resetRequest();
    this.problems.length = 0;
  }

  /** The cache of blob texts: emptied (every file is read from GitHub) or filled with every text file of main. */
  async cold(): Promise<void> {
    for (const key of [...this.kv.store.keys()]) if (key.startsWith("blob:")) this.kv.store.delete(key);
  }

  warm(): void {
    for (const content of Object.values(this.github.filesOn("main"))) {
      if (content.startsWith("bytes:base64:")) continue;
      this.kv.store.set(`blob:${createHash("sha1").update(`blob ${Buffer.byteLength(content)}\0`).update(content).digest("hex")}`, { value: content, ttl: 2_592_000 });
    }
  }

  /** A fresh editor and ask service, as worker/index.ts builds them for every request. */
  build(): { editor: Editor; ask: AskService | undefined } {
    const editor = buildEditor(this.config, this.env, { fetch: this.fetch, now: () => this.now.value, registry: this.registry });
    const ask = buildAsk(this.config, this.env, editor, { fetch: this.fetch, now: () => this.now.value });
    return { editor, ask };
  }

  /** An MCP tools/call. */
  async mcp(name: string, args: Record<string, unknown> = {}): Promise<Settled> {
    this.begin();
    const { editor } = this.build();
    const request = new Request(`${RIG_SITE}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
    const response = await this.asRuntime(() => handleMcp(request, { editor, email: OWNER_EMAIL, config: this.config.editor }));
    const result = ((await response.json()) as { result?: { isError?: boolean; content?: { text?: string }[] } }).result;
    return { status: response.status, body: { isError: result?.isError === true, text: result?.content?.[0]?.text ?? "" } };
  }

  /** An owner-page request, signed in as the owner. `body` is JSON, a form (URLSearchParams) or FormData. */
  async owner(method: "GET" | "POST", path: string, body?: unknown, extra: Record<string, string> = {}): Promise<Settled> {
    this.begin();
    // A new isolate has not fetched Access's signing keys yet: the first owner request of one pays that call.
    resetAccessKeyCache();
    const { editor, ask } = this.build();
    const headers: Record<string, string> = { "Cf-Access-Jwt-Assertion": await accessToken(OWNER_EMAIL), ...extra };
    let payload: BodyInit | undefined;
    if (method === "POST") {
      headers.origin = RIG_SITE;
      if (body instanceof FormData) payload = body;
      else if (body instanceof URLSearchParams) {
        headers["content-type"] = "application/x-www-form-urlencoded";
        payload = body.toString();
      } else {
        headers["content-type"] = "application/json";
        payload = JSON.stringify(body ?? {});
      }
    }
    const request = new Request(`${RIG_SITE}${path}`, { method, headers, ...(payload === undefined ? {} : { body: payload }) });
    const response = await this.asRuntime(() => handleOwner(request, {
      editor,
      config: this.config.editor,
      notify: requestNotifier(this.config, this.env),
      oauth: {} as OAuthHelpersLike,
      theme: THEME,
      ...(ask ? { ask } : {}),
      assets: this.assets,
      kv: this.env.EDITOR_KV as KVNamespace,
      connections: this.config as unknown as NonNullable<Parameters<typeof handleOwner>[1]["connections"]>,
      secrets: new Set(["ANTHROPIC_API_KEY"]),
      // index.ts passes no fetch, so the Access certs come through the runtime's own fetch: the fake internet answers it.
      fetch: this.fetch,
    }));
    const type = response.headers.get("content-type") ?? "";
    return { status: response.status, body: type.includes("json") ? ((await response.json()) as unknown) : await response.text() };
  }
}
