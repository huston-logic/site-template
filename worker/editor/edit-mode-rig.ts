// Test support for the browser check of Edit mode (tests/a11y/edit-mode.spec.ts): the real `handleOwner` over the editor's fakes,
// behind a faked Cloudflare Access sign-in. Not production code; nothing imports it from the Worker.
import { dayAfter } from "../../src/settings/special-hours.ts";
import { DEFAULT_UPLOADS } from "../config.ts";
import { resetAccessKeyCache } from "./access.ts";
import { DEFAULT_ASK_SETTINGS } from "./edit-mode/ask/contract.ts";
import type { BigBuildRunner, MockRunner } from "./edit-mode/ask/big-build.ts";
import { createAsk } from "./edit-mode/ask/service.ts";
import { FakeGitHub } from "./fake-github.ts";
import { handleOwner, type OAuthHelpersLike, type OwnerContext } from "./owner-routes.ts";
import type { ThemeColors } from "./owner-page.ts";
import type { RequestNotify } from "./request-email.ts";
import { seedFiles } from "./test-support.ts";
import type { AssetsLike } from "./types.ts";
import { makeUploadsEditor, type UploadsEditor } from "./uploads-test-support.ts";

export const RIG_SITE = "https://example.test";
export const RIG_TEAM = "example-team.cloudflareaccess.com";
export const RIG_AUD = "aud-tag-0123456789abcdef";
const TEAM = RIG_TEAM;
const AUD = RIG_AUD;
const THEME: ThemeColors = { white: "#ffffff", ink: "#1c1917", ink2: "#44403c", silver: "#f5f5f4", silver2: "#e7e5e4", green: "#1e4fa3", greenDeep: "#173b7a", rust: "#9a3412", line: "#d6d3d1", tint: "#e8eefa" };
const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) } as const;
const b64json = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

