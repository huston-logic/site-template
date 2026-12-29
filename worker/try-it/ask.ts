// The try-it demo ask box's one route (design T9): GET for the visitor's counts, POST for an ask. A visitor with no account sends
// words and Turnstile; the Worker checks everything it can before it spends anything, takes one ask from the meter, makes one AI
// call and returns proposed words. It writes nothing but the meter: no page, no draft, no email. The words never go in a log.
import { PAGE_PATH_RE, fileForPath } from "../../src/blocks/schema.ts";
import type { EditorConfig, TryItConfig } from "../config.ts";
import { log, resolveMode, type ContactEnv } from "../env.ts";
import { ASK_LIMITS, ASK_TOOLS, SUGGEST_STYLES, SUGGEST_TOOLS, type SuggestStyle } from "../editor/edit-mode/ask/contract.ts";
import { buildPrompt, type AskContext, type AskField } from "../editor/edit-mode/ask/prompt.ts";
import { demoTools, callAsk } from "../editor/edit-mode/ask/provider.ts";
import { buildSuggestPrompt, checkedOptions, suggestTools, typedWords, type SuggestField } from "../editor/edit-mode/ask/suggest.ts";
import type { Edit } from "../editor/edit-mode/drafts.ts";
import { aiVoice, cutFacts } from "../../src/edit-mode/ai-context.ts";
import { EMPTY_LINE, changeName, tooLong } from "../../src/edit-mode/owner-words.ts";
import { VOICE_KEYS, VOICE_MAX } from "../../src/settings/voice-keys.ts";
import { isObject } from "../editor/json.ts";
import {
  TRY_IT_ASK_PATH,
  TRY_IT_LIMITS,
  TRY_IT_PAGES_PATH,
  TRY_IT_TURNSTILE_ACTION,
  type TryItAskAnswer,
  type TryItAskStatus,
  type TryItEdit,
  type TryItField,
  type TryItOutcome,
  type TryItPage,
} from "../editor/edit-mode/try-it/contract.ts";
import { STRAY_LINK, strayLinks } from "../editor/edit-mode/ask/given-links.ts";
import { markProblems, visibleLength } from "../../src/lib/marks.ts";
import { jsonResponse } from "../http.ts";
import { readBody } from "../read-body.ts";
import { verifyTurnstile as realVerifyTurnstile } from "../turnstile.ts";
import type { MeterLimits, MeterStatus, Receipt, TakeResult } from "./meter-core.ts";

/** The meter as the route sees it: in production a stub over the `TRY_IT_METER` Durable Object, in tests a real core over fake storage. */
export interface TryItMeter {
  take(ip: string, limits: MeterLimits): Promise<TakeResult>;
  give(receipt: Receipt): Promise<void>;
  peek(ip: string, limits: MeterLimits): Promise<MeterStatus>;
}

/** What a test can replace. The defaults are the real Turnstile check, the global `fetch` and the Durable Object. */
export interface TryItAskOptions {
  /** The AI call's `fetch`. */
  fetch?: typeof fetch;
  verifyTurnstile?: typeof realVerifyTurnstile;
  meter?: TryItMeter;
}

export interface TryItAskContext {
  tryIt: TryItConfig;
  editor: Pick<EditorConfig, "timeZone">;
  workerName: string;
  previewHostSuffix: string;
}

export const isTryItAskPath = (pathname: string): boolean => pathname === TRY_IT_ASK_PATH;

const CSP = { "content-security-policy": "default-src 'none'; frame-ancestors 'none'" };

const MAX_TOKEN = 2048;
const MAX_EARLIER_ASK = 500;
const MAX_EARLIER_QUESTION = 300;
/** The tab's last messages, each with what it was answered. */
const MAX_TURNS = 6;
const MAX_TURN_REPLY = 400;

