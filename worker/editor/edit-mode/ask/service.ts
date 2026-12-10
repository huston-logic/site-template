// The ask box (design A3 to A11): one owner ask in, one outcome out. The AI only ever picks offered field ids; the Worker maps them
// to build 1's pointers and saves them through the draft path (`editApplyAsk`), so it has no route to publish, to another page, to a
// pointer the field list did not offer or to any tool beyond the three. Credits are taken before the call and checked in code.
import { PAGE_PATH_RE } from "../../../../src/blocks/schema.ts";
import { log } from "../../../env.ts";
import { isObject } from "../../json.ts";
import { ownerKey } from "../../owner-id.ts";
import type { Editor, Owner } from "../../types.ts";
import { GITHUB_DOWN } from "../../types.ts";
import type { EditStateData } from "../drafts.ts";
import {
  ASK_LIMITS,
  ASK_TOOLS,
  type AskAnswer,
  type AskDropAnswer,
  type AskSendAnswer,
  type AskSettings,
  type AskState,
  type AskUsage,
} from "./contract.ts";
import { createMeter } from "./meter.ts";
import { buildPrompt, type AskField } from "./prompt.ts";
import { callAsk, type ProviderResult } from "./provider.ts";

export interface AskDeps {
  editor: Editor;
  kv: KVNamespace;
  settings: AskSettings;
  /** The site's IANA time zone (`business.timeZone`): months and days roll over there. */
  timeZone: string;
  apiKey: string;
  fetch?: typeof fetch;
  now?: () => Date;
}

export interface AskService {
  ask(owner: Owner, body: unknown): Promise<{ status: number; body: AskAnswer }>;
  drop(owner: Owner): Promise<{ status: number; body: AskDropAnswer }>;
  send(owner: Owner): Promise<{ status: number; body: AskSendAnswer }>;
  /** The state answer's `ask` key; `lastAsk` is what the draft already reported. */
  state(lastAsk: { count: number } | null): Promise<AskState>;
  usage(): Promise<AskUsage>;
}

const UNUSABLE = "That didn't work, and nothing changed. Try saying it another way.";
const UNAVAILABLE = "The assistant could not be reached, so nothing changed and no ask was used. Try again in a minute.";
const TAP_FIRST = "That is too much to look at at once. Tap the section you mean first, then ask.";
const NO_PAGE = "That page can't be changed here.";
const EXPIRED_QUESTION = "That question has timed out. Say the whole thing again.";
const NOTHING_TO_SEND = "There is nothing to send. Ask again first.";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

interface Body {
  page: string;
  block: number | null;
  ask: string;
  answering: boolean;
}

function parseBody(raw: unknown): Body | string {
  if (!isObject(raw)) return "That wasn't understood.";
  const { page, block, ask, answering } = raw;
  if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return "Say which page the ask is about.";
  if (block !== null && block !== undefined && !(typeof block === "number" && Number.isInteger(block) && block >= 0)) return "Say which section the ask is about.";
  if (typeof ask !== "string") return "Type what you want changed.";
  if (answering !== undefined && typeof answering !== "boolean") return "That wasn't understood.";
  return { page, block: block ?? null, ask: ask.trim(), answering: answering === true };
}

/** The AI's `change_text` input: a list of { field, text } naming only offered ids, each at most once. Null when it is anything else. */
function parseChanges(input: unknown, offered: Map<string, AskField>): { field: AskField; text: string }[] | null {
  if (!isObject(input) || Object.keys(input).length !== 1 || !Array.isArray(input.changes)) return null;
  if (input.changes.length < 1 || input.changes.length > ASK_LIMITS.maxChanges) return null;
  const seen = new Set<string>();
  const out: { field: AskField; text: string }[] = [];
  for (const change of input.changes) {
    if (!isObject(change) || Object.keys(change).length !== 2 || typeof change.field !== "string" || typeof change.text !== "string") return null;
    const field = offered.get(change.field);
    if (!field || seen.has(field.id)) return null;
    seen.add(field.id);
    out.push({ field, text: change.text.trim() });
  }
  return out;
}

const oneLine = (text: unknown, max: number): string | null => {
  if (typeof text !== "string") return null;
  // One line: the AI's words go into a GitHub issue and the owner's dialog, so they cannot add lines of their own.
  const trimmed = text.replace(/\s+/g, " ").trim();
  return trimmed === "" ? null : trimmed.slice(0, max);
};

