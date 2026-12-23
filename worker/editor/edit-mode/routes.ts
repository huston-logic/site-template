// The /owner/edit routes (design, "Routes"). Called from handleOwner after the owner check and the rate limit. All answer 404
// while Edit mode is off. JSON in and out, never cached; a POST must come from this site's own page.
import type { EditorConfig } from "../../config.ts";
import { BASE_HEADERS, jsonResponse } from "../../http.ts";
import { readBody } from "../../read-body.ts";
import { catalogWords } from "../../../src/content/catalog.ts";
import { OTHER_TARGETS, jobFragment } from "../../../src/edit-mode/capabilities.ts";
import { JOBS } from "../../../src/edit-mode/jobs.ts";
import { MAX_DOC_KEYS } from "../../../src/edit-mode/doc-fields.ts";
import { ALT_MAX } from "../../../src/edit-mode/fields.ts";
import { isObject } from "../json.ts";
import type { ThemeColors } from "../owner-page.ts";
import type { AssetsLike, Editor, Owner, ToolResult } from "../types.ts";
import { ASK_LIMITS, ASK_MARKER, type AskBoot } from "./ask/contract.ts";
import type { AskService } from "./ask/service.ts";
import { ASK_SCRIPT } from "./ask-script.ts";
import { createNudges, type NudgeDesk } from "./nudges.ts";
import { postLooks } from "./looks.ts";
import { postRequest } from "./request.ts";
import { EDIT_SCRIPT } from "./script.ts";

export interface EditRouteContext {
  editor: Editor;
  config: EditorConfig;
  theme: ThemeColors;
  /** The ask box's service: present only while its settings are on and the Worker holds ANTHROPIC_API_KEY. */
  ask?: AskService;
  /** The Worker's static assets (`env.ASSETS`): where the section pieces file is read from. */
  assets?: AssetsLike;
  /** EDITOR_KV: counts the day's requests to Huston Logic. Without it the request route is a 404. */
  kv?: KVNamespace;
  now?: () => Date;
  /** What the link check asks outside addresses with; absent means the runtime's own `fetch`. */
  fetch?: typeof fetch;
}

/** Where the build writes the section pieces (scripts/finish-build.mjs); the Worker answers 404 to everyone on this path. */
export const PIECES_PATH = "/_sections/pieces.json";

const MAX_BODY = 16 * 1024;
/** A price change sends whole parts of the pricing table (a catalog of hundreds of pieces has hundreds of amounts), so its routes take more. */
const MAX_CATALOG_BODY = 512 * 1024;
const COOKIE = "hl_edit=1; Path=/; Secure; SameSite=Lax; Max-Age=28800";
const PUBLISH_WORDS = "Published from Edit mode by the signed-in owner.";
const NOT_FOUND = "There is nothing at this address.";

const POSTS = new Set(["draft", "revert", "discard", "review", "publish", "undo", "layout", "page", "page/drop", "request", "history", "same", "looks", "closure", "nudge", "catalog/new", "catalog/status", "catalog/check", "catalog/save"]);
const BIG_ROUTES = new Set(["start", "status", "accept", "drop"]);
const ASK_POSTS = new Set(["ask", "ask/drop", "ask/send", "ask/suggest", "ask/build", "ask/cancel"]);