const WORDS = {
  bad: "This page is older than the demo. Load it again, then try once more.",
  noPage: "The demo doesn't have that page. Open another page of this site and ask there.",
  noSection: "That section has no words or photo description to change here. Tap another section.",
  tapFirst: "That is too much to look at at once. Tap the section you mean first, then ask.",
  notChecked: "We couldn't check that this came from a person. Try again.",
  unavailable: "The assistant could not be reached, so nothing changed and no ask was used. Try again in a minute.",
  noReply: "The assistant didn't answer in time, so nothing changed. Try again in a minute.",
  unusable: "I couldn't turn that into a change, so nothing changed. Tap the words you mean, then say what they should be.",
  tooFast: "Wait a minute before the next ask.",
  visitorUsedUp: "You've used your demo asks for today.",
  usedUp: "The demo's asks are used up for today. Try again tomorrow.",
  done: "Done. Nothing is saved: it is only in this tab.",
  refused: "The new words don't fit there, so nothing changed. Ask for shorter or plainer ones.",
  question: "I have one question before I change anything.",
  cannot: "The demo's assistant only changes words. Try asking for a shorter headline, or tap a thing to change it by hand.",
  options: "Pick one.",
  suggestUnusable: "The assistant gave no words that fit here, so nothing changed. Try again, or type the words yourself.",
  suggestNoField: "Those words are set by the site's design, so they can't be changed here. Tap other words on the page.",
  suggestNotText: "Only words can get suggestions. Tap the words you mean.",
  suggestEmpty: "There are no words here yet, so there is nothing to make shorter or friendlier. Type some first.",
} as const;

/** The site's own meter: one Durable Object, named "site", told the site's time zone with each call. */
export function durableMeter(namespace: DurableObjectNamespace, timeZone: string): TryItMeter {
  interface Rpc {
    take(timeZone: string, ip: string, limits: MeterLimits): Promise<TakeResult>;
    give(timeZone: string, receipt: Receipt): Promise<void>;
    peek(timeZone: string, ip: string, limits: MeterLimits): Promise<MeterStatus>;
  }
  const stub = (): Rpc => namespace.get(namespace.idFromName("site")) as unknown as Rpc;
  return {
    take: (ip, limits) => stub().take(timeZone, ip, limits),
    give: (receipt) => stub().give(timeZone, receipt),
    peek: (ip, limits) => stub().peek(timeZone, ip, limits),
  };
}

function reply(status: number, outcome: TryItOutcome, message: string, extra: Omit<TryItAskAnswer, "ok" | "outcome" | "message"> = {}): Response {
  log("try_it_ask", { outcome, status });
  const ok = outcome === "done" || outcome === "question" || outcome === "cannot" || outcome === "options";
  const body: TryItAskAnswer = { ok, outcome, message, ...extra };
  return jsonResponse(status, body, CSP);
}

const notFound = (): Response => jsonResponse(404, { error: "not_found" }, CSP);

const oneLine = (text: unknown, max: number): string | null => {
  if (typeof text !== "string") return null;
  const trimmed = text.replace(/\s+/g, " ").trim();
  return trimmed === "" ? null : trimmed.slice(0, max);
};

const stringField = (input: unknown, name: string): string | null =>
  isObject(input) && Object.keys(input).length === 1 ? (typeof input[name] === "string" ? input[name] : null) : null;

/** Reads a page file's JSON as the shape the contract names, or null for anything else. */
function readPage(value: unknown): TryItPage | null {
  if (!isObject(value) || typeof value.path !== "string" || !Array.isArray(value.blocks)) return null;
  const blocks: TryItPage["blocks"] = [];
  for (const block of value.blocks) {
    if (!isObject(block) || typeof block.index !== "number" || !Number.isInteger(block.index) || typeof block.type !== "string" || !Array.isArray(block.fields)) return null;
    const fields: TryItField[] = [];
    for (const field of block.fields) {
      if (!isObject(field) || typeof field.pointer !== "string" || typeof field.label !== "string" || typeof field.required !== "boolean") return null;
      if (field.kind === "text" && typeof field.max === "number" && typeof field.min === "number") fields.push(field as unknown as TryItField);
      else if (field.kind === "image" && typeof field.altMax === "number") fields.push(field as unknown as TryItField);
      // A day is no words: it is carried here, and buildPrompt never offers it (isAskable).
      else if (field.kind === "date" || field.kind === "datetime") fields.push(field as unknown as TryItField);
      else return null;
    }
    blocks.push({ index: block.index, type: block.type, fields });
  }
  return { path: value.path, blocks };
}

