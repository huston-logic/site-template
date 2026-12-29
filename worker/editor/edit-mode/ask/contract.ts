// The ask box's contract (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md): route bodies and answers, the
// caps and the price table. The Worker (ask/*.ts) and the browser (../ask-script.ts) both follow it. Import-free apart from types.
import type { BodyPart } from "../../../../src/blocks/schema.ts";

/** The models a site may choose (`editor.editMode.ai.model`). */
export const ASK_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5"] as const;
export type AskModel = (typeof ASK_MODELS)[number];
/** The models that take a request forcing a tool (`tool_choice` "any" or "tool"). Every other one answers it with a 400, so a model not listed here is asked in words instead (provider.ts). */
export const FORCED_TOOL_MODELS: readonly string[] = ["claude-haiku-5-5"];

/** `editor.editMode.ai` in site.config.ts. */
export interface AskSettings {
  enabled: boolean;
  model: AskModel;
  /** The model that writes a medium ask's plan once the owner says Build (build 9, A3). */
  planModel: AskModel;
  monthlyCredits: number;
  dailyCredits: number;
  /** Big builds (a new section design built in the open; design 2026-12-13-edit-mode-big-asks-design.md). `perMonth` 0 is off; above it the offer still waits for the site's GitHub setup (ask/big-ready.ts). */
  bigAsks: BigAsksSettings;
}

/** `editor.editMode.ai.bigAsks`: `selfServe` stays false until Huston Logic has reviewed the first ten builds, so Accept sends them for a final look. */
export interface BigAsksSettings {
  perMonth: number;
  selfServe: boolean;
}

export const DEFAULT_BIG_ASKS: BigAsksSettings = { perMonth: 2, selfServe: false };

export const DEFAULT_ASK_SETTINGS: AskSettings = { enabled: false, model: "claude-haiku-5-5", planModel: "claude-sonnet-5-5", monthlyCredits: 100, dailyCredits: 30, bigAsks: DEFAULT_BIG_ASKS };

/** Hard caps on one ask (A10). */
export const ASK_LIMITS = {
  /** How often one message may be run on the ask it took: a run that was cut off left nothing to answer with. */
  maxTries: 3,
  minAskChars: 2,
  /** The photos one message may carry, and how many of an earlier message's are shown again to one that carries none. */
  maxPhotos: 12,
  maxEarlierPhotos: 4,
  /** The places offered for a photo sent with no words, beside a new part. */
  maxPlaces: 5,
  maxAskChars: 500,
  /** The demo's page data; an owner's ask is shortened to `maxPageChars` instead. */
  maxPageDataChars: 20_000,
  /** The page an ask is about, as JSON: past this its far sections are shortened, never the tapped one (build 13). */
  maxPageChars: 24_000,
  /** The posts, events and people the page shows, as JSON. */
  maxDocsChars: 8000,
  /** The steps one reply may hold: the first call's, and the plan's (`maxPlanSteps`). */
  maxSteps: 8,
  /** The answers a question back may offer. */
  maxChoices: 4,
  maxChoiceChars: 60,
  /** The site's voice guide is cut to this many characters in the system text. */
  maxVoiceChars: 6000,
  maxOutputTokens: 3000,
  timeoutMs: 30_000,
  /** The plan call may write up to `maxPlanOutputTokens`, so it waits longer than a small ask (a Worker is not billed for time spent waiting on a fetch). */
  planTimeoutMs: 120_000,
  /** Build is tried at most this many times for one say-back; after that the say-back is gone and the owner asks again. */
  maxBuildAttempts: 2,
  asksPerMinute: 8,
  maxChanges: 20,
  maxQuestionChars: 300,
  maxReasonChars: 300,
  /** How long a question back, or a "needs Huston Logic" answer waiting for Send, is kept. */
  holdSeconds: 3600,
  /** A plan has at most this many steps, on at most `maxPlanPages` pages (build 9, A3). */
  maxPlanSteps: 40,
  maxPlanPages: 5,
  maxPlanOutputTokens: 8000,
  /** The page outline the plan call gets is cut to this many characters. */
  maxOutlineChars: 40_000,
  /** At most this many of the owner's photos go to the plan call, each downsized to `planPhotoPx` on its long side. */
  maxPlanPhotos: 12,
  planPhotoPx: 768,
  /** How long a say-back waits for Build. */
  sayBackHoldSeconds: 3600,
  /** Longest line of "what I understood", and of "what would need building". */
  maxUnderstoodChars: 200,
  maxNeedsChars: 300,
  /** The part of a medium ask that needs Huston Logic, as a line. */
  maxHustonPartChars: 300,
  maxFiles: 60,
  /** One describe call takes at most this many photos, each downsized to `planPhotoPx` (build 12). */
  maxDescribePhotos: 6,
  maxDescribeOutputTokens: 1000,
  /** Tidy (build 12): the owner's notes and title, what the post may take to write, and how long it is waited for. */
  maxNotesChars: 6000,
  maxTidyTitleChars: 90,
  maxTidyOutputTokens: 4000,
  tidyTimeoutMs: 60_000,
} as const;

