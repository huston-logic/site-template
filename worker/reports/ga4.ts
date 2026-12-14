import { isRecord, monthRange, postJson, wholeNumber, type FetchLike, type Raw, type Reported } from "./shared.ts";

/**
 * Reads one month of GA4 totals through the Data API's `properties.runReport` (v1beta), read-only.
 * https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport
 * Visits are GA4 sessions. Cost (`advertiserAdCost`) exists only when Google Ads is linked to the property: without it the
 * field is left out, never shown as 0.
 */

export interface Ga4Source {
  name: string;
  visits: number;
}
export interface Ga4Campaign {
  name: string;
  visits: number;
  keyEvents: number;
  /** Absent when Google Ads is not linked or no cost was recorded. */
  cost?: number;
}
export interface Ga4Month {
  visits: number;
  sources: Ga4Source[];
  campaigns: Ga4Campaign[];
}

const SHARE_HINT = "add the service account as a Viewer under Admin, Property access management in Google Analytics.";
const NOT_SET = new Set(["(not set)", "(direct)", "(none)", ""]);

interface Row {
  dims: string[];
  metrics: string[];
}

function rowsOf(answer: unknown): Row[] | null {
  if (!isRecord(answer)) return null;
  if (answer.rows === undefined) return [];
  if (!Array.isArray(answer.rows)) return null;
  const rows: Row[] = [];
  for (const raw of answer.rows) {
    if (!isRecord(raw)) return null;
    const pick = (value: unknown): string[] => (Array.isArray(value) ? value.map((v) => (isRecord(v) && typeof v.value === "string" ? v.value : "")) : []);
    rows.push({ dims: pick(raw.dimensionValues), metrics: pick(raw.metricValues) });
  }
  return rows;
}

export async function readGa4Month(input: { propertyId: string; month: string; token: string; fetch: FetchLike }): Promise<Reported<Ga4Month>> {
  const range = monthRange(input.month);
  if (!range) return { ok: false, reason: "bad_request", message: "The month must look like 2026-11." };
  if (!/^\d{5,15}$/.test(input.propertyId)) return { ok: false, reason: "bad_request", message: "The GA4 property id must be digits only." };
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${input.propertyId}:runReport`;
  const dateRanges = [{ startDate: range.start, endDate: range.end }];
  const ask = (body: object) => postJson("ga4_report", url, input.token, { dateRanges, ...body }, input.fetch, "Google Analytics", SHARE_HINT);

  const totals = await ask({ metrics: [{ name: "sessions" }] });
  if (!totals.ok) return totals;
  const totalRows = rowsOf(totals.value);
  if (!totalRows) return { ok: false, reason: "bad_answer", message: "Google Analytics answered in a form that could not be read." };
  const visits = wholeNumber(totalRows[0]?.metrics[0]) ?? 0;

  const sourceAnswer = await ask({ dimensions: [{ name: "sessionSourceMedium" }], metrics: [{ name: "sessions" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: 5 });
  if (!sourceAnswer.ok) return sourceAnswer;
  const sourceRows = rowsOf(sourceAnswer.value);
  if (!sourceRows) return { ok: false, reason: "bad_answer", message: "Google Analytics answered in a form that could not be read." };
  const sources = sourceRows.flatMap((row): Ga4Source[] => {
    const n = wholeNumber(row.metrics[0]);
    return row.dims[0] && n !== null ? [{ name: row.dims[0], visits: n }] : [];
  });

  const campaignBody = (withCost: boolean): Raw => ({
    dimensions: [{ name: "sessionCampaignName" }],
    metrics: [{ name: "sessions" }, { name: "keyEvents" }, ...(withCost ? [{ name: "advertiserAdCost" }] : [])],
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit: 10,
  });
  let withCost = true;
  let campaignAnswer = await ask(campaignBody(true));
  if (!campaignAnswer.ok && campaignAnswer.reason === "bad_request") {
    // A property that cannot report cost refuses the metric: ask again without it, and leave cost out.
    withCost = false;
    campaignAnswer = await ask(campaignBody(false));
  }
  if (!campaignAnswer.ok) return campaignAnswer;
  const campaignRows = rowsOf(campaignAnswer.value);
  if (!campaignRows) return { ok: false, reason: "bad_answer", message: "Google Analytics answered in a form that could not be read." };
  const campaigns = campaignRows.flatMap((row): Ga4Campaign[] => {
    const name = row.dims[0] ?? "";
    const sessions = wholeNumber(row.metrics[0]);
    const keyEvents = wholeNumber(row.metrics[1]);
    if (NOT_SET.has(name) || sessions === null || keyEvents === null) return [];
    const cost = withCost ? Number(row.metrics[2]) : NaN;
    return [{ name, visits: sessions, keyEvents, ...(Number.isFinite(cost) && cost > 0 ? { cost: Math.round(cost * 100) / 100 } : {}) }];
  });

  return { ok: true, value: { visits, sources, campaigns } };
}