function stringField(input: unknown, name: string): string | null {
  return isObject(input) && Object.keys(input).length === 1 ? (typeof input[name] === "string" ? input[name] : null) : null;
}

export function createAsk(deps: AskDeps): AskService {
  const { editor, kv, settings } = deps;
  const now = deps.now ?? (() => new Date());
  const meter = createMeter({ kv, timeZone: deps.timeZone, settings, now });

  async function reply(status: number, answer: Omit<AskAnswer, "credits">, withCredits = true): Promise<{ status: number; body: AskAnswer }> {
    return { status, body: withCredits ? { ...answer, credits: await meter.credits() } : answer };
  }

  const refuse = (message: string, withCredits = true) => reply(400, { ok: false, outcome: "refused", message }, withCredits);

  async function voiceGuide(): Promise<string | null> {
    const guide = await editor.guide();
    return !guide.isError && isObject(guide.data) && typeof guide.data.voice === "string" ? guide.data.voice : null;
  }

  async function ask(owner: Owner, raw: unknown): Promise<{ status: number; body: AskAnswer }> {
    const body = parseBody(raw);
    if (typeof body === "string") return refuse(body, false);
    if (body.ask.length < ASK_LIMITS.minAskChars || body.ask.length > ASK_LIMITS.maxAskChars) {
      return refuse(`Type between ${ASK_LIMITS.minAskChars} and ${ASK_LIMITS.maxAskChars} characters about what you want changed.`);
    }

    const state = await editor.editState(owner, body.page);
    if (state.isError || !state.data) return reply(502, { ok: false, outcome: "unavailable", message: state.isError ? state.text : GITHUB_DOWN });
    const data: EditStateData = state.data;
    if (!data.page) return refuse(NO_PAGE);
    const inScope = body.block === null ? data.page.blocks : data.page.blocks.filter((block) => block.index === body.block);
    if (inScope.length === 0) return refuse(body.block === null ? "There is nothing on this page that can be changed here." : "That section has no words or photo description to change here. Tap another section.");

    const key = await ownerKey(owner.email);
    let earlier: { ask: string; question: string } | undefined;
    if (body.answering) {
      const held = await kv.get(`askq:${key}`, "json");
      if (!isObject(held) || held.page !== body.page || typeof held.ask !== "string" || typeof held.question !== "string") return refuse(EXPIRED_QUESTION);
      earlier = { ask: held.ask, question: held.question };
    }

    const prompt = buildPrompt({ ask: body.ask, path: body.page, blocks: data.page.blocks, draftEdits: data.draft.edits, block: body.block, voice: await voiceGuide(), ...(earlier ? { earlier } : {}) });
    if (prompt.fields.length === 0 || prompt.pageDataChars > ASK_LIMITS.maxPageDataChars) return refuse(TAP_FIRST);

    const taken = await meter.take(key);
    if (!taken.ok) {
      const credits = await meter.credits();
      if (taken.reason === "too-fast") return { status: 429, body: { ok: false, outcome: "too-fast", message: "That is a lot of asks at once. Wait a minute, then try again.", credits } };
      const message =
        taken.which === "month"
          ? `Your ${settings.monthlyCredits} asks for ${taken.monthName} are used up. They renew ${credits.renews}. Tapping to edit still works.`
          : `Today's ${settings.dailyCredits} asks are used up. They renew ${credits.renews}. Tapping to edit still works.`;
      return { status: 429, body: { ok: false, outcome: "no-credits", message, credits } };
    }

    // A credit is given back only while no answer has come back: once the AI has answered, the ask was paid for (design A9).
    let answered = false;
    try {
      const result: ProviderResult = await callAsk({ apiKey: deps.apiKey, model: settings.model, system: prompt.system, user: prompt.user, fieldIds: prompt.fields.map((field) => field.id), ...(deps.fetch ? { fetch: deps.fetch } : {}) });
      if (result.kind === "no-answer") {
        await meter.refund(taken.charged);
        log("ask_no_answer", { status: result.status });
        return reply(502, { ok: false, outcome: "unavailable", message: UNAVAILABLE });
      }
      answered = true;
      await meter.addUsage(settings.model, result.usage);
      // An answer ends a waiting "send to Huston Logic"; a question back is kept for a retry until the ask is done or sent on.
      await kv.delete(`askout:${key}`);
      if (result.kind === "unusable") {
        log("ask_unusable");
        return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
      }
      return await outcome(owner, key, body, earlier, prompt.fields, result);
    } catch {
      if (!answered) await meter.refund(taken.charged);
      log("ask_failed");
      return reply(502, { ok: false, outcome: "unavailable", message: UNAVAILABLE });
    }
  }

  async function outcome(
    owner: Owner,
    key: string,
    body: Body,
    earlier: { ask: string; question: string } | undefined,
    fields: AskField[],
    result: Extract<ProviderResult, { kind: "tool" }>,
  ): Promise<{ status: number; body: AskAnswer }> {
    const unusable = async () => {
      log("ask_unusable");
      return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
    };

    if (result.name === ASK_TOOLS.question) {
      const question = oneLine(stringField(result.input, "question"), ASK_LIMITS.maxQuestionChars);
      if (question === null) return unusable();
      await kv.put(`askq:${key}`, JSON.stringify({ page: body.page, ask: earlier?.ask ?? body.ask, question }), { expirationTtl: ASK_LIMITS.holdSeconds });
      return reply(200, { ok: true, outcome: "question", message: "I have one question before I change anything.", question });
    }

    if (result.name === ASK_TOOLS.cannot) {
      const reason = oneLine(stringField(result.input, "reason"), ASK_LIMITS.maxReasonChars);
      if (reason === null) return unusable();
      await kv.delete(`askq:${key}`);
      const words = earlier ? `${earlier.ask}\n${body.ask}` : body.ask;
      await kv.put(`askout:${key}`, JSON.stringify({ page: body.page, ask: words, reason }), { expirationTtl: ASK_LIMITS.holdSeconds });
      return reply(200, { ok: true, outcome: "needs-us", message: "That needs something Edit mode can't do yet.", reason });
    }

    if (result.name !== ASK_TOOLS.change) return unusable();
    const changes = parseChanges(result.input, new Map(fields.map((field) => [field.id, field])));
    if (changes === null) return unusable();
    const items = changes.map(({ field, text }) => ({
      pointer: field.pointer,
      value: field.kind === "image" ? (isObject(field.current) ? { ...field.current, alt: text } : null) : text,
    }));
    const applied = await editor.editApplyAsk(owner, body.page, items);
    if (applied.isError) {
      const problems = isObject(applied.data) && Array.isArray(applied.data.problems) ? applied.data.problems.map(String) : [applied.text];
      if (problems.length === 1 && problems[0] === GITHUB_DOWN) {
        return reply(502, { ok: false, outcome: "unavailable", message: GITHUB_DOWN });
      }
      return reply(200, { ok: false, outcome: "refused", message: "That change can't be made as asked, so nothing changed.", problems });
    }
    await kv.delete(`askq:${key}`);
    const done = applied.data !== null && "changed" in applied.data ? applied.data : { count: 0, changed: [] };
    const { changed } = done;
    const message = changed.length === 0 ? "Those words are already on the page, so nothing changed." : `Done: ${plural(changed.length, "change", "changes")}, not yet published.`;
    return reply(200, { ok: true, outcome: "done", message, count: done.count, changed });
  }

  return {
    ask,

    async drop(owner) {
      const result = await editor.editDropAsk(owner);
      if (result.isError) return { status: 400, body: { ok: false, count: 0, message: result.text } };
      const count = isObject(result.data) && typeof result.data.count === "number" ? result.data.count : 0;
      return { status: 200, body: { ok: true, count, message: "Put back the words from before your last ask." } };
    },

    async send(owner) {
      const key = await ownerKey(owner.email);
      const held = await kv.get(`askout:${key}`, "json");
      if (!isObject(held) || typeof held.ask !== "string" || typeof held.page !== "string" || typeof held.reason !== "string") {
        return { status: 400, body: { ok: false, message: NOTHING_TO_SEND } };
      }
      const sent = await editor.requestFeature({ request: `${held.ask}\nPage: ${held.page}`, laneReason: `Asked in Edit mode's ask box. The AI said: ${held.reason}` }, owner);
      if (sent.isError) return { status: 502, body: { ok: false, message: sent.text } };
      await kv.delete(`askout:${key}`);
      const request = isObject(sent.data) && typeof sent.data.request === "number" ? sent.data.request : undefined;
      return { status: 200, body: { ok: true, message: sent.text, ...(request === undefined ? {} : { request }) } };
    },

    state: async (lastAsk) => ({ credits: await meter.credits(), lastAsk }),
    usage: () => meter.usage(),
  };
}
