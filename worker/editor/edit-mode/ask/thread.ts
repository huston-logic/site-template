// The ask box's conversation (design 2026-12-29, sections 2 and 10): the messages of one owner and what each was answered, kept for 30 days in
// `askthread:<ownerKey>`. A turn names what it was about by what stays the same between asks (about.ts); for the AI those names are turned into
// the ids of the request at hand. The conversation goes to the AI as data inside one tag, never as turns of its own and never as instructions.
import { plainText } from "../../../../src/lib/marks.ts";
import { isObject } from "../../json.ts";
import type { About, AskMarks, Was } from "./about.ts";
import type { AskMap } from "./context.ts";
import { ASK_LIMITS, type AskAnswer, type AskOutcome } from "./contract.ts";
import type { Charged } from "./meter.ts";
import { safe } from "./prompt.ts";

export const THREAD_LIMITS = {
  days: 30,
  maxTurns: 60,
  /** What the AI is sent: the newest turns, as JSON. */
  sentTurns: 12,
  sentChars: 6000,
  saidChars: 1500,
  didLines: 12,
  didChars: 300,
  abouts: 20,
} as const;

/** `sending` is the browser's own, for a message with no answer yet; the Worker never writes it. */
export const TURN_STATES = ["done", "say-back", "question", "partial", "nothing", "refused", "big", "failed"] as const;
export type TurnState = (typeof TURN_STATES)[number];

export interface TurnPhoto {
  id: string;
  name: string;
}

export interface Turn {
  /** Made by the browser: the same id is the same message, however often it is sent. */
  id: string;
  /** When the Worker took it up, ISO. */
  at: string;
  page: string;
  block: number | string | null;
  ask: string;
  photos: TurnPhoto[];
  tapped: string | null;
  state: TurnState;
  said: string;
  did: string[];
  about: About[];
  /** The id it was held under, which Do it, Build, an answer and Cancel send back. */
  held: string | null;
  /** It still waits for one of those. */
  waiting: boolean;
  /** The id of the question it answered. */
  answers?: string;
  /** The stamp of its step of history, when it changed the draft. */
  step?: string;
  /** What stands again once that step is taken back, in the editor's words. */
  undone?: string;
  /** The stamp of the change it took back, when it did. */
  takes?: string;
  /** More was asked than one answer makes: this many lines of `did` were made first, by an older step than `step`. */
  first?: number;
  /** A free command, written down after it ran: no AI was asked. */
  free?: true;
  /** The newest turn's whole answer; dropped when a newer one comes. */
  answer?: AskAnswer;
  /** failed: which try this was, and the credit that is already taken when the AI had answered. */
  tries?: number;
  paid?: Charged;
}

interface Stored {
  turns: Turn[];
  /** When the owner started over: a message sent before that is not added. */
  clearedAt?: string;
}

/** A turn as the screens get it. */
export type TurnView = Omit<Turn, "about" | "undone" | "takes" | "first" | "tries" | "paid" | "answers">;

export const cut = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

const isTurn = (value: unknown): value is Turn =>
  isObject(value) &&
  ["id", "at", "page", "ask", "said"].every((key) => typeof value[key] === "string") &&
  (TURN_STATES as readonly unknown[]).includes(value.state) &&
  ["photos", "did", "about"].every((key) => Array.isArray(value[key]));

function parse(value: unknown): Stored {
  if (!isObject(value)) return { turns: [] };
  return { turns: Array.isArray(value.turns) ? value.turns.filter(isTurn) : [], ...(typeof value.clearedAt === "string" ? { clearedAt: value.clearedAt } : {}) };
}

/** A turn within its caps. */
const capped = (turn: Turn): Turn => ({ ...turn, said: cut(turn.said, THREAD_LIMITS.saidChars), did: turn.did.slice(0, THREAD_LIMITS.didLines).map((line) => cut(line, THREAD_LIMITS.didChars)), about: turn.about.slice(0, THREAD_LIMITS.abouts) });

