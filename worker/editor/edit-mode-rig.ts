// Test support for the browser check of Edit mode (tests/a11y/edit-mode.spec.ts): the real `handleOwner` over the editor's fakes,
// behind a faked Cloudflare Access sign-in. Not production code; nothing imports it from the Worker.
import { dayAfter } from "../../src/settings/special-hours.ts";
import { DEFAULT_UPLOADS } from "../config.ts";
import { resetAccessKeyCache } from "./access.ts";
import { refusalOf } from "./anthropic-rules.ts";
import { DEFAULT_ASK_SETTINGS, type AskModel } from "./edit-mode/ask/contract.ts";
import type { BigBuildRunner, MockRunner } from "./edit-mode/ask/big-build.ts";
import { createAsk } from "./edit-mode/ask/service.ts";
import { FakeGitHub } from "./fake-github.ts";
import { handleOwner, type OAuthHelpersLike, type OwnerContext } from "./owner-routes.ts";
import type { ThemeColors } from "./owner-page.ts";
import type { RequestNotify } from "./request-email.ts";
import { seedFiles } from "./test-support.ts";
import type { AssetsLike } from "./types.ts";
import type { AnyBlockDefinition } from "../../src/blocks/schema.ts";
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

/** A 200 reply with several tool calls, in order. */
export function toolsReply(calls: readonly (readonly [string, unknown])[]): Response {
  return anthropicReply(calls.map(([name, input], at) => ({ type: "tool_use", id: `toolu_test${at}`, name, input })), "tool_use");
}

/** The inputs of an ask's tools with every key a call does not use at its empty value. */
export const callOf = {
  section: (given: Record<string, unknown>) => ["section", { section: 0, do: "hide", to: 0, side: "none", design: "", ...given }] as const,
  item: (given: Record<string, unknown>) => ["item", { list: "", item: 0, do: "hide", to: 0, side: "none", ...given }] as const,
  button: (given: Record<string, unknown>) => ["button", { do: "add", section: 0, button: "", words: "", goes_to: "", look: "same", ...given }] as const,
  doc: (given: Record<string, unknown>) => ["add_doc", { kind: "events", name: "", start: "", end: "", place: "", role: "", url: "", description: "", body: "", ...given }] as const,
  closure: (given: Record<string, unknown>) => ["set_closure", { do: "set", from: "", to: "", closed: true, opens: "", closes: "", announce: false, ...given }] as const,
  size: (given: Record<string, unknown>) => ["size_up", { size: "medium", understood: [], needs: "", pages: [], photos: [], huston_part: "", reach: "page", ...given }] as const,
  left: (what: string, kind: "build" | "person" = "person") => ["leave_out", { what, kind }] as const,
  words: (...changes: (readonly [string, string])[]) => ["change_text", { changes: changes.map(([field, text]) => ({ field, text })) }] as const,
};

const lastHeld = new WeakMap<object, string>();
/** What the editor's script does with a held ask: its id goes with Do it and with the answer to a question. A body that names one keeps its own. */
export const withHeld = <T>(rig: object, path: string, body: T): T => {
  const held = lastHeld.get(rig);
  return held !== undefined && isRecord(body) && !("held" in body) && (path.endsWith("ask/do") || body.answering === true) ? { ...body, held } : body;
};
export const noteHeld = <T>(rig: object, answer: T): T => {
  if (isRecord(answer) && typeof answer.held === "string") lastHeld.set(rig, answer.held);
  return answer;
};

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

/** The page an ask was about, as the request carries it, and one of its other tags. */
export const pageOf = (body: unknown): { sections: Record<string, unknown>[] } => {
  const page = tagOf(body, "page");
  return { sections: isRecord(page) && Array.isArray(page.sections) ? page.sections.filter(isRecord) : [] };
};
const fieldsIn = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.flatMap(fieldsIn) : isRecord(value) ? [...(typeof value.id === "string" && typeof value.words === "string" ? [value] : []), ...Object.values(value).flatMap(fieldsIn)] : []);

