// POST /owner/edit/request (build 6, D5; build 13, part C): the sheet's "Send to a person". The words open a labelled issue
// through the editor's own `requestFeature` (mentions defused), then Huston Logic is emailed and the owner gets a copy
// (worker/editor/request-email.ts). A daily cap per owner is counted in EDITOR_KV before the issue is opened and given back when
// GitHub cannot be reached. The same words about the same thing, sent again within ten minutes, answer the first send's answer and do
// nothing else.
// Logs hold fixed event names only, never the words.
import { sentLine } from "../../../src/content/request-emails.ts";
import { jsonResponse } from "../../http.ts";
import { log } from "../../env.ts";
import { isObject } from "../json.ts";
import { ownerKey } from "../owner-id.ts";
import type { RequestEmail, RequestNotify } from "../request-email.ts";
import type { Editor, Owner } from "../types.ts";

export const REQUEST_DAILY_CAP = 5;
export const REQUEST_WORDS_MAX = 1000;
export const REQUEST_WHAT_MAX = 120;
/** The tapped thing's own place, made by the editor's script: longer than this is cut, never refused. */
export const REQUEST_AT_MAX = 160;
/** The note box of an older page (build 10, B1): the screen no longer has one, and its words are still taken for one release. */
export const REQUEST_NOTE_MAX = 500;
/** How long the same words about the same thing are not sent a second time. */
export const REQUEST_REPEAT_SECONDS = 600;
const COUNT_TTL = 2 * 24 * 60 * 60;
const LANE_REASON = "Sent from Edit mode's sheet.";
export const REQUEST_CAP_MESSAGE = `You've sent ${REQUEST_DAILY_CAP} requests to Huston Logic today. Send more tomorrow.`;

const no = (status: number, message: string, extra: Record<string, unknown> = {}): Response => jsonResponse(status, { ok: false, message, ...extra });

/** Today's count key: the UTC day, so the cap resets at the same moment for everyone. */
async function keyFor(owner: Owner, now: Date): Promise<string> {
  return `editrequest:${await ownerKey(owner.email)}:${now.toISOString().slice(0, 10)}`;
}

async function read(kv: KVNamespace, key: string): Promise<number> {
  const held = Number(await kv.get(key));
  return Number.isInteger(held) && held > 0 ? held : 0;
}

/**
 * The optional note: undefined, null or empty is no note; a string up to REQUEST_NOTE_MAX is kept; anything else is `false` (refused).
 * Newlines become spaces, so the note stays one block of the owner's own words and cannot pose as another line of the request.
 */
export function cleanNote(value: unknown): string | false {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return false;
  const one = value.replace(/\s+/g, " ").trim();
  return one.length > REQUEST_NOTE_MAX ? false : one;
}

/** The line that carries the note into a request, or nothing when there is none. */
export const noteLine = (note: string): string => (note === "" ? "" : `\nOwner's note: ${note}`);

/** The tapped thing's place (its pointer, or its place in the section) on one line; "" for none or anything that is not text. */
export const cleanAt = (value: unknown): string => (typeof value === "string" ? value.replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, " ").trim().slice(0, REQUEST_AT_MAX) : "");
/** The line that tells Huston Logic which one is meant, where two things on a page go by the same name; nothing when there is none. */
export const placeLine = (at: string): string => (at === "" ? "" : `\nPlace: ${at}`);

/**
 * What a repeat is judged by, kept only as a digest: the page and the thing tapped (its name and its place) as the browser sent them, and the words trimmed and
 * lower-cased. "Please change this picture" about another picture is another request. An ask's held write-up is left out on purpose:
 * the first send takes it away, so a real second press never has it.
 */
async function fingerprint(from: Request["from"], words: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([from.page, from.what, from.at, words.trim().toLowerCase()])));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface Request {
  /** The owner's own words, as the box holds them: what is emailed, and what a repeat is judged by. */
  words: string;
  /** What the issue carries: the words with their page, or an ask's write-up. */
  text: string;
  laneReason: string;
  page: string;
  what: string;
  /** The page and the tapped thing exactly as the browser sent them, the same on every press: a repeat is judged by them and the words. */
  from: { page: string; what: string; at: string };
  /** What the AI said was missing; "" when it was not asked. */
  missing: string;
}