/** A same-site path: one leading slash, no "//", no backslash, printable ASCII only, at most 200 characters. */
export function sameSitePath(value: string | null): string | null {
  if (value === null || value.length > 200 || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  return /^[\x21-\x7e]+$/.test(value) ? value : null;
}

/** The boot line: JSON on one line, with "<" and the two line separators escaped. No secrets. */
function bootLine(ctx: EditRouteContext): string {
  const ask: { ask: AskBoot } | Record<string, never> = askService(ctx) ? { ask: { maxAskChars: ASK_LIMITS.maxAskChars, ...(askService(ctx)?.big ? { big: true } : {}) } } : {};
  const boot = { colors: ctx.theme, uploadsOn: ctx.config.uploads.enabled, photoBytes: ctx.config.uploads.maxPhotoBytes, altMax: ALT_MAX, ...(ctx.config.fixedMenu ? { fixedMenu: true } : {}), ...(ctx.config.catalog ? { catalog: true } : {}), ...(nudgesOf(ctx) ? { nudges: true } : {}), ...ask };
  const json = JSON.stringify(boot).replace(/</g, "\\u003c").replace(new RegExp("[" + String.fromCharCode(0x2028, 0x2029) + "]", "g"), (c) => "\\u" + c.charCodeAt(0).toString(16));
  return `var HL_EDIT_BOOT = ${json};\n`;
}

/** The ask box's service while the box is on (Edit mode, `ai.enabled`, and the key): otherwise undefined and every ask route is a 404. */
const askService = (ctx: EditRouteContext): AskService | undefined => (ctx.config.editMode && ctx.config.ask.enabled ? ctx.ask : undefined);

/** The site's questions while they are on (`editor.editMode.nudges`): otherwise undefined, and their routes and the owner home's card do not exist. */
export function nudgesOf(ctx: Pick<EditRouteContext, "config" | "editor" | "kv">): NudgeDesk | undefined {
  return ctx.config.editMode && ctx.config.nudges.enabled && ctx.kv ? createNudges({ editor: ctx.editor, kv: ctx.kv, country: ctx.config.nudges.country }) : undefined;
}

const no = (status: number, message: string, extra: Record<string, unknown> = {}): Response => jsonResponse(status, { ok: false, message, ...extra });

/** The JSON answer for a tool result: ok with the data, or a refusal with the editor's own words. */
function answer(result: ToolResult, extra: Record<string, unknown> = {}): Response {
  if (result.isError) {
    const problems = isObject(result.data) && Array.isArray(result.data.problems) ? { problems: result.data.problems, ...("nearest" in result.data ? { nearest: result.data.nearest } : {}) } : {};
    return no(400, result.text, problems);
  }
  return jsonResponse(200, { ok: true, ...(isObject(result.data) ? result.data : {}), ...extra });
}

async function readJson(request: Request, config: EditorConfig, max = MAX_BODY): Promise<Record<string, unknown> | Response> {
  const site = request.headers.get("Sec-Fetch-Site");
  if (request.headers.get("Origin") !== config.siteUrl || (site !== null && site !== "same-origin")) return no(403, "That didn't come from this site's own page.");
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return no(415, "That wasn't sent the way this page sends it.");
  if (Number(request.headers.get("content-length") ?? 0) > max) return no(413, "That is too much to send at once.");
  const raw = await readBody(request, max);
  if (raw === null) return no(413, "That is too much to send at once.");
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isObject(parsed)) return parsed;
  } catch {
    // Falls through to the same refusal.
  }
  return no(400, "That wasn't understood.");
}

/** The build's section pieces, read through ASSETS and passed on as they are; 404 when this build has none. */
async function sectionPieces(ctx: EditRouteContext): Promise<Response> {
  try {
    const response = await ctx.assets?.fetch(new Request(new URL(PIECES_PATH, ctx.config.siteUrl)));
    if (response?.ok) return new Response(await response.text(), { headers: { ...BASE_HEADERS, "content-type": "application/json; charset=utf-8" } });
  } catch {
    // Falls through to the same answer as a missing file.
  }
  return no(404, NOT_FOUND);
}

/**
 * `job=`, `date=` and `item=` for the cross-site page's own link, only when they are a job's id (or a reserved one) and a real date.
 * The site is not read here: the tap on that link checks what this site can do.
 */
const linkedJob = (params: URLSearchParams): string => jobFragment(params.get("job"), params.get("date"), JOBS.map((job) => job.id), params.get("item")).slice("#hl-".length);

/** The fragment that hands `?job=` to the editor's page, or "". The site is read only to check a job that names one. */
async function jobFor(editor: Editor, params: URLSearchParams): Promise<string> {
  const job = params.get("job");
  if (job === null) return "";
  const needsSite = !OTHER_TARGETS.includes(job) && JOBS.some((entry) => entry.id === job);
  const read = needsSite ? await editor.quickJobs() : null;
  return jobFragment(job, params.get("date"), read && !read.isError && read.data ? read.data.doable : [], params.get("item"));
}

async function latestChange(editor: Editor): Promise<number | null> {
  const recent = await editor.recent();
  const first = recent.isError ? undefined : recent.data[0];
  return first && first.state !== "stopped" ? first.change : null;
}

