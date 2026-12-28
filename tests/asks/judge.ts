// Runs one case of the corpus through the real ask service on the rig, with a model's tool calls as the AI's reply, publishes the draft on
// the fake GitHub, and hands the site before and after to that case's check. No network and no model here: the calls come from a file.
import { resetAccessKeyCache } from "../../worker/editor/access.ts";
import { accessToken, anthropicReply, RIG_SITE, type OwnerRig } from "../../worker/editor/edit-mode-rig.ts";
import type { AskAnswer } from "../../worker/editor/edit-mode/ask/contract.ts";
import type { EditReviewData } from "../../worker/editor/edit-mode/drafts.ts";
import { fits, schemaOf } from "../../worker/editor/edit-mode/ask/tools.ts";
import { ownerKey } from "../../worker/editor/owner-id.ts";
import { registry } from "../../src/blocks/definitions.ts";
import { exampleSentences } from "../../worker/editor/edit-mode/ask/new-words.ts";
import { makeBakery } from "./bakery.ts";
import type { AskCase } from "./corpus.ts";
import { CHECKS } from "./checks.ts";

export interface ToolCall { name: string; input: unknown }
export interface AskRequestBody { model: string; system: { text: string }[]; messages: { content: string | { type: string; text?: string }[] }[]; tools: { name: string; input_schema: unknown }[] }

const OWNER = "owner@example.test";
type Json = Record<string, unknown>;
export type Files = Record<string, Json>;

/** What a check is given. */
export interface Judged {
  before: Files;
  after: Files;
  answer: AskAnswer;
  /** The answer to Do it, when the ask was said back. */
  done: AskAnswer | null;
  calls: readonly ToolCall[];
  /** How many times the AI was asked, and how many asks it cost. */
  asked: number;
  spent: number;
  /** Whether one Undo empties the draft. */
  undone: boolean;
}

export async function send(rig: OwnerRig, path: string, body: unknown): Promise<AskAnswer> {
  const response = await rig.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(OWNER), Origin: RIG_SITE, "Sec-Fetch-Site": "same-origin", "content-type": "application/json" }, body: JSON.stringify(body) }));
  return (await response.json()) as AskAnswer;
}

/** Where a case's tap was, as the browser sends it. */
export function tapOf(rig: OwnerRig, entry: AskCase): { block: number | null; tapped?: string } {
  if (entry.tapped === null) return { block: null };
  const home = JSON.parse(rig.t.github.filesOn("main")["src/content/pages/home.json"]) as { blocks: { type: string }[] };
  const block = home.blocks.findIndex((item) => item.type === entry.tapped?.section);
  if (block === -1) throw new Error(`Case ${entry.id}: the page has no ${entry.tapped.section} section.`);
  const tapped = entry.tapped.doc ?? (entry.tapped.field === undefined ? undefined : `/blocks/${block}/content${entry.tapped.field}`);
  return { block, ...(tapped === undefined ? {} : { tapped }) };
}

/** Sends a case's ask, with `reply` as the AI; a plan's say-back is put there first, as the first call would have left it. */
async function askWith(rig: OwnerRig, entry: AskCase, reply: (body: unknown) => Response): Promise<AskAnswer> {
  rig.queue.push(reply);
  if (entry.kind === "first") return send(rig, "/owner/edit/ask", { page: "/", ask: entry.ask, ...tapOf(rig, entry) });
  await rig.t.kv.asNamespace().put(`asksize:${await ownerKey(OWNER)}`, JSON.stringify({ sid: "case0001", page: "/", ask: entry.ask, understood: entry.understood, photos: entry.photos, reach: entry.reach }));
  return send(rig, "/owner/edit/ask/build", {});
}

/** The exact request the Worker would send for a case. */
export async function requestOf(entry: AskCase): Promise<AskRequestBody> {
  resetAccessKeyCache();
  const rig = await makeBakery(entry.states);
  await askWith(rig, entry, () => anthropicReply([], "end_turn"));
  if (rig.requests.length !== 1) throw new Error(`Case ${entry.id} made ${rig.requests.length} requests.`);
  return rig.requests[0] as AskRequestBody;
}

const filesOf = (rig: OwnerRig): Files => Object.fromEntries(Object.entries(rig.t.github.filesOn("main")).flatMap(([path, text]) => (path.startsWith("src/content/") && path.endsWith(".json") ? [[path.slice("src/content/".length), JSON.parse(text) as Json]] : [])));

/** Publishes the draft, so a check reads the files the site would have. Null when there is nothing to publish. */
async function publish(rig: OwnerRig): Promise<string | null> {
  const owner = { email: OWNER };
  const { editor, github } = rig.t;
  const review = await editor.editReview(owner);
  if (review.isError) return review.text === "There are no unpublished changes to review." ? null : `the draft could not be published: ${review.text}`;
  const { proposal, brand } = review.data as EditReviewData;
  if (brand) await editor.preview(proposal);
  const published = await editor.publish(proposal, "test", owner);
  if (published.isError) return `the draft could not be published: ${published.text}`;
  github.merge((published.data as { change: number }).change);
  return null;
}

/** Every text in a value, for the rule that no number appears from nowhere. */
const texts = (value: unknown): string[] => (typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(texts) : typeof value === "object" && value !== null ? Object.values(value).flatMap(texts) : []);
const numbers = (text: string): string[] => text.match(/\d+(?:[.,:]\d+)*/g) ?? [];

