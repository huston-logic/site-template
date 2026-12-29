// Runs one case of the corpus through the real ask service on the rig, with a model's tool calls as the AI's reply, publishes the draft on
// the fake GitHub, and hands the site before and after to that case's check. No network and no model here: the calls come from a file.
import { resetAccessKeyCache } from "../../worker/editor/access.ts";
import { accessToken, anthropicReply, RIG_SITE, type OwnerRig } from "../../worker/editor/edit-mode-rig.ts";
import { SIZE_TOOL, type AskAnswer } from "../../worker/editor/edit-mode/ask/contract.ts";
import type { EditReviewData } from "../../worker/editor/edit-mode/drafts.ts";
import { inputOf, schemaOf } from "../../worker/editor/edit-mode/ask/tools.ts";
import { ownerKey } from "../../worker/editor/owner-id.ts";
import { registry } from "../../src/blocks/definitions.ts";
import { exampleSentences } from "../../worker/editor/edit-mode/ask/new-words.ts";
import { makeBakery } from "./bakery.ts";
import type { AskCase, Earlier } from "./corpus.ts";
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
  /** How many times the AI was asked for this message, and how many asks it cost. */
  asked: number;
  spent: number;
  /** Whether one Undo leaves the draft as it was before this message. */
  undone: boolean;
}

export async function send(rig: OwnerRig, path: string, body: unknown): Promise<AskAnswer> {
  const response = await rig.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(OWNER), Origin: RIG_SITE, "Sec-Fetch-Site": "same-origin", "content-type": "application/json" }, body: JSON.stringify(body) }));
  return (await response.json()) as AskAnswer;
}

/** Where a case's tap was, as the browser sends it. */
export function tapOf(rig: OwnerRig, entry: Pick<AskCase, "tapped">): { block: number | null; tapped?: string } {
  if (entry.tapped === null) return { block: null };
  const home = JSON.parse(rig.t.github.filesOn("main")["src/content/pages/home.json"]) as { blocks: { type: string }[] };
  const block = home.blocks.findIndex((item) => item.type === entry.tapped?.section);
  if (block === -1) throw new Error(`The page has no ${entry.tapped.section} section.`);
  const tapped = entry.tapped.doc ?? (entry.tapped.field === undefined ? undefined : `/blocks/${block}/content${entry.tapped.field}`);
  return { block, ...(tapped === undefined ? {} : { tapped }) };
}

const answered = (calls: readonly ToolCall[]): Response => anthropicReply(calls.map((call, at) => ({ type: "tool_use", id: `toolu_${at}`, name: call.name, input: call.input })), "tool_use");

/** One message, as the browser sends it. After a question it is the answer to it. */
function message(rig: OwnerRig, turn: Pick<Earlier, "tapped" | "ask" | "photos">, last: AskAnswer | null): Promise<AskAnswer> {
  return send(rig, "/owner/edit/ask", { page: "/", ask: turn.ask, ...tapOf(rig, turn), ...(turn.photos.length > 0 ? { photos: turn.photos } : {}), ...(last?.outcome === "question" ? { answering: true, held: last.held } : {}) });
}

/** Plays the conversation before a case, and answers its last reply. Each of its messages has to come out as it is meant to. */
async function playBefore(rig: OwnerRig, entry: AskCase): Promise<AskAnswer | null> {
  let last: AskAnswer | null = null;
  for (const turn of entry.before) {
    if (turn.own) {
      const made = await send(rig, turn.own.path, turn.own.body);
      if (!made.ok) throw new Error(`Case ${entry.id}: "${turn.ask}" was refused: ${made.message}`);
      rig.clock.advance(60_000);
      continue;
    }
    rig.queue.push(() => answered(turn.calls));
    last = await message(rig, turn, last);
    if (last.outcome === "say-back" && !turn.waits) last = await send(rig, "/owner/edit/ask/do", { held: last.held });
    if (!["done", "question", turn.waits ? "say-back" : "done"].includes(last.outcome)) throw new Error(`Case ${entry.id}: "${turn.ask}" before it came out as "${last.outcome}": ${last.message} ${JSON.stringify(last.left ?? "")}`);
    rig.clock.advance(60_000);
  }
  return last;
}