/** What an ask costs in credits (A6): a small ask is paid on the first call, a medium ask pays the rest on Build. Describing up to six photos is 1, tidying notes into a post 2 (build 12). */
export const ASK_COSTS = { small: 1, medium: 5, describe: 1, tidy: 2 } as const;

/** The triage tool offered with the small tools in the first call (A1). */
export const SIZE_TOOL = "size_up";
/** How far a medium ask reaches: the page the owner is on, or the whole site (build 10, E2). */
export const REACHES = ["page", "site"] as const;
export type Reach = (typeof REACHES)[number];
export const SIZES = ["medium", "big", "huston"] as const;
export type AskSize = (typeof SIZES)[number];

/** The kinds of item an ask may add (never a testimonial: it needs the client's written OK). */
export const ASK_DOC_KINDS = ["events", "posts", "team", "videos", "episodes"] as const;

/**
 * One part of an ask that was not done, as one plain sentence. `kind` says who can do it: something new has to be built, or a person. With no
 * `kind` the owner does it here (a photo's words, or publishing first), so nothing is offered beside it.
 */
export interface LeftPart {
  what: string;
  /** What it is, in the owner's own words (step-words.ts, `leftName`). */
  name?: string;
  kind?: "build" | "person";
  /** The limit that stopped it, by the name of its row in src/edit-mode/limits.ts. */
  limit?: string;
  /** The one thing to press about it, in place of a person. */
  button?: LeftButton;
}

/** What a button beside a part that was not done does. The screens have one handler for each `go`. */
export interface LeftButton {
  label: string;
  go: "publish" | "new-page" | "duplicate" | "build" | "add-photo" | "open-page" | "changes" | "ask";
  /** What it is about: the page, the section's key and the list's pointer, where the handler needs them. */
  page?: string;
  section?: string;
  list?: string;
  /** open-page: the message to send once that page is open, with the same photos and a new id. ask: the one that takes up the offer. */
  ask?: string;
  /** ask: what can be done instead, as one line that starts with "I can"; it stands above the button. */
  says?: string;
}

/** The one detail a say-back asks for in place of Do it: a time. `choices` are written HH:MM, as the answer is. */
export interface AskBlank {
  kind: "time";
  /** The day it is about, YYYY-MM-DD. */
  day: string;
  question: string;
  choices: string[];
}

/** One thing an ask changed, for the "show what changed" tour (build 10, A1): the page, and the field (`pointer`, as on the page file) or the section (`section`, its key) it is in. */
export interface AskTarget {
  page: string;
  pointer?: string;
  section?: string;
  label: string;
}

/** The demo's three tools (worker/try-it/ask.ts). An owner's ask has the ones in tools.ts. */
export const ASK_TOOLS = { change: "change_text", question: "ask_owner", cannot: "cannot_do_here" } as const;

/** Dollars per million tokens (A11). Cache writes cost 1.25 times the input price, cache reads 0.1 times. */
export const ASK_PRICES: Record<AskModel, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
};

export const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_VERSION = "2026-10-21";

/** Where the ask box's code goes inside build 1's script (script.ts). The route replaces it with ASK_SCRIPT or "". */
export const ASK_MARKER = "/*HL_ASK*/";

export interface AskCredits {
  /** Asks left this month (never below 0). */
  left: number;
  monthly: number;
  /** Asks left today (never below 0). */
  dailyLeft: number;
  daily: number;
  /** Plain words for when credits come back, e.g. "on 1 January" or "tomorrow" (whichever cap is the nearer limit). */
  renews: string;
}

