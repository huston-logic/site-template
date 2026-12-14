import { isRecord, monthRange, postJson, wholeNumber, type FetchLike, type Reported } from "./shared.ts";

/**
 * Reads one month of Search Console totals through `searchanalytics.query` (webmasters v3), read-only.
 * https://developers.google.com/webmaster-tools/v1/searchanalytics/query
 * Two questions: no dimension (the month's totals) and the `query` dimension (the top five searches).
 */

export interface SearchQuery {
  query: string;
  clicks: number;
  impressions: number;
}
export interface SearchMonth {
  clicks: number;
  impressions: number;
  topQueries: SearchQuery[];
}

const SHARE_HINT = "add the service account as a user (Restricted) under Settings, Users and permissions in Search Console.";

export async function readSearchMonth(input: { site: string; month: string; token: string; fetch: FetchLike }): Promise<Reported<SearchMonth>> {
  const range = monthRange(input.month);
  if (!range) return { ok: false, reason: "bad_request", message: "The month must look like 2026-11." };
  if (!/^(sc-domain:[^\s/]+|https:\/\/[^\s]+\/)$/.test(input.site)) return { ok: false, reason: "bad_request", message: "The Search Console site must be sc-domain:example.com or an https address ending in /." };
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(input.site)}/searchAnalytics/query`;
  const ask = (body: object) => postJson("search_console", url, input.token, { startDate: range.start, endDate: range.end, ...body }, input.fetch, "Search Console", SHARE_HINT);

  const bad = { ok: false, reason: "bad_answer", message: "Search Console answered in a form that could not be read." } as const;
  const totals = await ask({});
  if (!totals.ok) return totals;
  if (!isRecord(totals.value)) return bad;
  const totalRow = Array.isArray(totals.value.rows) ? totals.value.rows[0] : undefined;
  // No rows means no searches that month.
  const clicks = isRecord(totalRow) ? wholeNumber(totalRow.clicks) : 0;
  const impressions = isRecord(totalRow) ? wholeNumber(totalRow.impressions) : 0;
  if (clicks === null || impressions === null) return bad;

  const queries = await ask({ dimensions: ["query"], rowLimit: 5 });
  if (!queries.ok) return queries;
  if (!isRecord(queries.value)) return bad;
  const rows = Array.isArray(queries.value.rows) ? queries.value.rows : [];
  const topQueries = rows.flatMap((row): SearchQuery[] => {
    if (!isRecord(row) || !Array.isArray(row.keys) || typeof row.keys[0] !== "string") return [];
    const c = wholeNumber(row.clicks);
    const i = wholeNumber(row.impressions);
    return c === null || i === null ? [] : [{ query: row.keys[0], clicks: c, impressions: i }];
  });
  return { ok: true, value: { clicks, impressions, topQueries } };
}
