// /owner and /owner/connect: the owner page and the OAuth consent page. Every route needs the signed-in owner; every POST must
// come from this site's own form. A GET never changes anything, with three exceptions: GET /owner and GET /owner/edit/nudges remember
// the first day the site's questions ran (edit-mode/nudges.ts), and two in Edit mode (edit-mode/routes.ts):
// GET /owner/edit sets the hl_edit cookie (and refuses a cross-site request), and GET /owner/edit/state and /status may
// tidy the owner's own draft (a published change that has finished is dropped from it).
import { quickCardJobs } from "../../src/edit-mode/capabilities.ts";
import type { RequestNotify } from "./request-email.ts";
import type { EditorConfig } from "../config.ts";
import { BASE_HEADERS, jsonResponse } from "../http.ts";
import { readBody } from "../read-body.ts";
import { connectionRows, type ConnectionsConfig } from "./connections.ts";
import { ownerFromRequest } from "./access.ts";
import type { AskService } from "./edit-mode/ask/service.ts";
import { handleEditMode, nudgesOf } from "./edit-mode/routes.ts";
import { SETTLED, type NudgeReply } from "./edit-mode/nudges.ts";
import { NUDGE_SAID, type NudgeAnswer } from "../../src/nudges/rules.ts";
import { ownerFileHeaders, ownerFileTarget, readOwnerAsset } from "./owner-files.ts";
import { ownerKey } from "./owner-id.ts";
import { postUploads, uploadsAsset, uploadsJson } from "./owner-uploads.ts";
import {
  renderConfirm,
  renderConnections,
  renderConsent,
  renderMessage,
  renderOwnerHome,
  renderRemoveConfirm,
  type PageBase,
  type UploadLine,
  type UploadsSection,
  type ThemeColors,
} from "./owner-page.ts";
import { isObject } from "./json.ts";
import type { AssetsLike, Editor } from "./types.ts";

interface AuthRequestLike {
  scope: string[];
}
interface ConsentDescriptionLike {
  clientName: string;
  clientDomain?: string;
  redirectUri: string;
  redirectHost: string;
  redirectIsLoopback: boolean;
}

/** The part of the OAuth library's helpers this page uses (a structural subset, so Node tests need not load the library). */
export interface OAuthHelpersLike {
  parseAuthRequest(request: Request): Promise<AuthRequestLike>;
  describeConsent(authRequest: AuthRequestLike): Promise<ConsentDescriptionLike>;
  beginConsent(authRequest: AuthRequestLike): Promise<{ handle: string; headers: Headers }>;
  approveConsent(request: Request, handle: string): Promise<{ request: AuthRequestLike; headers: Headers }>;
  denyConsent(request: Request, handle: string): Promise<{ request: AuthRequestLike; redirectTo: string; headers: Headers }>;
  completeAuthorization(options: {
    request: AuthRequestLike;
    userId: string;
    metadata: unknown;
    scope: string[];
    props: unknown;
  }): Promise<{ redirectTo: string }>;
}

export interface OwnerContext {
  editor: Editor;
  config: EditorConfig;
  oauth: OAuthHelpersLike;
  theme: ThemeColors;
  /** The ask box's service: present only while its settings are on and the Worker holds ANTHROPIC_API_KEY. */
  ask?: AskService;
  /** The Worker's static assets (`env.ASSETS`), for Edit mode's section pieces. */
  assets?: AssetsLike;
  /** EDITOR_KV, for Edit mode's daily count of requests to Huston Logic. */
  kv?: KVNamespace;
  /** Emails a request to Huston Logic and a copy to the owner (request-email.ts). */
  notify?: RequestNotify;
  /** What the Connections page reads: settings only. Absent means every row is off. */
  connections?: ConnectionsConfig;
  /** The names (never values) of the Worker secrets that exist and are not empty. */
  secrets?: Set<string>;
  /** Whether ended things come down on their own (`comesDownOnItsOwn`, worker/timed.ts): a yes or no, never the hook's address. */
  timedAuto?: boolean;
  rateLimit?: RateLimit;
  fetch?: typeof fetch;
  now?: () => Date;
}

