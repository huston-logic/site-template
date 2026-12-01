import { log, retryable, TIMEOUT_MS } from "./env.ts";
import type { Outcome } from "./payments/types.ts";
import { safeCell } from "./sheets.ts";

/**
 * Appends one row to the Google Sheet through a Google Apps Script web app (docs/apps-script/contact-sheet.gs), the
 * default Sheet writer. The Worker POSTs JSON `{ secret, tab, row }` to the web-app URL; the script checks the shared
 * secret, accepts only its two configured tab names and writes the row as plain text. Apps Script answers a POST with a
 * redirect to the result, which `fetch` follows. Success is HTTP 200 and a JSON body of `{"ok":true}`.
 * The URL and the secret are Worker secrets (SHEET_WEBHOOK_URL, SHEET_WEBHOOK_SECRET). Logs hold fixed event names and
 * status codes only, never the URL, the secret or any row data.
 */

/** Apps Script web apps are always served from this host; anything else is a mistake and would receive the secret. */
const WEB_APP_HOST = "script.google.com";

function isWebAppUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === WEB_APP_HOST;
  } catch {
    return false;
  }
}

/** Same contract as `appendRow` in sheets.ts: true only when the row was saved. Retries once on a rate limit, server error or network failure. */
export async function appendRowViaAppsScript(webhookUrl: string | undefined, secret: string | undefined, tab: string, row: string[]): Promise<boolean> {
  if (!webhookUrl || !secret || !isWebAppUrl(webhookUrl)) {
    log("sheet_config_missing");
    return false;
  }
  const body = JSON.stringify({ secret, tab, row: row.map(safeCell) });
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 200) {
        const data = (await response.json().catch(() => null)) as { ok?: unknown } | null;
        if (data?.ok === true) return true;
        log("sheet_append_rejected", { attempt });
        return false;
      }
      log("sheet_append_failed", { status: response.status, attempt });
      if (!retryable(response.status)) return false;
    } catch {
      log("sheet_unreachable", { attempt });
    }
  }
  return false;
}

/** A locked run in the script can wait for another one, so these calls get longer than an append. */
const STORE_TIMEOUT_MS = 15_000;

/**
 * Sends one message of the PayPal site's records (worker/payments/sheet-store.ts) and returns the script's answer. The script's own
 * word for a refusal (`{"ok":false,"error":"insufficient"}`) comes back as the failure code. Retried once on a rate limit, a server
 * error, a network failure or an answer that is not JSON: every message is safe to send again. Logs nothing.
 */
export async function postToAppsScript(webhookUrl: string | undefined, secret: string | undefined, message: Record<string, unknown>): Promise<Outcome<Record<string, unknown>>> {
  if (!webhookUrl || !secret || !isWebAppUrl(webhookUrl)) return { ok: false, status: 0, code: "no_sheet" };
  const body = JSON.stringify({ secret, ...message });
  let last: Outcome<Record<string, unknown>> = { ok: false, status: 0, code: null };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(webhookUrl, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(STORE_TIMEOUT_MS) });
      const data = (response.status === 200 ? await response.json().catch(() => null) : null) as Record<string, unknown> | null;
      if (data !== null && data["ok"] === true) return { ok: true, value: data };
      const error = data?.["error"];
      last = { ok: false, status: response.status, code: typeof error === "string" && /^[a-z_]{1,40}$/.test(error) ? error : data === null ? null : "refused" };
      if (data !== null || (response.status !== 200 && !retryable(response.status))) return last;
    } catch {
      last = { ok: false, status: 0, code: null };
    }
  }
  return last;
}

/**
 * Rewrites the Used and Balance cells (columns N and O) of the gift card row whose code is in column B (docs/apps-script/contact-sheet.gs):
 * the Worker POSTs `{ secret, tab, use: { code, used, balance } }`. True only when the script answers `{"ok":true}`. An older script that
 * does not know `use` answers `{"ok":false}`, which is a false here. Logs nothing: the caller logs one fixed name, never the code.
 */
export async function updateUseViaAppsScript(webhookUrl: string | undefined, secret: string | undefined, tab: string, use: { code: string; used: string; balance: string }): Promise<boolean> {
  if (!webhookUrl || !secret || !isWebAppUrl(webhookUrl)) return false;
  const body = JSON.stringify({ secret, tab, use });
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(webhookUrl, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.status === 200) {
        const data = (await response.json().catch(() => null)) as { ok?: unknown } | null;
        return data?.ok === true;
      }
      if (!retryable(response.status)) return false;
    } catch {
      // One more try, then the caller's single fixed log line.
    }
  }
  return false;
}
