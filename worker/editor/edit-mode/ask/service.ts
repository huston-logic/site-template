// The ask box (design A3 to A11): one owner ask in, one outcome out. The AI only ever picks offered field ids; the Worker maps them
// to build 1's pointers and saves them through the draft path (`editApplyAsk`), so it has no route to publish, to another page, to a
// pointer the field list did not offer or to any tool beyond the three. Credits are taken before the call and checked in code.
import type { Mark } from "../../../../src/lib/marks.ts";
import { changedLine } from "../../../../src/edit-mode/step-words.ts";
import { PAGE_PATH_RE } from "../../../../src/blocks/schema.ts";
import { formatDates, isDay } from "../../../../src/settings/special-hours.ts";
import { todayIn } from "../../../../src/settings/notice.ts";
import { log } from "../../../env.ts";
import { isObject } from "../../json.ts";
import { ownerKey } from "../../owner-id.ts";
import type { Editor, Owner } from "../../types.ts";
import { GITHUB_DOWN } from "../../types.ts";
import { CATALOG_WARN_PIECES, type ClosureSaveData, type EditApplyData, type EditStateData, type LayoutInput, type LayoutSaveData, type SectionChoice } from "../drafts.ts";
import { BASE_PIECES_MAX, parsePriceChange, possessive, sayBackLines, type AskCatalog, type PriceChange } from "../price-change.ts";
import type { RequestNotify } from "../../request-email.ts";
import { cleanAt, cleanNote, noteLine, placeLine, REQUEST_NOTE_MAX, REQUEST_WHAT_MAX, REQUEST_WORDS_MAX, sendRequest } from "../request.ts";
import {
  ASK_COSTS,
  REACHES,
  type Reach,
  ASK_LIMITS,
  ASK_SECTION_TOOLS,
  ASK_TOOLS,
  HOURS_TOOL,
  PLAN_TOOL,
  SIZE_TOOL,
  SIZES,
  type AskAnswer,
  type AskDropAnswer,
  type AskSendAnswer,
  type AskSettings,
  type AskState,
  type AskUsage,
  type AskCredits,
  DESCRIBE_TOOL,
  type DescribeAnswer,
  type PhotoDescription,
  SUGGEST_STYLES,
  SUGGEST_TOOLS,
  TIDY_TOO_LONG,
  TIDY_TOOL,
  type TidyAnswer,
  type TidyPost,
  type SuggestAnswer,
  type SuggestStyle,
} from "./contract.ts";
import { createBigDesk, type BigBuildRunner, type BigDesk } from "./big-build.ts";
import { askKey } from "./key.ts";
import { buildDescribePrompt, describeTools, readDescriptions } from "./describe.ts";
import { createMeter, monthStamp, type Taken } from "./meter.ts";
import { RequestKv } from "./request-kv.ts";
import { buildPlanContext, buildPlanPrompt, filesBlock, planTools, readPlan, runPlan } from "./plan.ts";
import { buildPrompt, type AskField, type PageSection } from "./prompt.ts";
import { STRAY_LINK, strayLinks } from "./given-links.ts";
import { callAsk, type ProviderInput, type ProviderResult } from "./provider.ts";
import { buildSuggestPrompt, checkedOptions, suggestTools, typedWords, type SuggestField } from "./suggest.ts";
import { buildTidyPrompt, readPost, tidyTools } from "./tidy.ts";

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
  /** Where the API key is read from (`askKey`): the Worker's environment. */
  env: { ANTHROPIC_API_KEY?: string | undefined };
  /** Emails a request that is sent on (request-email.ts); absent where no email is ever sent. */
  notify?: RequestNotify;
  fetch?: typeof fetch;
  now?: () => Date;
  /** Builds something new as a preview (ask/big-runner.ts, injected by factory.ts). With none, or `settings.bigAsks.perMonth` 0, the big routes answer 404. */
  bigRunner?: BigBuildRunner;
}