/** The ids of the fields the request offered, in order: the tapped section's first, as an owner who tapped one means it. */
function offeredFields(body: unknown): { id: string; label: string }[] {
  const { sections } = pageOf(body);
  const tapped = sections.filter((section) => section.tapped === true);
  return fieldsIn(tapped.length > 0 ? tapped : sections.filter((section) => section.hidden !== true)).map((field) => ({ id: String(field.id), label: String(field.label) }));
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

const planTools = (body: unknown): boolean => isRecord(body) && Array.isArray(body.tools) && body.tools.some((tool) => isRecord(tool) && tool.name === "new_page");

/** The plan call's fake answer (build 9): new words for the first two text fields of the home page, and with "partial" a part no step can do. */
function planReply(body: unknown): Response {
  const outline = tagOf(body, "site_outline");
  const pages = isRecord(outline) && Array.isArray(outline.pages) ? outline.pages.filter(isRecord) : [];
  const home = pages.find((page) => page.page === "/") ?? pages[0] ?? {};
  // A hidden section is offered to the AI too, but its words are not on the page for a spec to see.
  const sections = Array.isArray(home.sections) ? home.sections.filter(isRecord).filter((section) => section.hidden !== true) : [];
  const fields = fieldsIn(sections).filter((field) => field.label !== "description" && typeof field.max === "number");
  const asked = askTextOf(body).toLowerCase();
  const id = (at: number): string => String(fields.at(at)?.id ?? "");
  // Build 10: the events page (a new page, an events list on it and three events) and a tour whose second change is far down the page.
  if (asked.includes("events page")) {
    const event = (name: string, start: string) => callOf.doc({ name, start, place: "At the shop", description: "Come and see what I have been making." });
    return toolsReply([
      ["new_page", { name: "Events", title: "Events at the shop", description: "Upcoming events at the shop: open evenings, workshops and the spring showcase, with the day, time and place of each.", menu: true, words: [] }],
      ["add_section", { page: "@new", after: 1, design: "event-list/list", words: [{ name: "heading", text: "What is coming up", target: "" }, { name: "emptyText", text: "Nothing planned right now.", target: "" }] }],
      event("Open evening", "2099-03-27T18:30"),
      event("Saturday workshop", "2099-04-10T10:00"),
      event("Spring showcase", "2099-05-02T17:00"),
    ]);
  }
  if (asked.includes("tour")) return toolsReply([callOf.words([id(1), "A fresh headline"], [id(-1), "A fresh last line"])]);
  return toolsReply([callOf.words([id(0), "A fresh headline"], [id(1), "A fresh second line"]), ...(asked.includes("partial") ? [callOf.left("A link to Instagram inside a photo needs a person.")] : [])]);
}

/** The fake AI's closure (build 12): counted from the date the request carries, so it is never past. */
function closureCall(body: unknown, ask: string): readonly [string, unknown] {
  const today = tagOf(body, "today");
  const date = isRecord(today) && typeof today.date === "string" ? today.date : "2026-01-01";
  // The named sentence of build 13: "closing early this Saturday" is the next Saturday after today, with no time given.
  if (ask.includes("closing early")) {
    let day = dayAfter(date, 1);
    while (ask.includes("saturday") && new Date(`${day}T00:00:00Z`).getUTCDay() !== 6) day = dayAfter(day, 1);
    return callOf.closure({ from: day, to: day, closed: false, opens: "usual" });
  }
  const from = dayAfter(date, 7);
  return callOf.closure({ from, to: ask.includes("week") ? dayAfter(from, 6) : from, closed: !ask.includes("open late"), announce: ask.includes("top") });
}

/** The fake AI's button to the demo (or to the contact page where there is none), under the section the ask names, else the second one. */
function buttonCall(body: unknown, ask: string): readonly [string, unknown] {
  const { sections } = pageOf(body);
  const named = sections.find((section) => typeof section.heading === "string" && section.heading.length > 3 && ask.includes(section.heading.toLowerCase()) && Number(section.more_buttons_that_fit) > 0) ?? sections.find((section) => Number(section.more_buttons_that_fit) > 0);
  const places = tagOf(body, "places");
  const demo = Array.isArray(places) && places.some((place) => isRecord(place) && place.to === "demo");
  return callOf.button({ section: Number(named?.section ?? 1), words: demo ? "See the demo" : "Get in touch", goes_to: demo ? "demo" : "/contact" });
}

/** Whether a request offers this one tool: not every model lets a request name it as the choice. */
const onlyTool = (body: unknown, name: string): boolean => isRecord(body) && Array.isArray(body.tools) && body.tools.length === 1 && (body.tools[0] as { name?: unknown }).name === name;
export const tagOf = (body: unknown, tag: string): unknown => JSON.parse(new RegExp(`<${tag}>(.*?)</${tag}>`, "s").exec(userMessageOf(body))?.[1] ?? "null");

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
  const none = { text: "", style: "none", items: [] };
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
  if (onlyTool(body, "describe_photos")) return describeReply(body);
  if (onlyTool(body, "write_post")) return tidyReply(body);
  const ask = askTextOf(body).toLowerCase();
  // The demo's own ask keeps its small set of tools (worker/try-it/ask.ts).
  const demo = isRecord(body) && Array.isArray(body.tools) && body.tools.length === 3;
  const size = (given: Record<string, unknown>): Response => toolsReply([callOf.size(given)]);
  // Build 9: "make over" is a medium ask (said back, then Build); "calculator" is big and "payments" needs Huston Logic.
  // Build 10 (E2): "whole site" says the plan reaches every page; the rest reach this page only.
  if (ask.includes("tour")) return size({ understood: ["You want fresh words at the top and the bottom of the home page."], pages: ["/"] });
  if (ask.includes("events page")) return size({ understood: ["You want a new Events page."], huston_part: "Connecting your calendar" });
  // Catalog editing: "raise every small size price" is a bulk price ask (the Worker checks price_change and says back the count); "raise every ring" names an id the catalog does not have.
  if (ask.includes("raise every small")) return size({ understood: ["You want the Small size to cost more."], price_change: { target: "choice", group: "size", choice: "small", percent: 5, filter: "", value: "" } });
  if (ask.includes("make over")) return size({ understood: ["You want fresh words on the home page."], pages: ["/"], reach: ask.includes("whole site") ? "site" : "page" });
  if (ask.includes("calculator")) return size({ size: "big", understood: ["You want a price calculator."], needs: "A new calculator section." });
  if (ask.includes("payments")) return size({ size: "huston", understood: ["You want to take card payments."], needs: "A payment account." });
  const [first, second] = demo ? ["f1", "f2"] : headlineAndNext(body);
  if (userMessageOf(body).includes("answers your last question")) return toolsReply([callOf.words([first, "Closed on the days you named"])]);
  // Build 13: several steps in one reply, a part no step can do beside one that lands, and one alone.
  if (ask.includes("eight things")) {
    const { sections } = pageOf(body);
    const [roomy] = sections.filter((section) => Number(section.more_buttons_that_fit) > 0).map((section) => Number(section.section));
    return toolsReply([
      callOf.words([first, "A new headline"]),
      callOf.section({ section: 2, do: "hide" }),
      callOf.button({ section: roomy ?? 1, words: "Get in touch", goes_to: "/contact" }),
      closureCall(body, "closed that week"),
      ["set_announcement", { do: "put_up", text: "New hours in March.", last_day: "" }],
      ["set_social", { network: "instagram", address: "https://www.instagram.com/example" }],
      callOf.doc({ name: "Open evening", start: "2099-03-27T18:30", place: "At the shop", description: "Come and look around." }),
      callOf.words([second, "And a new line under it."]),
    ]);
  }
  if (ask.includes("closing early")) return toolsReply([closureCall(body, ask), ...(ask.includes("button") ? [buttonCall(body, ask)] : [])]);
  if (ask.includes("online ordering")) return toolsReply([callOf.words([first, "A punchier headline"]), callOf.left("Online ordering needs to be set up by a person.")]);
  if (ask.includes("countdown")) return toolsReply([callOf.left("A countdown clock needs a new part built for your site.", "build")]);
  if (ask.includes("hide the second")) return toolsReply([callOf.section({ section: 2 })]);
  if (ask.includes("add a button")) return toolsReply([buttonCall(body, ask)]);
  if (ask.includes("shorter")) return toolsReply([callOf.words([first, "A shorter headline"])]);
  // Build 12: "closed" is a day off a week from today (<today>), "closed ... week" seven days, "open late" different hours with no times given; "top" asks to say so too.
  if (ask.includes("closed") || ask.includes("open late")) return toolsReply([closureCall(body, ask)]);
  if (ask.includes("which")) return toolsReply([["ask_owner", demo ? { question: "Which days are you closed?" } : { question: "Which days are you closed?", choices: ["Monday", "Tuesday and Wednesday"] }]]);
  if (ask.includes("away")) return toolsReply([callOf.words([first, "Closed December 24 and 25"], [second, "We reopen on the 26th."])]);
  if (ask.includes("book online")) return toolsReply([demo ? ["cannot_do_here", { reason: "Booking online needs to be set up." }] : callOf.left("Booking online needs to be set up by a person.")]);
  if (ask.includes("break")) return anthropicReply([{ type: "text", text: "I could not work that out." }], "end_turn");
  return toolsReply([callOf.words([first, "A new headline"])]);
}