const MAX_BODY = 8 * 1024;
/** The owner rate limit's period in seconds (scripts/config-rules.mjs, EDITOR_RATE_LIMIT). */
const LIMIT_WINDOW_S = 60;
const SLOW_DOWN = "Slow down for a minute, then try again.";
const PUBLISH_WORDS = "Approved on the owner page by the signed-in owner.";
const BASE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

/** Only the home page runs a script (the upload form's progress), from this site's own origin and talking only to it. */
const HOME_CSP = BASE_CSP.replace("default-src 'none';", "default-src 'none'; script-src 'self'; connect-src 'self';");

function pageHeaders(formAction?: string, csp = BASE_CSP): Headers {
  csp = formAction ? csp.replace("form-action 'self'", `form-action 'self' ${formAction}`) : csp;
  return new Headers({
    ...BASE_HEADERS,
    "content-type": "text/html; charset=utf-8",
    "referrer-policy": "no-referrer",
    "content-security-policy": csp,
  });
}

function html(body: string, status = 200, headers: Headers = pageHeaders()): Response {
  return new Response(body, { status, headers });
}

/** The origin a consent form may post to: https origins as is, and http only for a loopback app. */
function formActionFor(redirectUri: string, loopback: boolean): string | undefined {
  try {
    const url = new URL(redirectUri);
    if (url.protocol === "https:") return url.origin;
    if (url.protocol === "http:" && loopback) return url.origin;
  } catch {
    // A private-use scheme such as com.example.app:/callback has no origin to allow.
  }
  return undefined;
}

/**
 * Whether a POST to the owner page came from this site's own page. The page is served with `Referrer-Policy: no-referrer`, so a
 * browser sends `Origin: null` with a plain form post from it (a `fetch` post still sends the real origin). `null` alone says
 * nothing (a sandboxed frame or another site can send it too), so it is accepted only with `Sec-Fetch-Site: same-origin`: that is
 * a forbidden header name, which the browser sets and page script cannot.
 */
export function sameOriginPost(headers: { origin: string | null; site: string | null }, siteUrl: string): boolean {
  const { origin, site } = headers;
  if (origin === siteUrl) return site === null || site === "same-origin";
  return origin === "null" && site === "same-origin";
}

