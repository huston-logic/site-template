import { log } from "../env.ts";

export const REPORT_TIMEOUT_MS = 10_000;

export type ReportFailure = {
  ok: false;
  /** `not_shared`: the service account is not a viewer. `bad_answer`: Google answered in a shape we do not read. */
  reason: "not_shared" | "not_found" | "unavailable" | "bad_answer" | "bad_request";
  /** One plain sentence for the review copy. Never an id, a key or an address. */
  message: string;
};
export type Reported<T> = { ok: true; value: T } | ReportFailure;
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type Raw = Record<string, unknown>;
export const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);

/** The first and last day of a "YYYY-MM" month, as YYYY-MM-DD, or null for anything else. */
export function monthRange(month: string): { start: string; end: string } | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) return null;
  const last = new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(last).padStart(2, "0")}` };
}

/** POSTs JSON and maps the status to a plain failure. Logs fixed event names and status numbers only. */
export async function postJson(event: string, url: string, token: string, body: object, fetchFn: FetchLike, what: string, shareHint: string): Promise<Reported<unknown>> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REPORT_TIMEOUT_MS),
    });
  } catch {
    log(`${event}_unreachable`);
    return { ok: false, reason: "unavailable", message: `${what} could not be reached.` };
  }
  if (!response.ok) {
    log(`${event}_failed`, { status: response.status });
    if (response.status === 403) return { ok: false, reason: "not_shared", message: `not connected: ${shareHint}` };
    if (response.status === 404) return { ok: false, reason: "not_found", message: `${what} was not found: check the id in site.config.ts.` };
    if (response.status === 400) return { ok: false, reason: "bad_request", message: `${what} refused the question.` };
    return { ok: false, reason: "unavailable", message: `${what} could not answer (status ${response.status}).` };
  }
  try {
    return { ok: true, value: await response.json() };
  } catch {
    return { ok: false, reason: "bad_answer", message: `${what} answered in a form that could not be read.` };
  }
}

/** Reads a whole non-negative number from a string or number, else null. */
export function wholeNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}