/** One turn may wait at a time, for an hour after it was asked. */
export const isWaiting = (turn: Turn, now: Date): boolean => turn.waiting && turn.held !== null && now.getTime() - Date.parse(turn.at) < ASK_LIMITS.holdSeconds * 1000;

/**
 * One request's hold on the thread. It is read once, changed in memory, and at the end read again and joined by id, so a message another
 * screen sent meanwhile is kept; then it is written, once.
 */
export class Thread {
  private stored: Stored | null = null;
  private readonly changed = new Map<string, Turn>();
  /** Turns that wait no more, with what is said of them. Only that is written on them: the rest may have changed since they were read here. */
  private readonly ended = new Map<string, Partial<Turn>>();
  private cleared: string | null = null;
  private readonly kv: KVNamespace;
  private readonly key: string;
  private readonly now: () => Date;

  constructor(kv: KVNamespace, ownerKey: string, now: () => Date) {
    this.kv = kv;
    this.key = `askthread:${ownerKey}`;
    this.now = now;
  }

  async turns(): Promise<Turn[]> {
    this.stored ??= await this.read();
    return this.joined(this.stored).turns;
  }

  /** Whether the owner started over after this moment. */
  async clearedSince(at: string): Promise<boolean> {
    this.stored ??= await this.read();
    const cleared = this.cleared ?? this.stored.clearedAt;
    return cleared !== undefined && cleared >= at;
  }

  async find(match: (turn: Turn) => boolean): Promise<Turn | undefined> {
    return (await this.turns()).findLast(match);
  }

  /** Adds a turn, or takes the place of the one with its id. `ends`: nothing asked before it waits any more. */
  async put(turn: Turn, ends: boolean): Promise<void> {
    if (ends) for (const other of await this.turns()) if (other.waiting && other.id !== turn.id) this.end(other.id);
    this.ended.delete(turn.id);
    this.changed.set(turn.id, capped(turn));
  }

  /** A turn waits no more. One that was carried out meanwhile keeps what it says. */
  end(id: string, says: Partial<Pick<Turn, "state" | "said">> = {}): void {
    this.ended.set(id, { ...this.ended.get(id), ...says });
  }

  clear(): void {
    this.changed.clear();
    this.ended.clear();
    this.cleared = this.now().toISOString();
  }

  async view(): Promise<TurnView[]> {
    const now = this.now();
    return (await this.turns()).map((turn) => {
      const shown: Partial<Turn> = { ...turn, waiting: isWaiting(turn, now) };
      for (const own of ["about", "undone", "takes", "first", "tries", "paid", "answers"] as const) delete shown[own];
      return shown as TurnView;
    });
  }

  async flush(): Promise<void> {
    if (this.changed.size === 0 && this.ended.size === 0 && this.cleared === null) return;
    await this.kv.put(this.key, JSON.stringify(this.joined(await this.read())), { expirationTtl: THREAD_LIMITS.days * 86_400 });
  }

  private async read(): Promise<Stored> {
    return parse(await this.kv.get(this.key, "json"));
  }

  private joined(stored: Stored): Stored {
    const clearedAt = this.cleared ?? stored.clearedAt;
    const kept = new Map(stored.turns.map((turn) => [turn.id, turn]));
    for (const [id, turn] of this.changed) kept.set(id, turn);
    for (const [id, says] of this.ended) {
      const turn = kept.get(id);
      if (turn?.waiting) kept.set(id, { ...turn, ...says, waiting: false });
    }
    const turns = [...kept.values()].filter((turn) => clearedAt === undefined || turn.at > clearedAt).sort((a, b) => a.at.localeCompare(b.at)).slice(-THREAD_LIMITS.maxTurns);
    const newest = turns.findLast((turn) => turn.free !== true);
    return {
      turns: turns.map((turn) => {
        if (turn === newest || turn.answer === undefined) return turn;
        const old = { ...turn };
        delete old.answer;
        return old;
      }),
      ...(clearedAt === undefined ? {} : { clearedAt }),
    };
  }
}