export async function handleOwner(request: Request, ctx: OwnerContext): Promise<Response> {
  const { editor, config } = ctx;
  const owner = await ownerFromRequest(request, config, ctx.fetch);
  if (owner instanceof Response) return owner;

  const base: PageBase = { siteName: config.siteName, siteUrl: config.siteUrl, email: owner.email, theme: ctx.theme };
  const message = (title: string, body: string, status = 200): Response => html(renderMessage({ ...base, title, body }), status);

  if (ctx.rateLimit) {
    const { success } = await ctx.rateLimit.limit({ key: `user:${await ownerKey(owner.email)}` });
    if (!success && (request.headers.get("accept") ?? "").includes("application/json")) {
      // The editor's own requests ask for JSON; a page here would read as Access's sign-in page. The binding does not say when its window
      // resets, so this is the time to the next clock minute: near enough to wait for, and a script that is still too early is told again.
      const wait = Math.max(1, Math.ceil(LIMIT_WINDOW_S - ((ctx.now?.() ?? new Date()).getTime() / 1000) % LIMIT_WINDOW_S));
      return jsonResponse(429, { ok: false, wait, message: SLOW_DOWN }, { "retry-after": String(wait) });
    }
    if (!success) return message("Too many requests", SLOW_DOWN, 429);
  }

  const url = new URL(request.url);
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  const edit = await handleEditMode(request, path, { editor, config, theme: ctx.theme, ...(ctx.ask ? { ask: ctx.ask } : {}), ...(ctx.assets ? { assets: ctx.assets } : {}), ...(ctx.kv ? { kv: ctx.kv } : {}), ...(ctx.notify ? { notify: ctx.notify } : {}), ...(ctx.now ? { now: ctx.now } : {}), ...(ctx.fetch ? { fetch: ctx.fetch } : {}) }, owner, {
    notFound: () => message("Page not found", "There is nothing at this address.", 404),
    crossSite: (to, job) => {
      const query = [to === null ? "" : `to=${encodeURIComponent(to)}`, job].filter((part) => part !== "").join("&");
      const link = { href: query === "" ? "/owner/edit" : `/owner/edit?${query}`, label: "Open Edit mode" };
      return html(renderMessage({ ...base, title: "Open Edit mode from your owner page.", body: "Edit mode starts from a link on this site, not from a link on another site.", link }), 403);
    },
  });
  if (edit) return edit;
  const owned = await ownerPages(request, path, url, ctx, base, message);
  if (owned) return owned;
  const nudges = nudgesOf(ctx);
  const routes: Record<string, string[]> = {
    "/owner": ["GET"],
    "/owner/publish": ["GET", "POST"],
    "/owner/discard": ["POST"],
    "/owner/uploads": ["POST"],
    "/owner/uploads/rename": ["POST"],
    "/owner/uploads/remove": ["GET", "POST"],
    "/owner/undo": ["POST"],
    "/owner/connect": ["GET", "POST"],
    // The answers to the site's questions exist only while the questions do.
    ...(nudges ? { "/owner/nudge": ["POST"] } : {}),
  };
  const allowed = routes[path];
  if (request.method === "GET" && (path === "/owner/uploads.js" || path.startsWith("/owner/uploads/"))) {
    const asset = await uploadsAsset(path, editor);
    if (asset) return asset;
  }
  if (!allowed) return message("Page not found", "There is nothing at this address.", 404);
  const method = request.method === "HEAD" ? "GET" : request.method;
  if (!allowed.includes(method)) {
    const response = message("Method not allowed", "That is not something this page does.", 405);
    response.headers.set("allow", allowed.join(", "));
    return response;
  }

  const now = ctx.now ?? (() => new Date());
  const home = async (results?: UploadLine[], status = 200): Promise<Response> => {
    // The questions are an extra: if they cannot be worked out, the page is the same page without them. Their one read of the site also gives the
    // Quick changes card its jobs; with no questions to work out, that card reads for itself.
    const questions = nudges?.list(owner).catch(() => null) ?? Promise.resolve(null);
    const [waiting, recent, uploaded, asked, quick] = await Promise.all([editor.waiting(), editor.recent(), editor.uploads(), questions, questions.then((found) => (config.editMode && !found?.data ? editor.quickJobs() : null))]);
    const jobs = quickCardJobs(asked?.data?.jobs ?? (quick && !quick.isError && quick.data ? quick.data.list : []));
    const limits = { photoBytes: config.uploads.maxPhotoBytes, pdfBytes: config.uploads.maxPdfBytes, expireDays: config.uploads.expireDays };
    const uploads: UploadsSection = {
      items: uploaded.isError ? null : uploaded.data,
      limits,
      now: now().toISOString(),
      ...(uploaded.isError && uploaded.text.startsWith("Uploads aren't set up") ? { notSetUp: true } : {}),
      ...(results ? { results } : {}),
    };
    // Whether a change someone closed is in this owner's own changes again; read only when there is one to say it about.
    const held = config.editMode && !recent.isError && recent.data.some((change) => change.state === "stopped" && change.closedByOther === true) ? await editor.editHeld(owner) : null;
    const ask = config.editMode && config.ask.enabled && ctx.ask ? { usage: await ctx.ask.usage(), monthlyCredits: config.ask.monthlyCredits } : undefined;
    return html(
      renderOwnerHome({ ...base, editMode: config.editMode, jobs, ...(ask ? { ask } : {}), ...(asked?.data ? { nudges: asked.data.nudges } : {}), ...(asked?.data && asked.data.waiting > 0 && results === undefined && url.searchParams.get("saved") === "draft" ? { saved: true } : {}), ...(nudges && results === undefined ? saidFor(url.searchParams.get("saved")) : {}), proposals: waiting.isError ? null : waiting.data, changes: recent.isError ? null : recent.data, held, uploads }),
      status,
      pageHeaders(undefined, HOME_CSP),
    );
  };

  let form: URLSearchParams | null = null;
  if (method === "POST") {
    const refuse = (): Response => message("Not allowed", "That form didn't come from this page.", 403);
    if (!sameOriginPost({ origin: request.headers.get("Origin"), site: request.headers.get("Sec-Fetch-Site") }, config.siteUrl)) return refuse();
    if (path === "/owner/uploads") {
      if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) return refuse();
      const post = await postUploads(request, editor, config.uploads);
      if ((request.headers.get("accept") ?? "").includes("application/json")) return uploadsJson(post);
      if (post.kind === "refused") return home([{ name: "Upload", ok: false, message: post.message }], post.status === 413 ? 413 : 400);
      return home(post.results, post.ok ? 200 : 400);
    }
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/x-www-form-urlencoded")) return refuse();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return refuse();
    const raw = await readBody(request, MAX_BODY);
    if (raw === null) return refuse();
    form = new URLSearchParams(raw);
  }

  const field = (name: string): string => form?.get(name) ?? "";

  if (path === "/owner") return home();

  if (path === "/owner/uploads/remove" && method === "GET") {
    const id = url.searchParams.get("upload") ?? "";
    const listed = await editor.uploads();
    const upload = listed.isError ? undefined : listed.data.find((u) => u.id === id);
    if (!upload) return message("Nothing to remove", "That upload isn't in your uploads any more. It may have been removed or have expired.", 404);
    return html(renderRemoveConfirm({ ...base, upload }));
  }

  if (path === "/owner/uploads/remove") {
    const result = await editor.removeUpload(field("upload"));
    return message(result.isError ? "Could not remove" : "Removed", result.text, result.isError ? 400 : 200);
  }

  if (path === "/owner/uploads/rename") {
    const result = await editor.renameUpload(field("id"), field("name"));
    return message(result.isError ? "Could not rename" : "Renamed", result.text, result.isError ? 400 : 200);
  }

  if (path === "/owner/publish" && method === "GET") {
    const id = url.searchParams.get("proposal") ?? "";
    const result = await editor.waiting();
    const proposal = result.isError ? undefined : result.data.find((p) => p.id === id);
    if (!proposal) return message("Nothing to publish", "That change is not waiting any more. It may already be published or discarded.", 404);
    return html(renderConfirm({ ...base, proposal }));
  }

  if (path === "/owner/publish") {
    const result = await editor.publish(field("proposal"), PUBLISH_WORDS, owner);
    return message(result.isError ? "Could not publish" : "Published", result.text, result.isError ? 400 : 200);
  }

  if (path === "/owner/discard") {
    const result = await editor.discard(field("proposal"));
    return message(result.isError ? "Could not discard" : "Discarded", result.text, result.isError ? 400 : 200);
  }

  if (path === "/owner/undo") {
    const number = Number(field("change"));
    const result = await editor.undo(number, owner);
    const id = isObject(result.data) ? result.data.proposal_id : undefined;
    if (!result.isError && typeof id === "string") {
      return new Response(null, { status: 303, headers: { ...BASE_HEADERS, location: `/owner/publish?proposal=${encodeURIComponent(id)}` } });
    }
    return message(result.isError ? "Could not undo" : "Nothing to undo", result.text, result.isError ? 400 : 200);
  }

  if (path === "/owner/nudge" && nudges) {
    const reply = await nudges.answer(owner, field("nudge"), field("answer"));
    // A settled question (a stale page, a second press) goes back to the page, which no longer asks it.
    if (!reply.ok && !reply.settled) return message("Could not save", reply.message, 400);
    return new Response(null, { status: 303, headers: { ...BASE_HEADERS, location: nudgeTarget(reply, field("answer")) } });
  }

  return connect(request, ctx, base, form, owner.email, message);
}

