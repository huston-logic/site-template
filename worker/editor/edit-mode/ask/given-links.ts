// Which outside addresses the assistant may put in a link in words: only one that is already in the words it was shown, or one the owner
// gave. The prompt says so too (MARKS_RULE); this is the check. A page, a file or a spot on the site is judged by own-rules.ts linkRefusal.
import { linksInWords, plainText } from "../../../../src/lib/marks.ts";
import { hostMatches, isEmail } from "../../../../src/settings/business-facts.ts";

/** Said when a small ask's words hold an address nobody gave; nothing is changed. */
export const STRAY_LINK = "The assistant linked to an address you didn't give. Put the whole address in your ask, like example.com/menu, or tap the words and use Link.";
/** The same for one step of an ask, after the name of what was left as it was. */
export const STRAY_LINK_STEP = "it went to an address you didn't give. Put the whole address in your ask, like example.com/menu";

const OUTSIDE = /^(https?|mailto|tel):/i;
/** An address without what people leave out when they write one. The path keeps its case: two of them can be two pages. */
const bare = (address: string): string => {
  const rest = address.replace(/^(?:https?:\/\/|mailto:)/i, "").replace(/^www\./i, "").replace(/\/$/, "");
  const at = rest.search(/[/?#]/);
  return at === -1 ? rest.toLowerCase() : rest.slice(0, at).toLowerCase() + rest.slice(at);
};
/** A number's digits, without the country code a United States number is often written without. */
const digits = (number: string): string => {
  const all = number.replace(/\D/g, "");
  return all.length === 11 && all.startsWith("1") ? all.slice(1) : all;
};
const NUMBER = /\+?\(?\d[\d ().-]{5,}\d/g;
/** The pieces of a sentence that could be addresses, without the punctuation around them; each word whole too, as an address may hold brackets or a comma. */
const pieces = (text: string): string[] =>
  [...text.split(/\s+/), ...text.split(/[\s<>"'`\u201c\u201d\u2018\u2019,;()[\]]+/)].map((piece) => piece.replace(/[.,;:!?*\u2026]+$/, "")).filter((piece) => piece !== "");

export interface GivenLinks {
  /** The words the assistant was shown, as they are stored: their links may be kept or moved, and an address written out in them made a link. */
  words: readonly string[];
  /** What the owner typed: the ask, and the answer to a question. */
  said: string;
  /** The business's own phone number and email, which the owner gave in the business details. */
  facts?: { phone?: unknown; email?: unknown } | null | undefined;
}

/** A check over one ask: whether an outside address is one that nobody gave. A place on the site is never one. */
export function strayAddress(given: GivenLinks): (href: string) => boolean {
  const links = given.words.flatMap(linksInWords);
  const facts = [given.facts?.phone, given.facts?.email].filter((fact): fact is string => typeof fact === "string");
  // An address or a number written out in the words is there already too: making it a link adds nothing new.
  const typed = [given.said, ...facts, ...given.words.map((words) => plainText(words))].join("\n");
  const known = new Set([...links, ...pieces(typed)].map(bare));
  const numbers = new Set([...links.filter((href) => /^tel:/i.test(href)), ...(typed.match(NUMBER) ?? [])].map(digits));
  return (href) => OUTSIDE.test(href) && !(/^tel:/i.test(href) ? numbers.has(digits(href)) : known.has(bare(href)));
}

/** Whether what the owner typed holds a phone number, or an email address, at all. */
export const givesOne = (said: string, kind: "phone" | "email"): boolean => (kind === "phone" ? (said.match(NUMBER) ?? []).some((number) => digits(number).length >= 7) : pieces(said).some((piece) => isEmail(piece)));

/** The first such address in a text's links, or null. */
export function strayLinks(given: GivenLinks): (text: string) => string | null {
  const stray = strayAddress(given);
  return (text) => linksInWords(text).find(stray) ?? null;
}

/** Whether what the owner said names the page a social address ends in ("we're on Instagram as mill bakery"): only on the network's own site, and only by the last part of its path. */
export const namesPage = (said: string, address: string, hosts: readonly string[]): boolean => {
  if (!hostMatches(address, hosts)) return false;
  const name = address.replace(/^https?:\/\/[^/?#]*/i, "").replace(/[?#].*$/, "").match(/[A-Za-z0-9_.-]{4,}(?=\/*$)/)?.[0] ?? "";
  const letters = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  return letters(name) !== "" && letters(said).includes(letters(name));
};