async function postAsk(name: string, body: Record<string, unknown>, ask: AskService, owner: Owner, editor: Editor): Promise<Response> {
  const done =
    name === "ask"
      ? await ask.ask(owner, body)
      : name === "ask/suggest"
        ? await ask.suggest(owner, body)
        : name === "ask/build"
          ? await ask.build(owner, body)
          : name === "ask/cancel"
            ? await ask.cancel(owner)
            : name === "ask/drop"
              ? await ask.drop(owner)
              : await ask.send(owner, body);
  // An ask, a build or a drop changes the draft: the answer carries the new Undo and Redo words (build 9, F1).
  if (done.status === 200 && (name === "ask" || name === "ask/build" || name === "ask/drop") && isObject(done.body)) return jsonResponse(200, { ...done.body, history: await editor.historyLabels(owner) });
  return jsonResponse(done.status, done.body);
}

/** The state answers' `ask` key: only while the box is on, from the draft's own report of its last ask. */
async function askExtra(ctx: EditRouteContext, result: ToolResult<{ draft: { lastAsk: { count: number } | null } } | null>): Promise<Record<string, unknown>> {
  const ask = askService(ctx);
  if (!ask || result.isError || !result.data) return {};
  return { ask: await ask.state(result.data.draft.lastAsk) };
}

/** The routes that change the draft answer with what Undo and Redo would do now, so the bar never shows an old label. */
const HISTORY_ROUTES = new Set(["draft", "revert", "layout", "page", "page/drop", "history", "closure", "nudge", "catalog/new", "catalog/status", "catalog/save"]);

async function post(name: string, body: Record<string, unknown>, ctx: EditRouteContext, owner: Owner): Promise<Response> {
  const response = await postRoute(name, body, ctx, owner);
  if (!HISTORY_ROUTES.has(name) || response.status !== 200) return response;
  const data: unknown = await response.json();
  if (!isObject(data)) return jsonResponse(200, data);
  return jsonResponse(200, { ...data, history: await ctx.editor.historyLabels(owner) });
}