/** The line after an answer that made no change: one of a few fixed sentences, whatever the address says. */
function saidFor(flag: string | null): { said?: string } {
  const said = flag === "settled" ? SETTLED : flag !== null && Object.hasOwn(NUDGE_SAID, flag) ? NUDGE_SAID[flag as NudgeAnswer] : undefined;
  return said === undefined ? {} : { said };
}

/** Where an answer on the owner home leads: Edit mode, at the page and the job it opens, or back to the home, which says when the answer made a draft. */
function nudgeTarget(reply: NudgeReply, answer: string): string {
  if (!reply.ok) return "/owner?saved=settled";
  const { go, count } = reply;
  if (go === undefined) return count === undefined ? `/owner?saved=${Object.hasOwn(NUDGE_SAID, answer) ? answer : "settled"}` : "/owner?saved=draft";
  const query = [["to", go.page], ["job", go.job], ["date", go.date], ["item", go.item]].flatMap(([name, value]) => (value === undefined ? [] : [`${name}=${encodeURIComponent(value)}`]));
  return `/owner/edit${query.length > 0 ? `?${query.join("&")}` : ""}`;
}

const NOT_READY = {
  guide: { title: "Your guide isn't ready yet", body: "Your guide is made when your site is built. Check back after your next update. Huston Logic can help if it isn't here then." },
  notes: { title: "No notes yet", body: "Your first monthly note will show up here. Notes are written once a month." },
} as const;

