import { log, retryable, TIMEOUT_MS } from "../env.ts";
import type { Mode } from "../env.ts";
import type { PaymentCurrency } from "../../src/payments/config.ts";
import type { Outcome } from "./types.ts";

/**
 * A small PayPal REST client over `fetch`, with no library (PayPal design P3, P4, P12): make an order, read it, capture it. The
 * site's mode picks the host, so keys of the other mode get no token and nothing is made or charged. Every POST carries a
 * `PayPal-Request-Id`, so a call that is sent again gives the first answer. Logs hold fixed event names, status codes and PayPal's
 * fixed error name only, never a key, a token, an address, an amount or an order id. The pages read are listed in the design note.
 */

const HOSTS = { production: "https://api-m.paypal.com", preview: "https://api-m.sandbox.paypal.com" } as const;
const FIXED_NAME = /^[A-Z_]{1,60}$/;

export interface PayPalKeys {
  clientId: string;
  clientSecret: string;
  mode: Extract<Mode, "production" | "preview">;
}

export type CaptureStatus = "COMPLETED" | "PENDING" | "REFUNDED" | "PARTIALLY_REFUNDED" | "DECLINED" | "FAILED" | "OTHER";

/** An order as PayPal reports it (only the fields the Worker uses). */
export interface PayPalOrder {
  id: string;
  /** "CREATED", "PAYER_ACTION_REQUIRED", "APPROVED", "COMPLETED" and others. */
  status: string;
  customId: string | null;
  captures: { id: string; status: CaptureStatus; amountMinor: number | null; currency: string | null; /** Unix seconds. */ at: number | null }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

let cached: { key: string; token: string; until: number } | null = null;

/** Test helper: forget the cached access token. */
export function resetPayPalToken(): void {
  cached = null;
}

/** `null` inside a success never happens: a refused key is the failure `bad_credentials`, which checkout reports as a set-up problem. */
async function accessToken(keys: PayPalKeys): Promise<Outcome<string>> {
  const key = `${keys.mode}:${keys.clientId}:${keys.clientSecret}`;
  if (cached && cached.key === key && Date.now() < cached.until) return { ok: true, value: cached.token };
  let last: Outcome<string> = { ok: false, status: 0, code: null };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(`${HOSTS[keys.mode]}/v1/oauth2/token`, {
        method: "POST",
        headers: { authorization: `Basic ${btoa(`${keys.clientId}:${keys.clientSecret}`)}`, "content-type": "application/x-www-form-urlencoded" },
        body: "grant_type=client_credentials",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      const token = text(data?.["access_token"]);
      const seconds = data?.["expires_in"];
      if (response.ok && token) {
        // A minute short of what PayPal says, so a token never runs out in the middle of a call.
        cached = { key, token, until: Date.now() + Math.max(0, (typeof seconds === "number" ? seconds : 0) - 60) * 1000 };
        return { ok: true, value: token };
      }
      log("paypal_token_failed", { status: response.status, attempt });
      last = { ok: false, status: response.status, code: response.status === 400 || response.status === 401 || response.status === 403 ? "bad_credentials" : null };
      if (!retryable(response.status)) return last;
    } catch {
      log("paypal_unreachable", { attempt });
      last = { ok: false, status: 0, code: null };
    }
  }
  return last;
}

/** `once` sends a request that may move money a single time: only a refused token is tried again, because that request never ran. */
async function call(keys: PayPalKeys, method: "GET" | "POST", path: string, body: unknown, requestId?: string, once = false): Promise<Outcome<Record<string, unknown>>> {
  let last: Outcome<Record<string, unknown>> = { ok: false, status: 0, code: null };
  for (let attempt = 1; attempt <= 2; attempt++) {
    const token = await accessToken(keys);
    if (!token.ok) return token;
    const headers: Record<string, string> = { authorization: `Bearer ${token.value}`, accept: "application/json" };
    if (method === "POST") {
      headers["content-type"] = "application/json";
      headers["prefer"] = "return=representation";
      if (requestId) headers["paypal-request-id"] = requestId;
    }
    try {
      const response = await fetch(`${HOSTS[keys.mode]}${path}`, { method, headers, ...(method === "POST" ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(TIMEOUT_MS) });
      const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (response.ok && isRecord(data)) return { ok: true, value: data };
      // `details[0].issue` names the exact problem (INSTRUMENT_DECLINED); `name` is its family (UNPROCESSABLE_ENTITY).
      const raw = text(list(data?.["details"])[0]?.["issue"]) ?? text(data?.["name"]);
      const code = raw !== null && FIXED_NAME.test(raw) ? raw : null;
      log("paypal_failed", { status: response.status, attempt, ...(code ? { code } : {}) });
      last = { ok: false, status: response.status, code };
      if (response.status === 401) cached = null;
      else if (once || !retryable(response.status)) return last;
    } catch {
      log("paypal_unreachable", { attempt });
      last = { ok: false, status: 0, code: null };
      if (once) return last;
    }
  }
  return last;
}

/** 5000 is "50.00". Every supported currency has two decimals (src/payments/config.ts). */
export const paypalAmount = (minor: number): string => `${Math.trunc(minor / 100)}.${String(minor % 100).padStart(2, "0")}`;

/** "50.00" is 5000; null when it is not plain money. */
function toMinor(value: unknown): number | null {
  const match = typeof value === "string" ? /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value) : null;
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : null;
}

const STATUSES = new Set<string>(["COMPLETED", "PENDING", "REFUNDED", "PARTIALLY_REFUNDED", "DECLINED", "FAILED"]);

function toOrder(data: Record<string, unknown>): PayPalOrder | null {
  const id = text(data["id"]);
  const status = text(data["status"]);
  if (!id || !status) return null;
  const units = list(data["purchase_units"]);
  const captures = units.flatMap((unit) => list(isRecord(unit["payments"]) ? unit["payments"]["captures"] : null)).map((capture) => {
    const amount = isRecord(capture["amount"]) ? capture["amount"] : {};
    const raw = text(capture["status"]) ?? "";
    // A payment that was pending is dated when it changed, not when it started.
    const at = Date.parse(text(capture["update_time"]) ?? text(capture["create_time"]) ?? "");
    return {
      id: text(capture["id"]) ?? "",
      status: (STATUSES.has(raw) ? raw : "OTHER") as CaptureStatus,
      amountMinor: toMinor(amount["value"]),
      currency: text(amount["currency_code"])?.toLowerCase() ?? null,
      at: Number.isFinite(at) ? Math.floor(at / 1000) : null,
    };
  });
  return { id, status, customId: text(units[0]?.["custom_id"]), captures };
}

/** Only PayPal's own pages are ever sent to the browser. */
function isPayPalPage(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "https:" && (url.hostname === "www.paypal.com" || url.hostname === "www.sandbox.paypal.com" || url.hostname === "paypal.com");
  } catch {
    return false;
  }
}

