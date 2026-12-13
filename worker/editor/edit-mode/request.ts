// POST /owner/edit/request (build 6, D5): the sheet's "Send this to Huston Logic". The words go to the editor's own
// `requestFeature`, which opens a labelled issue with mentions defused. A daily cap per owner is counted in EDITOR_KV before the
// issue is opened and given back when GitHub cannot be reached. Logs hold fixed event names only, never the words.
import { jsonResponse } from "../../http.ts";
import { log } from "../../env.ts";
import { isObject } from "../json.ts";
import { ownerKey } from "../owner-id.ts";
import type { Editor, Owner } from "../types.ts";

export const REQUEST_DAILY_CAP = 5;
export const REQUEST_WORDS_MAX = 1000;
export const REQUEST_WHAT_MAX = 120;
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

/** What the daily cap let through: the issue's number, or why it did not go. */
export type SentRequest = { ok: true; message: string; left: number; request?: number } | { ok: false; status: number; message: string };

/**
 * Opens one labelled issue for Huston Logic through the editor, under the owner's daily cap (counted before, given back when GitHub
 * cannot be reached). Shared by the sheet's own request route and the ask box's write-up.
 */
export async function sendRequest(editor: Editor, kv: KVNamespace, owner: Owner, now: Date, text: string, laneReason: string): Promise<SentRequest> {
  const key = await keyFor(owner, now);
  const used = await read(kv, key);
  if (used >= REQUEST_DAILY_CAP) {
    log("edit_request_capped");
    return { ok: false, status: 429, message: REQUEST_CAP_MESSAGE };
  }
  await kv.put(key, String(used + 1), { expirationTtl: COUNT_TTL });
  const sent = await editor.requestFeature({ request: text, laneReason }, owner);
  if (sent.isError) {
    // Nothing was recorded, so the send does not count against the day.
    const held = await read(kv, key);
    if (held > 0) await kv.put(key, String(held - 1), { expirationTtl: COUNT_TTL });
    log("edit_request_failed");
    return { ok: false, status: 502, message: sent.text };
  }
  log("edit_request_sent");
  const request = isObject(sent.data) && typeof sent.data.request === "number" ? sent.data.request : undefined;
  return { ok: true, message: sent.text, left: REQUEST_DAILY_CAP - used - 1, ...(request === undefined ? {} : { request }) };
}

/** `page` is the body's page after the route's same-site check (null when it failed). */
export async function postRequest(body: Record<string, unknown>, page: string | null, editor: Editor, kv: KVNamespace, owner: Owner, now: Date): Promise<Response> {
  const words = typeof body.words === "string" ? body.words.trim() : "";
  const what = body.what === undefined || body.what === null ? "" : typeof body.what === "string" ? body.what.trim() : null;
  if (words.length < 1 || words.length > REQUEST_WORDS_MAX) return no(400, `Write between 1 and ${REQUEST_WORDS_MAX.toLocaleString("en-US")} characters.`);
  if (page === null) return no(400, "That page isn't one of this site's.");
  if (what === null || what.length > REQUEST_WHAT_MAX) return no(400, `What you tapped can be at most ${REQUEST_WHAT_MAX} characters.`);

  // KV has no atomic increment, so two sends in the same instant can both pass the last place: the cap is best-effort, and the
  // per-owner rate limit in front of every /owner route bounds what that can cost (a few extra issues).
  const sent = await sendRequest(editor, kv, owner, now, `${words}\nPage: ${page}\nTapped: ${what === "" ? "(nothing named)" : what}`, LANE_REASON);
  if (!sent.ok) return no(sent.status, sent.message, sent.status === 429 ? { left: 0 } : {});
  return jsonResponse(200, { ok: true, message: sent.message, left: sent.left });
}