const STATE_OF: Record<AskOutcome, TurnState> = {
  done: "done", question: "question", nothing: "nothing", "say-back": "say-back", big: "big", partial: "partial",
  // The AI did answer, so sending the same message again would not be the same message: it is a new one.
  unusable: "refused", refused: "refused",
  "no-credits": "failed", "too-fast": "failed", unavailable: "failed", running: "failed",
};
export const stateOf = (answer: AskAnswer): TurnState => STATE_OF[answer.outcome];

const OUTCOME_OF: Record<TurnState, AskOutcome> = { done: "done", "say-back": "say-back", question: "question", partial: "partial", nothing: "nothing", refused: "refused", big: "big", failed: "unavailable" };

/** What a turn was answered, for a message that is sent again: the whole answer while it is kept, else what it said and did. */
export function answerOf(turn: Turn): AskAnswer {
  return turn.answer ?? { ok: turn.state !== "refused" && turn.state !== "failed", outcome: OUTCOME_OF[turn.state], message: turn.said, ...(turn.did.length > 0 ? { did: turn.did } : {}), ...(turn.step === undefined ? {} : { step: turn.step }) };
}

/** What a reply said, whole: its line, then what it listed or asked. */
export function saidIn(answer: AskAnswer): string {
  if (answer.outcome === "question") return [answer.question ?? answer.message, ...(answer.choices && answer.choices.length > 0 ? [answer.choices.join(" / ")] : []), ...(answer.chips && answer.chips.length > 0 ? [answer.chips.map((chip) => chip.label).join(" / ")] : [])].join("\n");
  return [answer.message, ...(answer.lines ?? []), ...(answer.understood ?? []), ...(answer.blank ? [answer.blank.question] : []), ...(answer.left ?? []).flatMap((part) => [part.what, ...(part.button?.says ? [part.button.says] : [])]), ...(answer.problems ?? [])].join("\n");
}

/** The messages a new one answers, oldest first: a question may have been asked twice. */
export function answeredBy(turns: readonly Turn[], waiting: Turn | undefined): Turn[] {
  const out: Turn[] = [];
  for (let turn = waiting; turn !== undefined && !out.includes(turn); turn = turns.find((other) => other.id === turn?.answers)) out.unshift(turn);
  return out;
}

// ---- What the AI is sent ----

const short = (words: string): string => plainText(words).replace(/\s+/g, " ").trim().toLowerCase();
/** Whether two first words are of the same text: either may be cut. */
function sameWords(was: string, now: string): boolean {
  const [a, b] = [short(was).replace(/…$/, ""), short(now)];
  return a === "" || b === "" ? a === b : b.startsWith(a) || a.startsWith(b);
}

interface Found {
  id: string;
  /** What stood there then still stands there, or on the one other place of the page that says it. */
  same: boolean;
}

/**
 * The one place an `about` still means: where it was, when what stands there matches, else the only place on that page that does. `trusted`:
 * nothing was published since, so a place keeps its number and only its words may have changed.
 */
function place<T>(all: readonly T[], here: (entry: T) => boolean, matches: (entry: T) => boolean, trusted: boolean): { entry: T; same: boolean } | null {
  const at = all.find(here);
  if (at !== undefined && matches(at)) return { entry: at, same: true };
  if (at !== undefined && trusted) return { entry: at, same: false };
  const others = all.filter(matches);
  return others.length === 1 ? { entry: others[0], same: true } : null;
}