export interface NewOrder {
  reference: string;
  currency: PaymentCurrency;
  amountMinor: number;
  description: string;
  returnUrl: string;
  cancelUrl: string;
}

/** Makes the order and gives the page the buyer is sent to. */
export async function createOrder(keys: PayPalKeys, order: NewOrder): Promise<Outcome<{ id: string; url: string }>> {
  const result = await call(
    keys,
    "POST",
    "/v2/checkout/orders",
    {
      intent: "CAPTURE",
      purchase_units: [{ custom_id: order.reference, description: order.description.slice(0, 127), amount: { currency_code: order.currency.toUpperCase(), value: paypalAmount(order.amountMinor) } }],
      payment_source: {
        paypal: {
          experience_context: {
            return_url: order.returnUrl,
            cancel_url: order.cancelUrl,
            // The card page first, with PayPal's log-in on it: a buyer without an account can pay by card.
            landing_page: "GUEST_CHECKOUT",
            user_action: "PAY_NOW",
            shipping_preference: "NO_SHIPPING",
            payment_method_preference: "IMMEDIATE_PAYMENT_REQUIRED",
          },
        },
      },
    },
    `order-${order.reference}`,
  );
  if (!result.ok) return result;
  const id = text(result.value["id"]);
  const links = list(result.value["links"]);
  const link = links.find((entry) => entry["rel"] === "payer-action") ?? links.find((entry) => entry["rel"] === "approve");
  const url = text(link?.["href"]);
  if (!id || !ORDER_ID.test(id) || !url || !isPayPalPage(url)) return { ok: false, status: 200, code: "bad_order" };
  return { ok: true, value: { id, url } };
}

/** PayPal's own order ids (the docs' path parameter is 1 to 36 characters). */
export const ORDER_ID = /^[A-Z0-9-]{1,36}$/;

/** Reads an order. A 404 is a successful `null`. */
export async function getOrder(keys: PayPalKeys, id: string): Promise<Outcome<PayPalOrder | null>> {
  const result = await call(keys, "GET", `/v2/checkout/orders/${encodeURIComponent(id)}`, null);
  if (!result.ok) return result.status === 404 ? { ok: true, value: null } : result;
  const order = toOrder(result.value);
  return order ? { ok: true, value: order } : { ok: false, status: 200, code: "bad_order" };
}

/** Takes the money. The request id is made from the order, so however often this is sent PayPal captures once. */
export async function captureOrder(keys: PayPalKeys, id: string): Promise<Outcome<PayPalOrder>> {
  const result = await call(keys, "POST", `/v2/checkout/orders/${encodeURIComponent(id)}/capture`, {}, `capture-${id}`, true);
  if (!result.ok) return result;
  const order = toOrder(result.value);
  return order ? { ok: true, value: order } : { ok: false, status: 200, code: "bad_order" };
}
