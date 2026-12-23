// POST /owner/edit/looks (build 12, "Pristine by construction"): which of the owner's outside links no longer answer. Only an
// https address on a public name is ever asked (src/pristine/links.ts), a redirect is never followed, and nothing but the
// request itself and a plain User-Agent is sent. The answer also carries what is worth a warning about the draft's words
// (drafts.ts, `editWords`). The log holds counts only.
import { checkable } from "../../../src/pristine/links.ts";
import { log } from "../../env.ts";
import { jsonResponse } from "../../http.ts";
import type { DraftWord } from "./drafts.ts";

/** At most this many addresses are asked in one request, so at most twice as many calls go out. */
const MAX_LINKS = 10;
const MAX_SENT = 40;
/** Under the platform's six connections waiting for headers, so no check spends its time limit in that queue. */
const AT_ONCE = 5;
const LINK_TIMEOUT_MS = 5000;

export type DeadLink = { href: string; why: "gone" | "no-answer" };

async function check(href: string, fetcher: typeof fetch, timeoutMs: number): Promise<DeadLink | null> {
  // One time limit for the whole check, started when the check does: with two rounds of links, the request ends within two limits.
  const signal = AbortSignal.timeout(timeoutMs);
  const ask = async (method: "HEAD" | "GET"): Promise<number> => {
    const response = await fetcher(href, { method, redirect: "manual", headers: { "user-agent": "site-link-check" }, signal });
    // Only the status is wanted; the connection is let go at once.
    await response.body?.cancel();
    return response.status;
  };
  try {
    let status = await ask("HEAD");
    if (status === 405 || status === 501) status = await ask("GET");
    // Anything else counts as answering: a redirect, a sign-in wall, a refused robot, a server having a bad minute.
    return status === 404 || status === 410 ? { href, why: "gone" } : null;
  } catch {
    return { href, why: "no-answer" };
  }
}

/** The dead ones among `links`, in the order given, and how many checkable ones were over the limit and not asked. */
export async function checkLinks(links: readonly string[], fetcher: typeof fetch, timeoutMs = LINK_TIMEOUT_MS): Promise<{ checked: number; dead: DeadLink[]; skipped: number }> {
  const wanted = [...new Set(links)].filter(checkable);
  const asked = wanted.slice(0, MAX_LINKS);
  const answers = new Array<DeadLink | null>(asked.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let at = next++; at < asked.length; at = next++) answers[at] = await check(asked[at], fetcher, timeoutMs);
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, asked.length) }, worker));
  return { checked: asked.length, dead: answers.filter((answer) => answer !== null), skipped: wanted.length - asked.length };
}

/** The route's answer. `fetcher` defaults to the runtime's own `fetch`. */
export async function postLooks(body: Record<string, unknown>, draftWords: () => Promise<DraftWord[]>, fetcher: typeof fetch = (input, init) => fetch(input, init)): Promise<Response> {
  const { links } = body;
  if (!Array.isArray(links) || !links.every((link): link is string => typeof link === "string")) return jsonResponse(400, { ok: false, message: "Say which links to check." });
  if (links.length > MAX_SENT) return jsonResponse(400, { ok: false, message: `Check at most ${MAX_SENT} links at a time.` });
  const [{ checked, dead, skipped }, words] = await Promise.all([checkLinks(links, fetcher), draftWords()]);
  log("looks_checked", { checked, dead: dead.length, skipped, words: words.length });
  return jsonResponse(200, { ok: true, dead, skipped, words });
}