/** POST /owner/edit/ask */
export interface AskRequest {
  /** The message's own id, made by the browser (12 to 64 letters, digits and dashes). The same id is the same message. */
  id?: string;
  page: string;
  /** The page file's block index the ask is aimed at (`data-hl-b`), or null for the whole page. */
  block: number | null;
  ask: string;
  /** True when this answers the question the last ask got back. */
  answering?: boolean;
  /**
   * The full pointer of the field the owner tapped: `/blocks/<n>/content<field>` on the page, or a document's key and pointer
   * ("item:posts/<slug>/title", "settings:business/phone"). Used only when it is a field offered for this ask.
   */
  tapped?: string;
  /**
   * True when `block` or `tapped` was tapped since the last message was sent, false when the browser only names it again. Absent, the same place
   * as the newest message's counts as the old tap: "it" is then what that message was about.
   */
  tappedNow?: boolean;
  /** Ids of the owner's uploaded photos sent with the message, in order, at most 12. With photos `ask` may be "". */
  photos?: string[];
}

export type AskOutcome = "done" | "question" | "nothing" | "say-back" | "big" | "partial" | "unusable" | "refused" | "no-credits" | "too-fast" | "unavailable" | "running";

/**
 * The answer to POST /owner/edit/ask. HTTP 200 for done, question, say-back, partial, nothing and unusable (the ask reached the
 * AI); 400 for a bad ask (refused before the AI, no credit used);
 * 202 for running (the same message is still being worked on: ask again in a few seconds, with the same id);
 * 429 for no-credits and too-fast; 502 for unavailable (the credit was given back, or is kept for the same message sent again). `message` is always plain words
 * for the owner, shown as text.
 */
export interface AskAnswer {
  ok: boolean;
  outcome: AskOutcome;
  message: string;
  /** Absent only on a 400 for a malformed body. */
  credits?: AskCredits;
  /** done: the draft's new count and what changed. */
  count?: number;
  changed?: { pointer: string; label: string; page?: string }[];
  /** question: the question back, as text. */
  question?: string;
  /** question: up to four short answers the owner can tap. */
  choices?: string[];
  /** question: places to tap where a photo sent with no words can go. `ask` is sent as the owner's next message, with the same photos and `answering`. */
  chips?: { label: string; ask: string }[];
  /** question: what the owner does to answer it, when that is not words: Add photo. */
  button?: LeftButton;
  /** question: it asks what a photo shows, so the screen gives it a box of its own for the description, and the answer makes no AI call. */
  photoWords?: true;
  /** say-back of a held ask (build 13): what will change, one line per step, in the editor's words. A medium ask's say-back has `understood` in its place. */
  lines?: string[];
  /** say-back of a held ask: the one detail missing, asked in place of Do it. */
  blank?: AskBlank;
  /** say-back of a held ask, and question: the id it is held under, which Do it, an answer and Cancel send back. On a refusal: that ask is still held, so its question stays up. */
  held?: string;
  /** refused: what waited is gone; these words sent as a new message ask for it again. */
  again?: string;
  /** say-back, partial and nothing: the parts no step can do. */
  left?: LeftPart[];
  /** nothing, partial and big: the owner's words the held write-up carries, for the request screen's box. */
  words?: string;
  /** refused: the site's checks, in plain words. */
  problems?: string[];
  /** say-back and big: what the AI understood, one plain line each. */
  understood?: string[];
  /** say-back, and done or partial after a Build that had one: the part of the ask only Huston Logic can do (build 10, V3), as one plain line. */
  hustonPart?: string;
  /** done or partial after a Build with a Huston Logic part: whether the plan added an events list or events. */
  addedEvents?: boolean;
  /** say-back: how far the plan reaches, which the owner may switch before Build. */
  reach?: Reach;
  /** say-back: what Build costs in all, and how many more credits Build takes now (cost minus the one already spent). */
  cost?: number;
  /** big: what would need building, as text. */
  needs?: string;
  /** big, and an answer with a part left to build, only while a build could start (a runner is wired and GitHub's setup is proved): the month's allowance, for the Build it for me offer. */
  bigBuild?: BigAllowance;
  /** done and partial after a plan: where each change is, in order, for the tour that shows them one by one. */
  tour?: AskTarget[];
  /** Where something changed: the stamp of its step in the draft's history (`undoAt` while it is the newest), so Undo under the reply never takes back another change. */
  step?: string;
  /** done and partial: every change that was made, one plain line each, as things are now ("“Our tea” is hidden now"). The message holds the line of a single change as it stands here. */
  did?: string[];
}