export interface AskService {
  /** The big build desk: present only while `bigAsks.perMonth` is above 0 and a runner was injected. */
  big?: BigDesk;
  ask(owner: Owner, body: unknown): Promise<{ status: number; body: AskAnswer }>;
  /** One suggestion for one text field: nothing is saved (design P6). */
  suggest(owner: Owner, body: unknown): Promise<{ status: number; body: SuggestAnswer }>;
  /** A plain sentence for each of up to six of the owner's uploaded photos: nothing is saved (build 12). */
  describe(owner: Owner, body: unknown): Promise<{ status: number; body: DescribeAnswer }>;
  /** The owner's rough notes as a post, for them to read and change: nothing is saved (build 12). */
  tidy(owner: Owner, body: unknown): Promise<{ status: number; body: TidyAnswer }>;
  /** Build, after a say-back: takes the rest of the credits, asks the plan model and puts the plan in the draft as one step (build 9, A3). */
  /** `body.reach` is the owner's choice in the say-back ("page" or "the whole site"); absent keeps what the AI said. */
  build(owner: Owner, body?: Record<string, unknown>): Promise<{ status: number; body: AskAnswer }>;
  /** Cancel or Change my ask: forgets the say-back. Nothing was spent beyond the first ask. */
  cancel(owner: Owner): Promise<{ status: number; body: AskDropAnswer }>;
  drop(owner: Owner): Promise<{ status: number; body: AskDropAnswer }>;
  send(owner: Owner, body?: Record<string, unknown>): Promise<{ status: number; body: AskSendAnswer }>;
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
const SAY_BACK_GONE = "That timed out, so nothing was spent. Say the whole thing again.";
const KEPT = "The assistant did answer, so the extra asks are spent.";
const PLAN_UNUSABLE = `I couldn't make a plan for that, so nothing changed. ${KEPT} Ask again from the start (that takes 1 ask).`;
const UNAVAILABLE_BUILD = "The assistant could not be reached, so nothing changed and the extra asks were given back.";
const BUILD_RUNNING = "Your changes are still being built.";
const NOTHING_LANDED = `None of those changes could be made, so nothing changed. ${KEPT} This plan is gone: ask again from the start (that takes 1 ask).`;

const PRICE_REFUSED = "That price change can't be made as asked, so nothing changed. The extra asks are spent. This change is gone: ask again from the start (that takes 1 ask).";

const SUGGEST_UNUSABLE = "That didn't work, and nothing changed. Try again.";
const SUGGEST_NOT_TEXT = "Only words can get suggestions. Tap the words you mean.";
const SUGGEST_EMPTY = "There are no words here yet, so there is nothing to make shorter or friendlier. Type some first.";

const NO_PHOTOS = "Say which photos to describe.";
const TOO_MANY_PHOTOS = `Up to ${ASK_LIMITS.maxDescribePhotos} photos can be described at once.`;
const PHOTO_GONE = "One of those photos isn't in your uploads any more. Add it again.";
const DESCRIBE_UNUSABLE = "The assistant couldn't describe these photos. Write a few words for each.";
const NO_NOTES = "Type your notes first, then tidy them up.";
const TITLE_TOO_LONG = `A title can have at most ${ASK_LIMITS.maxTidyTitleChars} letters.`;
const TIDY_STRAY = "The assistant added a web address that isn't in your notes, so its post wasn't used and no asks were spent. Try again, or write it by hand.";
const TIDY_UNFIT = "The assistant's post didn't fit your site's rules. Try again, or write it by hand.";

const overMessage = (word: { plural: string }): string => `One publish can change at most ${BASE_PIECES_MAX} ${possessive(word.plural)} own prices, so Huston Logic will make this change for you.`;
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

interface Body {
  page: string;
  /** The page-file index of the section the ask is aimed at, "@<id>" for a section the owner added, or null for the whole page. */
  block: number | string | null;
  ask: string;
  answering: boolean;
  /** A string the owner's tap named; whether it is an offered field is decided where the prompt is built. */
  tapped?: string;
}

function parseBody(raw: unknown): Body | string {
  if (!isObject(raw)) return "That wasn't understood.";
  const { page, block, ask, answering, tapped } = raw;
  if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return "Say which page the ask is about.";
  const section = (typeof block === "number" && Number.isInteger(block) && block >= 0) || (typeof block === "string" && /^@[a-z0-9]{6}$/.test(block));
  if (block !== null && block !== undefined && !section) return "Say which section the ask is about.";
  if (typeof ask !== "string") return "Type what you want changed.";
  if (answering !== undefined && typeof answering !== "boolean") return "That wasn't understood.";
  return { page, block: block ?? null, ask: ask.trim(), answering: answering === true, ...(typeof tapped === "string" ? { tapped } : {}) };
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

/**
 * One request's worth of the ask service. Workers KV takes one write per key per second, so a request writes each key once: its KV writes
 * are held (`kv`, a `RequestKv`) and its meter's refunds and counts are held, and `flush` writes them all at the end. The credits taken
 * before the AI is called and the Build claim are the two writes that must not wait, and each is written once, straight to KV.
 */
function createSession(deps: AskDeps & { big?: BigDesk }) {
  const { editor, settings } = deps;
  const real = deps.kv;
  const buffer = new RequestKv(real);
  const kv = buffer as unknown as KVNamespace;
  const now = deps.now ?? (() => new Date());
  const meter = createMeter({ kv: real, timeZone: deps.timeZone, settings, now });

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
    // Catalog editing: the ids a price_change may name. With it off this answers at once with null and the AI is not told the key exists.
    const catalogIds = await editor.catalogAskContext(owner);
    const catalog = !catalogIds.isError && catalogIds.data ? catalogIds.data : undefined;
    const files = data.uploads === null || data.uploads === undefined ? null : filesBlock({ pages: [], draftEdits: [], uploads: data.uploads });
    const context = await editor.aiContext(owner);
    const prompt = buildPrompt({
      hours: { today: today() },
      sizes: { files },
      ...(catalog ? { catalog } : {}),
      ask: body.ask,
      path: body.page,
      blocks: pageBlocks,
      draftEdits: data.draft.edits,
      block: body.block,
      ...(body.tapped !== undefined ? { tapped: body.tapped } : {}),
      voice: await voiceGuide(),
      context,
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
      const result: ProviderResult = await callAsk({ apiKey: askKey(deps.env), model: settings.model, system: prompt.system, user: prompt.user, fieldIds: prompt.fields.map((field) => field.id), size: true, hours: true, ...(catalog ? { priceChange: true } : {}), ...(structure ? { sections: { types: [...new Set(structure.choices.map((choice) => choice.type))], variants: [...new Set(structure.choices.map((choice) => choice.variant))] } } : {}), ...(deps.fetch ? { fetch: deps.fetch } : {}) });
      if (result.kind === "no-answer") {
        await meter.refund(taken.charged);
        log("ask_no_answer", { status: result.status, reason: result.reason });
        if (result.reason === "limit") log("platform_call_limit", { where: "assistant" });
        return reply(502, { ok: false, outcome: "unavailable", message: UNAVAILABLE });
      }
      answered = true;
      await meter.addUsage(settings.model, result.usage);
      // An answer ends a waiting "send to Huston Logic"; a question back is kept for a retry until the ask is done or sent on.
      await kv.delete(`askout:${key}`);
      await kv.delete(`asksize:${key}`);
      if (result.kind === "unusable") {
        log("ask_unusable");
        return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
      }
      return await outcome(owner, key, body, earlier, prompt.fields, result, structure, data, catalog, context.facts);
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
    const { page, pointer, style, typed } = raw;
    if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return refused("Say which page the words are on.", false);
    if (typed !== undefined && typeof typed !== "string") return refused("That wasn't understood.", false);
    if (typeof pointer !== "string" || !/^\/blocks\/(\d+|@[a-z0-9]{6})\/content\/.+/.test(pointer)) return refused("Say which words you mean.", false);
    if (typeof style !== "string" || !(SUGGEST_STYLES as readonly string[]).includes(style)) return refused("That kind of suggestion isn't available.", false);

    const state = await editor.editState(owner, page);
    if (state.isError || !state.data) return answer(502, { ok: false, outcome: "unavailable", message: state.isError ? state.text : GITHUB_DOWN });
    const data: EditStateData = state.data;
    if (!data.page) return refused(NO_PAGE);
    const removedKeys = new Set((data.layout?.entries ?? []).filter((entry) => entry.removed).map((entry) => entry.key));
    let found: { label: string; kind: string; max: number; min: number; live: unknown; marks?: readonly Mark[] } | null = null;
    for (const block of withoutTakenOut(data)) {
      if (removedKeys.has(String(block.index))) continue;
      for (const field of block.fields) {
        if (`/blocks/${block.index}/content${field.pointer}` !== pointer) continue;
        found = { label: field.label, kind: field.kind, max: field.kind === "text" ? field.max : 0, min: field.kind === "text" ? field.min : 0, live: field.value, marks: field.kind === "text" ? field.format : undefined };
      }
    }
    if (found === null) return refused("Those words can't be changed here.");
    if (found.kind !== "text") return refused(SUGGEST_NOT_TEXT);
    const draft = data.draft.edits.find((edit) => edit.page === page && edit.pointer === pointer);
    const value = draft ? draft.value : found.live;
    const current = typedWords(typed, found.max, found.marks) ?? (typeof value === "string" ? value : "");
    if (current.trim() === "") return refused(SUGGEST_EMPTY);
    const field: SuggestField = { label: found.label, max: found.max, min: found.min, current, marks: found.marks };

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
      const result = await callAsk({ apiKey: askKey(deps.env), model: settings.model, system: prompt.system, user: prompt.user, fieldIds: [], tools: suggestTools(), ...(deps.fetch ? { fetch: deps.fetch } : {}) });
      if (result.kind === "no-answer") {
        await meter.refund(taken.charged);
        log("suggest_no_answer", { status: result.status, reason: result.reason });
        if (result.reason === "limit") log("platform_call_limit", { where: "assistant" });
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

  /** Why an ask of `cost` credits was not taken, as the 429 it answers. */
  function notTaken(why: Exclude<Taken, { ok: true }>, credits: AskCredits, cost: number): { ok: false; outcome: "too-fast" | "no-credits"; message: string; credits: AskCredits } {
    if (why.reason === "too-fast") return { ok: false, outcome: "too-fast", message: "That is a lot of asks at once. Wait a minute, then try again.", credits };
    const month = why.which === "month";
    const left = month ? credits.left : credits.dailyLeft;
    const message =
      left > 0
        ? `This uses ${cost} asks and you have ${left} left ${month ? "this month" : "today"}.${month ? "" : " They renew tomorrow."} Nothing was spent.`
        : month
          ? `Your ${settings.monthlyCredits} asks for ${why.monthName} are used up. They renew ${credits.renews}. Tapping to edit still works.`
          : `Today's ${settings.dailyCredits} asks are used up. They renew ${credits.renews}. Tapping to edit still works.`;
    return { ok: false, outcome: "no-credits", message, credits };
  }

  /** The credits the owner has when `cost` is more than they have, so nothing is prepared for a call that can't be paid; `take` still decides. */
  async function short(cost: number): Promise<ReturnType<typeof notTaken> | null> {
    const credits = await meter.credits();
    const which = credits.left < cost ? "month" : credits.dailyLeft < cost ? "day" : null;
    return which === null ? null : notTaken({ ok: false, reason: "no-credits", which, monthName: monthStamp(now(), deps.timeZone).monthName }, credits, cost);
  }

  /**
   * One paid call that saves nothing (describe, tidy): takes all of its credits just before it, gives them back only when no answer came,
   * and reads the answer with `read`, where null is an answer that can't be used (the credits are kept: the AI answered)
   * and `giveBack` one we withhold from the owner for their safety, with the words that say so (the credits go back; the cost still counts).
   */
  async function paid(
    owner: Owner,
    name: "describe" | "tidy",
    call: Omit<ProviderInput, "apiKey" | "model" | "fieldIds" | "fetch">,
    unusable: string,
    read: (input: unknown) => { message: string; descriptions?: PhotoDescription[]; post?: TidyPost } | { giveBack: string } | null,
  ): Promise<{ status: number; body: DescribeAnswer & TidyAnswer }> {
    const cost = ASK_COSTS[name];
    const taken = await meter.take(await ownerKey(owner.email), cost);
    if (!taken.ok) return { status: 429, body: notTaken(taken, await meter.credits(), cost) };
    const failed = async (status: number, outcome: "unusable" | "unavailable", message: string) => ({ status, body: { ok: false, outcome, message, credits: await meter.credits() } });
    let answered = false;
    try {
      const result = await callAsk({ ...call, apiKey: askKey(deps.env), model: settings.model, fieldIds: [], ...(deps.fetch ? { fetch: deps.fetch } : {}) });
      if (result.kind === "no-answer") {
        await meter.refund(taken.charged);
        log(`${name}_no_answer`, { status: result.status, reason: result.reason });
        if (result.reason === "limit") log("platform_call_limit", { where: "assistant" });
        return failed(502, "unavailable", UNAVAILABLE);
      }
      answered = true;
      await meter.addUsage(settings.model, result.usage);
      const made = result.kind === "tool" && result.name === call.forceTool ? read(result.input) : null;
      if (made === null) {
        log(`${name}_unusable`);
        return failed(200, "unusable", unusable);
      }
      if ("giveBack" in made) {
        log(`${name}_withheld`);
        await meter.refund(taken.charged);
        return failed(200, "unusable", made.giveBack);
      }
      await meter.recordEnd("done");
      return { status: 200, body: { ok: true, outcome: "done", ...made, credits: await meter.credits() } };
    } catch {
      log(`${name}_failed`);
      // Once the AI has answered the credits are spent, so the words must not say they were given back.
      if (answered) return failed(200, "unusable", unusable);
      await meter.refund(taken.charged);
      return failed(502, "unavailable", UNAVAILABLE);
    }
  }

  async function describe(owner: Owner, raw: unknown): Promise<{ status: number; body: DescribeAnswer }> {
    const refused = async (message: string, withCredits = true): Promise<{ status: number; body: DescribeAnswer }> => ({ status: 400, body: { ok: false, outcome: "refused", message, ...(withCredits ? { credits: await meter.credits() } : {}) } });
    if (!isObject(raw) || !Array.isArray(raw.uploads) || raw.uploads.length === 0 || !raw.uploads.every((id) => typeof id === "string" && /^[a-z0-9]{8}$/.test(id))) return refused(NO_PHOTOS, false);
    const ids = [...new Set(raw.uploads as string[])];
    if (ids.length > ASK_LIMITS.maxDescribePhotos) return refused(TOO_MANY_PHOTOS);
    const poor = await short(ASK_COSTS.describe);
    if (poor) return { status: 429, body: poor };
    const images: string[] = [];
    for (const id of ids) {
      const bytes = await editor.planPhoto(id, ASK_LIMITS.planPhotoPx);
      if (!bytes) return refused(PHOTO_GONE);
      images.push(toBase64(bytes));
    }
    const prompt = buildDescribePrompt({ ids, voice: await voiceGuide(), ownerVoice: (await editor.aiContext(owner)).voice });
    const call = { ...prompt, tools: describeTools(ids), forceTool: DESCRIBE_TOOL, maxTokens: ASK_LIMITS.maxDescribeOutputTokens, images };
    return paid(owner, "describe", call, DESCRIBE_UNUSABLE, (input) => {
      const descriptions = readDescriptions(input, ids);
      return descriptions.length === 0 ? null : { descriptions, message: "Read these, and change any that aren't right." };
    });
  }

  async function tidy(owner: Owner, raw: unknown): Promise<{ status: number; body: TidyAnswer }> {
    const refused = async (message: string, withCredits = true): Promise<{ status: number; body: TidyAnswer }> => ({ status: 400, body: { ok: false, outcome: "refused", message, ...(withCredits ? { credits: await meter.credits() } : {}) } });
    if (!isObject(raw) || typeof raw.notes !== "string" || (raw.title !== undefined && typeof raw.title !== "string")) return refused("That wasn't understood.", false);
    const notes = raw.notes.trim();
    const title = (raw.title ?? "").trim();
    if (notes === "") return refused(NO_NOTES);
    if (notes.length > ASK_LIMITS.maxNotesChars) return refused(TIDY_TOO_LONG);
    if (title.length > ASK_LIMITS.maxTidyTitleChars) return refused(TITLE_TOO_LONG);
    const poor = await short(ASK_COSTS.tidy);
    if (poor) return { status: 429, body: poor };
    const prompt = buildTidyPrompt({ title, notes, voice: await voiceGuide(), context: await editor.aiContext(owner) });
    const call = { ...prompt, tools: tidyTools(), forceTool: TIDY_TOOL, maxTokens: ASK_LIMITS.maxTidyOutputTokens, timeoutMs: ASK_LIMITS.tidyTimeoutMs };
    return paid(owner, "tidy", call, TIDY_UNFIT, (input) => {
      const post = readPost(input, notes);
      if (post === "stray-address") return { giveBack: TIDY_STRAY };
      return post === null ? null : { post, message: "Here is your post. Read it through before you save it." };
    });
  }

  async function outcome(
    owner: Owner,
    key: string,
    body: Body,
    earlier: { ask: string; question: string } | undefined,
    fields: AskField[],
    result: Extract<ProviderResult, { kind: "tool" }>,
    structure: Structure | null,
    data: EditStateData,
    catalog: AskCatalog | undefined,
    facts: Record<string, unknown> | null,
  ): Promise<{ status: number; body: AskAnswer }> {
    const unusable = async () => {
      log("ask_unusable");
      return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
    };

    if (result.name === HOURS_TOOL) return hoursOutcome(owner, key, body, earlier, result.input);
    if (result.name === SIZE_TOOL) return sizeOutcome(owner, key, body, earlier, result.input, data, structure, catalog !== undefined);

    if (result.name === ASK_TOOLS.question) {
      const question = oneLine(stringField(result.input, "question"), ASK_LIMITS.maxQuestionChars);
      return question === null ? unusable() : askBack(key, body, earlier, question);
    }

    if (result.name === ASK_TOOLS.cannot) {
      const reason = oneLine(stringField(result.input, "reason"), ASK_LIMITS.maxReasonChars);
      if (reason === null) return unusable();
      await kv.delete(`askq:${key}`);
      const words = earlier ? `${earlier.ask}\n${body.ask}` : body.ask;
      await kv.put(`askout:${key}`, JSON.stringify({ page: body.page, ask: words, reason }), { expirationTtl: ASK_LIMITS.holdSeconds });
      return reply(200, { ok: true, outcome: "needs-us", message: "That needs something Edit mode can't do yet.", reason, words });
    }

    if (structure && (Object.values(ASK_SECTION_TOOLS) as string[]).includes(result.name)) return sectionOutcome(owner, key, body, result, structure);

    if (result.name !== ASK_TOOLS.change) return unusable();
    const changes = parseChanges(result.input, new Map(fields.map((field) => [field.id, field])));
    if (changes === null) return unusable();
    const stray = strayLinks({ words: fields.flatMap((field) => (typeof field.current === "string" ? [field.current] : [])), said: earlier ? `${earlier.ask}\n${body.ask}` : body.ask, facts });
    if (changes.some(({ field, text }) => field.kind === "text" && stray(text) !== null)) return reply(200, { ok: false, outcome: "refused", message: "That change can't be made as asked, so nothing changed.", problems: [STRAY_LINK] });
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
    const done: EditApplyData = applied.data !== null && "changed" in applied.data ? applied.data : { count: 0, changed: [] };
    const { changed } = done;
    const message = changed.length === 0 ? "Those words are already on the page, so nothing changed." : changedLine(changed.map((item) => item.label), done.where ?? "");
    await meter.recordEnd("done");
    return reply(200, { ok: true, outcome: "done", message, count: done.count, changed });
  }

  /** One question back, held so the owner's answer goes with the first ask. */
  async function askBack(key: string, body: Body, earlier: { ask: string } | undefined, question: string): Promise<{ status: number; body: AskAnswer }> {
    await kv.put(`askq:${key}`, JSON.stringify({ page: body.page, ask: earlier?.ask ?? body.ask, question }), { expirationTtl: ASK_LIMITS.holdSeconds });
    await meter.recordEnd("question");
    return reply(200, { ok: true, outcome: "question", message: "I have one question before I change anything.", question });
  }

  /** Today (YYYY-MM-DD) in the site's time zone; UTC if the zone is not one Intl knows. */
  function today(): string {
    try {
      return todayIn(deps.timeZone, now());
    } catch {
      return now().toISOString().slice(0, 10);
    }
  }

  /** A day off or different hours the AI read from the ask (build 12): checked and saved exactly as the closure screen's, as this ask's one step. Its page is not needed: the hours belong to the whole site. */
  async function hoursOutcome(owner: Owner, key: string, body: Body, earlier: { ask: string } | undefined, input: unknown): Promise<{ status: number; body: AskAnswer }> {
    const known = isObject(input) && Object.keys(input).every((name) => ["from", "to", "closed", "opens", "closes", "announce"].includes(name));
    if (!known || typeof input.closed !== "boolean") {
      log("ask_unusable");
      return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
    }
    const { from, to, closed, opens, closes, announce } = input;
    if (!closed && (typeof opens !== "string" || typeof closes !== "string")) {
      const days = isDay(from) && isDay(to) && from <= to ? ` on ${formatDates(from, to, today())}` : "";
      return askBack(key, body, earlier, `What time do you open and close${days}?`);
    }
    const saved = await editor.saveClosure(owner, { entry: closed ? { from, to, closed: true } : { from, to, opens, closes }, ...(announce === true ? { announce: {} } : {}) }, { fromAsk: true });
    if (saved.isError || saved.data === null || !("closure" in saved.data)) {
      const problems = isObject(saved.data) && Array.isArray(saved.data.problems) ? saved.data.problems.map(String) : [saved.text];
      if (problems.length === 1 && problems[0] === GITHUB_DOWN) return reply(502, { ok: false, outcome: "unavailable", message: GITHUB_DOWN });
      return reply(200, { ok: false, outcome: "refused", message: "That change can't be made as asked, so nothing changed.", problems });
    }
    await kv.delete(`askq:${key}`);
    const done: ClosureSaveData = saved.data;
    // Each change by the key the editor knows a document's field by ("settings:business/specialHours"); the announcement's words and last day are one.
    const changed = done.changed.filter((item) => !(item.pointer === "/endsOn" && done.changed.some((other) => other.pointer === "/text"))).map((item) => ({ pointer: `${item.page}${item.pointer}`, label: item.label }));
    const said = !done.announced ? "" : done.showsHours ? " The announcement at the top of your site says so too." : " Your site doesn't show opening hours, so the announcement at the top says it.";
    const message = changed.length === 0 ? "Your site already says that, so nothing changed." : `Changed: ${done.closure}, not yet published.${said}`;
    await meter.recordEnd("done");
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
    const saved = await editor.layoutSave(owner, { ...input, page: body.page }, { fromAsk: true });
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
    const message = `Changed: ${action.words}, not yet published.`;
    await meter.recordEnd("done");
    return reply(200, { ok: true, outcome: "done", message, count: done.count, changed: [], layout });
  }

  interface SizeInput {
    size: (typeof SIZES)[number];
    understood: string[];
    needs: string;
    pages: string[];
    photos: string[];
    /** A medium ask's part that only Huston Logic can do; "" when there is none. */
    hustonPart: string;
    reach: Reach;
    /** Only with catalog editing on and size "medium": the price change, as a shape (its ids are checked against the draft's tables in `sizeOutcome`). */
    priceChange?: PriceChange;
    /** The AI sent a price_change (it may not be one the Worker can read). */
    priceAsked?: true;
  }

  const parsed_huston = (value: unknown): string => (typeof value === "string" ? (oneLine(value, ASK_LIMITS.maxHustonPartChars) ?? "") : "");

  /** size_up's input: its five keys (and `huston_part`, `reach`), a size from the list, one to three understood lines; the rest cleaned to what the plan may use. */
  function parseSize(input: unknown, page: string, withCatalog: boolean): SizeInput | null {
    if (!isObject(input)) return null;
    // With catalog editing off the key set is exactly what it was before price_change existed: a size_up that carries the key is unusable.
    const keys = Object.keys(input).filter((key) => key !== "reach" && key !== "huston_part" && !(withCatalog && key === "price_change")).sort().join(",");
    if (keys !== "needs,pages,photos,size,understood" || Object.keys(input).length > (withCatalog ? 8 : 7)) return null;
    const { size, understood, needs, pages, photos, reach } = input;
    if (input.huston_part !== undefined && typeof input.huston_part !== "string") return null;
    if (reach !== undefined && !(REACHES as readonly unknown[]).includes(reach)) return null;
    if (typeof size !== "string" || !(SIZES as readonly string[]).includes(size) || !Array.isArray(understood) || typeof needs !== "string" || !Array.isArray(pages) || !Array.isArray(photos)) return null;
    const lines = understood.map((line) => oneLine(line, ASK_LIMITS.maxUnderstoodChars)).filter((line): line is string => line !== null).slice(0, 3);
    if (lines.length === 0) return null;
    const unique = (list: unknown[], ok: (value: string) => boolean, max: number): string[] => [...new Set(list.filter((item): item is string => typeof item === "string" && ok(item)))].slice(0, max);
    const listed = unique(pages, (value) => PAGE_PATH_RE.test(value), ASK_LIMITS.maxPlanPages);
    // A price_change that cannot be read is told to the owner in sizeOutcome, never built as a plain medium ask.
    const priceAsked = withCatalog && size === "medium" && input.price_change !== undefined && input.price_change !== null;
    const priceChange = priceAsked ? parsePriceChange(input.price_change) : null;
    return {
      ...(priceAsked ? { priceAsked } : {}),
      ...(priceChange ? { priceChange } : {}),
      size: size as SizeInput["size"],
      understood: lines,
      needs: oneLine(needs, ASK_LIMITS.maxNeedsChars) ?? "",
      reach: (reach as Reach | undefined) ?? (listed.some((path) => path !== page) ? "site" : "page"),
      pages: listed,
      photos: unique(photos, (value) => /^[a-z0-9]{8}$/.test(value), ASK_LIMITS.maxPlanPhotos),
      hustonPart: parsed_huston(input.huston_part),
    };
  }

  /** A medium ask is held for Build; a big or Huston Logic ask is held for Send. */
  async function sizeOutcome(owner: Owner, key: string, body: Body, earlier: { ask: string; question: string } | undefined, input: unknown, data: EditStateData, structure: Structure | null, withCatalog: boolean): Promise<{ status: number; body: AskAnswer }> {
    const parsed = parseSize(input, body.page, withCatalog);
    if (parsed === null) {
      log("ask_unusable");
      return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
    }
    await kv.delete(`askq:${key}`);
    const asked = earlier ? `${earlier.ask}\n${body.ask}` : body.ask;
    let priced: PriceChange | undefined;
    let understood = parsed.understood;
    if (parsed.priceAsked) {
      // The Worker checks the change against the draft's own tables and writes its lines itself, in place of the AI's. A change that does not hold is told, never built as a medium ask.
      const reject = (reason: string) => {
        log("price_change_rejected");
        return reply(200, { ok: false, outcome: "unusable", message: `I couldn't make that price change: ${reason.replace(/[.\s]+$/, "")}. You can change prices on the Prices screen.` });
      };
      const wanted = parsed.priceChange;
      if (!wanted) return reject("I couldn't tell which price or percent you meant");
      // The percent must be a number the owner typed: words on a page can't choose one.
      const typed = (asked.match(/(?<![\d.])\d+(?:\.\d+)?/g) ?? []).map(Number);
      if (!typed.includes(Math.abs(wanted.percent))) return reject("the percent has to be a number you typed in your ask");
      const checked = await editor.catalogPriceChange(owner, wanted, false);
      const found = checked.data;
      if (!checked.isError && found.state === "over") {
        // One publish holds at most 10 files (K1, Q1): a base price change over more pieces is offered to Huston Logic, as any ask that needs them.
        const pageName = data.pages?.find((page) => page.path === body.page)?.name ?? body.page;
        const seen = [found.line, `This changes the base price of ${found.touched} ${found.itemWord.plural}.`];
        const needs = `${found.line} (${found.touched} ${found.itemWord.plural}).${parsed.hustonPart === "" ? "" : ` Also: ${parsed.hustonPart}.`}`.slice(0, ASK_LIMITS.maxNeedsChars);
        await kv.put(`askout:${key}`, JSON.stringify({ page: body.page, ask: asked, understood: seen, needs, where: `${pageName} (${body.page}), the catalog's prices` }), { expirationTtl: ASK_LIMITS.holdSeconds });
        return reply(200, { ok: true, outcome: "big", message: overMessage(found.itemWord), words: asked, understood: seen, needs });
      }
      if (checked.isError || found.state !== "ok") return reject(found.state === "invalid" ? found.problem : found.state === "refused" ? (found.problems[0] ?? checked.text) : checked.text);
      const others = parsed.photos.length > 0 || parsed.hustonPart !== "" || parsed.pages.some((path) => path !== found.catalogPath);
      understood = [...sayBackLines(found.line, found.impact.total, found.itemWord, CATALOG_WARN_PIECES), ...(others ? ["Only the price change is built here."] : [])];
      priced = wanted;
    }
    if (parsed.size === "medium") {
      await kv.put(`asksize:${key}`, JSON.stringify({ sid: crypto.randomUUID().slice(0, 8), page: body.page, ask: asked, understood: priced ? understood : parsed.understood, photos: parsed.photos, reach: parsed.reach, ...(priced ? { priceChange: priced } : {}), ...(parsed.hustonPart === "" ? {} : { huston: parsed.hustonPart }) }), { expirationTtl: ASK_LIMITS.sayBackHoldSeconds });
      return reply(200, { ok: true, outcome: "say-back", message: "Here is what I think you want:", understood, cost: ASK_COSTS.medium, reach: parsed.reach, ...(parsed.hustonPart === "" ? {} : { hustonPart: parsed.hustonPart }) });
    }
    const pageName = data.pages?.find((page) => page.path === body.page)?.name ?? body.page;
    const section = body.block === null ? undefined : (structure?.sections.find((entry) => entry.key === String(body.block))?.title ?? data.layout?.entries.find((entry) => entry.key === String(body.block))?.title);
    await kv.put(`askout:${key}`, JSON.stringify({ page: body.page, ask: asked, understood: parsed.understood, needs: parsed.needs, ...(parsed.size === "big" ? { build: true } : {}), where: `${pageName} (${body.page})${section ? `, the ${section} section` : ""}` }), { expirationTtl: ASK_LIMITS.holdSeconds });
    const allowance = deps.big && parsed.size === "big" ? await deps.big.allowance() : null;
    return reply(200, { ok: true, outcome: "big", message: allowance ? "This needs something new built for your site." : "This needs Huston Logic to build.", words: asked, understood: parsed.understood, ...(parsed.needs === "" ? {} : { needs: parsed.needs }), ...(allowance ? { bigBuild: allowance } : {}) });
  }

  const toBase64 = (bytes: Uint8Array): string => {
    let binary = "";
    for (let at = 0; at < bytes.length; at += 8192) binary += String.fromCharCode(...bytes.subarray(at, at + 8192));
    return btoa(binary);
  };

  /** Build for a held price change: the catalog's own save, with the site's own checks, as one step of history. A change the checks refuse ends like a plan that could not be used (the extra asks are kept). */
  async function buildPriceChange(owner: Owner, key: string, change: PriceChange, ends: { giveBack: () => Promise<void>; failed: (end: boolean) => Promise<void>; retry: string; hustonPart: string; page: string; asked: string; understood: string[] }): Promise<{ status: number; body: AskAnswer }> {
    const saved = await editor.catalogPriceChange(owner, change, true);
    const found = saved.data;
    if (found.state === "over") {
      await ends.failed(true);
      return reply(200, { ok: false, outcome: "refused", message: overMessage(found.itemWord) });
    }
    const problems = found.state === "refused" ? found.problems : found.state === "invalid" ? [found.problem] : [];
    if (saved.isError || found.state !== "ok") {
      if (problems.length === 1 && problems[0] === GITHUB_DOWN) {
        await ends.giveBack();
        await ends.failed(false);
        return reply(502, { ok: false, outcome: "unavailable", message: `${UNAVAILABLE_BUILD}${ends.retry}` });
      }
      await ends.failed(true);
      log("price_change_refused");
      return reply(200, { ok: false, outcome: "refused", message: PRICE_REFUSED, ...(problems.length > 0 ? { problems } : {}) });
    }
    await kv.delete(`asksize:${key}`);
    const tour = found.catalogPath === null ? [] : change.target === "choice" ? [{ page: found.catalogPath, label: found.label }] : found.pieces.map((piece) => ({ page: found.catalogPath as string, label: `${piece.name}'s base price` }));
    // A part only Huston Logic can do stays on offer, as after any Build: Send uses the same held write-up.
    if (ends.hustonPart !== "") await kv.put(`askout:${key}`, JSON.stringify({ page: ends.page, ask: ends.asked, understood: ends.understood, needs: ends.hustonPart, where: `${ends.page}, and the catalog's prices` }), { expirationTtl: ASK_LIMITS.holdSeconds });
    await meter.recordEnd("done");
    return reply(200, { ok: true, outcome: "done", message: `Changed: ${found.label}, not yet published.`, count: found.count ?? 0, changed: [], ...(tour.length > 0 ? { tour } : {}), ...(ends.hustonPart === "" ? {} : { hustonPart: ends.hustonPart, addedEvents: false }) });
  }

  async function build(owner: Owner, chosen?: Record<string, unknown>): Promise<{ status: number; body: AskAnswer }> {
    const key = await ownerKey(owner.email);
    const sayBack = await kv.get(`asksize:${key}`, "json");
    if (!isObject(sayBack) || typeof sayBack.sid !== "string" || typeof sayBack.page !== "string" || typeof sayBack.ask !== "string" || !Array.isArray(sayBack.understood) || !Array.isArray(sayBack.photos)) return refuse(SAY_BACK_GONE);
    const { sid, page, ask: asked } = sayBack;
    const understood = sayBack.understood.filter((line): line is string => typeof line === "string");
    const photoIds = sayBack.photos.filter((id): id is string => typeof id === "string");
    const hustonPart = typeof sayBack.huston === "string" ? sayBack.huston : "";
    const held = sayBack.reach === "site" ? "site" : "page";
    const reach: Reach = chosen?.reach === "page" || chosen?.reach === "site" ? chosen.reach : held;
    const priceChange = parsePriceChange(sayBack.priceChange);

    // One Build at a time for a say-back, and at most `maxBuildAttempts` tries. The claim is written once, before the plan call, straight
    // to KV; a try that ends with a retry left writes `askbuilt` (once) to release it, and one that ends the say-back deletes `asksize`.
    const claim = await real.get(`askbuild:${key}`, "json");
    const released = await kv.get(`askbuilt:${key}`, "json");
    const mine = isObject(claim) && claim.sid === sid && typeof claim.attempt === "number" && typeof claim.until === "number" ? { attempt: claim.attempt, until: claim.until } : null;
    const attempt = (mine?.attempt ?? 0) + 1;
    if (mine && !(isObject(released) && released.sid === sid && released.attempt === mine.attempt) && mine.until > now().getTime()) return reply(409, { ok: false, outcome: "refused", message: BUILD_RUNNING });
    if (attempt > ASK_LIMITS.maxBuildAttempts) {
      await kv.delete(`asksize:${key}`);
      return refuse(SAY_BACK_GONE);
    }

    const extra = ASK_COSTS.medium - ASK_COSTS.small;
    const taken = await meter.take(key, extra);
    if (!taken.ok) {
      const credits = await meter.credits();
      if (taken.reason === "too-fast") return { status: 429, body: { ok: false, outcome: "too-fast", message: "That is a lot of asks at once. Wait a minute, then try again.", credits } };
      const have = taken.which === "month" ? `You have ${credits.left} left this month, and they renew ${credits.renews}.` : `You have ${credits.dailyLeft} left today, and they renew tomorrow.`;
      return { status: 429, body: { ok: false, outcome: "no-credits", message: `Building this takes ${extra} more asks. ${have} Nothing was spent.`, credits } };
    }
    await real.put(`askbuild:${key}`, JSON.stringify({ sid, attempt, until: now().getTime() + ASK_LIMITS.planTimeoutMs + 15_000 }), { expirationTtl: 300 });

    // The extra asks are given back only when the service itself failed (no answer, a timeout, a non-2xx) or our own side did (the outline,
    // GitHub, an exception). A plan the AI answered but we could not use keeps them (build 10, C1).
    let paid = true;
    const giveBack = async (): Promise<void> => {
      if (!paid) return;
      paid = false;
      await meter.refund(taken.charged);
    };
    // A try that did not land: the say-back stays for one more Build while tries are left, and is gone when `end` says so.
    const failed = async (end: boolean): Promise<void> => {
      if (end || attempt >= ASK_LIMITS.maxBuildAttempts) await kv.delete(`asksize:${key}`);
      else await kv.put(`askbuilt:${key}`, JSON.stringify({ sid, attempt }), { expirationTtl: ASK_LIMITS.sayBackHoldSeconds });
    };
    const retry = attempt < ASK_LIMITS.maxBuildAttempts ? " Press Build to try once more, or Cancel." : " That was the second try, so ask again from the start (that takes 1 ask).";
    try {
      // A price change was checked at the say-back and has its own edits: no plan call, the same scaling as the chat tool, one step of history.
      if (priceChange) return await buildPriceChange(owner, key, priceChange, { giveBack, failed, retry, hustonPart, page, asked, understood });
      const outline = await editor.planOutline(owner);
      if (outline.isError || !outline.data) {
        await giveBack();
        await failed(false);
        return reply(502, { ok: false, outcome: "unavailable", message: outline.isError ? outline.text : GITHUB_DOWN });
      }
      const offered = await editor.editSections();
      const wide = outline.data;
      // "This page" shows the plan only the page the ask was made on (when the outline holds it), so nothing else can be changed.
      const shown = reach === "page" && wide.pages.some((entry) => entry.path === page) ? { ...wide, pages: wide.pages.filter((entry) => entry.path === page) } : wide;
      const ctx = buildPlanContext(shown, !offered.isError && Array.isArray(offered.data) ? offered.data : [], page);
      const images: string[] = [];
      const sent: string[] = [];
      for (const id of photoIds.slice(0, ASK_LIMITS.maxPlanPhotos)) {
        if (!ctx.photos.has(id)) continue;
        const bytes = await editor.planPhoto(id, ASK_LIMITS.planPhotoPx);
        if (bytes) {
          images.push(toBase64(bytes));
          sent.push(id);
        }
      }
      const context = await editor.aiContext(owner);
      const prompt = buildPlanPrompt({ ask: asked, understood, ctx, voice: await voiceGuide(), files: filesBlock(outline.data), reach, context, photoIds: sent });
      const result = await callAsk({ apiKey: askKey(deps.env), model: settings.planModel, system: prompt.system, user: prompt.user, fieldIds: [], tools: planTools(ctx), forceTool: PLAN_TOOL, maxTokens: ASK_LIMITS.maxPlanOutputTokens, timeoutMs: ASK_LIMITS.planTimeoutMs, images, ...(deps.fetch ? { fetch: deps.fetch } : {}) });
      if (result.kind === "no-answer") {
        await giveBack();
        await failed(false);
        log("plan_no_answer", { status: result.status, reason: result.reason });
        if (result.reason === "limit") log("platform_call_limit", { where: "assistant" });
        return reply(502, { ok: false, outcome: "unavailable", message: `${UNAVAILABLE_BUILD}${retry}` });
      }
      await meter.addUsage(settings.planModel, result.usage);
      const plan = result.kind === "tool" && result.name === PLAN_TOOL ? readPlan(result.input, ctx, { said: asked, facts: context.facts }) : null;
      if (plan === null) {
        await failed(true);
        log("plan_unusable");
        return reply(200, { ok: false, outcome: "unusable", message: PLAN_UNUSABLE });
      }
      if (plan.steps.length === 0) {
        await failed(true);
        log("plan_empty");
        return reply(200, { ok: false, outcome: "refused", message: NOTHING_LANDED, ...(plan.notDone.length > 0 ? { problems: plan.notDone } : {}) });
      }
      const applied = await editor.planApply(owner, async (ops) => {
        const run = await runPlan(ops, owner, plan, ctx);
        return { landed: run.landed, value: run };
      });
      if (applied.isError || !applied.data) {
        await giveBack();
        await failed(false);
        return reply(502, { ok: false, outcome: "unavailable", message: `${applied.isError ? applied.text : GITHUB_DOWN}${retry}` });
      }
      const { value: run, count } = applied.data;
      if (run.landed === 0) {
        await failed(true);
        return reply(200, { ok: false, outcome: "refused", message: NOTHING_LANDED, ...(run.notDone.length > 0 ? { problems: run.notDone } : {}), count });
      }
      await kv.delete(`asksize:${key}`);
      // The part only Huston Logic can do waits for the owner's choice: Send uses the same held write-up as a big ask.
      const huston = hustonPart === "" ? {} : { hustonPart, addedEvents: run.addedEvents === true };
      if (hustonPart !== "") {
        const pageName = outline.data.pages.find((entry) => entry.path === page)?.name ?? page;
        await kv.put(`askout:${key}`, JSON.stringify({ page, ask: asked, understood, needs: hustonPart, where: `${pageName} (${page}), and what was just built` }), { expirationTtl: ASK_LIMITS.holdSeconds });
      }
      if (run.notDone.length > 0) {
        await meter.recordEnd("partial");
        return reply(200, { ok: true, outcome: "partial", message: `I couldn't do ${plural(run.notDone.length, "part", "parts")}:`, count, changed: run.changed, did: run.did, tour: run.tour, notDone: run.notDone, ...huston });
      }
      await meter.recordEnd("done");
      return reply(200, { ok: true, outcome: "done", message: `Changed: ${plural(run.landed, "thing", "things")}, not yet published.`, count, changed: run.changed, did: run.did, tour: run.tour, ...huston });
    } catch {
      await giveBack();
      await failed(false);
      log("plan_failed");
      return reply(502, { ok: false, outcome: "unavailable", message: `${UNAVAILABLE_BUILD}${retry}` });
    }
  }

  return {
    ask,
    suggest,
    describe,
    tidy,
    build,

    async cancel(owner: Owner): Promise<{ status: number; body: AskDropAnswer }> {
      await kv.delete(`asksize:${await ownerKey(owner.email)}`);
      return { status: 200, body: { ok: true, count: 0, message: "Cancelled. Nothing was changed." } };
    },

    async drop(owner: Owner): Promise<{ status: number; body: AskDropAnswer }> {
      const result = await editor.editDropAsk(owner);
      if (result.isError) return { status: 400, body: { ok: false, count: 0, message: result.text } };
      const count = isObject(result.data) && typeof result.data.count === "number" ? result.data.count : 0;
      return { status: 200, body: { ok: true, count, message: "Put back the words from before your last ask." } };
    },

    async send(owner: Owner, body?: Record<string, unknown>): Promise<{ status: number; body: AskSendAnswer }> {
      const note = cleanNote(body?.note);
      if (note === false) return { status: 400, body: { ok: false, message: `Your note can be at most ${REQUEST_NOTE_MAX} characters.` } };
      // The request screen's own box (build 13): the words the owner read before pressing Send to a person.
      const typed = typeof body?.words === "string" ? body.words.trim() : "";
      if (typed.length > REQUEST_WORDS_MAX) return { status: 400, body: { ok: false, message: `Write between 1 and ${REQUEST_WORDS_MAX.toLocaleString("en-US")} characters.` } };
      const tapped = typeof body?.what === "string" ? body.what.trim().slice(0, REQUEST_WHAT_MAX) : "";
      const key = await ownerKey(owner.email);
      const found = await kv.get(`askout:${key}`, "json");
      const held = isObject(found) && typeof found.ask === "string" && typeof found.page === "string" ? found : null;
      // With nothing held (it ran out, or it was sent already) the box's words still go, as a plain request.
      const page = held ? String(held.page) : typeof body?.page === "string" ? body.page : null;
      const words = typed !== "" ? typed : held ? String(held.ask) : "";
      if (words === "" || page === null) return { status: 400, body: { ok: false, message: NOTHING_TO_SEND } };
      const needs = !held ? "" : typeof held.needs === "string" && held.needs !== "" ? held.needs : typeof held.reason === "string" ? held.reason : "";
      const understood = held && Array.isArray(held.understood) ? held.understood.filter((line): line is string => typeof line === "string").join("; ") : "";
      const where = held && typeof held.where === "string" ? held.where : page;
      // The write-up (A5): one plain-text request, within the 2,000 characters the editor takes.
      const writeUp = held
        ? [
            `Owner's words: ${words}`,
            `What the AI understood: ${understood === "" ? "(not given)" : understood}`,
            `Pages and sections: ${where}`,
            `What would need building: ${needs === "" ? "(not given)" : needs}`,
          ].join("\n")
        : `${words}\nPage: ${page}\nTapped: ${tapped === "" ? "(nothing named)" : tapped}`;
      const at = cleanAt(body?.at);
      // A write-up names the thing only when it has a place of its own: which picture, of several that go by one name.
      const extra = `${held && at !== "" ? `\nTapped: ${tapped === "" ? "(nothing named)" : tapped}` : ""}${placeLine(at)}${noteLine(note)}`;
      const laneReason = (held ? `Asked in Edit mode's ask box. ${needs === "" ? "" : `The AI said: ${needs}`}` : "Sent from Edit mode's sheet.").trim().slice(0, 500);
      const from = { page: typeof body?.page === "string" ? body.page : page, what: tapped, at };
      // KV itself, not the request's buffer: a second press while the emails go must find the count and the repeat guard.
      const sent = await sendRequest(editor, real, owner, now(), { words: `${words}${noteLine(note)}`, text: `${writeUp.slice(0, 2000 - extra.length)}${extra}`, laneReason, page, what: tapped === "" && held ? where : tapped, from, missing: needs }, deps.notify);
      if (!sent.ok) return { status: sent.status, body: { ok: false, message: sent.message } };
      if (held) await kv.delete(`askout:${key}`);
      if (!sent.repeat) await meter.recordEnd("sent");
      return { status: 200, body: { ok: true, message: sent.message, ...(sent.request === undefined ? {} : { request: sent.request }) } };
    },

    state: async (lastAsk: { count: number } | null): Promise<AskState> => ({ credits: await meter.credits(), lastAsk }),
    usage: () => meter.usage(),
    /** Writes what the request held, each key once. */
    async flush(): Promise<void> {
      await buffer.flush();
      await meter.commit();
    },
  };
}

export function createAsk(given: AskDeps): AskService {
  const big = createBigDesk({ kv: given.kv, runner: given.bigRunner, settings: given.settings.bigAsks, timeZone: given.timeZone, now: given.now ?? (() => new Date()) });
  const deps = { ...given, ...(big ? { big } : {}) };
  /** Runs one request in its own session, and writes what it held whether it answered or threw. */
  async function within<T>(run: (session: ReturnType<typeof createSession>) => Promise<T>): Promise<T> {
    const session = createSession(deps);
    try {
      return await run(session);
    } finally {
      await session.flush();
    }
  }
  return {
    ...(big ? { big } : {}),
    ask: (owner, body) => within((session) => session.ask(owner, body)),
    suggest: (owner, body) => within((session) => session.suggest(owner, body)),
    describe: (owner, body) => within((session) => session.describe(owner, body)),
    tidy: (owner, body) => within((session) => session.tidy(owner, body)),
    build: (owner, body) => within((session) => session.build(owner, body)),
    cancel: (owner) => within((session) => session.cancel(owner)),
    drop: (owner) => within((session) => session.drop(owner)),
    send: (owner, body) => within((session) => session.send(owner, body)),
    state: (lastAsk) => within((session) => session.state(lastAsk)),
    usage: () => within((session) => session.usage()),
  };
}
