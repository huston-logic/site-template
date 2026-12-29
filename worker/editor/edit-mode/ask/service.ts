// The ask box (design A3 to A11; build 13, 5.3): one owner ask in, one outcome out. The AI only proposes steps; steps.ts checks each against this
// request's own map and runs it through the draft method its tap uses, so an ask has no route to publish and none to anything the map does not
// name. The Worker, not the AI, decides what lands at once and what is said back first. Credits are taken before the call and checked in code;
// one ask is one ask however many steps its reply holds, and applying a held one is none.
import type { Mark } from "../../../../src/lib/marks.ts";
import { CANT } from "../../../../src/edit-mode/limits.ts";
import { moreStepsLine } from "../../../../src/edit-mode/limits.ts";
import { changedLine, changedTo } from "../../../../src/edit-mode/step-words.ts";
import { PAGE_PATH_RE } from "../../../../src/blocks/schema.ts";
import { log } from "../../../env.ts";
import { isObject } from "../../json.ts";
import { ownerKey } from "../../owner-id.ts";
import type { Editor, Owner } from "../../types.ts";
import { GITHUB_DOWN } from "../../types.ts";
import { CATALOG_WARN_PIECES, type EditStateData, type PlanOutline } from "../drafts.ts";
import { BASE_PIECES_MAX, parsePriceChange, possessive, sayBackLines, type AskCatalog, type PriceChange } from "../price-change.ts";
import type { RequestNotify } from "../../request-email.ts";
import { cleanAt, cleanNote, noteLine, placeLine, REQUEST_NOTE_MAX, REQUEST_WHAT_MAX, REQUEST_WORDS_MAX, sendRequest } from "../request.ts";
import {
  ASK_COSTS,
  REACHES,
  type Reach,
  ASK_LIMITS,
  SIZE_TOOL,
  SIZES,
  type AskAnswer,
  type AskBlank,
  type LeftButton,
  type LeftPart,
  type AskDropAnswer,
  type AskSendAnswer,
  type AskSettings,
  type AskState,
  type AskThreadAnswer, type RunningAsk,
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
import { createMeter, monthStamp, type Charged, type Taken } from "./meter.ts";
import { madeBefore, type About, type AskMarks, type LandedAsk, type LandedStep } from "./about.ts";
import { aboutOf } from "./about-steps.ts";
import { Thread, answerOf, answeredBy, conversation, cut, isWaiting, newestStep, saidIn, stateOf, type Turn, type TurnPhoto, type TurnView } from "./thread.ts";
import { onlyGiven } from "./given-links.ts";
import { RequestKv } from "./request-kv.ts";
import { buildContext, offerOf, type AskMap, type SectionRef } from "./context.ts";
import { askMessage, askSystem, planMessage, planSystem, type AskContext, type SentPhoto } from "./prompt.ts";
import { callAsk, type ProviderInput } from "./provider.ts";
import { undoneAll } from "./done.ts";
import { blankOf, empties, filled, listed, pageOfStep, timeProblem, touchedBy, readCalls, noRoom, firstGap, restOf, runSteps, withAnswer, type Gap, saidBack, stepLine, upper, type Call, type Run, type Step } from "./steps.ts";
import { buildSuggestPrompt, checkedOptions, suggestTools, typedWords, type SuggestField } from "./suggest.ts";
import { buildTidyPrompt, readPost, tidyTools } from "./tidy.ts";
import { LEAVE_TOOL, QUESTION_TOOL, askTools, inputOf, schemaOf, wholeInput } from "./tools.ts";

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
  /** Keeps the Worker going when the browser leaves before the answer: the change lands and the conversation says so. */
  waitUntil?: (work: Promise<unknown>) => void;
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
  /** Do it, after a say-back with `lines`: applies the held steps, with `body.answer` in the blank. No AI call and no charge. */
  apply(owner: Owner, body?: Record<string, unknown>): Promise<{ status: number; body: AskAnswer }>;
  /** Cancel or Change my ask: forgets the say-back. Nothing was spent beyond the first ask. */
  /** `body.held`: only the say-back with that id. */
  cancel(owner: Owner, body?: Record<string, unknown>): Promise<{ status: number; body: AskDropAnswer }>;
  drop(owner: Owner): Promise<{ status: number; body: AskDropAnswer }>;
  send(owner: Owner, body?: Record<string, unknown>): Promise<{ status: number; body: AskSendAnswer }>;
  /** The state answer's `ask` key; `lastAsk` is what the draft already reported. */
  state(lastAsk: { count: number } | null): Promise<AskState>;
  /** The conversation, oldest first (design 2026-12-29). */
  thread(owner: Owner): Promise<TurnView[]>;
  /** The message still being worked on, if any. */
  running(owner: Owner): Promise<RunningAsk | null>;
  /** Start over: forgets the conversation and lets go of what waits. The draft stays as it is. */
  clear(owner: Owner): Promise<{ status: number; body: AskThreadAnswer }>;
  /** Writes a free command down, after the browser has run it. */
  note(owner: Owner, body: unknown): Promise<{ status: number; body: AskThreadAnswer }>;
  /** Build it for me by a tap on a full list: writes what would be built, in words of our own. No AI and no charge. */
  offer(owner: Owner, body: unknown): Promise<{ status: number; body: AskAnswer }>;
  usage(): Promise<AskUsage>;
}

const UNUSABLE = "I couldn't turn that into a change, so nothing changed. It used one ask. Say which words or which part you mean, or ask for one thing at a time.";
const UNAVAILABLE = "The assistant could not be reached, so nothing changed and no ask was used. Try again in a minute.";
const BROKE = "Something went wrong on our side. Try again: it won't use another ask.";
const RUNNING = "Still working on it.";
const NO_BUILDS = "Nothing new can be built for this site from here. Duplicate this part to get a second one, or send to a person.";
const ELSEWHERE = "That is on another page of your site:";
const NOTHING_TO_SEND = "There is nothing to send. Ask again first.";
const HELD_GONE = "That waited too long, so the page may have changed.";
const HELD_OTHER = "You asked for something else after this, so this was not done.";
const HELD_MOVED = "Your site changed since you asked, so nothing was done.";
const CANCELLED = "Cancelled. Nothing was changed.";
/** Cancel, where a first part was made already. */
const CANCELLED_REST = "Cancelled. The first part stays, and the rest was not made.";
const cancelledLine = (turn: Turn | undefined): string => (turn !== undefined && turn.did.length > 0 ? CANCELLED_REST : CANCELLED);
/** Said when the answer that would have shown the rest was lost. */
const REST_LOST = "The rest is not made yet: ask for it again.";
const NO_TIME = "Pick a time first.";
const NO_WORDS = "Answer the question first.";
const ALREADY = "Your site already says that, so nothing changed.";
const KEPT = "The assistant did answer, so the extra asks are spent.";
const PLAN_UNUSABLE = `I couldn't make a plan for that, so nothing changed. ${KEPT} Ask again from the start (that takes 1 ask).`;
const UNAVAILABLE_BUILD = "The assistant could not be reached, so nothing changed and the extra asks were given back.";
const BUILD_RUNNING = "Your changes are still being built.";
const BUILD_STAYS = "Your changes are still being built, so this can't be stopped. When they are in, Undo takes them back.";
const NOTHING_LANDED = `None of those changes could be made, so nothing changed. ${KEPT} This plan is gone: ask again from the start (that takes 1 ask).`;

const PRICE_REFUSED = "That price change can't be made as asked, so nothing changed. The extra asks are spent. This change is gone: ask again from the start (that takes 1 ask).";

const SUGGEST_UNUSABLE = "The assistant gave no words that fit here, so nothing changed. Try again, or type the words yourself.";
const SUGGEST_NOT_TEXT = "Only words can get suggestions. Tap the words you mean.";
const SUGGEST_EMPTY = "There are no words here yet, so there is nothing to make shorter or friendlier. Type some first.";

const ADD_PHOTO: LeftButton = { label: "Add photo", go: "add-photo" };
const TOO_MANY_SENT = `Up to ${ASK_LIMITS.maxPhotos} photos can go with one message. Send the rest with the next one.`;
const PHOTOS_OFF = "Photos can't be added to this site here yet. Say what you want in words, or send to a person.";
/** A step's part that was left for want of a photo, however it is said. */
const wantsPhoto = (part: LeftPart): boolean => part.button?.go === "add-photo" || /\bneeds (?:one|\d+) of your photos\b|\bneeds a photo from your files\b/.test(part.what);

/** The same part with the button that adds one, in place of telling the owner to go and do it. */
const withAddPhoto = (part: LeftPart): LeftPart => (wantsPhoto(part) ? { what: part.what.replace(/ Add (?:it|them) to your files, then ask again\.$/, ""), button: ADD_PHOTO } : part);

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

/** An item's word for how many there are: "2 photos", "3 people". */
const manyOf = (word: string, count: number): string => {
  const one = word.toLowerCase();
  return count === 1 ? one : /person$/.test(one) ? one.replace(/person$/, "people") : /[^aeiou]y$/.test(one) ? `${one.slice(0, -1)}ies` : `${one}s`;
};

interface Body {
  /** The message's own id, made by the browser; made here for one that came without. */
  id: string;
  page: string;
  /** The page-file index of the section the ask is aimed at, "@<id>" for a section the owner added, or null for the whole page. */
  block: number | string | null;
  ask: string;
  answering: boolean;
  /** With `answering`: the id its question came with. */
  held?: string;
  /** A string the owner's tap named; whether it is an offered field is decided where the prompt is built. */
  tapped?: string;
  /** The tap was made for this message; false when the browser only names it again, absent from one that does not say. */
  tappedNow?: boolean;
  photos: string[];
}