/**
 * The address a visitor is counted by: an IPv4 address as it is, an IPv6 address cut to its /64 (one home or phone network
 * holds a whole /64, so counting each address would give one person thousands of fresh daily allowances).
 */
export function visitorAddress(ip: string | null): string {
  if (ip === null || ip === "") return "unknown";
  if (!ip.includes(":")) return ip;
  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const left = head === "" ? [] : head.split(":");
  const right = tail === "" ? [] : tail.split(":");
  const groups = ip.includes("::") ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

const fullPointer = (block: number, field: TryItField): string => `/blocks/${block}/content${field.pointer}`;

const LINE_BREAK = /[\r\n\u2028\u2029]/;

/** A line break where the field takes none: a long text keeps its new lines. */
const breaks = (field: TryItField, text: string): boolean => LINE_BREAK.test(field.kind === "text" && field.format?.includes("newline") ? text.replace(/\n/g, " ") : text);

/** A visitor's current words must fit their field; the image's picture is never read from the visitor. */
function editFits(field: TryItField, value: unknown): boolean {
  if (field.kind === "text") return typeof value === "string" && !breaks(field, value) && visibleLength(value, field.format ?? []) <= field.max;
  if (field.kind !== "image") return false;
  return isObject(value) && typeof value.alt === "string" && !LINE_BREAK.test(value.alt) && value.alt.length <= field.altMax;
}

/** The facts a tab may send, and the most any one of them may hold (the server cuts the whole to ai-context's cap). */
const FACT_KEYS = ["name", "phone", "email", "address", "serviceArea", "hours", "hoursNote", "social"] as const;
const FACT_TEXT_MAX = 300;
const FACT_LIST_MAX = 12;

/** The voice and facts a tab sends with an ask (build 8, V4), or null when anything is off: unknown keys, wrong types, over a cap, a < or >. */
function parseContext(raw: Record<string, unknown>): AskContext | null {
  const { voice, facts } = raw;
  const out: AskContext = { voice: null, facts: null };
  if (voice !== undefined && voice !== null) {
    if (!isObject(voice)) return null;
    const fields: Record<string, string> = {};
    for (const [key, value] of Object.entries(voice)) {
      if (!(VOICE_KEYS as readonly string[]).includes(key) || typeof value !== "string" || value.length > VOICE_MAX[key as (typeof VOICE_KEYS)[number]] || /[<>]/.test(value)) return null;
      fields[key] = value;
    }
    out.voice = aiVoice(fields);
  }
  if (facts !== undefined && facts !== null) {
    if (!isObject(facts)) return null;
    const fields: Record<string, string | string[]> = {};
    for (const [key, value] of Object.entries(facts)) {
      if (!(FACT_KEYS as readonly string[]).includes(key)) return null;
      const short = (text: unknown): text is string => typeof text === "string" && text.length <= FACT_TEXT_MAX && !/[<>]/.test(text);
      if (short(value)) fields[key] = value;
      else if (Array.isArray(value) && value.length <= FACT_LIST_MAX && value.every(short)) fields[key] = value;
      else return null;
    }
    out.facts = cutFacts(fields);
  }
  return out;
}

interface Body {
  page: string;
  block: number | null;
  ask: string;
  earlier: { ask: string; question: string } | undefined;
  turns: { ask: string; reply: string }[];
  edits: TryItEdit[];
  context: AskContext;
  token: string;
}

function parseEdits(edits: unknown): TryItEdit[] | null {
  if (!Array.isArray(edits) || edits.length > TRY_IT_LIMITS.maxEdits) return null;
  const list: TryItEdit[] = [];
  for (const edit of edits) {
    if (!isObject(edit) || typeof edit.pointer !== "string") return null;
    const value = edit.value;
    if (typeof value === "string" || value === null) list.push({ pointer: edit.pointer, value });
    else if (isObject(value) && typeof value.alt === "string") list.push({ pointer: edit.pointer, value: { alt: value.alt } });
    else return null;
  }
  return list;
}

function parseBody(raw: unknown): Body | null {
  if (!isObject(raw)) return null;
  const { page, block, ask, earlier, turns, edits, token } = raw;
  if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return null;
  if (block !== null && !(typeof block === "number" && Number.isInteger(block) && block >= 0)) return null;
  if (typeof ask !== "string") return null;
  const trimmed = ask.trim();
  if (trimmed.length < ASK_LIMITS.minAskChars || trimmed.length > ASK_LIMITS.maxAskChars) return null;
  let before: Body["earlier"];
  if (earlier !== null && earlier !== undefined) {
    if (!isObject(earlier) || typeof earlier.ask !== "string" || typeof earlier.question !== "string") return null;
    if (earlier.ask.length > MAX_EARLIER_ASK || earlier.question.length > MAX_EARLIER_QUESTION) return null;
    before = { ask: earlier.ask, question: earlier.question };
  }
  const list = parseEdits(edits);
  if (list === null) return null;
  if (typeof token !== "string" || token.length > MAX_TOKEN) return null;
  const context = parseContext(raw);
  if (context === null) return null;
  const said: Body["turns"] = [];
  if (turns !== null && turns !== undefined) {
    if (!Array.isArray(turns) || turns.length > MAX_TURNS) return null;
    for (const turn of turns) {
      if (!isObject(turn) || typeof turn.ask !== "string" || typeof turn.reply !== "string" || turn.ask.length > MAX_EARLIER_ASK || turn.reply.length > MAX_TURN_REPLY) return null;
      said.push({ ask: turn.ask, reply: turn.reply });
    }
  }
  return { page, block, ask: trimmed, earlier: before, turns: said, edits: list, context, token };
}

interface SuggestBody {
  page: string;
  pointer: string;
  style: SuggestStyle;
  typed: string | undefined;
  edits: TryItEdit[];
  context: AskContext;
  token: string;
}

function parseSuggestBody(raw: Record<string, unknown>): SuggestBody | null {
  const { page, suggest, edits, token } = raw;
  if (typeof page !== "string" || !PAGE_PATH_RE.test(page) || !isObject(suggest) || "ask" in raw) return null;
  const { pointer, style, typed } = suggest;
  if (typed !== undefined && typeof typed !== "string") return null;
  if (typeof pointer !== "string" || !/^\/blocks\/\d+\/content\/.+/.test(pointer) || typeof style !== "string" || !(SUGGEST_STYLES as readonly string[]).includes(style)) return null;
  const list = parseEdits(edits);
  if (list === null || typeof token !== "string" || token.length > MAX_TOKEN) return null;
  const context = parseContext(raw);
  if (context === null) return null;
  return { page, pointer, style: style as SuggestStyle, typed, edits: list, context, token };
}

async function loadPage(env: ContactEnv, url: URL, path: string): Promise<TryItPage | null> {
  if (!env.ASSETS) return null;
  try {
    const response = await env.ASSETS.fetch(new Request(new URL(`${TRY_IT_PAGES_PATH}${fileForPath(path)}`, url.origin)));
    if (response.status !== 200) return null;
    const page = readPage(await response.json());
    return page !== null && page.path === path ? page : null;
  } catch {
    return null;
  }
}

/** The visitor's words as the page's draft edits, so the AI sees what is on their screen; a photo keeps the page's own value with only its description replaced. */
function draftEditsOf(page: TryItPage, edits: TryItEdit[]): Edit[] | null {
  const byPointer = new Map<string, TryItField>();
  for (const block of page.blocks) for (const field of block.fields) byPointer.set(fullPointer(block.index, field), field);
  const seen = new Set<string>();
  const out: Edit[] = [];
  for (const edit of edits) {
    const field = byPointer.get(edit.pointer);
    if (!field || seen.has(edit.pointer)) return null;
    seen.add(edit.pointer);
    // A day the visitor changed is nothing the AI is shown, so it neither matters nor stops the ask.
    if (field.kind === "date" || field.kind === "datetime") continue;
    if (!editFits(field, edit.value)) return null;
    if (field.kind === "text") out.push({ page: page.path, pointer: edit.pointer, value: edit.value, before: field.value, label: changeName(field) });
    else {
      const alt = isObject(edit.value) ? edit.value.alt : "";
      out.push({ page: page.path, pointer: edit.pointer, value: isObject(field.value) ? { ...field.value, alt } : { alt }, before: field.value, label: changeName(field) });
    }
  }
  return out;
}

/**
 * The AI's `change_text` input: 1 to maxChanges of { field, text }. Null when it is not that shape (unusable); a well-formed list
 * that names an id that was not offered, or one id twice, comes back with `problems` (refused), and nothing is applied.
 */
function parseChanges(input: unknown, offered: Map<string, AskField>): { changes: { field: AskField; text: string }[]; problems: string[] } | null {
  if (!isObject(input) || Object.keys(input).length !== 1 || !Array.isArray(input.changes)) return null;
  if (input.changes.length < 1 || input.changes.length > ASK_LIMITS.maxChanges) return null;
  const seen = new Set<string>();
  const changes: { field: AskField; text: string }[] = [];
  const problems: string[] = [];
  for (const change of input.changes) {
    if (!isObject(change) || Object.keys(change).length !== 2 || typeof change.field !== "string" || typeof change.text !== "string") return null;
    const field = offered.get(change.field);
    if (!field) problems.push("That named something that is not on this page.");
    else if (seen.has(field.id)) problems.push("The same thing was changed twice.");
    else {
      seen.add(field.id);
      changes.push({ field, text: change.text.trim() });
    }
  }
  return { changes, problems };
}

/** Each proposed text against its field, in plain words. An empty list means every change fits. */
function problemsOf(changes: { field: AskField; text: string }[], pageFields: Map<string, TryItField>): string[] {
  const problems: string[] = [];
  for (const { field, text } of changes) {
    const page = pageFields.get(field.pointer);
    const label = page === undefined ? "That" : changeName(page);
    const image = field.kind === "image";
    const marks = page?.kind === "text" ? (page.format ?? []) : [];
    const read = image ? text.length : visibleLength(text, marks);
    const long = image && read > field.max ? `This photo's description is ${read} letters. It fits ${field.max}.` : tooLong(page?.word ?? "Words", read, field.max);
    if (text === "" && (image || field.required)) problems.push(image ? "This photo needs a description." : EMPTY_LINE);
    else if (text !== "" && page?.kind === "text" && read < page.min) problems.push(`${label} needs at least ${page.min} letters.`);
    if (long !== null) problems.push(long);
    if (page === undefined ? LINE_BREAK.test(text) : breaks(page, text)) problems.push(`${label} can't have line breaks.`);
    else if (!image) problems.push(...markProblems(text, marks, () => null));
    if (text.includes("[[") || text.includes("]]")) problems.push(`${label} can't have double brackets.`);
    if (text.includes("<")) problems.push(`${label} can't have the < sign.`);
  }
  return problems;
}

/** The checks every ask and suggestion passes after the free ones and before the AI: the rate limit, Turnstile, then the meter takes one ask. */
async function admit(env: ContactEnv, url: URL, token: string, ip: string | null, visitor: string, limits: MeterLimits, meter: TryItMeter, verify?: typeof realVerifyTurnstile): Promise<Response | Extract<TakeResult, { ok: true }>> {
  if (env.CONTACT_RATE_LIMIT) {
    const { success } = await env.CONTACT_RATE_LIMIT.limit({ key: `try-it:${visitor}` });
    if (!success) return reply(429, "too-fast", WORDS.tooFast);
  } else {
    log("rate_limit_binding_missing");
  }

  if (!env.TURNSTILE_SECRET_KEY) {
    log("turnstile_config_missing");
    return reply(502, "unavailable", WORDS.unavailable);
  }
  if (token === "") return reply(403, "not-checked", WORDS.notChecked);
  const check = await (verify ?? realVerifyTurnstile)(env.TURNSTILE_SECRET_KEY, token, ip);
  if (check.unavailable) {
    log("turnstile_unavailable");
    return reply(502, "unavailable", WORDS.unavailable);
  }
  if (!check.success || check.hostname !== url.hostname || check.action !== TRY_IT_TURNSTILE_ACTION) return reply(403, "not-checked", WORDS.notChecked);

  const taken = await meter.take(visitor, limits);
  if (!taken.ok) {
    const message = taken.reason === "too-fast" ? WORDS.tooFast : taken.reason === "visitor-used-up" ? WORDS.visitorUsedUp : WORDS.usedUp;
    return reply(429, taken.reason, message, { status: taken.status });
  }
  return taken;
}

/** A suggestion (build 5, P6): the checks of an ask in the same order, then one AI call with the two suggestion tools. Nothing is written. */
async function suggestion(raw: Record<string, unknown>, env: ContactEnv, url: URL, ip: string | null, visitor: string, limits: MeterLimits, meter: TryItMeter, tryIt: TryItConfig, options: TryItAskOptions): Promise<Response> {
  const body = parseSuggestBody(raw);
  if (body === null) return reply(400, "bad", WORDS.bad);
  const page = await loadPage(env, url, body.page);
  if (page === null) return reply(400, "bad", WORDS.noPage);
  const draftEdits = draftEditsOf(page, body.edits);
  if (draftEdits === null) return reply(400, "bad", WORDS.bad);
  let found: TryItField | null = null;
  for (const block of page.blocks) for (const field of block.fields) if (fullPointer(block.index, field) === body.pointer) found = field;
  if (found === null) return reply(400, "bad", WORDS.suggestNoField);
  if (found.kind !== "text") return reply(400, "bad", WORDS.suggestNotText);
  const edited = draftEdits.find((edit) => edit.pointer === body.pointer);
  const value = edited ? edited.value : found.value;
  const current = typedWords(body.typed, found.max, found.format) ?? (typeof value === "string" ? value : "");
  if (current.trim() === "") return reply(400, "bad", WORDS.suggestEmpty);
  const field: SuggestField = { label: found.label, max: found.max, min: found.min, current, marks: found.format };
  const prompt = buildSuggestPrompt({ style: body.style, field, voice: null, context: body.context });

  const admitted = await admit(env, url, body.token, ip, visitor, limits, meter, options.verifyTurnstile);
  if (admitted instanceof Response) return admitted;
  const taken = admitted;

  let answered = false;
  let refunded = false;
  try {
    const result = await callAsk({ apiKey: env.TRY_IT_ANTHROPIC_API_KEY ?? "", model: tryIt.ai.model, system: prompt.system, user: prompt.user, tools: suggestTools(), ...(options.fetch ? { fetch: options.fetch } : {}) });
    if (result.kind === "no-answer") {
      log("try_it_no_answer", { status: result.status, reason: result.reason });
      if (result.reason === "limit") log("platform_call_limit", { where: "assistant" });
      if (result.status === 0) {
        answered = true;
        return reply(502, "unavailable", WORDS.noReply, { status: taken.status });
      }
      refunded = true;
      await meter.give(taken.receipt);
      return reply(502, "unavailable", WORDS.unavailable, { status: await meter.peek(visitor, limits) });
    }
    answered = true;
    const status = taken.status;
    if (result.kind !== "tool") return reply(200, "unusable", WORDS.suggestUnusable, { status });
    if (result.name === SUGGEST_TOOLS.cannot) {
      const reason = oneLine(stringField(result.input, "reason"), ASK_LIMITS.maxReasonChars);
      return reason === null ? reply(200, "unusable", WORDS.suggestUnusable, { status }) : reply(200, "cannot", WORDS.cannot, { status, reason });
    }
    if (result.name !== SUGGEST_TOOLS.offer) return reply(200, "unusable", WORDS.suggestUnusable, { status });
    const checked = checkedOptions(result.input, field);
    return checked === null ? reply(200, "unusable", WORDS.suggestUnusable, { status }) : reply(200, "options", WORDS.options, { status, options: checked });
  } catch {
    let status: MeterStatus = taken.status;
    if (!answered && !refunded) {
      await meter.give(taken.receipt).catch(() => undefined);
      status = await meter.peek(visitor, limits).catch(() => taken.status);
    }
    log("try_it_failed");
    return reply(502, "unavailable", WORDS.unavailable, { status });
  }
}

export async function handleTryItAsk(request: Request, env: ContactEnv, ctx: TryItAskContext, options: TryItAskOptions = {}): Promise<Response> {
  const url = new URL(request.url);
  const { tryIt } = ctx;
  // Off means nothing ships: every one of these is the same 404 as a route that does not exist.
  if (!tryIt.ai.enabled || resolveMode(env.SITE_ENV, url.hostname, ctx.workerName, ctx.previewHostSuffix) !== "production") return notFound();
  if (!env.TRY_IT_ANTHROPIC_API_KEY) return notFound();
  const meter = options.meter ?? (env.TRY_IT_METER ? durableMeter(env.TRY_IT_METER, ctx.editor.timeZone) : null);
  if (!meter) return notFound();

  if (request.method !== "GET" && request.method !== "POST") return jsonResponse(405, { error: "method_not_allowed" }, { ...CSP, allow: "GET, POST" });

  // Turnstile is given the real address; the limits count the visitor's network (visitorAddress).
  const ip = request.headers.get("cf-connecting-ip");
  const visitor = visitorAddress(ip);
  const limits: MeterLimits = { dailyAsks: tryIt.ai.dailyAsks, visitorAsks: tryIt.ai.visitorAsks, perMinute: TRY_IT_LIMITS.perMinute };

  if (request.method === "GET") {
    // Every page load of the demo asks this, and it reaches the one meter object: the same per-visitor rate limit keeps a flood off it.
    if (env.CONTACT_RATE_LIMIT && !(await env.CONTACT_RATE_LIMIT.limit({ key: `try-it-status:${visitor}` })).success) {
      return jsonResponse(429, { error: "too_fast" }, CSP);
    }
    const status = await meter.peek(visitor, limits);
    const body: TryItAskStatus = { ok: true, visitorLeft: status.visitorLeft, visitorAsks: tryIt.ai.visitorAsks, siteLeft: status.siteLeft, maxAskChars: ASK_LIMITS.maxAskChars };
    return jsonResponse(200, body, CSP);
  }

  // Everything up to the meter costs nothing: no ask is counted and the AI is never called.
  const fetchSite = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== url.origin || (fetchSite !== null && fetchSite !== "same-origin")) return reply(403, "bad", WORDS.bad);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return reply(415, "bad", WORDS.bad);
  if (Number(request.headers.get("content-length") ?? "0") > TRY_IT_LIMITS.maxBodyBytes) return reply(413, "bad", WORDS.bad);
  const text = await readBody(request, TRY_IT_LIMITS.maxBodyBytes);
  if (text === null) return reply(413, "bad", WORDS.bad);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return reply(400, "bad", WORDS.bad);
  }
  if (isObject(raw) && "suggest" in raw) return suggestion(raw, env, url, ip, visitor, limits, meter, tryIt, options);
  const body = parseBody(raw);
  if (body === null) return reply(400, "bad", WORDS.bad);

  const page = await loadPage(env, url, body.page);
  if (page === null) return reply(400, "bad", WORDS.noPage);
  const draftEdits = draftEditsOf(page, body.edits);
  if (draftEdits === null) return reply(400, "bad", WORDS.bad);
  const inScope = body.block === null ? page.blocks : page.blocks.filter((block) => block.index === body.block);
  if (inScope.length === 0) return reply(400, "bad", body.block === null ? WORDS.tapFirst : WORDS.noSection);
  // What was said before comes back from the visitor's tab, so it is the visitor's words, never the AI's own turn.
  const talk = body.turns.map((turn) => `I asked: ${JSON.stringify(turn.ask)}. You answered: ${JSON.stringify(turn.reply)}.`);
  const asked = body.earlier ? `Earlier I asked: ${JSON.stringify(body.earlier.ask)}. You asked me: ${JSON.stringify(body.earlier.question)}. My answer: ${body.ask}` : body.ask;
  const prompt = buildPrompt({ ask: talk.length > 0 ? `Before this, oldest first. ${talk.join(" ")} "It", "that" and "the other one" mean something in there. Now I ask only this: ${asked}` : asked, path: page.path, blocks: page.blocks, draftEdits, block: body.block, voice: null, context: body.context });
  if (prompt.fields.length === 0 || prompt.pageDataChars > ASK_LIMITS.maxPageDataChars) return reply(400, "bad", WORDS.tapFirst);

  const admitted = await admit(env, url, body.token, ip, visitor, limits, meter, options.verifyTurnstile);
  if (admitted instanceof Response) return admitted;
  const taken = admitted;

  // An ask is given back only while no answer has come back: once the AI has answered, it was paid for.
  let answered = false;
  let refunded = false;
  try {
    const result = await callAsk({
      apiKey: env.TRY_IT_ANTHROPIC_API_KEY,
      model: tryIt.ai.model,
      system: prompt.system,
      user: prompt.user,
      tools: demoTools(prompt.fields.map((field) => field.id)),
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    if (result.kind === "no-answer") {
      log("try_it_no_answer", { status: result.status, reason: result.reason });
      if (result.reason === "limit") log("platform_call_limit", { where: "assistant" });
      // Status 0 is a timeout or a dropped connection: the request may still have been billed, so the ask stays counted and the daily cap holds.
      if (result.status === 0) {
        answered = true;
        return reply(502, "unavailable", WORDS.noReply, { status: taken.status });
      }
      refunded = true;
      await meter.give(taken.receipt);
      return reply(502, "unavailable", WORDS.unavailable, { status: await meter.peek(visitor, limits) });
    }
    answered = true;
    // The counts after this ask were worked out by the take itself.
    const status = taken.status;
    if (result.kind !== "tool") return reply(200, "unusable", WORDS.unusable, { status });
    if (result.name === ASK_TOOLS.question) {
      const question = oneLine(stringField(result.input, "question"), ASK_LIMITS.maxQuestionChars);
      return question === null ? reply(200, "unusable", WORDS.unusable, { status }) : reply(200, "question", WORDS.question, { status, question });
    }
    if (result.name === ASK_TOOLS.cannot) {
      const reason = oneLine(stringField(result.input, "reason"), ASK_LIMITS.maxReasonChars);
      return reason === null ? reply(200, "unusable", WORDS.unusable, { status }) : reply(200, "cannot", WORDS.cannot, { status, reason });
    }
    if (result.name !== ASK_TOOLS.change) return reply(200, "unusable", WORDS.unusable, { status });
    const parsed = parseChanges(result.input, new Map(prompt.fields.map((field) => [field.id, field])));
    if (parsed === null) return reply(200, "unusable", WORDS.unusable, { status });
    const { changes } = parsed;
    const pageFields = new Map<string, TryItField>();
    for (const block of page.blocks) for (const field of block.fields) pageFields.set(fullPointer(block.index, field), field);
    const stray = strayLinks({ words: prompt.fields.flatMap((field) => (typeof field.current === "string" ? [field.current] : [])), said: [...body.turns.map((turn) => turn.ask), body.earlier?.ask ?? "", body.ask].join("\n"), facts: body.context.facts });
    const linked = changes.some(({ field, text: words }) => field.kind === "text" && stray(words) !== null) ? [STRAY_LINK] : [];
    const problems = [...parsed.problems, ...problemsOf(changes, pageFields), ...linked];
    if (problems.length > 0) return reply(200, "refused", WORDS.refused, { status, problems });
    return reply(200, "done", WORDS.done, { status, changes: changes.map(({ field, text: words }) => ({ pointer: field.pointer, text: words })) });
  } catch {
    let status: MeterStatus = taken.status;
    if (!answered && !refunded) {
      await meter.give(taken.receipt).catch(() => undefined);
      status = await meter.peek(visitor, limits).catch(() => taken.status);
    }
    log("try_it_failed");
    return reply(502, "unavailable", WORDS.unavailable, { status });
  }
}
