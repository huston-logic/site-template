// The ask box (design A3 to A11): one owner ask in, one outcome out. The AI only ever picks offered field ids; the Worker maps them
// to build 1's pointers and saves them through the draft path (`editApplyAsk`), so it has no route to publish, to another page, to a
// pointer the field list did not offer or to any tool beyond the three. Credits are taken before the call and checked in code.
import { PAGE_PATH_RE } from "../../../../src/blocks/schema.ts";
import { log } from "../../../env.ts";
import { isObject } from "../../json.ts";
import { ownerKey } from "../../owner-id.ts";
import type { Editor, Owner } from "../../types.ts";
import { GITHUB_DOWN } from "../../types.ts";
import type { EditStateData, LayoutInput, LayoutSaveData, SectionChoice } from "../drafts.ts";
import {
  ASK_LIMITS,
  ASK_SECTION_TOOLS,
  ASK_TOOLS,
  type AskAnswer,
  type AskDropAnswer,
  type AskSendAnswer,
  type AskSettings,
  type AskState,
  type AskUsage,
  SUGGEST_STYLES,
  SUGGEST_TOOLS,
  type SuggestAnswer,
  type SuggestStyle,
} from "./contract.ts";
import { createMeter } from "./meter.ts";
import { buildPrompt, type AskField, type PageSection } from "./prompt.ts";
import { callAsk, type ProviderResult } from "./provider.ts";
import { buildSuggestPrompt, checkedOptions, suggestTools, type SuggestField } from "./suggest.ts";

/** The page's blocks without the words of list items the owner has taken out: like a removed section's, they are not published. */
export function withoutTakenOut(data: EditStateData): NonNullable<EditStateData["page"]>["blocks"] {
  const gone = (index: number | string, pointer: string): boolean =>
    (data.lists ?? []).some((list) => String(list.block) === String(index) && list.removed.some((k) => pointer.startsWith(`${list.pointer}/${k}/`)));
  return (data.page?.blocks ?? []).map((block) => ({ ...block, fields: block.fields.filter((field) => !gone(block.index, field.pointer)) }));
}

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
  /** One suggestion for one text field: nothing is saved (design P6). */
  suggest(owner: Owner, body: unknown): Promise<{ status: number; body: SuggestAnswer }>;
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

const SUGGEST_UNUSABLE = "That didn't work, and nothing changed. Try again.";
const SUGGEST_NOT_TEXT = "Only words can get suggestions. Tap the words you mean.";
const SUGGEST_EMPTY = "There are no words here yet, so there is nothing to make shorter or friendlier. Type some first.";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

interface Body {
  page: string;
  /** The page-file index of the section the ask is aimed at, "@<id>" for a section the owner added, or null for the whole page. */
  block: number | string | null;
  ask: string;
  answering: boolean;
}