/** What a request that went answers, the first time and on a repeat. */
export interface SentAnswer {
  message: string;
  email: string;
  emailed: boolean;
  left: number;
  request?: number;
}

export type SentRequest = ({ ok: true; repeat: boolean } & SentAnswer) | { ok: false; status: number; message: string };

/** What the emails say besides the words, kept with the guard so a second press can finish the emailing. */
type Mail = Pick<RequestEmail, "request" | "issueUrl" | "page" | "what" | "at" | "missing">;

function heldMail(value: unknown): Mail | null {
  if (!isObject(value) || !isObject(value.mail)) return null;
  const { request, issueUrl, page, what, at, missing } = value.mail;
  if (typeof request !== "number" || typeof issueUrl !== "string" || typeof page !== "string" || typeof what !== "string" || typeof at !== "string" || typeof missing !== "string") return null;
  return { request, issueUrl, page, what, at, missing };
}

function heldAnswer(value: unknown, print: string): SentAnswer | null {
  if (!isObject(value) || value.print !== print || !isObject(value.answer)) return null;
  const { message, email, emailed, left, request } = value.answer;
  if (typeof message !== "string" || typeof email !== "string" || typeof emailed !== "boolean" || typeof left !== "number") return null;
  return { message, email, emailed, left, ...(typeof request === "number" ? { request } : {}) };
}

/**
 * Opens one labelled issue for Huston Logic through the editor, under the owner's daily cap (counted before, given back when GitHub
 * cannot be reached), and emails it. Shared by the sheet's own request route and the ask box's write-up. `kv` is KV itself, never a
 * buffer: the count and the repeat guard must be there for the next press while this one is still emailing. Each key is written once
 * (the count's give-back aside), and the emailing has a key of its own, because KV may refuse a second write to a key within a second.
 */
