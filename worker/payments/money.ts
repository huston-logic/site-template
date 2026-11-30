import type { PaymentCurrency } from "../../src/payments/config.ts";

/** Every supported currency has two decimals (design R2), so minor units are the amount times this. */
export const MINOR_PER_UNIT = 100;

export const SYMBOLS: Record<PaymentCurrency, string> = { usd: "$", cad: "CA$", gbp: "£", eur: "€", aud: "A$", nzd: "NZ$" };

export const toMinor = (amount: number): number => amount * MINOR_PER_UNIT;

/** 5000 and "usd" become "$50.00"; thousands are grouped ("$1,250.00"). */
export function formatMoney(minor: number, currency: PaymentCurrency): string {
  const whole = Math.trunc(Math.abs(minor) / MINOR_PER_UNIT);
  const cents = String(Math.abs(minor) % MINOR_PER_UNIT).padStart(2, "0");
  return `${minor < 0 ? "-" : ""}${SYMBOLS[currency]}${String(whole).replace(/\B(?=(\d{3})+$)/g, ",")}.${cents}`;
}

/** The largest whole amount `parseMoney` reads: far above any certificate, so the arithmetic stays exact. */
const MAX_WHOLE = 10_000_000;

/**
 * Typed money as minor units, or null when it is not plain money: digits with optional grouping commas ("1,249"), at most two
 * decimals, and an optional leading "$" or the currency's own symbol. No sign, exponent, words or stray text. "0" is 0; the caller
 * decides whether zero is allowed.
 */
export function parseMoney(text: string, currency: PaymentCurrency): number | null {
  if (typeof text !== "string") return null;
  let rest = text.trim();
  for (const symbol of [SYMBOLS[currency], "$"].sort((a, b) => b.length - a.length)) {
    if (rest.startsWith(symbol)) {
      rest = rest.slice(symbol.length).trim();
      break;
    }
  }
  const match = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(rest);
  if (!match) return null;
  const whole = Number((match[1] ?? "").replaceAll(",", ""));
  if (!Number.isSafeInteger(whole) || whole > MAX_WHOLE) return null;
  return whole * MINOR_PER_UNIT + Number((match[2] ?? "").padEnd(2, "0") || 0);
}

/** For display where a whole amount reads better without cents (the certificate): 5000 is "$50", 5050 is "$50.50". */
export function formatAmount(minor: number, currency: PaymentCurrency): string {
  const full = formatMoney(minor, currency);
  return minor % MINOR_PER_UNIT === 0 ? full.slice(0, -3) : full;
}