/** POST /owner/edit/ask/do, after a say-back with `lines`: applies the held steps with no AI call and no charge, and answers an AskAnswer. */
export interface AskDoRequest {
  /** The say-back's own id: another one is held when the owner asked for something else after it. */
  held: string;
  /** The blank's time, HH:MM. */
  answer?: string;
}

/** POST /owner/edit/ask/build takes no body and answers an AskAnswer; POST /owner/edit/ask/cancel takes the say-back's `held`, when it has one. */

/** A message that is being worked on, for a page opened meanwhile: it shows the words and asks again with the same id until there is an answer. */
export interface RunningAsk {
  id: string;
  ask: string;
  page: string;
  photos: string[];
}
/** GET /owner/edit/ask/thread answers { ok, thread: TurnView[], running: RunningAsk | null } (ask/thread.ts), oldest first; POST /owner/edit/ask/clear and /ask/note answer this. */
export interface AskThreadAnswer {
  ok: boolean;
  message: string;
}
/** POST /owner/edit/ask/note: a free command, after it ran. */
export interface AskNoteRequest {
  id: string;
  page: string;
  ask: string;
  /** What was done, in the editor's words. */
  said: string;
}

/**
 * POST /owner/edit/ask/offer: Build it for me by a tap, on a list that is full and has no design that holds more. It answers an AskAnswer: `big`
 * with the month's allowance, or `ok` false where nothing can be built (Duplicate and Send to a person are what is left).
 */
export interface AskOfferRequest {
  page: string;
  /** The section's key: its index in the page file, or "@<id>". */
  block: number | string;
  /** The list's pointer in the section's content. */
  list: string;
  /** How many it holds. */
  limit: number;
}

/** POST /owner/edit/ask/drop answers { ok, count, message }; POST /owner/edit/ask/send answers { ok, message, request? }. */
export interface AskDropAnswer {
  ok: boolean;
  count: number;
  message: string;
}
export interface AskSendAnswer {
  ok: boolean;
  message: string;
  request?: number;
}

/** Added to GET /owner/edit/state (and /status) only while the ask box is on. */
export interface AskState {
  credits: AskCredits;
  /** The last ask's edits that are still in the draft, or null. */
  lastAsk: { count: number } | null;
  /** The owner's build in flight, or one that ended and has not been read about; only while big builds are on. */
  build?: BigNow | null;
}

/** The boot line's `ask` key, only while the ask box is on. */
export interface AskBoot {
  maxAskChars: number;
  /** True only while big builds are on and a runner is wired. Whether one is offered is each answer's own `bigBuild`. */
  big?: true;
}

/** The month's counts (A11): never the words. */
export interface AskUsage {
  month: string;
  asks: number;
  tokensIn: number;
  tokensOut: number;
  cacheRead: number;
  cacheWrite: number;
  /** Estimated cost in millionths of a US dollar. */
  costMicros: number;
  /** How each ask ended (A7): counts only. */
  ended: AskEnded;
}

export interface AskEnded {
  done: number;
  question: number;
  partial: number;
  sent: number;
}

/** The two tools a suggestion call may use (Edit mode, build 5, design P6). Nothing else is offered. */
export const SUGGEST_TOOLS = { offer: "offer_options", cannot: "cannot_do_here" } as const;

export const SUGGEST_STYLES = ["shorter", "friendlier", "punchier", "typos"] as const;
export type SuggestStyle = (typeof SUGGEST_STYLES)[number];

/** Most options one suggestion offers. */
export const SUGGEST_MAX_OPTIONS = 3;

/** POST /owner/edit/ask/suggest */
export interface SuggestRequest {
  /** A page path with a live page file (or a draft new page). */
  page: string;
  /** /blocks/<n or @id>/content<field>: a text field of a section on that page. */
  pointer: string;
  style: SuggestStyle;
  /** The words in the box, not saved yet ("Shorten it for me"); at most twice what the field holds is read. Without it the words are the draft's. */
  typed?: string;
}

export type SuggestOutcome = "options" | "cannot" | "unusable" | "refused" | "no-credits" | "too-fast" | "unavailable";

