// POST /owner/edit/looks (build 12, "Pristine by construction"): which of the owner's outside links no longer answer. Only an
// https address on a public name is ever asked (src/pristine/links.ts), a redirect is never followed, and nothing but the
// request itself and a plain User-Agent is sent. No GitHub call, and the log holds counts only.
import { checkable } from "../../../src/pristine/links.ts";
import { log } from "../../env.ts";
import { jsonResponse } from "../../http.ts";

/** At most this many addresses are asked in one request, so at most twice as many calls go out. */
const MAX_LINKS = 10;
const MAX_SENT = 40;
const LINK_TIMEOUT_MS = 5000;

export type DeadLink = { href: string; why: "gone" | "no-answer" };

async function check(href: string, fetcher: typeof fetch, timeoutMs: number): Promise<DeadLink | null> {
  const ask = async (method: "HEAD" | "GET"): Promise<number> => {
    const response = await fetcher(href, { method, redirect: "manual", headers: { "user-agent": "site-link-check" }, signal: AbortSignal.timeout(timeoutMs) });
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
  const answers = await Promise.all(asked.map((href) => check(href, fetcher, timeoutMs)));
  return { checked: asked.length, dead: answers.filter((answer) => answer !== null), skipped: wanted.length - asked.length };
}

/** The route's answer. `fetcher` defaults to the runtime's own `fetch`. */
export async function postLooks(body: Record<string, unknown>, fetcher: typeof fetch = (input, init) => fetch(input, init)): Promise<Response> {
  const { links } = body;
  if (!Array.isArray(links) || !links.every((link): link is string => typeof link === "string")) return jsonResponse(400, { ok: false, message: "Say which links to check." });
  if (links.length > MAX_SENT) return jsonResponse(400, { ok: false, message: `Check at most ${MAX_SENT} links at a time.` });
  const { checked, dead, skipped } = await checkLinks(links, fetcher);
  log("looks_checked", { checked, dead: dead.length, skipped });
  return jsonResponse(200, { ok: true, dead, skipped });
}