const plainWords = (text: string): string => text.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z']+/g, " ").trim();
const YES = /^(?:please do(?: it| that)?|(?:yes|yep|yeah|yup|ok|okay|sure|do it|do that|go ahead|go for it|sounds good|looks good|build it|that's right|correct|perfect)(?: (?:yes|please|thanks|thank you|do it|do that|do both|go ahead|go for it|sounds good|looks good|build it|that's right))*)$/;
const NO = /^(?:no|nope|cancel|cancel it|cancel that|never ?mind|forget it|forget that|don't|don't do it|stop)(?: (?:thanks|thank you|please|cancel|cancel it|never ?mind|forget it|don't))*$/;

const MESSAGE_ID = /^[A-Za-z0-9-]{12,64}$/;

function parseBody(raw: unknown): Body | string {
  if (!isObject(raw)) return CANT.old;
  const { id, page, block, ask, answering, tapped, tappedNow, held, photos } = raw;
  if (id !== undefined && !(typeof id === "string" && MESSAGE_ID.test(id))) return CANT.old;
  if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return "Say which page the ask is about.";
  const section = (typeof block === "number" && Number.isInteger(block) && block >= 0) || (typeof block === "string" && /^@[a-z0-9]{6}$/.test(block));
  if (block !== null && block !== undefined && !section) return "Say which section the ask is about.";
  if (typeof ask !== "string") return "Type what you want changed.";
  if (answering !== undefined && typeof answering !== "boolean") return CANT.old;
  if (tappedNow !== undefined && typeof tappedNow !== "boolean") return CANT.old;
  const sent = photos ?? [];
  if (!Array.isArray(sent) || !sent.every((entry): entry is string => typeof entry === "string" && /^[a-z0-9]{8}$/.test(entry))) return CANT.old;
  if (sent.length > ASK_LIMITS.maxPhotos) return TOO_MANY_SENT;
  return { photos: [...new Set(sent)], id: id ?? crypto.randomUUID(), page, block: block ?? null, ask: ask.trim(), answering: answering === true, ...(typeof tapped === "string" ? { tapped } : {}), ...(tappedNow === undefined ? {} : { tappedNow }), ...(typeof held === "string" ? { held } : {}) };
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

/** A hash of what the steps would change, as the site and the draft have it. */
async function fingerprint(steps: readonly Step[], outline: PlanOutline): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(touchedBy(steps, outline))));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const newId = (): string => crypto.randomUUID().slice(0, 8);

/**
 * How many steps are made before the rest is said back: 0 when one answer holds them all. Words count as one step, however many places they are
 * in. A step that needs the owner's yes (it takes something away, or a time is missing) is never made first, nor is what comes after it.
 */
export function firstPart(steps: readonly Step[], most: number, needsYes: (step: Step) => boolean): number {
  const words = steps.map((step, at) => (step.do === "words" ? at : -1)).filter((at) => at >= 0);
  const places = steps.map((step, at) => (step.do === "words" && at !== words[0] ? 0 : 1));
  let room: number = most;
  const over = steps.findIndex((_, at) => (room -= places[at]) < 0 || at === words[ASK_LIMITS.maxChanges]);
  if (over === -1) return 0;
  const yes = steps.findIndex(needsYes);
  return yes === -1 ? over : Math.min(over, yes);
}

/** One ask's request to the AI, built from one read of the site: everything but the key. The asks tooling (scripts/asks-cases.mjs) writes the same. */
export interface BuiltAsk {
  outline: PlanOutline;
  map: AskMap;
  tools: unknown[];
  system: string;
  user: string;
}

/** What was tapped, for the message: numbers and ids only, since words from the site stay inside their tags. */
function tappedWords(map: AskMap): string | null {
  const section = map.tapped.section === null ? undefined : map.pages.get(map.page)?.sections.find((entry) => entry.key === map.tapped.section);
  const { id } = map.tapped;
  if (section) return `section ${section.number} of <page>${id === null ? "" : `, and in it the thing with the id ${id}`}`;
  return id === null ? null : `the thing with the id ${id}`;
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

  let threadOf: Thread | null = null;
  const thread = (key: string): Thread => (threadOf ??= new Thread(real, key, now));
  /** What this request did, for its turn of the conversation (`id`): the steps that landed and their stamp (`after`: the part of it that was made by an earlier press), or what a question or a say-back is about; which try it was, and the ask it took; whether it only said how things stand, so what waits goes on (`free`); what was said when its change was made before (`made`); its photos by name, and the ones the AI was shown as this ask's own. */
  const trace: { landed: LandedStep[]; about: About[]; step: string | null; after: string | null; takes: string | null; ended: boolean; id: string | null; tries: number; paid: Charged | null; free: boolean; made: string | null; photos: TurnPhoto[] | null; pictures: string[] } = { landed: [], about: [], step: null, after: null, takes: null, ended: false, id: null, tries: 1, paid: null, free: false, made: null, photos: null, pictures: [] };

  /** Nothing asked before this waits any more. */
  async function endWaiting(key: string): Promise<void> {
    trace.ended = true;
    await kv.delete(`asksize:${key}`);
    await kv.delete(`askheld:${key}`);
  }

  /** The answer with the stamp of the step it made. */
  const stepped = (answer: { status: number; body: AskAnswer }): typeof answer => (trace.step === null ? answer : { ...answer, body: { ...answer.body, step: trace.step } });

  /** A turn with what it was answered. */
  function told(turn: Turn, answer: AskAnswer): Turn {
    const body = { ...answer };
    delete body.credits;
    const about = trace.landed.length > 0 ? trace.landed.flatMap((step) => step.about) : trace.about;
    const state = stateOf(answer);
    // Do it on the rest of a big ask: the first part stays on the same turn.
    const [did, lines] = [turn.did, trace.landed.map((step) => step.line)];
    const undone = undoneAll(trace.landed.flatMap((step) => step.back ?? []));
    return {
      ...turn, ...(trace.photos ? { photos: trace.photos } : {}), state, said: saidIn(answer), did: [...did, ...lines], about: [...new Map([...about, ...(did.length > 0 ? turn.about : [])].map((entry) => [JSON.stringify(entry), entry])).values()],
      held: answer.held ?? turn.held, waiting: answer.held !== undefined, answer: body, ...(trace.step === null ? {} : { step: trace.step }), ...(lines.length > 0 ? { undone } : {}), ...(trace.takes === null ? {} : { takes: trace.takes }), ...(trace.free ? { free: true as const } : {}), ...(did.length > 0 && lines.length > 0 ? { first: did.length } : {}),
      ...(state === "failed" ? { tries: trace.tries, ...(trace.paid ? { paid: trace.paid } : {}) } : {}),
    };
  }

  /** The same message again: what it was answered, with nothing made or charged twice. */
  const repeat = async (turn: Turn): Promise<{ status: number; body: AskAnswer }> => ({ status: 200, body: { ...answerOf(turn), credits: await meter.credits() } });

  /** A change that was saved while its reply was lost: the draft kept what it said, in the same write. */
  function saved(turn: Turn, last: LandedAsk): Turn {
    trace.landed = last.did;
    trace.step = last.step;
    return told(turn, { ok: true, outcome: "done", message: last.said, count: last.count, did: last.did.map((step) => step.line), step: last.step });
  }

  const running = (): { status: number; body: AskAnswer } => ({ status: 202, body: { ok: true, outcome: "running", message: RUNNING } });

  async function reply(status: number, answer: Omit<AskAnswer, "credits">, withCredits = true): Promise<{ status: number; body: AskAnswer }> {
    return { status, body: withCredits ? { ...answer, credits: await meter.credits() } : answer };
  }

  const refuse = (message: string, withCredits = true) => reply(400, { ok: false, outcome: "refused", message }, withCredits);

  /** A refusal that leaves the ask held: its question stays up, and the reason is said with it. */
  const stay = (held: string, message: string) => reply(400, { ok: false, outcome: "refused", message, held });

  async function voiceGuide(): Promise<string | null> {
    const guide = await editor.guide();
    return !guide.isError && isObject(guide.data) && typeof guide.data.voice === "string" ? guide.data.voice : null;
  }

  /** The first call's request, from one read of the site; or the refusal, before anything is spent. */
  async function buildAsk(owner: Owner, body: Pick<Body, "page" | "block" | "ask" | "tapped">): Promise<(Omit<BuiltAsk, "user"> & { message: (told: Pick<Parameters<typeof askMessage>[0], "conversation" | "answers" | "tappedEarlier" | "photos">) => string; catalog: AskCatalog | undefined }) | { status: number; body: AskAnswer }> {
    const read = await editor.planOutline(owner);
    if (read.isError || !read.data) return reply(502, { ok: false, outcome: "unavailable", message: read.isError ? read.text : GITHUB_DOWN });
    const outline = read.data;
    const page = outline.pages.find((entry) => entry.path === body.page);
    const post = outline.docs.some((doc) => doc.kind === "posts" && doc.state === "live" && body.page === `/blog/${doc.key.slice("posts/".length)}`);
    if (!page && !post) return refuse(CANT.page);
    // A section that is gone is no hint at all: the ask is about the page.
    const block = body.block !== null && page?.layout?.entries.some((entry) => entry.key === String(body.block) && !entry.removed) ? body.block : null;
    const offered = await editor.editSections();
    // Catalog editing: the ids a price_change may name. With it off this answers at once with null and the AI is not told the key exists.
    const catalogIds = await editor.catalogAskContext(owner);
    const catalog = !catalogIds.isError && catalogIds.data ? catalogIds.data : undefined;
    const offer = offerOf(outline, catalog !== undefined);
    const { map, parts, tags } = buildContext({ outline, choices: !offered.isError && Array.isArray(offered.data) ? offered.data : [], page: body.page, block, ...(body.tapped !== undefined ? { tapped: body.tapped } : {}), ...(catalog ? { catalog } : {}) });
    const context: AskContext = await editor.aiContext(owner);
    return { outline, map, catalog, tools: askTools(offer), system: askSystem({ offer, tags, voice: await voiceGuide(), context }), message: (told) => askMessage({ ask: body.ask, ...told, tapped: tappedWords(map), parts, context, room: outline.room }) };
  }

  async function ask(owner: Owner, raw: unknown): Promise<{ status: number; body: AskAnswer }> {
    const body = parseBody(raw);
    if (typeof body === "string") return refuse(body, false);
    const wordless = body.ask === "" && body.photos.length > 0;
    if ((body.ask.length < ASK_LIMITS.minAskChars && !wordless) || body.ask.length > ASK_LIMITS.maxAskChars) {
      const message = `Type between ${ASK_LIMITS.minAskChars} and ${ASK_LIMITS.maxAskChars} characters about what you want changed.`;
      return body.answering && body.held !== undefined ? stay(body.held, message) : refuse(message);
    }

    const key = await ownerKey(owner.email);
    trace.id = body.id;
    const turns = await thread(key).turns();
    const old = turns.find((turn) => turn.id === body.id);
    if (old && old.state !== "failed") return repeat(old);
    const before = turns.filter((turn) => turn.id !== body.id);
    const waiting = before.findLast((turn) => isWaiting(turn, now()));
    const newest = before.findLast((turn) => turn.free !== true);
    // An answer is one to the newest question, however long ago it was asked: the question goes to the AI with it.
    const question = waiting?.state === "question" ? waiting : body.answering && newest?.state === "question" ? newest : undefined;
    const turn: Turn = {
      id: body.id, at: now().toISOString(), page: body.page, block: body.block, ask: body.ask, photos: body.photos.map((id) => ({ id, name: "" })), tapped: body.tapped ?? null, state: "failed", said: "", did: [], about: [], held: null, waiting: false,
      ...(question ? { answers: question.id } : {}),
    };
    const marks = await editor.askMarks(owner);
    const landed = madeBefore(marks, body.id, null);
    if (landed) {
      const kept = saved(turn, landed);
      await thread(key).put(kept, true);
      return repeat(kept);
    }
    const run = await lastRun(key, body.id);
    if (run && run.until > now().getTime() && !(old && (old.tries ?? 1) >= run.attempt)) return running();
    // A failed run says what it still holds; one that was cut off said nothing, so what it took is still taken.
    const known = old && (!run || (old.tries ?? 1) >= run.attempt);
    trace.tries = Math.max(run?.attempt ?? 0, old?.tries ?? 0) + 1;
    const charged = trace.tries > ASK_LIMITS.maxTries ? undefined : known ? old.paid : run?.charged;
    trace.paid = charged ?? null;
    const answer = stepped((await pressed(owner, key, body, newest, waiting)) ?? (await answerTo(owner, key, body, before, waiting, question, marks)));
    if (answer.body.outcome === "running") return answer;
    await thread(key).put(told(turn, answer.body), trace.ended || answer.body.held !== undefined);
    return answer;
  }

  /** A typed yes or no is the button of what waits: it asks no AI. Null when it is a message like any other. */
  async function pressed(owner: Owner, key: string, body: Body, newest: Turn | undefined, waiting: Turn | undefined): Promise<{ status: number; body: AskAnswer } | null> {
    const words = plainWords(body.ask);
    if (body.photos.length > 0 || newest === undefined || !newest.waiting || (newest.state !== "say-back" && newest.state !== "question")) return null;
    // "No" may be the answer to a question; "never mind" is not.
    if (waiting !== undefined && NO.test(words) && (newest.state === "say-back" || !/^(?:no|nope|don't)\b/.test(words))) {
      if (await liveBuild(key, newest.held)) {
        trace.free = true;
        return reply(200, { ok: true, outcome: "nothing", message: BUILD_STAYS });
      }
      await endWaiting(key);
      return reply(200, { ok: true, outcome: "nothing", message: cancelledLine(newest) });
    }
    if (!YES.test(words)) return null;
    const held = await heldAsk(key);
    if (held && held.id === newest.held && !held.done && (held.blank || held.gap)) {
      return reply(200, { ...answerOf(newest), ok: true, held: held.id, ...(held.blank ? { blank: held.blank } : {}) });
    }
    if (newest.state === "question") return null;
    const build = await liveBuild(key, newest.held);
    if (build) {
      if (build.id === body.id) return running();
      trace.free = true;
      return reply(200, { ok: true, outcome: "nothing", message: BUILD_RUNNING });
    }
    const answer = held && held.id === newest.held ? await doIt(owner, key, { held: held.id }) : await buildHeld(owner, key, await kv.get(`asksize:${key}`, "json"), { held: newest.held });
    return offered(answer, await thread(key).turns(), newest);
  }

  /** The Build of a say-back that is still going on, and the message it was pressed with. */
  async function liveBuild(key: string, sid: unknown): Promise<{ attempt: number; id: unknown } | null> {
    const size = await kv.get(`asksize:${key}`, "json");
    return isObject(size) && size.sid === sid ? (await buildClaim(key, sid)).live : null;
  }

  /** The Builds tried of a say-back: how many, and the one going on. */
  async function buildClaim(key: string, sid: unknown): Promise<{ attempts: number; live: { attempt: number; id: unknown } | null }> {
    const claim = await real.get(`askbuild:${key}`, "json");
    if (!isObject(claim) || claim.sid !== sid || typeof claim.attempt !== "number" || typeof claim.until !== "number") return { attempts: 0, live: null };
    const released = await kv.get(`askbuilt:${key}`, "json");
    const over = claim.until <= now().getTime() || (isObject(released) && released.sid === sid && released.attempt === claim.attempt);
    return { attempts: claim.attempt, live: over ? null : { attempt: claim.attempt, id: claim.id } };
  }

  /** A refusal of what waited too long, or was overtaken, with the words that ask for it again. */
  function offered(answer: { status: number; body: AskAnswer }, turns: readonly Turn[], waited: Turn): { status: number; body: AskAnswer } {
    if (!([HELD_GONE, HELD_OTHER, HELD_MOVED] as string[]).includes(answer.body.message)) return answer;
    // A typed yes that was asked for a time holds the same ask as the message it said yes to: that one has the words.
    const turn = turns.find((entry) => entry.held === waited.held) ?? waited;
    // Of an ask that was made in part, only the rest is asked for again.
    const rest = turn.did.length > 0 ? (turn.answer?.lines ?? turn.said.split("\n").slice(1)) : [];
    const whole = rest.length > 0 ? cut(rest.map((line) => line.replace(/[.]?$/, ".")).join(" "), ASK_LIMITS.maxAskChars) : answeredBy(turns, turn).map((entry) => entry.ask).filter((words) => words !== "").join(" ");
    return { ...answer, body: { ...answer.body, again: whole.length > ASK_LIMITS.maxAskChars ? turn.ask : whole } };
  }

  /** The last run of this message, while it is kept: `until` is when it can no longer be going on. */
  async function lastRun(key: string, id: string): Promise<{ attempt: number; until: number; charged: Charged } | null> {
    const run = await real.get(`askrun:${key}:${id}`, "json");
    if (!isObject(run) || typeof run.attempt !== "number" || typeof run.until !== "number" || !isObject(run.charged)) return null;
    return { attempt: run.attempt, until: run.until, charged: run.charged as unknown as Charged };
  }

  async function answerTo(owner: Owner, key: string, body: Body, before: readonly Turn[], waiting: Turn | undefined, question: Turn | undefined, marks: AskMarks): Promise<{ status: number; body: AskAnswer }> {
    // The answer to "what does this photo show?" or "what should it say?" is the owner's own words: they go in the step that waited, with no AI and no credit.
    if (body.answering) {
      const held = body.photos.length > 0 ? null : await heldAsk(key);
      if (held && held.id === body.held) return held.done ? again(held.done) : answerHeld(owner, held, body.ask);
      if (waiting && body.held !== undefined && waiting.held !== body.held) return refuse(HELD_OTHER);
    }

    const built = await buildAsk(owner, body);
    if ("status" in built) return built;
    const { outline, map, tools, system } = built;
    const last = newestStep(before, marks);
    const newestAt = marks.steps.at(-1);
    if (newestAt !== undefined) map.last = { step: newestAt, says: last?.undone ?? "", ...(last === undefined ? { label: marks.newest ?? "" } : {}) };
    trace.about = aboutTap(map);
    // The browser names what was tapped with every message, so one tap may stand behind several: then the newest message says what "it" is.
    const newest = before.findLast((turn) => turn.free !== true);
    const stale = body.tappedNow !== true && newest !== undefined && (body.block !== null || body.tapped !== undefined) && newest.page === body.page && newest.block === body.block && newest.tapped === (body.tapped ?? null);
    const chain = answeredBy(before, question);
    const said = [...chain.map((turn) => turn.ask), body.ask].filter((words) => words !== "");
    const shown = await picturesFor(body, before, chain, outline, map, said.length === 0 && !asksForPhoto(newest));
    if (!("photos" in shown)) return shown;
    const user = built.message({ photos: shown.photos, conversation: conversation(before, map, marks, now()), answers: question !== undefined, tappedEarlier: stale, ...(map.last?.label ? { ownChange: map.last.label } : {}) });
    const asked = said.join("\n");

    const paidBefore = trace.paid !== null;
    const taken: Taken = trace.paid ? { ok: true, charged: trace.paid } : await meter.take(key);
    if (!taken.ok) {
      const credits = await meter.credits();
      if (taken.reason === "too-fast") return { status: 429, body: { ok: false, outcome: "too-fast", message: "That is a lot of asks at once. Wait a minute, then try again.", credits } };
      const message =
        taken.which === "month"
          ? `Your ${settings.monthlyCredits} asks for ${taken.monthName} are used up. They renew ${credits.renews}. Tapping to edit still works.`
          : `Today's ${settings.dailyCredits} asks are used up. They renew ${credits.renews}. Tapping to edit still works.`;
      return { status: 429, body: { ok: false, outcome: "no-credits", message, credits } };
    }
    trace.paid = taken.charged;
    const giveBack = async (): Promise<void> => {
      trace.paid = null;
      await meter.refund(taken.charged);
    };
    // Written once and left to run out: the same message sent meanwhile is told it is still going. Without it the ask is only less sure of that.
    // Each message has its own, whatever another screen sends after it; the newest one is also kept with its words, for a page opened meanwhile.
    const run = { attempt: trace.tries, until: now().getTime() + ASK_LIMITS.timeoutMs + 15_000 };
    await Promise.all([
      real.put(`askrun:${key}:${body.id}`, JSON.stringify({ ...run, charged: taken.charged }), { expirationTtl: 86_400 }),
      real.put(`askrun:${key}`, JSON.stringify({ ...run, id: body.id, at: now().toISOString(), ask: body.ask, page: body.page, photos: body.photos }), { expirationTtl: 600 }),
    ]).catch(() => log("ask_run_unsaved"));

    // A credit is given back only while no answer has come back: once the AI has answered, the ask was paid for (design A9).
    let answered = false;
    try {
      const result = await callAsk({ apiKey: askKey(deps.env), model: settings.model, system, user, tools, several: true, images: shown.images, ...(deps.fetch ? { fetch: deps.fetch } : {}) });
      if (result.kind === "no-answer") {
        await giveBack();
        log("ask_no_answer", { status: result.status, reason: result.reason });
        if (result.reason === "limit") log("platform_call_limit", { where: "assistant" });
        return reply(502, { ok: false, outcome: "unavailable", message: UNAVAILABLE });
      }
      answered = true;
      await meter.addUsage(settings.model, result.usage);
      // An answer ends whatever waited before it.
      await kv.delete(`askout:${key}`);
      await endWaiting(key);
      if (result.kind !== "tools") {
        log("ask_unusable");
        return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
      }
      const ended = await outcome(owner, key, body, { asked, said: [...before.map((turn) => turn.ask), body.ask].join("\n"), stale }, result.calls, { outline, map, tools }, built.catalog);
      // It was made, and paid for, by the same message sent before: this run is not the owner's.
      if (trace.made === null || paidBefore) return ended;
      await giveBack();
      return { ...ended, body: { ...ended.body, credits: await meter.credits() } };
    } catch {
      if (!answered) await giveBack();
      log("ask_failed");
      return reply(502, { ok: false, outcome: "unavailable", message: answered ? BROKE : UNAVAILABLE });
    }
  }

  /** Whether the owner was last asked for a photo: one sent with no words is then the answer. */
  const asksForPhoto = (turn: Turn | undefined): boolean => turn?.answer?.button?.go === "add-photo" || (turn?.answer?.left ?? []).some(wantsPhoto);

  /** The places of this page a photo can go, each as the message it stands for. */
  function photoPlaces(map: AskMap, many: boolean): { label: string; ask: string }[] {
    const what = many ? "these photos" : "this photo";
    const into = (label: string) => ({ label, ask: `Put ${what} in “${label}”` });
    const intoPart = (section: SectionRef) => (section.called === undefined ? into(section.says) : { label: upper(section.called), ask: `Put ${what} in ${section.called}` });
    const takes = new Set([...[...map.photos.values()].filter((ref) => ref.target === map.page).map((ref) => ref.section), ...[...map.lists.values()].filter((list) => list.page === map.page && list.takes.some((take) => take.kind === "photo")).map((list) => list.section)]);
    const sections = (map.pages.get(map.page)?.sections ?? []).filter((section) => !section.out && takes.has(section.key));
    const first = sections.filter((section) => section.key === map.tapped.section);
    const parts = [...new Set([...first, ...sections])].slice(0, ASK_LIMITS.maxPlaces);
    const post = map.pages.has(map.page) ? [] : [...map.photos.values()].slice(0, 1).map((ref) => ref.where);
    return [...parts.map(intoPart), ...post.map(into), ...(map.choices.some((choice) => choice.takes.some((take) => take.kind === "photo")) && map.pages.has(map.page) ? [{ label: "A new part", ask: `Make a new part with ${what}` }] : [])];
  }

  /**
   * The pictures of one call: the message's own photos with those of the messages it answers, else the newest ones sent a moment ago. A photo
   * that is not there, and photos with no words about them, are asked about in place of the call, for nothing.
   */
  async function picturesFor(body: Body, before: readonly Turn[], chain: readonly Turn[], outline: PlanOutline, map: AskMap, wordless: boolean): Promise<{ photos: SentPhoto[]; images: string[] } | { status: number; body: AskAnswer }> {
    const isPhoto = (id: string): boolean => map.files.get(id)?.kind === "photo";
    const names = new Map(before.flatMap((turn) => turn.photos.map((photo) => [photo.id, photo.name] as const)));
    const nameOf = (id: string): string => map.files.get(id)?.name ?? names.get(id) ?? "";
    trace.photos = body.photos.map((id) => ({ id, name: nameOf(id) }));
    if (body.photos.length > 0 && outline.uploads === null) return refuse(PHOTOS_OFF);
    const answered = chain.flatMap((turn) => turn.photos.map((photo) => photo.id));
    const missing = (ids: readonly string[]) => {
      const [id] = ids;
      const name = nameOf(id);
      const question = ids.length > 1 ? `${ids.length} of those photos aren't in your files any more. Add them again and I'll go on.` : map.files.has(id) ? `“${name}” isn't a photo. Add a photo and I'll go on.` : `${name === "" ? "That photo" : `“${name}”`} isn't in your files any more. Add it again and I'll go on.`;
      return askFor(question, { button: ADD_PHOTO });
    };
    // One of an earlier message is only named as gone: whatever the owner says next, they are never asked the same thing again.
    const gone = body.photos.filter((id) => !isPhoto(id));
    if (gone.length > 0) return missing(gone);
    const own = [...new Set([...answered.filter(isPhoto), ...body.photos])].slice(-ASK_LIMITS.maxPhotos);
    if (wordless && own.length > 0) {
      const many = own.length > 1;
      return askFor(many ? "They're in your files. Where should they go?" : "It's in your files. Where should it go?", { chips: photoPlaces(map, many) });
    }
    const recent = before.filter((turn) => turn.free !== true).slice(-3).findLast((turn) => turn.photos.length > 0);
    const earlier = own.length > 0 ? [] : (recent?.photos ?? []).map((photo) => photo.id).filter(isPhoto).slice(0, ASK_LIMITS.maxEarlierPhotos);
    const photos: SentPhoto[] = [];
    const images: string[] = [];
    for (const id of [...own, ...earlier]) {
      const bytes = await editor.planPhoto(id, ASK_LIMITS.planPhotoPx);
      if (!bytes && own.includes(id)) return missing([id]);
      if (!bytes) continue;
      images.push(toBase64(bytes));
      photos.push({ picture: images.length, file: id, name: nameOf(id), sent: own.length > 0 ? "with this ask" : "with an earlier message" });
    }
    trace.pictures = own;
    return { photos, images };
  }

  /** A question no AI asked, for nothing. */
  const askFor = (question: string, more: Pick<AskAnswer, "button" | "chips">) => reply(200, { ok: true, outcome: "question", held: newId(), message: "I have one question before I change anything.", question, choices: [], ...more });

  async function suggest(owner: Owner, raw: unknown): Promise<{ status: number; body: SuggestAnswer }> {
    const answer = async (status: number, body: Omit<SuggestAnswer, "credits">, withCredits = true) => ({ status, body: withCredits ? { ...body, credits: await meter.credits() } : body });
    const refused = (message: string, withCredits = true) => answer(400, { ok: false, outcome: "refused", message, problems: [message] }, withCredits);
    if (!isObject(raw)) return refused(CANT.old, false);
    const { page, pointer, style, typed } = raw;
    if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return refused("Say which page the words are on.", false);
    if (typed !== undefined && typeof typed !== "string") return refused(CANT.old, false);
    if (typeof pointer !== "string" || !/^\/blocks\/(\d+|@[a-z0-9]{6})\/content\/.+/.test(pointer)) return refused("Say which words you mean.", false);
    if (typeof style !== "string" || !(SUGGEST_STYLES as readonly string[]).includes(style)) return refused("That kind of suggestion isn't available.", false);

    const state = await editor.editState(owner, page);
    if (state.isError || !state.data) return answer(502, { ok: false, outcome: "unavailable", message: state.isError ? state.text : GITHUB_DOWN });
    const data: EditStateData = state.data;
    if (!data.page) return refused(CANT.page);
    const removedKeys = new Set((data.layout?.entries ?? []).filter((entry) => entry.removed).map((entry) => entry.key));
    let found: { label: string; kind: string; max: number; min: number; live: unknown; marks?: readonly Mark[] } | null = null;
    for (const block of withoutTakenOut(data)) {
      if (removedKeys.has(String(block.index))) continue;
      for (const field of block.fields) {
        if (`/blocks/${block.index}/content${field.pointer}` !== pointer) continue;
        found = { label: field.label, kind: field.kind, max: field.kind === "text" ? field.max : 0, min: field.kind === "text" ? field.min : 0, live: field.value, marks: field.kind === "text" ? field.format : undefined };
      }
    }
    if (found === null) return refused(CANT.part);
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
      const result = await callAsk({ apiKey: askKey(deps.env), model: settings.model, system: prompt.system, user: prompt.user, tools: suggestTools(), ...(deps.fetch ? { fetch: deps.fetch } : {}) });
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
      if (result.kind !== "tool") return unusable();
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
    call: Omit<ProviderInput, "apiKey" | "model" | "fetch">,
    unusable: string,
    read: (input: unknown) => { message: string; descriptions?: PhotoDescription[]; post?: TidyPost } | { giveBack: string } | null,
  ): Promise<{ status: number; body: DescribeAnswer & TidyAnswer }> {
    const cost = ASK_COSTS[name];
    const taken = await meter.take(await ownerKey(owner.email), cost);
    if (!taken.ok) return { status: 429, body: notTaken(taken, await meter.credits(), cost) };
    const failed = async (status: number, outcome: "unusable" | "unavailable", message: string) => ({ status, body: { ok: false, outcome, message, credits: await meter.credits() } });
    let answered = false;
    try {
      const result = await callAsk({ ...call, apiKey: askKey(deps.env), model: settings.model, ...(deps.fetch ? { fetch: deps.fetch } : {}) });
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
    if (!isObject(raw) || typeof raw.notes !== "string" || (raw.title !== undefined && typeof raw.title !== "string")) return refused(CANT.old, false);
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

  type Asked = { page: string; ask: string; block: number | string | null };

  /** What was tapped, for a turn that changes nothing: "it" may still mean that in the next one. */
  function aboutTap(map: AskMap): About[] {
    const section = map.pages.get(map.page)?.sections.find((entry) => entry.key === map.tapped.section);
    return section ? [{ kind: "section", page: map.page, key: section.key, was: { type: section.type, says: section.says } }] : [];
  }

  /**
   * The calls for this page, and for each other page the reply named what it wanted there: the first call changes only the page it was given,
   * so that part is one button that goes there with the same words. Those are sent as the owner's: with an address in them that the owner never
   * gave, the whole ask goes in their place.
   */
  function byPage(calls: readonly Call[], tools: readonly unknown[], map: AskMap, asked: string, given: string): { here: Call[]; away: LeftPart[] } {
    const pages = new Map<string, string[]>();
    const pageIn = (call: Call): string | null => {
      if (call.name === QUESTION_TOOL || call.name === SIZE_TOOL || !isObject(call.input) || typeof call.input.page !== "string") return null;
      const { properties } = (schemaOf(tools, call.name) ?? {}) as { properties?: Record<string, unknown> };
      if (call.name !== LEAVE_TOOL && (properties === undefined || "page" in properties)) return null;
      const said = call.input.page.trim().replace(/(.)\/$/, "$1");
      const path = map.pages.has(said) ? said : [...map.pages].find(([, page]) => page.name.toLowerCase() === said.toLowerCase())?.[0];
      return path === undefined || path === map.page || map.pages.get(map.page)?.name.toLowerCase() === said.toLowerCase() ? null : path;
    };
    const here = calls.filter((call) => {
      const path = pageIn(call);
      if (path === null) return true;
      const what = call.name === LEAVE_TOOL && isObject(call.input) ? oneLine(call.input.what, ASK_LIMITS.maxReasonChars) : null;
      pages.set(path, [...(pages.get(path) ?? []), ...(what === null ? [] : [what])]);
      return false;
    });
    const away = [...pages].map(([path, what]): LeftPart => {
      const name = map.pages.get(path)?.name ?? path;
      const part = what.join(" ").slice(0, ASK_LIMITS.maxAskChars);
      return { what: what.length === 0 ? `A change on your ${name} page.` : [...what, `That is on your ${name} page.`].join(" "), button: { label: `Open ${name} and do it there`, go: "open-page", page: path, ask: here.length > 0 && part !== "" && onlyGiven(part, given) ? part : asked } };
    });
    return { here, away };
  }

  async function outcome(owner: Owner, key: string, body: Body, { asked: words, said: given, stale }: { asked: string; said: string; stale: boolean }, replied: readonly Call[], made: Pick<BuiltAsk, "outline" | "map" | "tools">, catalog: AskCatalog | undefined): Promise<{ status: number; body: AskAnswer }> {
    const { outline, map, tools } = made;
    const unusable = async () => {
      log("ask_unusable");
      return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
    };
    const asked = { page: body.page, block: body.block, ask: words };
    const flat = words.replace(/\n+/g, " ");
    const { here: calls, away } = byPage(replied, tools, map, flat.length > ASK_LIMITS.maxAskChars ? body.ask : flat, given);

    // A question or a size stands alone: with anything beside it, only it counts, and nothing changes.
    const question = calls.find((call) => call.name === QUESTION_TOOL);
    if (question) {
      const input = inputOf(tools, QUESTION_TOOL, question.input);
      if (input === undefined) return unusable();
      const said = oneLine(input.question, ASK_LIMITS.maxQuestionChars);
      const choices = (input.choices as string[]).flatMap((choice) => oneLine(choice, ASK_LIMITS.maxChoiceChars) ?? []);
      return said === null ? unusable() : askBack(said, [...new Set(choices)].slice(0, ASK_LIMITS.maxChoices));
    }
    const size = calls.find((call) => call.name === SIZE_TOOL);
    if (size) return sizeOutcome(owner, key, body, words, size.input, tools, outline, catalog !== undefined);

    const read = readCalls(calls, tools, map, asked.ask, given);
    if (read.question !== undefined) return askBack(read.question, read.choices ?? []);
    const [only] = read.left;
    if (away.length === 0 && read.steps.length === 0 && read.left.length === 1 && wantsPhoto(only)) {
      await meter.recordEnd("question");
      const them = /\d+ of your photos/.test(only.what) ? "them" : "it";
      return askFor(`${withAddPhoto(only).what.replace(/[.\s]+$/, "")}. Add ${them} and I'll put ${them} in.`, { button: ADD_PHOTO });
    }
    read.left = read.left.map(withAddPhoto);
    if (away.length > 0) read.left.push(...away);
    if (read.steps.length === 0) {
      // Nothing it named was there, and it did not say anything was left: that is no answer.
      if (calls.every((call) => call.name !== LEAVE_TOOL) && read.left.every((part) => part.kind !== undefined)) return unusable();
      return leftOnly(key, asked, outline, read.left);
    }
    const untapped = { ...map, tapped: { section: null, target: null, id: null } };
    // Each photo sent may need a step of its own.
    const now = firstPart(read.steps, Math.max(ASK_LIMITS.maxSteps, trace.pictures.length + 2), (step) => saidBack([step], untapped));
    return decide(owner, key, asked, outline, read.steps, read.left, saidBack(read.steps, map) && (!stale || saidBack(read.steps, untapped)), now);
  }

  /** What the owner may be offered at a limit: a build of their own only while one could start. */
  const able = async (): Promise<{ build: boolean }> => {
    const allowance = deps.big ? await deps.big.allowance() : null;
    return { build: allowance !== null && allowance.left > 0 };
  };

  /** Runs the steps on the draft as one step of its history, and keeps what landed for the conversation. `more`: others are to be said back after them. */
  async function applySteps(owner: Owner, steps: readonly Step[], outline: PlanOutline, more = false): Promise<Awaited<ReturnType<Editor["planApply"]>>> {
    const [first] = steps;
    const can = await able();
    const applied = await editor.planApply(
      owner,
      async (ops) => { const run = await runSteps(ops, owner, steps, outline, can); return { landed: run.count, value: run }; },
      {
        id: trace.id ?? "",
        after: trace.after,
        said: ({ value }) => ({ said: `${changedWords(value, outline)}${more ? ` ${REST_LOST}` : ""}`, did: value.landed }),
        again: (made): Run => {
          trace.made = made.said;
          return { count: made.did.length, landed: made.did, changed: [], did: made.did.map((step) => step.line), tour: [], left: [], already: 0, fields: 0, refused: [], instead: new Map(), places: new Map() };
        },
      },
    );
    if (!applied.isError && applied.data && applied.data.value.count > 0) {
      trace.landed = applied.data.value.landed;
      trace.step = applied.data.step;
      if (first?.do === "take_back" && !applied.data.value.refused.includes(0)) trace.takes = first.step;
    }
    return applied;
  }

  /** Steps that are ready: words only the owner has are asked for, then they land at once or are said back. `now`: how many are made before the rest is said back, when one answer does not hold them all. */
  async function decide(owner: Owner, key: string, asked: Asked, outline: PlanOutline, steps: Step[], before: LeftPart[], back: boolean, now = 0, was?: string): Promise<{ status: number; body: AskAnswer }> {
    trace.about = steps.flatMap((step) => aboutOf(step, outline));
    const gap = firstGap(steps);
    if (gap) {
      const held = await hold(key, { ...asked, steps, left: before, blank: null, gap, back, now, site: await fingerprint(steps, outline) });
      await meter.recordEnd("question");
      return reply(200, { ok: true, outcome: "question", held, message: "I have one question before I change anything.", question: gap.question, choices: [], ...(gap.photo ? { photoWords: true as const } : {}) });
    }
    if (now > 0) return inTwoParts(owner, key, asked, outline, steps, before, now, was);
    if (!back) {
      const applied = await applySteps(owner, steps, outline);
      return finished(key, was, await landed(key, asked, outline, before, applied));
    }
    const said = await sayBack(owner, key, asked, outline, steps, before);
    if ("failed" in said) return reply(502, { ok: false, outcome: "unavailable", message: said.failed });
    if (said.lines === undefined) return said.left.length > 0 ? leftOnly(key, asked, outline, said.left) : already();
    return reply(200, { ok: true, outcome: "say-back", message: "Here is what will change:", ...said, ...(await offerFor(said.left)) });
  }

  /** Holds steps for the owner's yes, with their lines. Every step is tried on a copy first, so the lines promise only what will land; without `lines` none would. */
  async function sayBack(owner: Owner, key: string, asked: Asked, outline: PlanOutline, steps: Step[], before: readonly LeftPart[]): Promise<{ failed: string } | { left: LeftPart[]; lines?: undefined } | { held: string; lines: string[]; left: LeftPart[]; blank?: AskBlank }> {
    let whole = steps;
    for (let next = blankOf(steps, outline, asked.ask); next; next = blankOf(whole, outline, asked.ask)) whole = filled(whole, next.choices[0] ?? "12:00");
    const can = await able();
    const tried = await editor.planTry(owner, (ops) => runSteps(ops, owner, whole, outline, can));
    if (tried.isError || !tried.data) return { failed: tried.isError ? tried.text : GITHUB_DOWN };
    const dry = tried.data;
    const left = [...before, ...dry.left];
    if (dry.count === 0) return { left };
    const kept = steps.flatMap((step, at) => (dry.refused.includes(at) ? [] : [dry.instead.get(at) ?? step]));
    const { today } = outline.site;
    const open = blankOf(kept, outline, asked.ask);
    const held = await hold(key, { ...asked, steps: kept, left, blank: open, site: await fingerprint(kept, outline) });
    return { held, lines: listed(kept).map((step) => stepLine(step, today)), ...(open ? { blank: open } : {}), left };
  }

  /** More than one answer holds: the first steps are made, and the rest is said back on the site as it then is. */
  async function inTwoParts(owner: Owner, key: string, asked: Asked, outline: PlanOutline, steps: Step[], before: readonly LeftPart[], now: number, was: string | undefined): Promise<{ status: number; body: AskAnswer }> {
    const applied = await applySteps(owner, steps.slice(0, now), outline, true);
    if (applied.isError || !applied.data) return landed(key, asked, outline, before, applied);
    const run = applied.data.value as Run;
    const read = await editor.planOutline(owner);
    const rest = restOf(steps.slice(now), run.places, outline.site.today);
    const more = [...before, ...run.left, ...rest.left];
    const said = read.isError || !read.data ? { failed: read.text } : await sayBack(owner, key, asked, read.data, rest.steps, more);
    if ("failed" in said || said.lines === undefined) {
      const left = "failed" in said ? [...more, { what: REST_LOST }] : said.left;
      return finished(key, was, await landed(key, asked, outline, left, { ...applied, data: { ...applied.data, value: { ...run, left: [] } } }));
    }
    trace.ended = true;
    const message = run.count > 0 ? moreStepsLine(said.lines.length) : "Here is what will change:";
    return reply(200, { ok: true, outcome: "say-back", message, ...said, ...(run.count > 0 ? { count: applied.data.count, changed: run.changed, did: run.did, tour: run.tour } : {}), ...(await offerFor(said.left)) });
  }

  const already = async () => {
    await meter.recordEnd("done");
    return reply(200, { ok: true, outcome: "done", message: ALREADY, changed: [] });
  };

  /** The month's allowance, for a part that needs building, while such builds are on. */
  async function offerFor(left: readonly LeftPart[]): Promise<Pick<AskAnswer, "bigBuild">> {
    const allowance = deps.big && left.some((part) => part.kind === "build") ? await deps.big.allowance() : null;
    return allowance ? { bigBuild: allowance } : {};
  }

  /** Holds the parts no step could do for Send to a person, and for Build it for me where one needs building. */
  async function holdLeft(key: string, asked: Asked, outline: PlanOutline, left: readonly LeftPart[]): Promise<void> {
    const page = outline.pages.find((entry) => entry.path === asked.page);
    const section = asked.block === null ? undefined : page?.layout?.entries.find((entry) => entry.key === String(asked.block))?.title;
    // A part the owner does here themself (a photo's words, publishing first) is nothing to send.
    const others = left.filter((part) => part.kind !== undefined);
    if (others.length === 0) return;
    const needs = oneLine(others.map((part) => part.what).join(" "), ASK_LIMITS.maxNeedsChars) ?? "";
    await kv.put(`askout:${key}`, JSON.stringify({ page: asked.page, ask: asked.ask, needs, ...(left.some((part) => part.kind === "build") ? { build: true } : {}), where: `${page?.name ?? asked.page} (${asked.page})${section ? `, the ${section} section` : ""}` }), { expirationTtl: ASK_LIMITS.holdSeconds });
  }

  const leftLine = (left: readonly LeftPart[]): string => `I couldn't do ${plural(left.length, "part", "parts")}:`;

  /** Nothing could be done, said with what each part needs and never as a refusal of its own. */
  async function leftOnly(key: string, asked: Asked, outline: PlanOutline, left: LeftPart[]): Promise<{ status: number; body: AskAnswer }> {
    await holdLeft(key, asked, outline, left);
    return reply(200, { ok: true, outcome: "nothing", message: left.every((part) => part.button?.go === "open-page") ? ELSEWHERE : leftLine(left), left, words: asked.ask, ...(await offerFor(left)) });
  }

  /** What changed, in one line: one change as it is now, several fields of one page by name, more counted. Each stands in `did`. */
  function changedWords(run: Run, outline: PlanOutline): string {
    if (trace.made !== null) return trace.made;
    // Taking back is no change of its own: it is said first, and then what was made after it.
    const back = run.back ? `${run.did[0]}.` : "";
    const [did, count] = run.back ? [run.did.slice(1), run.count - 1] : [run.did, run.count];
    if (count === 0) return back;
    const pages = [...new Set(run.changed.map((item) => item.page))];
    const fields = run.fields === count && pages.length === 1 && pages[0] !== undefined;
    const line = count === 1 ? changedTo(did[0]) : fields ? changedLine(run.changed.map((item) => item.label), outline.pages.find((page) => page.path === pages[0])?.name ?? "") : `Changed: ${plural(count, "thing", "things")}, not yet published.`;
    return [back, line, run.said ?? ""].filter((part) => part !== "").join(" ");
  }

  /** The answer once steps have run. */
  async function landed(key: string, asked: Asked, outline: PlanOutline, before: readonly LeftPart[], applied: Awaited<ReturnType<Editor["planApply"]>>): Promise<{ status: number; body: AskAnswer }> {
    if (applied.isError || !applied.data) return reply(502, { ok: false, outcome: "unavailable", message: applied.isError ? applied.text : GITHUB_DOWN });
    const { count } = applied.data;
    const run = applied.data.value as Run;
    const left = [...before, ...run.left];
    if (run.count === 0) return left.length > 0 ? leftOnly(key, asked, outline, left) : already();
    const done = { count, changed: run.changed, did: run.did, tour: run.tour };
    const message = changedWords(run, outline);
    if (left.length === 0) {
      await meter.recordEnd("done");
      return reply(200, { ok: true, outcome: "done", message, ...done });
    }
    await holdLeft(key, asked, outline, left);
    await meter.recordEnd("partial");
    return reply(200, { ok: true, outcome: "partial", message, ...done, left, words: asked.ask, ...(await offerFor(left)) });
  }

  /** An ask that waits for Do it, or for the owner's words (`gap`). Once it is made, `done` is its answer, kept for as long: a reply that was lost can be asked for again. */
  type Held = Asked & { id: string; steps: Step[]; left: LeftPart[]; blank: AskBlank | null; gap?: Gap; back?: boolean; now?: number; site: string; done?: AskAnswer };

  async function hold(key: string, what: Omit<Held, "id">): Promise<string> {
    const id = newId();
    await kv.put(`askheld:${key}`, JSON.stringify({ id, ...what }), { expirationTtl: ASK_LIMITS.holdSeconds });
    return id;
  }

  async function heldAsk(key: string): Promise<Held | null> {
    const held = await kv.get(`askheld:${key}`, "json");
    return isObject(held) && typeof held.id === "string" && (isObject(held.done) || (Array.isArray(held.steps) && Array.isArray(held.left) && typeof held.page === "string" && typeof held.ask === "string")) ? (held as unknown as Held) : null;
  }

  const again = async (done: AskAnswer): Promise<{ status: number; body: AskAnswer }> => ({ status: 200, body: { ...done, credits: await meter.credits() } });

  /** What a held ask leaves once its steps have run: its answer when something changed, and nothing when nothing could. A failure on our side leaves it held. */
  async function finished(key: string, id: string | undefined, answer: { status: number; body: AskAnswer }): Promise<{ status: number; body: AskAnswer }> {
    if (answer.status !== 200) return answer;
    trace.ended = true;
    if (id !== undefined && (answer.body.outcome === "done" || answer.body.outcome === "partial")) await kv.put(`askheld:${key}`, JSON.stringify({ id, done: answer.body }), { expirationTtl: ASK_LIMITS.holdSeconds });
    else await kv.delete(`askheld:${key}`);
    return answer;
  }

  /** The owner's words, put in the step that waited; words the site would refuse are asked for again. */
  async function answerHeld(owner: Owner, held: Held, words: string): Promise<{ status: number; body: AskAnswer }> {
    const key = await ownerKey(owner.email);
    const said = words.replace(/\s+/g, " ").trim();
    const { gap } = held;
    if (gap === undefined) return refuse(HELD_GONE);
    if (gap.max !== undefined && said.length > gap.max) return stay(held.id, `Those words are ${said.length} letters. This fits ${gap.max}.`);
    const read = await editor.planOutline(owner);
    if (read.isError || !read.data) return reply(502, { ok: false, outcome: "unavailable", message: read.isError ? read.text : GITHUB_DOWN });
    if (held.site !== (await fingerprint(held.steps, read.data))) {
      await endWaiting(key);
      return refuse(HELD_MOVED);
    }
    return decide(owner, key, { page: held.page, ask: held.ask, block: held.block }, read.data, withAnswer(held.steps, gap, said), held.left, held.back === true, held.now, held.id);
  }

  /** Runs what a button of a waiting reply does, and writes how it ended on that reply's own turn. A refusal that leaves it waiting changes nothing there. */
  async function onTurn(owner: Owner, held: unknown, run: (key: string) => Promise<{ status: number; body: AskAnswer }>): Promise<{ status: number; body: AskAnswer }> {
    const key = await ownerKey(owner.email);
    const turn = typeof held === "string" ? await thread(key).find((entry) => entry.held === held) : undefined;
    if (turn) {
      if (turn.state === "done" || turn.state === "partial") return repeat(turn);
      // A first part that was made leaves the same id: only a newer step is the answer to this button.
      const landed = madeBefore(await editor.askMarks(owner), turn.id, turn.step ?? null);
      if (landed) {
        await endWaiting(key);
        const kept = saved(turn, landed);
        await thread(key).put(kept, true);
        return repeat(kept);
      }
      trace.id = turn.id;
      trace.after = turn.step ?? null;
    }
    const plain = stepped(await run(key));
    if (!turn) return plain;
    const answer = offered(plain, await thread(key).turns(), turn);
    const over = answer.status === 200 && (trace.ended || (answer.body.held !== undefined && answer.body.held !== held));
    if (over) await thread(key).put(told(turn, answer.body), true);
    else if (trace.ended || answer.body.again !== undefined) thread(key).end(turn.id);
    return answer;
  }

  /** Do it: the held steps, with the blank filled in. They were checked when they were held, and the draft checks each again now. */
  const apply = (owner: Owner, raw?: Record<string, unknown>) => onTurn(owner, raw?.held, (key) => doIt(owner, key, raw));

  async function doIt(owner: Owner, key: string, raw?: Record<string, unknown>): Promise<{ status: number; body: AskAnswer }> {
    const held = await heldAsk(key);
    if (!held) return refuse(HELD_GONE);
    // One ask is held for an owner, whatever screens they have open: only the one this screen showed is made.
    if (held.id !== raw?.held) return refuse(HELD_OTHER);
    if (held.done) return again(held.done);
    const { blank } = held;
    const answer = raw?.answer;
    if (held.gap) return typeof answer === "string" && answer.trim() !== "" ? answerHeld(owner, held, answer) : stay(held.id, NO_WORDS);
    if (blank !== null && !(typeof answer === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(answer))) return stay(held.id, NO_TIME);
    const read = await editor.planOutline(owner);
    if (read.isError || !read.data) return reply(502, { ok: false, outcome: "unavailable", message: read.isError ? read.text : GITHUB_DOWN });
    const outline = read.data;
    if (held.site !== (await fingerprint(held.steps, outline))) {
      await endWaiting(key);
      return refuse(HELD_MOVED);
    }
    const problem = blank === null ? null : timeProblem(held.steps, String(answer), outline.site.today);
    if (problem !== null) return stay(held.id, problem);
    const asked = { page: held.page, ask: held.ask, block: held.block };
    const steps = blank === null ? held.steps : filled(held.steps, String(answer));
    // Another day still misses its time: that one is asked for next, and nothing lands before every time is known.
    if (blank !== null && blankOf(steps, outline, held.ask) !== null) return decide(owner, key, asked, outline, steps, held.left, true);
    const applied = await applySteps(owner, steps, outline);
    return finished(key, held.id, await landed(key, asked, outline, held.left, applied));
  }

  /** One question back. The conversation holds it, so the owner's answer goes with what it is about. */
  async function askBack(question: string, choices: string[]): Promise<{ status: number; body: AskAnswer }> {
    await meter.recordEnd("question");
    return reply(200, { ok: true, outcome: "question", held: newId(), message: "I have one question before I change anything.", question, choices });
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

  /** size_up's input: a size from the list, one to three understood lines; the rest cleaned to what the plan may use. Only a size and those lines must be there. */
  function parseSize(raw: unknown, tools: readonly unknown[], page: string, withCatalog: boolean): SizeInput | null {
    const input = wholeInput(tools, SIZE_TOOL, raw);
    if (!isObject(raw) || input === undefined) return null;
    const price = raw.price_change ?? null;
    // With catalog editing off no price can be changed here, so a size_up that carries one is unusable, never a plain medium ask.
    if (price !== null && !withCatalog) return null;
    const { size, understood, needs, pages, photos, reach } = input;
    if (input.huston_part !== undefined && typeof input.huston_part !== "string") return null;
    if (reach !== undefined && !(REACHES as readonly unknown[]).includes(reach)) return null;
    if (typeof size !== "string" || !(SIZES as readonly string[]).includes(size) || !Array.isArray(understood) || typeof needs !== "string" || !Array.isArray(pages) || !Array.isArray(photos)) return null;
    const lines = understood.map((line) => oneLine(line, ASK_LIMITS.maxUnderstoodChars)).filter((line): line is string => line !== null).slice(0, 3);
    if (lines.length === 0) return null;
    const unique = (list: unknown[], ok: (value: string) => boolean, max: number): string[] => [...new Set(list.filter((item): item is string => typeof item === "string" && ok(item)))].slice(0, max);
    const listed = unique(pages, (value) => PAGE_PATH_RE.test(value), ASK_LIMITS.maxPlanPages);
    // A price_change that cannot be read is told to the owner in sizeOutcome, never built as a plain medium ask.
    const given = withCatalog && size === "medium" ? (input.price_change ?? null) : null;
    const priceAsked = given !== null && !(isObject(price) && (price.target === "none" || Object.values(price).every((value) => value === null || value === "" || value === 0)));
    // Money: a key it does not have may be a condition of the owner's, so it is not dropped here as it is elsewhere, and the change is told.
    const known = isObject(given) && isObject(price) && Object.entries(price).every(([key, value]) => value === null || key in given);
    const priceChange = priceAsked && known ? parsePriceChange(Object.fromEntries(Object.entries(given).filter(([, value]) => value !== "" && value !== null))) : null;
    return {
      ...(priceAsked ? { priceAsked: true as const } : {}),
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
  async function sizeOutcome(owner: Owner, key: string, body: Body, asked: string, input: unknown, tools: readonly unknown[], outline: PlanOutline, withCatalog: boolean): Promise<{ status: number; body: AskAnswer }> {
    const parsed = parseSize(input, tools, body.page, withCatalog);
    if (parsed) parsed.photos = [...new Set([...trace.pictures, ...parsed.photos])].slice(0, ASK_LIMITS.maxPlanPhotos);
    if (parsed === null) {
      log("ask_unusable");
      return reply(200, { ok: false, outcome: "unusable", message: UNUSABLE });
    }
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
        const pageName = outline.pages.find((page) => page.path === body.page)?.name ?? body.page;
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
      const sid = newId();
      await kv.put(`asksize:${key}`, JSON.stringify({ sid, page: body.page, ask: asked, understood: priced ? understood : parsed.understood, photos: parsed.photos, reach: parsed.reach, ...(priced ? { priceChange: priced } : {}), ...(parsed.hustonPart === "" ? {} : { huston: parsed.hustonPart }) }), { expirationTtl: ASK_LIMITS.sayBackHoldSeconds });
      return reply(200, { ok: true, outcome: "say-back", held: sid, message: "Here is what I think you want:", understood, cost: ASK_COSTS.medium, reach: parsed.reach, ...(parsed.hustonPart === "" ? {} : { hustonPart: parsed.hustonPart }) });
    }
    const page = outline.pages.find((entry) => entry.path === body.page);
    const pageName = page?.name ?? body.page;
    const section = body.block === null ? undefined : page?.layout?.entries.find((entry) => entry.key === String(body.block))?.title;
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
    trace.ended = true;
    await kv.delete(`asksize:${key}`);
    const tour = found.catalogPath === null ? [] : change.target === "choice" ? [{ page: found.catalogPath, label: found.label }] : found.pieces.map((piece) => ({ page: found.catalogPath as string, label: `${piece.name}'s base price` }));
    // A part only Huston Logic can do stays on offer, as after any Build: Send uses the same held write-up.
    if (ends.hustonPart !== "") await kv.put(`askout:${key}`, JSON.stringify({ page: ends.page, ask: ends.asked, understood: ends.understood, needs: ends.hustonPart, where: `${ends.page}, and the catalog's prices` }), { expirationTtl: ASK_LIMITS.holdSeconds });
    await meter.recordEnd("done");
    return reply(200, { ok: true, outcome: "done", message: `Changed: ${found.label}, not yet published.`, count: found.count ?? 0, changed: [], ...(tour.length > 0 ? { tour } : {}), ...(ends.hustonPart === "" ? {} : { hustonPart: ends.hustonPart, addedEvents: false }) });
  }

  /** The plan call's request: the same tools with their page, over every page the owner's choice reaches, and the files to look at. */
  async function buildPlan(owner: Owner, outline: PlanOutline, input: { page: string; ask: string; understood: string[]; reach: Reach; photos: string[] }): Promise<Omit<BuiltAsk, "outline"> & { images: string[] }> {
    const offered = await editor.editSections();
    const pages = input.reach === "page" && outline.pages.some((entry) => entry.path === input.page) ? [input.page] : outline.pages.map((entry) => entry.path);
    const { map, parts, tags } = buildContext({ outline, choices: !offered.isError && Array.isArray(offered.data) ? offered.data : [], page: input.page, block: null, plan: pages });
    const images: string[] = [];
    const sent: string[] = [];
    for (const id of input.photos.slice(0, ASK_LIMITS.maxPlanPhotos)) {
      if (map.files.get(id)?.kind !== "photo") continue;
      const bytes = await editor.planPhoto(id, ASK_LIMITS.planPhotoPx);
      if (!bytes) continue;
      images.push(toBase64(bytes));
      sent.push(id);
    }
    const offer = offerOf(outline, false);
    const context: AskContext = await editor.aiContext(owner);
    return { map, images, tools: askTools(offer, true), system: planSystem({ offer, tags, voice: await voiceGuide(), context }), user: planMessage({ ask: input.ask, understood: input.understood, reach: input.reach, parts, context, photoIds: sent, room: outline.room, pages: pages.length }) };
  }

  /** A plan asks nothing, so a time it left open is a part left; and it stays on as many pages as one publish may touch. */
  function readPlan(read: ReturnType<typeof readCalls>): { steps: Step[]; left: LeftPart[] } {
    const left = [...read.left.map(withAddPhoto), ...(read.question === undefined ? [] : [read.choices ? { what: `${read.question} Ask again with its date.` } : read.own ? { what: `${read.question} Ask again with it.` } : { what: `Your different hours need a time: ${read.question}`, kind: "person" as const }])];
    const pages = new Set<string>();
    let over = 0;
    const steps = read.steps.filter((step) => {
      if (step.do === "closure" && !step.closed && (step.opens === null || step.closes === null)) {
        left.push({ what: "Your different hours need a time.", kind: "person" });
        return false;
      }
      const page = pageOfStep(step);
      if (page === null || pages.has(page)) return true;
      if (pages.size >= ASK_LIMITS.maxPlanPages) {
        over += 1;
        return false;
      }
      pages.add(page);
      return true;
    });
    left.push(...noRoom(over, `one publish changes at most ${ASK_LIMITS.maxPlanPages} pages`));
    // What only the owner can say (what a photo shows, a line the plan left out) is left as its question, one for each step; the rest lands.
    const ready: Step[] = [];
    for (const step of steps) {
      const gap = firstGap([step]);
      if (gap) left.push({ what: gap.question });
      else ready.push(step);
    }
    return { steps: ready, left };
  }

  async function build(owner: Owner, chosen?: Record<string, unknown>): Promise<{ status: number; body: AskAnswer }> {
    const waiting = await kv.get(`asksize:${await ownerKey(owner.email)}`, "json");
    return onTurn(owner, chosen?.held ?? (isObject(waiting) ? waiting.sid : undefined), (key) => buildHeld(owner, key, waiting, chosen));
  }

  async function buildHeld(owner: Owner, key: string, sayBack: unknown, chosen?: Record<string, unknown>): Promise<{ status: number; body: AskAnswer }> {
    if (!isObject(sayBack) || typeof sayBack.sid !== "string" || typeof sayBack.page !== "string" || typeof sayBack.ask !== "string" || !Array.isArray(sayBack.understood) || !Array.isArray(sayBack.photos)) return refuse(HELD_GONE);
    const { sid, page, ask: asked } = sayBack;
    if (chosen?.held !== undefined && chosen.held !== sid) return refuse(HELD_OTHER);
    const understood = sayBack.understood.filter((line): line is string => typeof line === "string");
    const photoIds = sayBack.photos.filter((id): id is string => typeof id === "string");
    const hustonPart = typeof sayBack.huston === "string" ? sayBack.huston : "";
    const held = sayBack.reach === "site" ? "site" : "page";
    const reach: Reach = chosen?.reach === "page" || chosen?.reach === "site" ? chosen.reach : held;
    const priceChange = parsePriceChange(sayBack.priceChange);

    // One Build at a time for a say-back, and at most `maxBuildAttempts` tries. The claim is written once, before the plan call, straight
    // to KV; a try that ends with a retry left writes `askbuilt` (once) to release it, and one that ends the say-back deletes `asksize`.
    const { attempts, live } = await buildClaim(key, sid);
    const attempt = attempts + 1;
    if (live) return reply(409, { ok: false, outcome: "running", message: BUILD_RUNNING });
    if (attempt > ASK_LIMITS.maxBuildAttempts) {
      await endWaiting(key);
      return refuse(HELD_GONE);
    }

    const extra = ASK_COSTS.medium - ASK_COSTS.small;
    const taken = await meter.take(key, extra);
    if (!taken.ok) {
      const credits = await meter.credits();
      if (taken.reason === "too-fast") return { status: 429, body: { ok: false, outcome: "too-fast", message: "That is a lot of asks at once. Wait a minute, then try again.", credits } };
      const have = taken.which === "month" ? `You have ${credits.left} left this month, and they renew ${credits.renews}.` : `You have ${credits.dailyLeft} left today, and they renew tomorrow.`;
      return { status: 429, body: { ok: false, outcome: "no-credits", message: `Building this takes ${extra} more asks. ${have} Nothing was spent.`, credits } };
    }
    await real.put(`askbuild:${key}`, JSON.stringify({ sid, id: trace.id, attempt, until: now().getTime() + ASK_LIMITS.planTimeoutMs + 15_000 }), { expirationTtl: ASK_LIMITS.sayBackHoldSeconds });

    // The extra asks are given back only when the service itself failed (no answer, a timeout, a non-2xx) or our own side did (the outline,
    // GitHub, an exception). A plan the AI answered but we could not use keeps them (build 10, C1).
    let paid = true;
    const giveBack = async (): Promise<void> => {
      if (!paid) return;
      paid = false;
      await meter.refund(taken.charged);
    };
    const over = async (): Promise<void> => {
      trace.ended = true;
      await kv.delete(`asksize:${key}`);
    };
    // A try that did not land: the say-back stays for one more Build while tries are left, and is gone when `end` says so.
    const failed = async (end: boolean): Promise<void> => {
      if (end || attempt >= ASK_LIMITS.maxBuildAttempts) await over();
      else await kv.put(`askbuilt:${key}`, JSON.stringify({ sid, attempt }), { expirationTtl: ASK_LIMITS.sayBackHoldSeconds });
    };
    const retry = attempt < ASK_LIMITS.maxBuildAttempts ? " Press Build to try once more, or Cancel." : " That was the second try, so ask again from the start (that takes 1 ask).";
    try {
      // A price change was checked at the say-back and has its own edits: no plan call, the same scaling as the chat tool, one step of history.
      if (priceChange) return await buildPriceChange(owner, key, priceChange, { giveBack, failed, retry, hustonPart, page, asked, understood });
      const read = await editor.planOutline(owner);
      if (read.isError || !read.data) {
        await giveBack();
        await failed(false);
        return reply(502, { ok: false, outcome: "unavailable", message: read.isError ? read.text : GITHUB_DOWN });
      }
      const outline = read.data;
      const plan = await buildPlan(owner, outline, { page, ask: asked, understood, reach, photos: photoIds });
      const result = await callAsk({ apiKey: askKey(deps.env), model: settings.planModel, system: plan.system, user: plan.user, tools: plan.tools, several: true, mustCall: true, maxTokens: ASK_LIMITS.maxPlanOutputTokens, timeoutMs: ASK_LIMITS.planTimeoutMs, images: plan.images, ...(deps.fetch ? { fetch: deps.fetch } : {}) });
      if (result.kind === "no-answer") {
        await giveBack();
        await failed(false);
        log("plan_no_answer", { status: result.status, reason: result.reason });
        if (result.reason === "limit") log("platform_call_limit", { where: "assistant" });
        return reply(502, { ok: false, outcome: "unavailable", message: `${UNAVAILABLE_BUILD}${retry}` });
      }
      await meter.addUsage(settings.planModel, result.usage);
      const calls = result.kind === "tools" ? result.calls : [];
      if (calls.length === 0 || calls.filter((call) => call.name !== LEAVE_TOOL).length > ASK_LIMITS.maxPlanSteps) {
        await failed(true);
        log("plan_unusable");
        return reply(200, { ok: false, outcome: "unusable", message: PLAN_UNUSABLE });
      }
      const planned = readPlan(readCalls(calls, plan.tools, plan.map, asked, [...(await thread(key).turns()).map((turn) => turn.ask), asked].join("\n")));
      const nothing = async (left: readonly LeftPart[], count?: number) => {
        await failed(true);
        return reply(200, { ok: false, outcome: "refused", message: NOTHING_LANDED, ...(left.length > 0 ? { problems: left.map((part) => part.what) } : {}), ...(count === undefined ? {} : { count }) });
      };
      if (planned.steps.length === 0) {
        log("plan_empty");
        return await nothing(planned.left);
      }
      // A plan that takes words out names them first: it is said back once, already paid for, and lands on Do it.
      if (planned.steps.some(empties)) {
        const said = await decide(owner, key, { page, ask: asked, block: null }, outline, planned.steps, [...planned.left, ...(hustonPart === "" ? [] : [{ what: `${hustonPart}.`, kind: "person" as const }])], true);
        if (said.status !== 200) {
          await giveBack();
          await failed(false);
          return reply(502, { ok: false, outcome: "unavailable", message: `${said.body.message}${retry}` });
        }
        if (said.body.outcome !== "say-back") return await nothing(said.body.left ?? []);
        await over();
        return said;
      }
      const applied = await applySteps(owner, planned.steps, outline);
      if (applied.isError || !applied.data) {
        await giveBack();
        await failed(false);
        return reply(502, { ok: false, outcome: "unavailable", message: `${applied.isError ? applied.text : GITHUB_DOWN}${retry}` });
      }
      const { value, count } = applied.data;
      const run = value as Run;
      const left = [...planned.left, ...run.left];
      if (run.count === 0) return await nothing(left, count);
      await over();
      // The part only Huston Logic can do waits for the owner's choice: Send uses the same held write-up as a big ask.
      const huston = hustonPart === "" ? {} : { hustonPart, addedEvents: run.addedEvents === true };
      if (hustonPart !== "") {
        const pageName = outline.pages.find((entry) => entry.path === page)?.name ?? page;
        await kv.put(`askout:${key}`, JSON.stringify({ page, ask: asked, understood, needs: hustonPart, where: `${pageName} (${page}), and what was just built` }), { expirationTtl: ASK_LIMITS.holdSeconds });
      }
      const changed = changedWords(run, outline);
      if (left.length > 0) {
        await meter.recordEnd("partial");
        // One held write-up: the parts left join the part only a person can set up.
        await holdLeft(key, { page, ask: asked, block: null }, outline, [...left, ...(hustonPart === "" ? [] : [{ what: `${hustonPart}.`, kind: "person" as const }])]);
        return reply(200, { ok: true, outcome: "partial", message: changed, count, changed: run.changed, did: run.did, tour: run.tour, left, words: asked, ...(await offerFor(left)), ...huston });
      }
      await meter.recordEnd("done");
      return reply(200, { ok: true, outcome: "done", message: changed, count, changed: run.changed, did: run.did, tour: run.tour, ...huston });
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
    apply,
    buildAsk,
    buildPlan,

    async cancel(owner: Owner, raw?: Record<string, unknown>): Promise<{ status: number; body: AskDropAnswer }> {
      const key = await ownerKey(owner.email);
      // A say-back with an id is let go by that id: another screen's stays.
      const named = typeof raw?.held === "string" ? raw.held : null;
      const [held, size] = await Promise.all([named === null ? null : heldAsk(key), kv.get(`asksize:${key}`, "json")]);
      if (isObject(size) && (named === null || size.sid === named) && (await buildClaim(key, size.sid)).live) return { status: 409, body: { ok: false, count: 0, message: BUILD_STAYS } };
      if (named === null || !isObject(size) || size.sid === named) await kv.delete(`asksize:${key}`);
      if (!held || held.id === named) await kv.delete(`askheld:${key}`);
      const turn = await thread(key).find((entry) => entry.waiting && (named === null || entry.held === named));
      const message = cancelledLine(turn);
      if (turn) thread(key).end(turn.id, { state: turn.did.length > 0 ? "done" : "nothing", said: message });
      return { status: 200, body: { ok: true, count: 0, message } };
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

    thread: async (owner: Owner): Promise<TurnView[]> => thread(await ownerKey(owner.email)).view(),

    async clear(owner: Owner): Promise<{ status: number; body: AskThreadAnswer }> {
      const key = await ownerKey(owner.email);
      thread(key).clear();
      await endWaiting(key);
      await kv.delete(`askout:${key}`);
      return { status: 200, body: { ok: true, message: "You can start again." } };
    },

    async note(owner: Owner, raw: unknown): Promise<{ status: number; body: AskThreadAnswer }> {
      const body = parseBody(isObject(raw) ? { ...raw, block: null } : raw);
      const said = isObject(raw) ? oneLine(raw.said, ASK_LIMITS.maxQuestionChars) : null;
      if (typeof body === "string" || body.ask === "" || body.ask.length > ASK_LIMITS.maxAskChars || said === null) return { status: 400, body: { ok: false, message: typeof body === "string" ? body : "Say what was asked and what was done." } };
      const key = await ownerKey(owner.email);
      await thread(key).put({ id: body.id, at: now().toISOString(), page: body.page, block: null, ask: body.ask, photos: [], tapped: null, state: "done", said, did: [], about: [], held: null, waiting: false, free: true }, false);
      return { status: 200, body: { ok: true, message: said } };
    },

    async running(owner: Owner): Promise<RunningAsk | null> {
      const key = await ownerKey(owner.email);
      const run = await real.get(`askrun:${key}`, "json");
      if (!isObject(run) || typeof run.id !== "string" || typeof run.ask !== "string" || typeof run.page !== "string" || !Array.isArray(run.photos) || typeof run.until !== "number" || run.until <= now().getTime()) return null;
      const turn = await thread(key).find((entry) => entry.id === run.id);
      if (turn && !(turn.state === "failed" && (turn.tries ?? 1) < Number(run.attempt))) return null;
      if (await thread(key).clearedSince(String(run.at))) return null;
      return { id: run.id, ask: run.ask, page: run.page, photos: run.photos.filter((id): id is string => typeof id === "string") };
    },

    async offer(owner: Owner, raw: unknown): Promise<{ status: number; body: AskAnswer }> {
      const at = isObject(raw) ? raw : {};
      const { page: path, block, list: pointer, limit } = at;
      if (typeof path !== "string" || (typeof block !== "number" && typeof block !== "string") || typeof pointer !== "string" || !(typeof limit === "number" && Number.isInteger(limit) && limit > 0 && limit < 1000)) return refuse(CANT.old, false);
      const allowance = deps.big ? await deps.big.allowance() : null;
      if (!allowance) return reply(200, { ok: false, outcome: "nothing", message: NO_BUILDS });
      const read = await editor.planOutline(owner);
      if (read.isError || !read.data) return reply(502, { ok: false, outcome: "unavailable", message: read.isError ? read.text : GITHUB_DOWN });
      const page = read.data.pages.find((entry) => entry.path === path);
      const section = page?.layout?.entries.find((entry) => entry.key === String(block) && !entry.removed);
      const list = page?.lists.find((entry) => String(entry.block) === String(block) && entry.pointer === pointer);
      if (!page || !section || !list) return refuse(CANT.old);
      const name = section.heading || section.title;
      const many = manyOf(list.itemWord, limit);
      const words = `A version of “${name}” that holds more than ${limit} ${many}`;
      const understood = [`A new version of “${name}” on your ${page.name} page, with what is in it now.`, `It holds more than ${limit} ${many}.`];
      const needs = `A section like “${name}” (${section.title}) on ${page.name} (${path}) that holds more than ${limit} ${many}. It takes that section's place, with its words and ${manyOf(list.itemWord, 2)}.`.slice(0, ASK_LIMITS.maxNeedsChars);
      await kv.put(`askout:${await ownerKey(owner.email)}`, JSON.stringify({ page: path, ask: words, understood, needs, build: true, where: `${page.name} (${path}), the ${section.title} section` }), { expirationTtl: ASK_LIMITS.holdSeconds });
      return reply(200, { ok: true, outcome: "big", message: "This needs something new built for your site.", words, understood, needs, bigBuild: allowance });
    },

    /** Writes what the request held, each key once. */
    async flush(): Promise<void> {
      await buffer.flush();
      await threadOf?.flush();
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
    const work = (async () => {
      try {
        return await run(session);
      } finally {
        await session.flush();
      }
    })();
    deps.waitUntil?.(work.catch(() => undefined));
    return work;
  }
  return {
    ...(big ? { big } : {}),
    ask: (owner, body) => within((session) => session.ask(owner, body)),
    suggest: (owner, body) => within((session) => session.suggest(owner, body)),
    describe: (owner, body) => within((session) => session.describe(owner, body)),
    tidy: (owner, body) => within((session) => session.tidy(owner, body)),
    build: (owner, body) => within((session) => session.build(owner, body)),
    apply: (owner, body) => within((session) => session.apply(owner, body)),
    cancel: (owner, body) => within((session) => session.cancel(owner, body)),
    drop: (owner) => within((session) => session.drop(owner)),
    send: (owner, body) => within((session) => session.send(owner, body)),
    state: (lastAsk) => within((session) => session.state(lastAsk)),
    thread: (owner) => within((session) => session.thread(owner)),
    running: (owner) => within((session) => session.running(owner)),
    clear: (owner) => within((session) => session.clear(owner)),
    note: (owner, body) => within((session) => session.note(owner, body)),
    offer: (owner, body) => within((session) => session.offer(owner, body)),
    usage: () => within((session) => session.usage()),
  };
}