let keys: Promise<{ pair: CryptoKeyPair; jwk: JsonWebKey }> | null = null;
function accessKeys(): Promise<{ pair: CryptoKeyPair; jwk: JsonWebKey }> {
  keys ??= (async () => {
    const pair = (await crypto.subtle.generateKey(RS256, true, ["sign", "verify"])) as CryptoKeyPair;
    return { pair, jwk: { ...((await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey), kid: "k1", use: "sig", alg: "RS256" } };
  })();
  return keys;
}

/** The public key the faked Access certs address serves, so a test can answer that call itself. */
export async function rigAccessJwk(): Promise<JsonWebKey> {
  return (await accessKeys()).jwk;
}

export async function accessToken(email = "owner@example.test"): Promise<string> {
  const { pair } = await accessKeys();
  const head = b64json({ alg: "RS256", typ: "JWT", kid: "k1" });
  const now = Date.now() / 1000;
  const body = b64json({ iss: `https://${TEAM}`, aud: [AUD], email, nbf: now - 600, exp: now + 3600 });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${Buffer.from(sig).toString("base64url")}`;
}

/** A 200 reply from the Messages API with one tool call, and numbers like a real small ask. */
export function toolReply(name: string, input: unknown): Response {
  return anthropicReply([{ type: "tool_use", id: "toolu_test", name, input }], "tool_use");
}

/** A 200 reply with any content blocks. The usage is what a real ask of this size reports. */
export function anthropicReply(content: unknown[], stop: string): Response {
  return Response.json({
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content,
    stop_reason: stop,
    usage: { input_tokens: 1200, output_tokens: 60, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The user message a request body carries. */
export function userMessageOf(body: unknown): string {
  const messages = isRecord(body) && Array.isArray(body.messages) ? body.messages : [];
  const first = messages[0];
  if (!isRecord(first)) return "";
  if (typeof first.content === "string") return first.content;
  // A request with pictures sends the text as the first of its content blocks.
  const block = Array.isArray(first.content) ? first.content[0] : undefined;
  return isRecord(block) && typeof block.text === "string" ? block.text : "";
}

/** The owner's words in a request body the ask service sent (the user message's <owner_ask> JSON). */
export function askTextOf(body: unknown): string {
  const found = /<owner_ask>(.*?)<\/owner_ask>/s.exec(userMessageOf(body));
  if (!found) return "";
  const parsed: unknown = JSON.parse(found[1]);
  return typeof parsed === "string" ? parsed : "";
}

/** The ids of the fields the request offered, in order (the <page_data> JSON). */
function offeredFields(body: unknown): { id: string; label: string }[] {
  const found = /<page_data>(.*?)<\/page_data>/s.exec(userMessageOf(body));
  if (!found) return [];
  const data: unknown = JSON.parse(found[1]);
  const blocks = isRecord(data) && Array.isArray(data.blocks) ? data.blocks : [];
  return blocks.flatMap((block) => (isRecord(block) && Array.isArray(block.fields) ? block.fields : [])).filter(isRecord).map((field) => ({ id: String(field.id), label: String(field.label) }));
}

/** The headline's id when one is offered, else the first field's; and the field after it. */
function headlineAndNext(body: unknown): [string, string] {
  const fields = offeredFields(body);
  const at = Math.max(0, fields.findIndex((field) => field.label === "Headline"));
  return [fields[at]?.id ?? "f1", fields[at + 1]?.id ?? "f2"];
}

const suggestTools = (body: unknown): boolean => isRecord(body) && Array.isArray(body.tools) && body.tools.some((tool) => isRecord(tool) && tool.name === "offer_options");

/**
 * The fake AI's answer to a suggestion request (build 5, P6), worked out from the field in <page_data> and the style in
 * <instruction>: two options for shorter, friendlier and punchier, one for typos, and "cannot" when the words hold "notypos".
 * Every option fits the field's limits and differs from the current words, so a test or a browser can rely on them.
 */
export function suggestionReply(body: unknown): Response {
  const user = userMessageOf(body);
  const instruction = /<instruction>(.*?)<\/instruction>/s.exec(user)?.[1] ?? "";
  const data: unknown = JSON.parse(/<page_data>(.*?)<\/page_data>/s.exec(user)?.[1] ?? "null");
  const field = isRecord(data) && isRecord(data.field) ? data.field : {};
  const current = typeof field.current === "string" ? field.current : "";
  const max = typeof field.max === "number" ? field.max : 40;
  const fit = (text: string): string => (text.length <= max ? text : text.slice(0, max).trim());
  const words = current.split(/\s+/).filter((word) => word !== "");
  const style = instruction.startsWith("Fix spelling") ? "typos" : instruction.includes("shorter") ? "shorter" : instruction.includes("friendlier") ? "friendlier" : "punchier";
  if (style === "typos") {
    if (current.includes("notypos")) return toolReply("cannot_do_here", { reason: "No typos found." });
    const tidy = current.replace(/\s+/g, " ").trim();
    return toolReply("offer_options", { options: [fit(tidy !== current ? tidy : tidy.endsWith(".") ? tidy.slice(0, -1) : `${tidy}.`)] });
  }
  const label = style === "shorter" ? "Short" : style === "friendlier" ? "Friendly" : "Punchy";
  const first = fit(`${label}: ${words.slice(0, 3).join(" ")}`);
  const second = fit(`${label}, ${words.slice(0, 2).join(" ")}`);
  return toolReply("offer_options", { options: first === second ? [first] : [first, second] });
}

const planTools = (body: unknown): boolean => isRecord(body) && Array.isArray(body.tools) && body.tools.some((tool) => isRecord(tool) && tool.name === "make_plan");

/** The plan call's fake answer (build 9): new words for the first two text fields of the home page, and with "partial" a step that is not allowed. */
function planReply(body: unknown): Response {
  const user = userMessageOf(body);
  const outline: unknown = JSON.parse(/<site_outline>(.*?)<\/site_outline>/s.exec(user)?.[1] ?? "{}");
  const pages = isRecord(outline) && Array.isArray(outline.pages) ? outline.pages.filter(isRecord) : [];
  const home = pages.find((page) => page.page === "/") ?? pages[0] ?? {};
  // A hidden section is offered to the AI too, but its words are not on the page for a spec to see.
  const sections = Array.isArray(home.sections) ? home.sections.filter(isRecord).filter((section) => section.hidden !== true) : [];
  const fields = sections.flatMap((section) => (Array.isArray(section.fields) ? section.fields.filter(isRecord) : [])).filter((field) => field.kind === "text");
  const none = { field: null, text: null, upload: null, section: null, after: null, to: null, type: null, variant: null, list: null, item: null, name: null, title: null, description: null, menu: null, kind: null, start: null, place: null, role: null, url: null, body: null };
  const step = (action: string, extra: Record<string, unknown>) => ({ action, page: "/", ...none, ...extra });
  const asked = askTextOf(body).toLowerCase();
  // Build 10: the events page (a new page, an events list on it and three events) and a tour whose second change is far down the page.
  if (asked.includes("events page")) {
    const event = (name: string, start: string) => step("add_doc", { page: null, kind: "events", name, start, place: "At the shop", description: "Come and see what I have been making." });
    return toolReply("make_plan", {
      steps: [
        step("new_page", { page: null, name: "Events", title: "Events at the shop", description: "Upcoming events at the shop: open evenings, workshops and the spring showcase, with the day, time and place of each.", menu: true }),
        step("add_section", { page: "@new", after: 1, type: "event-list", variant: "list" }),
        event("Open evening", "2099-03-27T18:30"),
        event("Saturday workshop", "2099-04-10T10:00"),
        event("Spring showcase", "2099-05-02T17:00"),
      ],
      left_out: [],
    });
  }
  if (asked.includes("tour")) {
    const last = fields[fields.length - 1];
    return toolReply("make_plan", { steps: [step("change_text", { field: fields[1]?.id, text: "A fresh headline" }), step("change_text", { field: last?.id, text: "A fresh last line" })], left_out: [] });
  }
  const steps = [step("change_text", { field: fields[0]?.id, text: "A fresh headline" }), step("change_text", { field: fields[1]?.id, text: "A fresh second line" })];
  const partial = askTextOf(body).toLowerCase().includes("partial");
  return toolReply("make_plan", { steps: partial ? [...steps, step("set_theme", {})] : steps, left_out: partial ? ["a link to Instagram"] : [] });
}

/** The fake AI's closure (build 12): counted from the date the request carries, so it is never past. */
function hoursReply(body: unknown, ask: string): Response {
  const today: unknown = JSON.parse(/<today>(.*?)<\/today>/s.exec(userMessageOf(body))?.[1] ?? "null");
  const date = isRecord(today) && typeof today.date === "string" ? today.date : "2026-01-01";
  const from = dayAfter(date, 7);
  const times = ask.includes("open late");
  return toolReply("special_hours", { from, to: ask.includes("week") ? dayAfter(from, 6) : from, closed: !times, opens: null, closes: null, announce: ask.includes("top") });
}

const forced = (body: unknown, name: string): boolean => isRecord(body) && isRecord(body.tool_choice) && body.tool_choice.name === name;
const tagOf = (body: unknown, tag: string): unknown => JSON.parse(new RegExp(`<${tag}>(.*?)</${tag}>`, "s").exec(userMessageOf(body))?.[1] ?? "null");

/** The fake answer to a describe call (build 12): one sentence for each photo, by its place. */
function describeReply(body: unknown): Response {
  const ids = tagOf(body, "photos");
  const places = ["first", "second", "third", "fourth", "fifth", "sixth"];
  return toolReply("describe_photos", { descriptions: (Array.isArray(ids) ? ids : []).map((id, at) => ({ id, alt: `Fresh loaves cooling on the ${places[at]} shelf` })) });
}

/** The fake answer to a tidy call (build 12): the notes' own lines as a heading, a paragraph and a list. Notes that say "break the rules" get a title that is too long. */
function tidyReply(body: unknown): Response {
  const notes = String(tagOf(body, "owner_notes"));
  const title = String(tagOf(body, "owner_title") || "My notes, tidied");
  const lines = notes.split(/\n+/).map((line) => line.trim()).filter((line) => line !== "");
  const none = { text: null, style: null, items: null };
  return toolReply("write_post", {
    title: notes.includes("break the rules") ? "x".repeat(91) : title,
    summary: "What my notes say, in a sentence.",
    body: [{ ...none, type: "heading", text: "The short of it" }, { ...none, type: "paragraph", text: lines[0].slice(0, 400) }, ...(lines.length > 1 ? [{ ...none, type: "list", style: "bullet", items: lines.slice(1, 31).map((line) => line.slice(0, 400)) }] : [])],
  });
}

/** The fake AI: replies by keywords in the owner's ask, so a browser or a test can walk every outcome without a key. */
export function scripted(body: unknown): Response {
  if (suggestTools(body)) return suggestionReply(body);
  if (planTools(body)) return planReply(body);
  if (forced(body, "describe_photos")) return describeReply(body);
  if (forced(body, "write_post")) return tidyReply(body);
  const ask = askTextOf(body).toLowerCase();
  // Build 9: "make over" is a medium ask (said back, then Build); "calculator" is big and "payments" needs Huston Logic.
  // Build 10 (E2): "whole site" says the plan reaches every page; the rest reach this page only.
  if (ask.includes("tour")) return toolReply("size_up", { size: "medium", understood: ["You want fresh words at the top and the bottom of the home page."], needs: "", pages: ["/"], photos: [], huston_part: "", reach: "page" });
  if (ask.includes("events page")) return toolReply("size_up", { size: "medium", understood: ["You want a new Events page."], needs: "", pages: [], photos: [], huston_part: "Connecting your calendar", reach: "page" });
  // Catalog editing: "raise every small size price" is a bulk price ask (the Worker checks price_change and says back the count); "raise every ring" names an id the catalog does not have.
  if (ask.includes("raise every small")) return toolReply("size_up", { size: "medium", understood: ["You want the Small size to cost more."], needs: "", pages: [], photos: [], huston_part: "", reach: "page", price_change: { target: "choice", group: "size", choice: "small", percent: 5 } });
  if (ask.includes("make over")) return toolReply("size_up", { size: "medium", understood: ["You want fresh words on the home page."], needs: "", pages: ["/"], photos: [], reach: ask.includes("whole site") ? "site" : "page" });
  if (ask.includes("calculator")) return toolReply("size_up", { size: "big", understood: ["You want a price calculator."], needs: "A new calculator section.", pages: [], photos: [] });
  if (ask.includes("payments")) return toolReply("size_up", { size: "huston", understood: ["You want to take card payments."], needs: "A payment account.", pages: [], photos: [] });
  const [first, second] = headlineAndNext(body);
  if (userMessageOf(body).includes("<earlier>")) return toolReply("change_text", { changes: [{ field: first, text: "Closed on the days you named" }] });
  if (ask.includes("shorter")) return toolReply("change_text", { changes: [{ field: first, text: "A shorter headline" }] });
  // Build 12: "closed" is a day off a week from today (<today>), "closed ... week" seven days, "open late" different hours with no times given; "top" asks to say so too.
  if (ask.includes("closed") || ask.includes("open late")) return hoursReply(body, ask);
  if (ask.includes("which")) return toolReply("ask_owner", { question: "Which days are you closed?" });
  if (ask.includes("away")) return toolReply("change_text", { changes: [{ field: first, text: "Closed December 24 and 25" }, { field: second, text: "We reopen on the 26th." }] });
  if (ask.includes("new page") || ask.includes("add a section")) return toolReply("cannot_do_here", { reason: "Adding a section is not something Edit mode can do yet." });
  if (ask.includes("break")) return anthropicReply([{ type: "text", text: "I could not work that out." }], "end_turn");
  return toolReply("change_text", { changes: [{ field: first, text: "A new headline" }] });
}

type Replier = (body: unknown) => Response | Promise<Response>;

export interface RigOptions {
  /** Turns the ask box on with a fake AI and these credits (defaults 100 a month, 30 a day). */
  ai?: { monthlyCredits?: number; dailyCredits?: number; bigAsks?: { perMonth: number; selfServe?: boolean } };
  /** Wires a scripted mock big build runner (only with `ai.bigAsks.perMonth` above 0); the rig exposes it as `big`. A function makes another runner, such as the real one, from the rig's own editor. */
  bigRunner?: MockRunner | ((made: UploadsEditor) => BigBuildRunner);
  /** This site's own settings that change what the editor may do (site.config.ts); the browser specs pass them so the rig is the site's editor. Default: both off. */
  site?: { fixedBrand?: boolean; fixedMenu?: boolean; catalog?: boolean; reviews?: boolean };
  /** Turns the site's questions on (src/nudges/), with this country's holidays ("US" when it names none). Off when absent. */
  nudges?: { country?: string };
  /** The editor's clock (ISO; default TEST_NOW). It stands still; `t.now.value` moves it. */
  now?: string;
  /** The site takes ended things down by itself (`timed.rebuild` with its deploy hook). */
  timedAuto?: boolean;
  /** Makes the fake KV refuse a second write to one key within a request, as Workers KV can. */
  strictKv?: boolean;
  /** The Worker's static assets; with none, Edit mode's section pieces are not found. */
  assets?: AssetsLike;
  /** Stands in for the emails of a request to a person; with none, nothing is emailed. */
  notify?: RequestNotify;
}

export interface OwnerRig {
  t: UploadsEditor;
  ctx: OwnerContext;
  /** Runs a request the way the Worker would, signed in as the owner. */
  handle(request: Request): Promise<Response>;
  /** The request bodies the fake AI received, in order. */
  requests: unknown[];
  /** The x-api-key header of each request the fake AI received, in order. */
  keys: (string | null)[];
  /** Replies used before the keyword script, first in first out (a test scripts a failure or an attack with these). */
  queue: Replier[];
  /** The mock runner behind the big routes, when the rig was given one. */
  big?: MockRunner;
  /** The ask box's clock: starts at the editor's own start time, then follows real time; `advance` jumps it. */
  clock: { advance(ms: number): void };
}

/** The editor on a site made of `pages` (path of the page file in the repo to its JSON text), with uploads and Edit mode on. */
export async function makeOwnerRig(pages: Record<string, string>, options: RigOptions = {}): Promise<OwnerRig> {
  const { jwk } = await accessKeys();
  resetAccessKeyCache();
  const files = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => !path.startsWith("src/content/pages/")));
  const ai = options.ai;
  const ask = { ...DEFAULT_ASK_SETTINGS, enabled: ai !== undefined, ...(ai?.monthlyCredits !== undefined ? { monthlyCredits: ai.monthlyCredits } : {}), ...(ai?.dailyCredits !== undefined ? { dailyCredits: ai.dailyCredits } : {}), ...(ai?.bigAsks ? { bigAsks: { perMonth: ai.bigAsks.perMonth, selfServe: ai.bigAsks.selfServe === true } } : {}) };
  const t = makeUploadsEditor({
    github: new FakeGitHub({ ...files, ...pages }),
    ...(options.timedAuto === true ? { timedAuto: true } : {}),
    config: { access: { teamDomain: TEAM, aud: AUD }, uploads: { ...DEFAULT_UPLOADS, enabled: true }, editMode: true, catalog: options.site?.catalog === true, reviews: options.site?.reviews === true, nudges: { enabled: options.nudges !== undefined, country: options.nudges?.country ?? "US" }, ask, workersSubdomain: "rig-account", fixedBrand: options.site?.fixedBrand === true, fixedMenu: options.site?.fixedMenu === true },
  });
  if (options.now !== undefined) t.now.value = new Date(options.now);
  if (options.strictKv === true) t.kv.strict = true;
  const requests: unknown[] = [];
  const apiKeys: (string | null)[] = [];
  const queue: Replier[] = [];
  const started = { real: Date.now(), at: t.now.value.getTime(), jump: 0 };
  const clock = { advance: (ms: number): void => void (started.jump += ms) };
  const bigRunner = typeof options.bigRunner === "function" ? options.bigRunner(t) : options.bigRunner;
  const fakeAi = (async (_url: unknown, init?: RequestInit) => {
    const body: unknown = JSON.parse(String(init?.body ?? "null"));
    requests.push(body);
    apiKeys.push(new Headers(init?.headers).get("x-api-key"));
    const next = queue.shift();
    return next ? next(body) : scripted(body);
  }) as typeof fetch;
  const now = (): Date => new Date(started.at + (Date.now() - started.real) + started.jump);
  const ctx: OwnerContext = {
    editor: t.editor,
    config: t.config,
    kv: t.kv.asNamespace(),
    oauth: {} as OAuthHelpersLike,
    theme: THEME,
    ...(options.assets ? { assets: options.assets } : {}),
    ...(options.notify ? { notify: options.notify } : {}),
    fetch: (async () => Response.json({ keys: [jwk] })) as typeof fetch,
    ...(ai ? { ask: createAsk({ editor: t.editor, kv: t.kv.asNamespace(), settings: ask, timeZone: t.config.timeZone, env: { ANTHROPIC_API_KEY: "test-key" }, fetch: fakeAi, now, ...(options.notify ? { notify: options.notify } : {}), ...(bigRunner ? { bigRunner } : {}) }) } : {}),
  };
  return { t, ctx, handle: async (request) => {
      t.kv.resetRequest();
      return handleOwner(request, ctx);
    }, requests, keys: apiKeys, queue, clock, ...(options.bigRunner && typeof options.bigRunner !== "function" ? { big: options.bigRunner } : {}) };
}

