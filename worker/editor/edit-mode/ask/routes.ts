// The ask box's own routes under /owner/edit (`ask`, `ask/...`), called from ../routes.ts after the same checks as every other one. With the box
// off, or no key, none of them exists: ../routes.ts answers 404.
import type { EditorConfig } from "../../../config.ts";
import { jsonResponse } from "../../../http.ts";
import { isObject } from "../../json.ts";
import type { Editor, Owner, ToolResult } from "../../types.ts";
import { CANT } from "../../../../src/edit-mode/limits.ts";
import { TIDY_TOO_LONG } from "./contract.ts";
import type { AskService } from "./service.ts";

/** The parts of the routes' context the ask box needs. */
export interface AskRouteContext {
  editor: Editor;
  config: EditorConfig;
  ask?: AskService;
}

/** What ../routes.ts lends: its one way to read a body, to refuse and to judge a path, so an ask is held to the same rules. */
export interface RouteTools {
  readJson: (request: Request) => Promise<Record<string, unknown> | Response>;
  no: (status: number, message: string, extra?: Record<string, unknown>) => Response;
  path: (value: string | null) => string | null;
  notFound: string;
}

const BIG_ROUTES = new Set(["start", "status", "accept", "drop"]);
/** Exported for the list of taps (tap-keys.ts). */
export const ASK_POSTS: ReadonlySet<string> = new Set(["ask", "ask/drop", "ask/send", "ask/suggest", "ask/build", "ask/do", "ask/cancel", "ask/clear", "ask/note", "ask/offer", "ask/describe", "ask/tidy"]);
/** The ones that change the draft: their answer carries the new Undo and Redo words (build 9, F1). */
const CHANGES_DRAFT = new Set(["ask", "ask/build", "ask/do", "ask/drop"]);

/** The ask box's service while the box is on (Edit mode, `ai.enabled`, and the key): otherwise undefined and every ask route is a 404. */
export const askService = (ctx: AskRouteContext): AskService | undefined => (ctx.config.editMode && ctx.config.ask.enabled ? ctx.ask : undefined);

/** The state answers' `ask` key: only while the box is on, from the draft's own report of its last ask. The conversation goes with a page's state, not with the status that is asked for again and again. */
export async function askExtra(ctx: AskRouteContext, owner: Owner, result: ToolResult<{ page?: unknown; draft: { lastAsk: { count: number } | null } } | null>): Promise<Record<string, unknown>> {
  const ask = askService(ctx);
  if (!ask || result.isError || !result.data) return {};
  return { ask: { ...(await ask.state(result.data.draft.lastAsk)), ...(ask.big ? { build: await ask.big.current(owner) } : {}), ...(result.data.page ? { thread: await ask.thread(owner), running: await ask.running(owner) } : {}) } };
}

async function postAsk(name: string, body: Record<string, unknown>, ask: AskService, owner: Owner, editor: Editor, tools: RouteTools): Promise<Response> {
  const routes: Record<string, () => Promise<{ status: number; body: unknown }>> = {
    ask: () => ask.ask(owner, body),
    "ask/suggest": () => ask.suggest(owner, body),
    "ask/describe": () => ask.describe(owner, body),
    "ask/tidy": () => ask.tidy(owner, body),
    "ask/build": () => ask.build(owner, body),
    "ask/do": () => ask.apply(owner, body),
    "ask/cancel": () => ask.cancel(owner, body),
    "ask/clear": () => ask.clear(owner),
    "ask/offer": () => ask.offer(owner, body),
    "ask/note": () => ask.note(owner, { ...body, page: typeof body.page === "string" ? tools.path(body.page) : null }),
    "ask/drop": () => ask.drop(owner),
    "ask/send": () => ask.send(owner, { ...body, page: typeof body.page === "string" ? tools.path(body.page) : null }),
  };
  const done = await routes[name]();
  if (done.status === 200 && CHANGES_DRAFT.has(name) && isObject(done.body)) return jsonResponse(200, { ...done.body, history: await editor.historyLabels(owner) });
  return jsonResponse(done.status, done.body);
}

async function bigRoute(request: Request, method: string, route: string, ask: AskService | undefined, owner: Owner, tools: RouteTools): Promise<Response> {
  const big = ask?.big;
  if (!big || !BIG_ROUTES.has(route)) return tools.no(404, tools.notFound);
  if (method !== (route === "status" ? "GET" : "POST")) return tools.no(405, CANT.old);
  if (route === "status") {
    // A HEAD never asks the runner: it answers as an empty GET would.
    if (request.method === "HEAD") return jsonResponse(200, { ok: true });
    const found = await big.status(owner);
    return jsonResponse(found.status, found.body);
  }
  const sent = await tools.readJson(request);
  if (sent instanceof Response) return sent;
  const done = route === "start" ? await big.start(owner) : route === "accept" ? await big.accept(owner, sent.head) : await big.drop(owner);
  return jsonResponse(done.status, done.body);
}

/** The ask box's routes; null when `sub` is not one of them, or the box is off. `method` counts a HEAD as a GET. */
export async function handleAsk(request: Request, method: string, sub: string, ctx: AskRouteContext, owner: Owner, tools: RouteTools): Promise<Response | null> {
  const ask = askService(ctx);
  if (sub.startsWith("ask/big/")) return bigRoute(request, method, sub.slice("ask/big/".length), ask, owner, tools);
  if (ask && sub === "ask/thread") {
    if (method !== "GET") return tools.no(405, CANT.old);
    return jsonResponse(200, { ok: true, thread: await ask.thread(owner), running: await ask.running(owner) });
  }
  if (!ask || !ASK_POSTS.has(sub)) return null;
  if (method !== "POST") return tools.no(405, CANT.old);
  const body = await tools.readJson(request);
  // Notes too long for any request get the words for notes that are too long, not the words for a request that is.
  if (body instanceof Response) return body.status === 413 && sub === "ask/tidy" ? tools.no(400, TIDY_TOO_LONG, { outcome: "refused" }) : body;
  return postAsk(sub, body, ask, owner, ctx.editor, tools);
}