function parseBody(raw: unknown): Body | string {
  if (!isObject(raw)) return "That wasn't understood.";
  const { page, block, ask, answering } = raw;
  if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return "Say which page the ask is about.";
  const section = (typeof block === "number" && Number.isInteger(block) && block >= 0) || (typeof block === "string" && /^@[a-z0-9]{6}$/.test(block));
  if (block !== null && block !== undefined && !section) return "Say which section the ask is about.";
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

/** The page's sections the ask may name, by the number the prompt shows, and the designs it may add. */
interface Structure {
  sections: (PageSection & { key: string })[];
  choices: SectionChoice[];
}

const isCount = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** One section tool's input as a layout action, or null when it is anything but exactly what the tool takes. */
function sectionAction(name: string, input: unknown, structure: Structure): { input: Omit<LayoutInput, "page">; words: string } | null {
  if (!isObject(input)) return null;
  const keys = Object.keys(input).sort().join(",");
  const count = structure.sections.length;
  if (name === ASK_SECTION_TOOLS.add) {
    if (keys !== "after,type,variant" || !isCount(input.after, 0, count)) return null;
    const choice = structure.choices.find((item) => item.type === input.type && item.variant === input.variant);
    if (!choice) return null;
    const after = input.after === 0 ? null : structure.sections[input.after - 1].key;
    return { input: { action: "add", after, type: choice.type, variant: choice.variant }, words: `added a ${choice.title} section` };
  }
  if (name === ASK_SECTION_TOOLS.move) {
    if (keys !== "section,to" || !isCount(input.section, 1, count) || !isCount(input.to, 1, count)) return null;
    const section = structure.sections[input.section - 1];
    return { input: { action: "move", block: section.key, to: input.to }, words: `moved the ${section.title} section to place ${input.to}` };
  }
  if (name === ASK_SECTION_TOOLS.remove) {
    if (keys !== "section" || !isCount(input.section, 1, count)) return null;
    const section = structure.sections[input.section - 1];
    return { input: { action: "remove", block: section.key }, words: `removed the ${section.title} section` };
  }
  return null;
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
    // Sections the owner has removed are not offered: the words in them are not published.
    const removedKeys = new Set((data.layout?.entries ?? []).filter((entry) => entry.removed).map((entry) => entry.key));
    const pageBlocks = withoutTakenOut(data).filter((block) => !removedKeys.has(String(block.index)));
    const inScope = body.block === null ? pageBlocks : pageBlocks.filter((block) => block.index === body.block);
    if (inScope.length === 0) return refuse(body.block === null ? "There is nothing on this page that can be changed here." : "That section has no words or photo description to change here. Tap another section.");

    const key = await ownerKey(owner.email);
    let earlier: { ask: string; question: string } | undefined;
    if (body.answering) {
      const held = await kv.get(`askq:${key}`, "json");
      if (!isObject(held) || held.page !== body.page || typeof held.ask !== "string" || typeof held.question !== "string") return refuse(EXPIRED_QUESTION);
      earlier = { ask: held.ask, question: held.question };
    }

    const structure = await structureOf(data);
    const prompt = buildPrompt({
      ask: body.ask,
      path: body.page,
      blocks: pageBlocks,
      draftEdits: data.draft.edits,
      block: body.block,
      voice: await voiceGuide(),
      context: await editor.aiContext(owner),
      ...(structure ? { structure: { sections: structure.sections.map(({ number, type, title }) => ({ number, type, title })), choices: structure.choices } } : {}),
      ...(earlier ? { earlier } : {}),
    });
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
      const result: ProviderResult = await callAsk({ apiKey: deps.apiKey, model: settings.model, system: prompt.system, user: prompt.user, fieldIds: prompt.fields.map((field) => field.id), ...(structure ? { sections: { types: [...new Set(structure.choices.map((choice) => choice.type))], variants: [...new Set(structure.choices.map((choice) => choice.variant))] } } : {}), ...(deps.fetch ? { fetch: deps.fetch } : {}) });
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
      return await outcome(owner, key, body, earlier, prompt.fields, result, structure);
    } catch {
      if (!answered) await meter.refund(taken.charged);
      log("ask_failed");
      return reply(502, { ok: false, outcome: "unavailable", message: UNAVAILABLE });
    }
  }

  async function suggest(owner: Owner, raw: unknown): Promise<{ status: number; body: SuggestAnswer }> {
    const answer = async (status: number, body: Omit<SuggestAnswer, "credits">, withCredits = true) => ({ status, body: withCredits ? { ...body, credits: await meter.credits() } : body });
    const refused = (message: string, withCredits = true) => answer(400, { ok: false, outcome: "refused", message, problems: [message] }, withCredits);
    if (!isObject(raw)) return refused("That wasn't understood.", false);
    const { page, pointer, style } = raw;
    if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return refused("Say which page the words are on.", false);
    if (typeof pointer !== "string" || !/^\/blocks\/(\d+|@[a-z0-9]{6})\/content\/.+/.test(pointer)) return refused("Say which words you mean.", false);
    if (typeof style !== "string" || !(SUGGEST_STYLES as readonly string[]).includes(style)) return refused("That kind of suggestion isn't available.", false);

    const state = await editor.editState(owner, page);
    if (state.isError || !state.data) return answer(502, { ok: false, outcome: "unavailable", message: state.isError ? state.text : GITHUB_DOWN });
    const data: EditStateData = state.data;
    if (!data.page) return refused(NO_PAGE);
    const removedKeys = new Set((data.layout?.entries ?? []).filter((entry) => entry.removed).map((entry) => entry.key));
    let found: { label: string; kind: string; max: number; min: number; live: unknown } | null = null;
    for (const block of withoutTakenOut(data)) {
      if (removedKeys.has(String(block.index))) continue;
      for (const field of block.fields) {
        if (`/blocks/${block.index}/content${field.pointer}` !== pointer) continue;
        found = { label: field.label, kind: field.kind, max: field.kind === "text" ? field.max : 0, min: field.kind === "text" ? field.min : 0, live: field.value };
      }
    }
    if (found === null) return refused("Those words can't be changed here.");
    if (found.kind !== "text") return refused(SUGGEST_NOT_TEXT);
    const draft = data.draft.edits.find((edit) => edit.page === page && edit.pointer === pointer);
    const value = draft ? draft.value : found.live;
    const current = typeof value === "string" ? value : "";
    if (current.trim() === "") return refused(SUGGEST_EMPTY);
    const field: SuggestField = { label: found.label, max: found.max, min: found.min, current };

    const prompt = buildSuggestPrompt({ style: style as SuggestStyle, field, voice: await voiceGuide(), context: await editor.aiContext(owner) });
    const key = await ownerKey(owner.email);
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

    let answered = false;
    try {
      const result = await callAsk({ apiKey: deps.apiKey, model: settings.model, system: prompt.system, user: prompt.user, fieldIds: [], tools: suggestTools(), ...(deps.fetch ? { fetch: deps.fetch } : {}) });
      if (result.kind === "no-answer") {
        await meter.refund(taken.charged);
        log("suggest_no_answer", { status: result.status });
        return answer(502, { ok: false, outcome: "unavailable", message: UNAVAILABLE });
      }
      answered = true;
      await meter.addUsage(settings.model, result.usage);
      const unusable = () => {
        log("suggest_unusable");
        return answer(200, { ok: false, outcome: "unusable", message: SUGGEST_UNUSABLE });
      };
      if (result.kind === "unusable") return unusable();
      if (result.name === SUGGEST_TOOLS.cannot) {
        const reason = oneLine(stringField(result.input, "reason"), ASK_LIMITS.maxReasonChars);
        return reason === null ? unusable() : answer(200, { ok: true, outcome: "cannot", message: reason, reason });
      }
      if (result.name !== SUGGEST_TOOLS.offer) return unusable();
      const options = checkedOptions(result.input, field);
      return options === null ? unusable() : answer(200, { ok: true, outcome: "options", message: "Pick one.", options });
    } catch {
      if (!answered) await meter.refund(taken.charged);
      log("suggest_failed");
      return answer(502, { ok: false, outcome: "unavailable", message: UNAVAILABLE });
    }
  }

  /** The history step an ask makes: "your ask: <the first words>". */
  const askLabel = (text: string): string => {
    const one = text.replace(/\s+/g, " ").trim();
    return `your ask: ${one.length > 40 ? `${one.slice(0, 39).trimEnd()}\u2026` : one}`;
  };

  async function outcome(
    owner: Owner,
    key: string,
    body: Body,
    earlier: { ask: string; question: string } | undefined,
    fields: AskField[],
    result: Extract<ProviderResult, { kind: "tool" }>,
    structure: Structure | null,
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

    if (structure && (Object.values(ASK_SECTION_TOOLS) as string[]).includes(result.name)) return sectionOutcome(owner, key, body, result, structure);

    if (result.name !== ASK_TOOLS.change) return unusable();
    const changes = parseChanges(result.input, new Map(fields.map((field) => [field.id, field])));
    if (changes === null) return unusable();
    const items = changes.map(({ field, text }) => ({
      pointer: field.pointer,
      value: field.kind === "image" ? (isObject(field.current) ? { ...field.current, alt: text } : null) : text,
    }));
    const applied = await editor.editApplyAsk(owner, body.page, items, { label: askLabel(body.ask) });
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

  /** The numbered sections and the designs on offer, or null when the page has no sections to number or the editor has nothing to offer. */
  async function structureOf(data: EditStateData): Promise<Structure | null> {
    const entries = (data.layout?.entries ?? []).filter((entry) => !entry.removed);
    if (entries.length === 0) return null;
    const offered = await editor.editSections();
    if (offered.isError || !Array.isArray(offered.data) || offered.data.length === 0) return null;
    return { sections: entries.map((entry, index) => ({ key: entry.key, number: index + 1, type: entry.type, title: entry.title })), choices: offered.data };
  }

  async function sectionOutcome(
    owner: Owner,
    key: string,
    body: Body,
    result: Extract<ProviderResult, { kind: "tool" }>,
    structure: Structure,
  ): Promise<{ status: number; body: AskAnswer }> {
    const action = sectionAction(result.name, result.input, structure);
    if (action === null) {
      log("ask_unusable");
      return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
    }
    const input = action.input as LayoutInput;
    if (input.action === "move" && structure.sections.find((section) => section.key === input.block)?.number === input.to) {
      await kv.delete(`askq:${key}`);
      return reply(200, { ok: true, outcome: "done", message: "That section is already there, so nothing changed.", count: 0, changed: [] });
    }
    const saved = await editor.layoutSave(owner, { ...input, page: body.page }, { fromAsk: true, label: askLabel(body.ask) });
    if (saved.isError) {
      const problems = isObject(saved.data) && Array.isArray(saved.data.problems) ? saved.data.problems.map(String) : [saved.text];
      if (problems.length === 1 && problems[0] === GITHUB_DOWN) return reply(502, { ok: false, outcome: "unavailable", message: GITHUB_DOWN });
      return reply(200, { ok: false, outcome: "refused", message: "That change can't be made as asked, so nothing changed.", problems });
    }
    await kv.delete(`askq:${key}`);
    const done = saved.data as LayoutSaveData;
    const layout = {
      action: input.action as "add" | "move" | "remove",
      ...(done.id === undefined ? {} : { id: done.id }),
      ...(done.position === undefined ? {} : { position: done.position, total: done.total ?? 0 }),
    };
    const message = `Done: ${action.words}, not yet published.`;
    return reply(200, { ok: true, outcome: "done", message, count: done.count, changed: [], layout });
  }

  return {
    ask,
    suggest,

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