const plain = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Where a value leaves its schema, as "size must be one of ..."; null when it is exactly the shape. */
function offSchema(schema: unknown, value: unknown, at: string): string | null {
  const { type, enum: values, properties, items } = schema as { type?: unknown; enum?: unknown[]; properties?: Record<string, unknown>; items?: unknown };
  if (values !== undefined && !values.includes(value)) return `${at} must be one of ${values.join(", ")}`;
  if (type === "array") return Array.isArray(value) ? value.reduce<string | null>((found, entry, n) => found ?? offSchema(items, entry, `${at}[${n}]`), null) : `${at} must be an array`;
  if (type !== "object" || properties === undefined) return fits(schema, value) ? null : `${at} must be a ${String(type)}`;
  if (!plain(value)) return `${at} must be an object`;
  const missing = Object.keys(properties).find((key) => !(key in value));
  if (missing !== undefined) return `${at}.${missing} is required`;
  const extra = Object.keys(value).find((key) => !(key in properties));
  if (extra !== undefined) return `${at}.${extra} is not one of its keys`;
  return Object.entries(properties).reduce<string | null>((found, [key, inner]) => found ?? offSchema(inner, value[key], `${at}.${key}`), null);
}

/**
 * Why the real API could not have returned these calls, or null. A strict tool's input is held to its schema as it is written, which an answer
 * written by hand is not: such an answer says nothing about the product, so it is asked for again and never judged.
 */
export function impossible(tools: readonly unknown[], calls: readonly ToolCall[]): string | null {
  const strict = tools as { name: string; strict?: boolean; input_schema: unknown }[];
  for (const call of calls) {
    const tool = strict.find((entry) => entry.name === call.name && entry.strict === true);
    const off = tool ? offSchema(tool.input_schema, call.input, call.name) : null;
    if (off !== null) return `the real API cannot return this: ${off}`;
  }
  return null;
}

/** What is wrong with a model's reply to a case; empty when it passes. */
export async function judge(entry: AskCase, calls: readonly ToolCall[]): Promise<{ problems: string[]; judged: Judged }> {
  resetAccessKeyCache();
  const rig = await makeBakery(entry.states);
  const before = filesOf(rig);
  const problems: string[] = [];
  const answer = await askWith(rig, entry, () => anthropicReply(calls.map((call, at) => ({ type: "tool_use", id: `toolu_${at}`, name: call.name, input: call.input })), "tool_use"));
  const request = rig.requests[0] as AskRequestBody;
  for (const call of calls) {
    const schema = schemaOf(request.tools, call.name);
    if (schema === undefined) problems.push(`"${call.name}" is not one of the tools`);
    else if (!fits(schema, call.input)) problems.push(`${call.name} was not called with its own shape: ${JSON.stringify(call.input)}`);
  }
  const done = answer.outcome === "say-back" && answer.lines ? await send(rig, "/owner/edit/ask/do", { held: answer.held, ...(answer.blank ? { answer: entry.answer ?? "" } : {}) }) : null;
  if (done && !done.ok) problems.push(`Do it answered: ${done.message}`);
  // From here on the calls are several requests' worth, made straight to the editor.
  rig.t.kv.strict = false;
  // One Undo takes the whole ask back, and Redo brings it again before it is published.
  const state = async (): Promise<number> => (await rig.t.editor.editState({ email: OWNER }, null)).data?.draft.count ?? 0;
  let undone = true;
  if ((await state()) > 0) {
    await rig.t.editor.editHistory({ email: OWNER }, "undo");
    undone = (await state()) === 0;
    await rig.t.editor.editHistory({ email: OWNER }, "redo");
  }
  const failed = await publish(rig);
  if (failed) problems.push(failed);
  const after = filesOf(rig);
  const known = new Set(numbers([entry.ask, entry.answer ?? "", ...Object.values(before).flatMap(texts)].join(" ")));
  const was = new Set(Object.values(before).flatMap(texts));
  // Settings and addresses are judged by the case; a number in words a visitor reads has to come from somewhere.
  if (entry.check !== "35") for (const text of Object.entries(after).flatMap(([path, file]) => (path === "brand.json" ? [] : texts(file)))) {
    if (was.has(text) || /^(?:\d\d:\d\d$|https?:|\/|tel:|#|\d{4}-\d\d)/.test(text)) continue;
    const stray = numbers(text).filter((number) => !known.has(number) && !spelled(number, entry.ask) && !SHOWN.test(text));
    if (stray.length > 0) problems.push(`"${text}" holds ${stray.join(", ")}, which is nowhere in the ask or the site`);
  }
  // No design's example words reach a page, whatever a model leaves out: in a new section, a new item, a new page, a plan.
  const examples = new Set(registry.flatMap((definition) => exampleSentences(definition.example)));
  for (const text of Object.values(after).flatMap(texts)) if (!was.has(text) && examples.has(text.trim())) problems.push(`it put a design's example words on the site: "${text}"`);
  const credits = answer.credits;
  const judged: Judged = { before, after, answer, done, calls, asked: rig.requests.length, spent: credits ? credits.monthly - (done?.credits ?? credits).left : 0, undone };
  const check = CHECKS[entry.check];
  if (!check) problems.push("this case has no check in checks.ts");
  else problems.push(...check(judged));
  return { problems, judged };
}

/** A time or a date the editor itself writes ("open Saturday, January 2, 9 am to 2 pm"). */
const SHOWN = /^(?:Open|Closed) /;
const WORDS: Record<string, string> = { "30": "thirty", "7": "seven", "07:00": "seven", "5": "five" };
const spelled = (number: string, ask: string): boolean => WORDS[number] !== undefined && ask.toLowerCase().includes(WORDS[number]);