const OFF_CONNECTIONS: ConnectionsConfig = {
  destination: "sheet",
  sheetWriter: "apps-script",
  payments: null,
  booking: null,
  editor: { ask: { enabled: false } },
};

/** The guide, the notes and Connections: read-only pages for the signed-in owner. Returns null for any other path. */
async function ownerPages(
  request: Request,
  path: string,
  url: URL,
  ctx: OwnerContext,
  base: PageBase,
  message: (title: string, body: string, status?: number) => Response,
): Promise<Response | null> {
  const isGuide = path === "/owner/guide" || path.startsWith("/owner/guide/");
  const isNotes = path === "/owner/notes" || path.startsWith("/owner/notes/");
  if (!isGuide && !isNotes && path !== "/owner/connections") return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const response = message("Method not allowed", "That is not something this page does.", 405);
    response.headers.set("allow", "GET");
    return response;
  }
  if (path === "/owner/connections") {
    return html(renderConnections({ ...base, rows: connectionRows(ctx.connections ?? OFF_CONNECTIONS, ctx.secrets ?? new Set(), ctx.timedAuto === true) }));
  }
  const target = ownerFileTarget(path);
  if (!target) return message("Page not found", "There is nothing at this address.", 404);
  const bytes = await readOwnerAsset(ctx.assets, target.asset, url.origin);
  if (bytes === null) {
    // A page that is not made yet is a friendly page; a picture or script that is missing is a plain 404.
    return target.html ? message(NOT_READY[target.section].title, NOT_READY[target.section].body) : message("Page not found", "There is nothing at this address.", 404);
  }
  return new Response(bytes, { status: 200, headers: ownerFileHeaders(target, BASE_CSP) });
}

const EXPIRED = "This sign-in link has expired or was already used. Start again from your AI app.";

async function connect(
  request: Request,
  ctx: OwnerContext,
  base: PageBase,
  form: URLSearchParams | null,
  email: string,
  message: (title: string, body: string, status?: number) => Response,
): Promise<Response> {
  const { oauth } = ctx;
  if (form === null) {
    try {
      const authRequest = await oauth.parseAuthRequest(request);
      const description = await oauth.describeConsent(authRequest);
      const transaction = await oauth.beginConsent(authRequest);
      const headers = pageHeaders(formActionFor(description.redirectUri, description.redirectIsLoopback));
      transaction.headers.forEach((value, name) => {
        if (name.toLowerCase() === "set-cookie") headers.append(name, value);
        else if (!headers.has(name)) headers.set(name, value);
      });
      const page = renderConsent({
        ...base,
        handle: transaction.handle,
        clientName: description.clientName,
        ...(description.clientDomain ? { clientDomain: description.clientDomain } : {}),
        redirectHost: description.redirectHost,
        redirectIsLoopback: description.redirectIsLoopback,
      });
      return html(page, 200, headers);
    } catch {
      return message("Can't sign in", "This sign-in link isn't valid. Start again from your AI app.", 400);
    }
  }

  const handle = form.get("handle") ?? "";
  try {
    if (form.get("decision") === "allow") {
      const approved = await oauth.approveConsent(request, handle);
      const description = await oauth.describeConsent(approved.request);
      const { redirectTo } = await oauth.completeAuthorization({
        request: approved.request,
        userId: await ownerKey(email),
        metadata: { label: description.clientName },
        scope: approved.request.scope,
        props: { email },
      });
      return redirect(redirectTo, approved.headers);
    }
    const denied = await oauth.denyConsent(request, handle);
    return redirect(denied.redirectTo, denied.headers);
  } catch {
    return message("Sign-in expired", EXPIRED, 400);
  }
}

function redirect(location: string, source: Headers): Response {
  const headers = new Headers(source);
  headers.set("location", location);
  for (const [name, value] of Object.entries(BASE_HEADERS)) headers.set(name, value);
  return new Response(null, { status: 302, headers });
}
