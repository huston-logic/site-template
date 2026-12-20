// Cloudflare REST v4 helpers over `io.cf`. Every call answers `{ ok, status, result, info, code, message }` and never throws:
// an unexpected shape is `ok: false` with the code and message Cloudflare gave (spec section 9), never a guess.

export const acct = (io) => `/accounts/${io.env.CLOUDFLARE_ACCOUNT_ID}`;

export async function cfCall(io, method, path, body) {
  const r = await io.cf(method, path, body);
  const json = r.json && typeof r.json === "object" ? r.json : null;
  const errors = Array.isArray(json?.errors) ? json.errors : [];
  const ok = r.status >= 200 && r.status < 300 && json?.success === true;
  return {
    ok,
    status: r.status,
    result: json && "result" in json ? json.result : null,
    info: json?.result_info ?? null,
    code: errors[0]?.code ?? null,
    message: String(errors[0]?.message ?? (json ? "" : r.status === 0 ? "no answer from Cloudflare" : "not a JSON answer")),
  };
}

/** A line safe to print: the status, Cloudflare's error code and message. Never a request body. */
export function describeCf(r) {
  return `HTTP ${r.status}, code ${r.code ?? "none"}${r.message ? `: ${r.message}` : ""}`;
}

/** Every page of a list answer (per_page=100, following result_info.total_pages). `pick` reads the array out of `result`. */
export async function cfList(io, path, pick = (result) => result) {
  const items = [];
  const joiner = path.includes("?") ? "&" : "?";
  for (let page = 1; page <= 50; page++) {
    const r = await cfCall(io, "GET", `${path}${joiner}per_page=100&page=${page}`);
    if (!r.ok) return { ok: false, ...r };
    const list = pick(r.result);
    if (!Array.isArray(list)) return { ...r, ok: false, message: "unexpected shape: not a list" };
    items.push(...list);
    const total = Number(r.info?.total_pages ?? 1);
    if (page >= total) break;
  }
  return { ok: true, items };
}