function found(about: About, map: AskMap, trusted: boolean): Found | null {
  const elsewhere = (page: string): Found => ({ id: map.pages.has(page) ? `something on the page ${page}` : "gone", same: false });
  const typed = (was: Was, type: string): boolean => was.type === "" || was.type === type;
  const sections = map.pages.get(map.page)?.sections ?? [];
  /** An item of a new section is named by its place, which moves: without its words there, only the section is sure. */
  const moves = (key: string, pointer: string): boolean => key.startsWith("@") && /^\/[A-Za-z][A-Za-z0-9_-]*\/\d+(?:\/|$)/.test(pointer);
  const inSection = (key: string): Found | null => { const entry = sections.find((at) => at.key === key); return entry ? { id: `something in section ${entry.number}`, same: false } : null; };
  const numberOf = (key: string | undefined): string => { const section = sections.find((entry) => entry.key === key); return section ? ` in section ${section.number}` : ""; };
  switch (about.kind) {
    case "page": return map.pages.has(about.page) ? { id: about.page === map.page ? "this page" : `the page ${about.page}`, same: true } : null;
    case "file": return map.files.has(about.upload) ? { id: `file ${about.upload}`, same: true } : null;
    case "doc": {
      if (about.doc.startsWith("settings:")) return { id: about.doc === "settings:notice" ? "the announcement" : about.doc === "settings:business" ? "the business's details and hours" : "the look of the site", same: true };
      const doc = [...map.docs].find(([, ref]) => `item:${ref.key}` === about.doc);
      return doc ? { id: doc[0], same: true } : null;
    }
    case "section": {
      if (about.page !== map.page) return elsewhere(about.page);
      const at = place(sections, (entry) => entry.key === about.key && typed(about.was, entry.type), (entry) => typed(about.was, entry.type) && sameWords(about.was.says, entry.says), trusted);
      return at && { id: `section ${at.entry.number}${at.entry.out ? " (taken out)" : ""}`, same: at.same };
    }
    case "field": {
      if (about.page.startsWith("/") && about.page !== map.page) return elsewhere(about.page);
      const all = [
        ...[...map.photos].map(([id, ref]) => ({ id, target: ref.target, pointer: ref.pointer, now: String(ref.now.alt ?? ""), section: ref.section })),
        ...[...map.fields].map(([id, ref]) => ({ id, target: ref.target, pointer: ref.pointer, now: ref.now, section: ref.section })),
        ...[...map.buttons].map(([id, ref]) => ({ id, target: ref.page, pointer: ref.pointer, now: ref.words, section: ref.section })),
      ].filter((entry) => entry.target === about.page);
      const [, key = "", inside = ""] = /^\/blocks\/([^/]+)\/content(\/.*)$/.exec(about.pointer) ?? [];
      const loose = moves(key, inside);
      const tail = (pointer: string): string => pointer.replace(/^\/blocks\/[^/]+/, "").replace(/\/(?:label|href|style)$/, "");
      const at = place(all, (entry) => entry.pointer === about.pointer || (entry.id.startsWith("b") && about.pointer.startsWith(`${entry.pointer}/`)), (entry) => tail(entry.pointer) === tail(about.pointer) && sameWords(about.was.says, entry.now), trusted && !loose);
      if (at === null && loose) return inSection(key);
      return at && { id: `${at.entry.id}${numberOf(at.entry.section)}`, same: at.same };
    }
    case "item": {
      if (about.page !== map.page) return elsewhere(about.page);
      const loose = moves(about.key, `${about.list}/${about.item}`);
      const all = [...map.lists].flatMap(([id, list]) => list.items.map((item, n) => ({ id, list, item, number: n + 1 }))).filter((entry) => entry.list.pointer === about.list);
      const at = place(all, (entry) => entry.list.section === about.key && String(entry.item.ref) === about.item, (entry) => sameWords(about.was.says, entry.item.says), trusted && !loose);
      if (at === null && loose) return inSection(about.key);
      return at && { id: `item ${at.entry.number} of ${at.entry.id}${numberOf(at.entry.list.section)}`, same: at.same };
    }
  }
}

/** Whether nothing was published after a turn: a place keeps its number until then. */
const isSince = (turn: Turn, marks: AskMarks): boolean => marks.published === null || (turn.step ?? turn.at) > marks.published;

