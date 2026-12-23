// A price is a price (Edit mode build 12, section 7.5): the words around one amount stay as they are and only the number changes.
// Import-free, and written for old phones too (no lookbehind), so the Worker, the editor's script and the tests share it.

export interface PriceParts {
  /** Everything before the digits, the sign included when it stands there: "from $". */
  before: string;
  number: number;
  /** Everything after the digits: " each", " €". */
  after: string;
  decimals: 0 | 2;
  /** The thousands are set apart with commas. */
  grouped: boolean;
}

const TEXT_MAX = 200;
export const TYPED_MAX = 9_999_999;

/** The first digits in a text, with their commas and decimals. What stands around them decides whether they are a price. */
const AMOUNT_RE = /\d[\d,.]*/;
const NUMBER_RE = /^(?:(\d{1,3}(?:,\d{3})+)|(\d+))(?:\.(\d{2}))?$/;
const SIGN_RE = /[$\u00a3\u20ac]/g;

/** The one price in a text, or null: two numbers, no number, a percent, a time, a year and a phone number are none. */
export function parsePrice(text: string): PriceParts | null {
  if (typeof text !== "string" || text.length > TEXT_MAX) return null;
  const found = AMOUNT_RE.exec(text);
  if (!found) return null;
  // A full stop or a comma that ends the amount belongs to the sentence.
  const digits = found[0].replace(/[.,]+$/, "");
  const before = text.slice(0, found.index);
  const after = text.slice(found.index + digits.length);
  const read = NUMBER_RE.exec(digits);
  if (!read || /\d/.test(after)) return null;

  const signs = (before + after).match(SIGN_RE) ?? [];
  const signBefore = /[$\u00a3\u20ac]\s?$/.test(before);
  const signed = signBefore || /^\s?[$\u00a3\u20ac]/.test(after);
  if (signs.length > (signed ? 1 : 0)) return null;

  // The first digit of ".50" is not the start of its number.
  if (/[.,]$/.test(before)) return null;
  if (/[-\u2212+][$\u00a3\u20ac]?$/.test(before)) return null;
  // Digits inside a word ("A4", "1st", "$5k") are not an amount.
  if (/[A-Za-z]$/.test(before) || /^[A-Za-z]/.test(after)) return null;
  if (/^\s?(?:%|percent\b)/i.test(after)) return null;
  if (!signed) {
    if (/^\s?(?:[ap]\.?m\b|o'?clock\b)/i.test(after)) return null;
    if (read[2] !== undefined && read[3] === undefined && (read[2].length >= 7 || /^(?:19|20)\d\d$/.test(read[2]))) return null;
  }
  return { before, number: Number(digits.replace(/,/g, "")), after, decimals: read[3] === undefined ? 0 : 2, grouped: read[1] !== undefined };
}

/** The same words with another number, written the way the old one was. */
export function formatPrice(parts: PriceParts, number: number): string {
  const cents = Math.round(number * 100);
  const fixed = (cents / 100).toFixed(parts.decimals === 2 || cents % 100 !== 0 ? 2 : 0);
  const [whole = "", rest] = fixed.split(".");
  const shown = parts.grouped ? whole.replace(/\B(?=(\d{3})+$)/g, ",") : whole;
  return `${parts.before}${shown}${rest === undefined ? "" : `.${rest}`}${parts.after}`;
}

const TYPED_RE = /^(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{0,2})?|\.\d{1,2})$/;

/** The number an owner typed in a price's box; null for words, nothing, zero or less, or more than 9,999,999. */
export function readTyped(text: string): number | null {
  const signs = text.match(SIGN_RE) ?? [];
  const bare = text.trim().replace(/^[$\u00a3\u20ac]\s?|\s?[$\u00a3\u20ac]$/g, "");
  if (signs.length > 1 || !TYPED_RE.test(bare)) return null;
  const number = Number(bare.replace(/,/g, ""));
  return number > 0 && number <= TYPED_MAX ? number : null;
}

/** Whether a price is written with two decimals ("$7.50", "from $45.00"). */
export const withCents = (text: string): boolean => parsePrice(text) !== null && /\.\d{2}(?!\d)/.test(text);

/** A new price as the owner typed it, with the list's own currency sign put in when they typed only the number: "3.75" is "$3.75" and "from 45" "from $45". Words with a sign of their own, and words that hold no one price, stay as they are. With `cents` (the list's other prices are written with two decimals) "6.5" is "$6.50". */
export function newPrice(text: string, sign: { before: string; after: string }, cents = false): string {
  const said = text.replace(/\s+/g, " ").trim();
  // One decimal is read as two: "6.5" is six fifty.
  const whole = said.replace(/(\d?\.\d)(?!\d)/, "$10");
  const parts = parsePrice(whole);
  if (parts === null) return said;
  const typed = cents ? whole : said;
  if (/[$\u00a3\u20ac]/.test(typed)) return typed;
  const amount = typed.slice(parts.before.length, typed.length - parts.after.length);
  return `${parts.before}${sign.before}${amount}${sign.after}${parts.after}`;
}

/** More than half up, or down by more than half. A price that was nothing has no "half". */
export function bigChange(was: number, now: number): boolean {
  return was !== 0 && (now > was * 1.5 || now < was / 2);
}