async function postRoute(name: string, body: Record<string, unknown>, ctx: EditRouteContext, owner: Owner): Promise<Response> {
  const { editor } = ctx;
  switch (name) {
    case "looks":
      return postLooks(body, () => editor.editWords(owner), ctx.fetch);
    case "request":
      return ctx.kv ? postRequest(body, typeof body.page === "string" ? sameSitePath(body.page) : null, editor, ctx.kv, owner, (ctx.now ?? (() => new Date()))()) : no(404, NOT_FOUND);
    case "draft":
      // "Everywhere" (build 10, E1): the same words in several places, saved all or none as one step of history.
      if (body.targets !== undefined) return answer(await editor.editSaveGroup(owner, { targets: body.targets, value: body.value, was: body.was }));
      return answer(await editor.editSave(owner, { page: body.page, pointer: body.pointer, value: body.value, ...("end" in body ? { end: body.end } : {}), consent: body.consent, ...(body.endsOn === undefined ? {} : { endsOn: body.endsOn }) }));
    case "closure":
      // A day off or different hours, and the announcement when asked, as one step (build 12, 6.3). `announce: true` uses the standard words.
      return answer(await editor.saveClosure(owner, { entry: body.entry, announce: body.announce === true ? {} : isObject(body.announce) ? { text: body.announce.text } : null, replaces: body.replaces, until: body.until }));
    case "nudge": {
      const reply = await nudgesOf(ctx)?.answer(owner, body.id, body.answer);
      if (reply === undefined) return no(404, NOT_FOUND);
      if (!reply.ok) return reply.settled ? no(409, reply.message, { settled: true, nudges: reply.nudges }) : no(400, reply.message, { problems: reply.problems });
      return jsonResponse(200, { ok: true, ...reply.closure, ...(reply.count === undefined ? {} : { count: reply.count }), ...(reply.go ? { go: reply.go } : {}), nudges: reply.nudges });
    }
    case "same":
      return answer(await editor.editSame(owner, { value: body.value, page: body.page, pointer: body.pointer }));
    case "revert":
      return answer(await editor.editRevert(owner, { page: body.page, pointer: body.pointer }));
    case "history": {
      const stepped = await editor.editHistory(owner, body.action, body.expect);
      // Another window changed the draft since this one drew its buttons: nothing is undone, and the answer carries the fresh words.
      if (stepped.isError && isObject(stepped.data) && "moved" in stepped.data && stepped.data.moved === true) return no(409, stepped.text, { moved: true, history: await editor.historyLabels(owner) });
      return answer(stepped);
    }
    case "discard":
      return answer(await editor.editDiscard(owner));
    case "layout":
      if (body.action === "add-doc" || body.action === "change-doc" || body.action === "remove-doc" || body.action === "restore-doc") return answer(await editor.itemSave(owner, { action: body.action, kind: body.kind, values: body.values, item: body.item, key: body.key, consent: body.consent }));
      return answer(await editor.layoutSave(owner, { page: body.page, action: body.action, after: body.after, type: body.type, variant: body.variant, block: body.block, direction: body.direction, to: body.to, list: body.list, index: body.index, ...("content" in body ? { content: body.content } : {}) }));
    case "page": {
      const made = await editor.pageSave(owner, { name: body.name, title: body.title, description: body.description, menu: body.menu });
      return answer(made);
    }
    case "page/drop":
      return answer(await editor.pageDrop(owner, body.path));
    case "catalog/new":
      return answer(await editor.catalogNew(owner, { name: body.name, description: body.description, photo: body.photo, price: body.price, filters: body.filters, options: body.options }));
    case "catalog/status":
      return answer(await editor.catalogStatus(owner, { slug: body.slug, status: body.status }));
    case "catalog/check": {
      // A refused change is an answer, not an error: its problems are in the body.
      const checked = await editor.catalogCheck(owner, { edits: body.edits, slug: body.slug });
      return answer(checked);
    }
    case "catalog/save": {
      const saved = await editor.catalogSave(owner, { edits: body.edits, slug: body.slug });
      if (saved.isError && isObject(saved.data) && "refused" in saved.data) return no(422, saved.text, saved.data);
      return answer(saved);
    }
    case "review": {
      const reviewed = await editor.editReview(owner);
      const data = reviewed.isError || reviewed.data === null || !("proposal" in reviewed.data) ? null : reviewed.data;
      if (!data || !data.brand) return answer(reviewed);
      // A brand change publishes only once its preview exists (the editor's own rule), so the review makes that preview.
      const preview = await editor.preview(data.proposal);
      const link = isObject(preview.data) && typeof preview.data.link === "string" ? preview.data.link : null;
      return answer(reviewed, { preview: { link, text: preview.text } });
    }
    case "publish": {
      const proposal = typeof body.proposal === "string" ? body.proposal : "";
      const result = await editor.publish(proposal, PUBLISH_WORDS, owner);
      const change = isObject(result.data) && typeof result.data.change === "number" ? result.data.change : null;
      if (result.isError || change === null) return no(400, result.text);
      await editor.editPublished(owner, proposal, change);
      return jsonResponse(200, { ok: true, message: result.text, change });
    }
    default: {
      const change = await latestChange(editor);
      if (change === null) return no(400, "There is no change to undo.");
      const result = await editor.undo(change, owner, { rows: true });
      const data = isObject(result.data) ? result.data : {};
      if (result.isError || typeof data.proposal_id !== "string") return no(400, result.text);
      return jsonResponse(200, { ok: true, proposal: data.proposal_id, changeList: data.change_list, changes: Array.isArray(data.changes) ? data.changes : [], message: result.text });
    }
  }
}