/** Sends a case's ask, with `reply` as the AI; a plan's say-back is put there first, as the first call would have left it. */
async function askWith(rig: OwnerRig, entry: AskCase, last: AskAnswer | null, reply: (body: unknown) => Response): Promise<AskAnswer> {
  rig.queue.push(reply);
  if (entry.kind === "first") return message(rig, entry, last);
  await rig.t.kv.asNamespace().put(`asksize:${await ownerKey(OWNER)}`, JSON.stringify({ sid: "case0001", page: "/", ask: entry.ask, understood: entry.understood, photos: entry.photos, reach: entry.reach }));
  return send(rig, "/owner/edit/ask/build", {});
}

/** The exact request the Worker would send for a case. */
export async function requestOf(entry: AskCase): Promise<AskRequestBody> {
  resetAccessKeyCache();
  const rig = await makeBakery(entry.states);
  const last = await playBefore(rig, entry);
  const were = rig.requests.length;
  await askWith(rig, entry, last, () => anthropicReply([], "end_turn"));
  if (rig.requests.length !== were + 1) throw new Error(`Case ${entry.id} made ${rig.requests.length - were} requests.`);
  return rig.requests[were] as AskRequestBody;
}

const countOf = async (rig: OwnerRig): Promise<number> => (await rig.t.editor.editState({ email: OWNER }, null)).data?.draft.count ?? 0;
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

/** What is wrong with a model's reply to a case; empty when it passes. */
export async function judge(entry: AskCase, calls: readonly ToolCall[]): Promise<{ problems: string[]; judged: Judged }> {
  resetAccessKeyCache();
  const rig = await makeBakery(entry.states);
  const before = filesOf(rig);
  const problems: string[] = [];
  const last = await playBefore(rig, entry);
  const were = rig.requests.length;
  const held = await countOf(rig);
  const answer = await askWith(rig, entry, last, () => answered(calls));
  const request = rig.requests[were] as AskRequestBody;
  for (const call of calls) {
    if (schemaOf(request.tools, call.name) === undefined) problems.push(`"${call.name}" is not one of the tools`);
    // size_up is read more loosely than its shape (`parseSize`), and what it comes to is judged by the case.
    else if (inputOf(request.tools, call.name, call.input) === undefined && call.name !== SIZE_TOOL) problems.push(`${call.name} was not called with its own shape: ${JSON.stringify(call.input)}`);
  }
  const done = answer.outcome === "say-back" && answer.lines ? await send(rig, "/owner/edit/ask/do", { held: answer.held, ...(answer.blank ? { answer: entry.answer ?? "" } : {}) }) : null;
  if (done && !done.ok) problems.push(`Do it answered: ${done.message}`);
  // From here on the calls are several requests' worth, made straight to the editor.
  rig.t.kv.strict = false;
  // One Undo takes the whole ask back, and Redo brings it again before it is published.
  let undone = true;
  if ((await countOf(rig)) > held) {
    await rig.t.editor.editHistory({ email: OWNER }, "undo");
    undone = (await countOf(rig)) === held;
    await rig.t.editor.editHistory({ email: OWNER }, "redo");
  }
  const failed = await publish(rig);
  if (failed) problems.push(failed);
  const after = filesOf(rig);
  const known = new Set(numbers([entry.ask, entry.answer ?? "", ...entry.before.map((turn) => turn.ask), ...Object.values(before).flatMap(texts)].join(" ")));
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
  const judged: Judged = { before, after, answer, done, calls, asked: rig.requests.length - were, spent: credits ? (last?.credits?.left ?? credits.monthly) - (done?.credits ?? credits).left : 0, undone };
  const check = CHECKS[entry.check];
  if (!check) problems.push("this case has no check in checks.ts");
  else problems.push(...check(judged));
  return { problems, judged };
}

/** A time or a date the editor itself writes ("open Saturday, January 2, 9 am to 2 pm"). */
const SHOWN = /^(?:Open|Closed) /;
const WORDS: Record<string, string> = { "9.50": "nine fifty", "30": "thirty", "7": "seven", "07:00": "seven", "5": "five" };
const spelled = (number: string, ask: string): boolean => WORDS[number] !== undefined && ask.toLowerCase().includes(WORDS[number]);