type Replier = (body: unknown) => Response | Promise<Response>;

export interface RigOptions {
  /** Turns the ask box on with a fake AI, these credits (defaults 100 a month, 30 a day) and these models. The fake refuses what the real API refuses (anthropic-rules.ts). */
  ai?: { monthlyCredits?: number; dailyCredits?: number; model?: AskModel; planModel?: AskModel; bigAsks?: { perMonth: number; selfServe?: boolean } };
  /** Wires a scripted mock big build runner (only with `ai.bigAsks.perMonth` above 0); the rig exposes it as `big`. A function makes another runner, such as the real one, from the rig's own editor. */
  bigRunner?: MockRunner | ((made: UploadsEditor) => BigBuildRunner);
  /** This site's own settings that change what the editor may do (site.config.ts); the browser specs pass them so the rig is the site's editor. Default: both off. */
  site?: { fixedBrand?: boolean; fixedMenu?: boolean; catalog?: boolean; reviews?: boolean; tryIt?: boolean };
  /** Only `pages` are the site's content: none of the template's example items. */
  bare?: boolean;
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
  /** The site's sections, for a design that holds fewer than its list allows (`holds`): the library has none. */
  registry?: readonly AnyBlockDefinition[];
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
  const files = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => !path.startsWith("src/content/pages/") && !(options.bare === true && path.startsWith("src/content/collections/"))));
  const ai = options.ai;
  const ask = { ...DEFAULT_ASK_SETTINGS, enabled: ai !== undefined, ...(ai?.monthlyCredits !== undefined ? { monthlyCredits: ai.monthlyCredits } : {}), ...(ai?.dailyCredits !== undefined ? { dailyCredits: ai.dailyCredits } : {}), ...(ai?.model ? { model: ai.model } : {}), ...(ai?.planModel ? { planModel: ai.planModel } : {}), ...(ai?.bigAsks ? { bigAsks: { perMonth: ai.bigAsks.perMonth, selfServe: ai.bigAsks.selfServe === true } } : {}) };
  const t = makeUploadsEditor({
    github: new FakeGitHub({ ...files, ...pages }),
    ...(options.timedAuto === true ? { timedAuto: true } : {}),
    ...(options.registry ? { registry: options.registry } : {}),
    config: { access: { teamDomain: TEAM, aud: AUD }, uploads: { ...DEFAULT_UPLOADS, enabled: true }, editMode: true, catalog: options.site?.catalog === true, reviews: options.site?.reviews === true, tryIt: options.site?.tryIt === true, nudges: { enabled: options.nudges !== undefined, country: options.nudges?.country ?? "US" }, ask, workersSubdomain: "rig-account", fixedBrand: options.site?.fixedBrand === true, fixedMenu: options.site?.fixedMenu === true },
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
    const refused = refusalOf(body);
    if (refused) return refused;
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