/** The /owner/edit routes, or null when the path is not one of them. `pages` are the owner page's plain message pages. */
export async function handleEditMode(
  request: Request,
  path: string,
  ctx: EditRouteContext,
  owner: Owner,
  pages: { notFound: () => Response; crossSite: (to: string | null, job: string) => Response },
): Promise<Response | null> {
  if (path !== "/owner/edit" && !path.startsWith("/owner/edit/")) return null;
  const sub = path.slice("/owner/edit".length).replace(/^\//, "");
  const pageLike = sub === "" || sub === "editor.js";
  if (!ctx.config.editMode) return pageLike ? pages.notFound() : no(404, NOT_FOUND);
  const method = request.method === "HEAD" ? "GET" : request.method;

  if (sub === "") {
    if (method !== "GET") return no(405, "That is not something this page does.");
    // A page on another site must not be able to switch Edit mode on for the signed-in owner: a click on this site's own link sets it.
    const params = new URL(request.url).searchParams;
    const to = sameSitePath(params.get("to"));
    // The page's own link keeps the cleaned `to`, so one tap from there returns the owner to their page (a same-site click passes the check).
    if (request.headers.get("Sec-Fetch-Site") === "cross-site") return pages.crossSite(to, linkedJob(params));
    // A job rides to the page in the URL fragment, which no server sees; the editor's script reads it there and removes it.
    const fragment = await jobFor(ctx.editor, params);
    const location = fragment === "" ? (to ?? "/") : `${(to ?? "/").split("#")[0]}${fragment}`;
    return new Response(null, { status: 303, headers: { ...BASE_HEADERS, location, "set-cookie": COOKIE } });
  }
  if (sub === "editor.js") {
    if (method !== "GET") return no(405, "That is not something this page does.");
    return new Response(bootLine(ctx) + EDIT_SCRIPT.replace(ASK_MARKER + "\n", () => (askService(ctx) ? ASK_SCRIPT + "\n" : "")), { headers: { ...BASE_HEADERS, "content-type": "application/javascript; charset=utf-8" } });
  }
  if (sub === "status") {
    if (method !== "GET") return no(405, "That is not something this page does.");
    const status = await ctx.editor.editState(owner, null);
    return answer(status, await askExtra(ctx, status));
  }
  if (sub === "sections") {
    if (method !== "GET") return no(405, "That is not something this page does.");
    return sectionPieces(ctx);
  }
  if (sub === "state") {
    if (method !== "GET") return no(405, "That is not something this page does.");
    const params = new URL(request.url).searchParams;
    const docs = (params.get("docs") ?? "").split(",").filter((key) => key !== "");
    const state = await ctx.editor.editState(owner, params.get("path") ?? "/", docs.slice(0, MAX_DOC_KEYS));
    return answer(state, await askExtra(ctx, state));
  }
  if (sub === "nudges" || sub === "nudge") {
    const desk = nudgesOf(ctx);
    if (!desk) return no(404, NOT_FOUND);
    if (sub === "nudges") {
      if (method !== "GET") return no(405, "That is not something this page does.");
      const asked = await desk.list(owner);
      return asked.isError || asked.data === null ? no(400, asked.text) : jsonResponse(200, { ok: true, nudges: asked.data.nudges });
    }
  }
  if (sub === "catalog" || sub.startsWith("catalog/")) {
    // Catalog editing's routes do not exist while it is off.
    if (!ctx.config.catalog) return no(404, NOT_FOUND);
    if (sub === "catalog") {
      if (method !== "GET") return no(405, "That is not something this page does.");
      return answer(await ctx.editor.catalogState(owner), { words: { unavailable: catalogWords.unavailableTag } });
    }
  }
  if (sub.startsWith("ask/big/")) {
    const big = askService(ctx)?.big;
    const route = sub.slice("ask/big/".length);
    if (!big || !BIG_ROUTES.has(route)) return no(404, NOT_FOUND);
    if (method !== (route === "status" ? "GET" : "POST")) return no(405, "That is not something this page does.", {});
    if (route === "status") {
      // A HEAD never asks the runner: it answers as an empty GET would.
      if (request.method === "HEAD") return jsonResponse(200, { ok: true });
      const found = await big.status(owner);
      return jsonResponse(found.status, found.body);
    }
    const sent = await readJson(request, ctx.config);
    if (sent instanceof Response) return sent;
    const done = route === "start" ? await big.start(owner) : route === "accept" ? await big.accept(owner) : await big.drop(owner);
    return jsonResponse(done.status, done.body);
  }
  const ask = ASK_POSTS.has(sub) ? askService(ctx) : undefined;
  if (!POSTS.has(sub) && !ask) return no(404, NOT_FOUND);
  if (method !== "POST") return no(405, "That is not something this page does.", {});
  const body = await readJson(request, ctx.config, sub === "catalog/check" || sub === "catalog/save" ? MAX_CATALOG_BODY : MAX_BODY);
  if (body instanceof Response) return body;
  return ask ? postAsk(sub, body, ask, owner, ctx.editor) : post(sub, body, ctx, owner);
}