/**
 * Whether the owner took a turn's change back with Undo. The steps Undo keeps are few, so a stamp that is not among them may only be old: it
 * was taken back when it is newer than the newest one that gave way and nothing was published since. With no step to go by, the page says it:
 * the change was taken back when nothing it left is there any more.
 */
function takenBack(turn: Turn, marks: AskMarks, map: AskMap): boolean {
  if (turn.step === undefined || marks.steps.includes(turn.step) || (marks.published !== null && turn.step <= marks.published)) return false;
  if (marks.trimmed !== undefined) return turn.step > marks.trimmed;
  if (marks.steps.length > 0) return true;
  const told = turn.about.filter((about) => (about.kind === "section" || about.kind === "field" || about.kind === "item") && (!about.page.startsWith("/") || about.page === map.page));
  return told.length > 0 && !told.some((about) => found(about, map, false)?.same === true);
}

/** The turn whose change is still the newest step of the draft, which `take_back` would put back. */
export function newestStep(turns: readonly Turn[], marks: AskMarks): Turn | undefined {
  const step = marks.steps.at(-1);
  return step === undefined ? undefined : turns.findLast((turn) => turn.step === step);
}

/** What a turn's newest step did: all of it, but for a turn that was made in two parts. */
export const lastDone = (turn: Turn): string => turn.did.slice(turn.first ?? 0).join(" ");

/** The newest turns as data for the AI, newest last; "" when there are none. */
export function conversation(turns: readonly Turn[], map: AskMap, marks: AskMarks, now: Date): string {
  const last = newestStep(turns, marks);
  const told = turns.slice(-THREAD_LIMITS.sentTurns).map((turn) => {
    const about = [...new Set(turn.about.map((entry) => found(entry, map, isSince(turn, marks))?.id ?? "gone"))];
    const back = turns.some((later) => later.takes !== undefined && later.takes === turn.step && !takenBack(later, marks, map)) || takenBack(turn, marks, map);
    return {
      owner: turn.ask === "" ? "(only the photos)" : turn.ask,
      ...(turn.photos.length > 0 ? { photos: turn.photos.map((photo) => ({ ...photo, ...(map.files.get(photo.id)?.kind === "photo" ? {} : { gone: true as const }) })) } : {}),
      ...(turn.page === map.page ? {} : { on_page: turn.page }),
      you: turn.state === "failed" ? "(no answer: nothing was done)" : turn.said,
      ...(turn.did.length > 0 ? { did: turn.did } : {}),
      ...(about.length > 0 ? { about } : {}),
      ...(isWaiting(turn, now) ? { waiting: turn.state === "question" ? "for the answer to your question" : turn.did.length > 0 ? "for the owner's yes to the rest: only what is in did is done" : "for the owner's yes: none of it is done" } : {}),
      ...(back ? { taken_back: turn.first === undefined ? (true as const) : `only this: ${cut(lastDone(turn), 300)}` } : {}),
      ...(turn === last ? { newest_change: true } : {}),
    };
  });
  if (told.length === 0) return "";
  // Older messages give way first: their lists go, then they do. The newest one is only ever cut, never dropped.
  let json = safe(told);
  for (let at = 0; json.length > THREAD_LIMITS.sentChars && at < told.length - 1; at += 1) {
    const { owner, you, did, ...rest } = told[at];
    told[at] = { owner: cut(owner, 160), you: cut(you, 120), ...(did ? { did: [cut(did[0], 120), ...(did.length > 1 ? [`and ${did.length - 1} more`] : [])] } : {}), ...rest };
    json = safe(told);
  }
  while (json.length > THREAD_LIMITS.sentChars && told.length > 1) {
    told.shift();
    json = safe(told);
  }
  if (json.length > THREAD_LIMITS.sentChars) {
    const { did, ...rest } = told[0];
    json = safe([{ ...rest, you: cut(rest.you, 600), ...(did ? { did: did.map((line) => cut(line, 160)) } : {}) }]);
  }
  return json;
}