/**
 * The answer to POST /owner/edit/ask/suggest. HTTP 200 for options, cannot and unusable (the AI answered; a credit was used);
 * 400 for a request refused before the AI (no credit used); 429 for no-credits and too-fast; 502 for unavailable (the credit
 * was given back). Nothing is saved: picking an option is a normal POST /owner/edit/draft. `message` is always plain words.
 */
export interface SuggestAnswer {
  ok: boolean;
  outcome: SuggestOutcome;
  message: string;
  /** Absent only on a 400 for a malformed body. */
  credits?: AskCredits;
  /** options: one to three, each already checked against the field's limits. */
  options?: string[];
  /** cannot: the AI's reason, as text. */
  reason?: string;
  /** refused: why, in plain words. */
  problems?: string[];
}

/** The one tool a describe call must use (build 12, spec 7.3). */
export const DESCRIBE_TOOL = "describe_photos";
/** The one tool a tidy call must use (build 12, spec 7.4). */
export const TIDY_TOOL = "write_post";

/** POST /owner/edit/ask/describe: 1 to `maxDescribePhotos` ids of photos in the owner's uploads. */
export interface DescribeRequest {
  uploads: string[];
}

export interface PhotoDescription {
  id: string;
  alt: string;
}

/**
 * The answers to POST /owner/edit/ask/describe and /owner/edit/ask/tidy. HTTP 200 for done and unusable (the AI answered, so the credits
 * are used); 400 for a request refused before the AI (no credit used); 429 for no-credits and too-fast; 502 for unavailable (the credits
 * were given back). One unusable answer gives them back too: a post withheld because it names a web address the notes do not hold. Nothing is saved. `message` is always plain words.
 */
export type ExtraOutcome = "done" | "unusable" | "refused" | "no-credits" | "too-fast" | "unavailable";

export interface ExtraAnswer {
  ok: boolean;
  outcome: ExtraOutcome;
  message: string;
  /** Absent only on a 400 for a malformed body. */
  credits?: AskCredits;
}

export interface DescribeAnswer extends ExtraAnswer {
  /** done: one for each photo the AI described within the site's rules; a photo that is missing here keeps its empty box. */
  descriptions?: PhotoDescription[];
}

/** POST /owner/edit/ask/tidy: rough notes (line breaks allowed) and, when the owner typed one, the title. */
export interface TidyRequest {
  title?: string;
  notes: string;
}

/** A post as the AI wrote it, already within the posts collection's rules. */
export interface TidyPost {
  title: string;
  summary: string;
  body: BodyPart[];
}

export interface TidyAnswer extends ExtraAnswer {
  /** done: the post, for the owner to read and change; it is saved only when they press Save. */
  post?: TidyPost;
}

export const TIDY_TOO_LONG = "That's too long to tidy in one go. Tidy it in two parts.";

/** The big build's states, as the runner reports them (B9). */
export const BIG_STATES = ["queued", "building", "checks", "ready", "failed"] as const;
export type BigState = (typeof BIG_STATES)[number];

/** The month's builds: how many there are, how many are left and when they renew. `stopped`: none can start, though builds are left, because too many were started; the line to show. `fewer`: some can, but not all that are left, for the same reason. */
export interface BigAllowance {
  perMonth: number;
  left: number;
  renews: string;
  stopped?: string;
  fewer?: true;
}

/** The owner's build in the state answers' `ask.build`: where it was when last looked at. "live" and "accepted": it has ended, and the owner has not read how. */
export interface BigNow {
  state: BigState | "live" | "accepted";
  message: string;
  previewUrl?: string;
  /** ready: the commit the preview was made from. */
  head?: string;
}

/** The answers of POST /owner/edit/ask/big/start, /accept and /drop and GET /owner/edit/ask/big/status. `message` is always plain words. */
export interface BigAnswer {
  ok: boolean;
  /** Where the build is. "none" when there is none, or it has ended and nothing is left to read. */
  state?: BigNow["state"] | "none";
  message: string;
  /** ready: the preview link, always an https address the runner returned, and the commit it was made from, which Accept sends back. */
  previewUrl?: string;
  head?: string;
  /** start and status: the month's allowance after this answer. */
  bigBuild?: BigAllowance;
  /** start, refused because the site's GitHub setup is no longer there: the screen takes the offer away. */
  gone?: true;
}