export async function sendRequest(editor: Editor, kv: KVNamespace, owner: Owner, now: Date, input: Request, notify?: RequestNotify): Promise<SentRequest> {
  const lastKey = `editrequest-last:${await ownerKey(owner.email)}`;
  const mailedKey = `editrequest-mailed:${await ownerKey(owner.email)}`;
  const print = await fingerprint(input.from, input.words);
  // Once the request is recorded nothing may turn it into an error, so a write KV refuses is only logged.
  const keep = (name: string, value: string): Promise<void> => kv.put(name, value, { expirationTtl: REQUEST_REPEAT_SECONDS }).catch(() => log("edit_request_repeat_unkept"));
  /** Emails the request and marks it emailed. The emails' keys come from the issue's number, so doing it again never sends one twice. */
  async function email(mail: Mail): Promise<boolean> {
    if (!notify) return false;
    let went = false;
    try {
      went = await notify({ ...mail, ownerEmail: owner.email, words: input.words });
    } catch {
      log("edit_request_email_failed");
    }
    if (went) await keep(mailedKey, print);
    return went;
  }
  /** What is left once the issue is there: the answer is kept for a second press, then the emails go. */
  async function finish(issue: { request?: number; url: string }, left: number, repeat: boolean, emailed: boolean): Promise<SentRequest> {
    const answered = (went: boolean): SentAnswer => ({ message: sentLine(owner.email, went), email: owner.email, emailed: went, left, ...(issue.request === undefined ? {} : { request: issue.request }) });
    const mail: Mail = { request: issue.request ?? 0, issueUrl: issue.url, page: input.page, what: input.what, at: input.from.at, missing: input.missing };
    // Before the emails: a second press must find it while they are still going.
    await keep(lastKey, JSON.stringify({ print, answer: answered(emailed), mail }));
    return { ok: true, repeat, ...answered(emailed || (await email(mail))) };
  }
  const last: unknown = await kv.get(lastKey, "json");
  const before = heldAnswer(last, print);
  if (before) {
    log("edit_request_repeated");
    // With no mark, the first press was cut off before its email went, or the email failed: this press tries again.
    const mail = heldMail(last);
    const emailed = (await kv.get(mailedKey)) === print || (mail !== null && (await email(mail)));
    return { ok: true, repeat: true, ...before, emailed, message: sentLine(owner.email, emailed) };
  }
  const key = await keyFor(owner, now);
  const used = await read(kv, key);
  const mark = print.slice(0, 16);
  // Stopped after its issue was opened and before its answer was kept: the issue is found by its mark, and only the rest is done.
  const opened = used > 0 ? await editor.requestOpened(mark, new Date(now.getTime() - REQUEST_REPEAT_SECONDS * 1000)) : null;
  if (opened) {
    log("edit_request_found");
    const emailed = (await kv.get(mailedKey)) === print;
    return finish(opened, REQUEST_DAILY_CAP - used, true, emailed);
  }
  if (used >= REQUEST_DAILY_CAP) {
    log("edit_request_capped");
    return { ok: false, status: 429, message: REQUEST_CAP_MESSAGE };
  }
  await kv.put(key, String(used + 1), { expirationTtl: COUNT_TTL });
  const sent = await editor.requestFeature({ request: input.text, laneReason: input.laneReason, fromSheet: true, mark }, owner);
  if (sent.isError) {
    // Nothing was recorded, so the send does not count against the day. KV may refuse a second write to a key within a second: the count then stays.
    const held = await read(kv, key);
    if (held > 0) await kv.put(key, String(held - 1), { expirationTtl: COUNT_TTL }).catch(() => log("edit_request_count_kept"));
    log("edit_request_failed");
    return { ok: false, status: 502, message: sent.text };
  }
  log("edit_request_sent");
  const data = isObject(sent.data) ? sent.data : {};
  return finish({ ...(typeof data.request === "number" ? { request: data.request } : {}), url: typeof data.url === "string" ? data.url : "" }, REQUEST_DAILY_CAP - used - 1, false, false);
}

/** `page` is the body's page after the route's same-site check (null when it failed). */
export async function postRequest(body: Record<string, unknown>, page: string | null, editor: Editor, kv: KVNamespace, owner: Owner, now: Date, notify?: RequestNotify): Promise<Response> {
  const words = typeof body.words === "string" ? body.words.trim() : "";
  const what = body.what === undefined || body.what === null ? "" : typeof body.what === "string" ? body.what.trim() : null;
  if (words.length < 1 || words.length > REQUEST_WORDS_MAX) return no(400, `Write between 1 and ${REQUEST_WORDS_MAX.toLocaleString("en-US")} characters.`);
  if (page === null) return no(400, "That page isn't one of this site's.");
  if (what === null || what.length > REQUEST_WHAT_MAX) return no(400, `What you tapped can be at most ${REQUEST_WHAT_MAX} characters.`);
  const at = cleanAt(body.at);
  const note = cleanNote(body.note);
  if (note === false) return no(400, `Your note can be at most ${REQUEST_NOTE_MAX} characters.`);

  // KV has no atomic increment, so two sends in the same instant can both pass the last place: the cap is best-effort, and the
  // per-owner rate limit in front of every /owner route bounds what that can cost (a few extra issues).
  const sent = await sendRequest(editor, kv, owner, now, { words: `${words}${noteLine(note)}`, text: `${words}\nPage: ${page}\nTapped: ${what === "" ? "(nothing named)" : what}${placeLine(at)}${noteLine(note)}`, laneReason: LANE_REASON, page, what, from: { page, what, at }, missing: "" }, notify);
  if (!sent.ok) return no(sent.status, sent.message, sent.status === 429 ? { left: 0 } : {});
  const { message, email, emailed, left } = sent;
  return jsonResponse(200, { ok: true, message, email, emailed, left });
}
