// One fixed word for why an outgoing call failed, for the logs. Only the error's kind and (for the platform's call limit) its
// message are matched; the message, the URL and the key are never returned or logged.

/** A thrown fetch error as one word: "timeout", "limit" (the platform's per-request call cap), "request" or "network". */
export function thrownReason(caught: unknown): string {
  const name = caught instanceof Error ? caught.name : "";
  if (name === "TimeoutError" || name === "AbortError") return "timeout";
  if (caught instanceof Error && /too many subrequests/i.test(caught.message)) return "limit";
  if (caught instanceof TypeError || caught instanceof RangeError || caught instanceof SyntaxError) return "request";
  return "network";
}
