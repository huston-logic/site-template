// Which outside addresses the assistant may put in a link in words: only one that is already in the words it was shown, or one the owner
// gave. The prompt says so too (MARKS_RULE); this is the check. A page, a file or a spot on the site is judged by own-rules.ts linkRefusal.
import { linksInWords, plainText } from "../../../../src/lib/marks.ts";
import { hostMatches, isEmail, SOCIAL_NETWORKS } from "../../../../src/settings/business-facts.ts";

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
const SPOKEN = new Map(["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"].map((word, at) => [word, String(at)]));
for (const word of ["oh", "o"]) SPOKEN.set(word, "0");
/** What people say between two digits without meaning anything by it. */
const FILLER = /^(?:um+|uh+|er+|dash|hyphen)$/;
/** The numbers said aloud in an ask ("five five five oh one double nine"), as digits; a number with no such word in it is NUMBER's. */
function spokenNumbers(said: string): string[] {
  const runs: string[] = [];
  let run = "";
  let aloud = false;
  let times = 1;
  const end = (): void => {
    if (aloud && run.length >= 7) runs.push(run);
    run = "";
    aloud = false;
    times = 1;
  };
  for (const token of said.toLowerCase().split(/[\s,.;:!?()\u2026-]+/)) {
    if (token === "" || FILLER.test(token)) continue;
    const digit = SPOKEN.get(token);
    if (digit !== undefined) {
      run += digit.repeat(times);
      aloud = true;
      times = 1;
    } else if (token === "double" || token === "triple") times = token === "double" ? 2 : 3;
    else if (/^\+?\d+$/.test(token)) {
      run += token.replace("+", "");
      times = 1;
    } else end();
  }
  end();
  return runs;
}
/** The email addresses said aloud in an ask ("info at mill bakery dot com"). Where the name before "at" begins is not said, so one, two and three words are each kept. */
function spokenEmails(said: string): string[] {
  const found: string[] = [];
  const words = said.toLowerCase().replace(/[,;:!?\u2026]+/g, " ").replace(/\.(?=\s|$)/g, " ").replace(/ dot /g, ".").replace(/ (?:dash|hyphen) /g, "-").replace(/ underscore /g, "_").split(/\s+/);
  words.forEach((word, at) => {
    if (word !== "at") return;
    // The site's name may be said as several words; its last one holds the dot.
    const last = words.slice(at + 1, at + 5).findIndex((part) => part.includes("."));
    if (last === -1) return;
    const site = words.slice(at + 1, at + 2 + last).join("");
    for (let from = Math.max(0, at - 3); from < at; from += 1) found.push(`${words.slice(from, at).join("")}@${site}`);
  });
  return found.filter(isEmail);
}
/** The pieces of a sentence that could be addresses, without the punctuation around them; each word whole too, as an address may hold brackets or a comma. */
const pieces = (text: string): string[] =>
  [...text.split(/\s+/), ...text.split(/[\s<>"'`\u201c\u201d\u2018\u2019,;()[\]]+/)].map((piece) => piece.replace(/[.,;:!?*\u2026]+$/, "")).filter((piece) => piece !== "");

export interface GivenLinks {
  /** The words the assistant was shown, as they are stored: their links may be kept or moved, and an address written out in them made a link. */
  words: readonly string[];
  /** What the owner typed or said: the ask, and the answer to a question. */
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
  const known = new Set([...links, ...pieces(typed), ...spokenEmails(given.said)].map(bare));
  const numbers = new Set([...links.filter((href) => /^tel:/i.test(href)), ...(typed.match(NUMBER) ?? []), ...spokenNumbers(given.said)].map(digits));
  return (href) => OUTSIDE.test(href) && !(/^tel:/i.test(href) ? numbers.has(digits(href)) : known.has(bare(href)));
}

/** Whether what the owner typed holds a phone number, or an email address, written out: one said aloud may have been misheard, so it is asked for again when it is not the one the step gives. */
export const givesOne = (said: string, kind: "phone" | "email"): boolean => (kind === "phone" ? (said.match(NUMBER) ?? []).some((number) => digits(number).length >= 7) : pieces(said).some((piece) => isEmail(piece)));

const ADDRESS = /@|:\/\/|^www\.|[a-z0-9-]\.[a-z]{2,}/i;
const SOCIAL = new RegExp(`\\b(?:${SOCIAL_NETWORKS.map((network) => network.label).join("|")}|Twitter)\\b`, "i");
const AMOUNT = /\d+(?:\.\d+)?/g;
/**
 * Whether the assistant's own sentence may be sent on as if the owner had said it. What the owner says counts as given ever after, so every
 * address, number and amount in it must be one the owner said, and a sentence about a social page never may: its name alone is enough there.
 */
export function onlyGiven(text: string, said: string): boolean {
  if (SOCIAL.test(text)) return false;
  const known = new Set([...linksInWords(said), ...pieces(said), ...spokenEmails(said)].map(bare));
  const numbers = new Set([...(said.match(NUMBER) ?? []), ...spokenNumbers(said)].map(digits));
  const amounts = new Set(said.match(AMOUNT) ?? []);
  const addresses = [...linksInWords(text), ...pieces(text).filter((piece) => ADDRESS.test(piece)), ...spokenEmails(text)];
  const called = [...(text.match(NUMBER) ?? []), ...spokenNumbers(text)].map(digits).filter((number) => number.length >= 7);
  const rest = text.replace(NUMBER, (number) => (digits(number).length >= 7 ? " " : number));
  return addresses.every((address) => known.has(bare(address))) && called.every((number) => numbers.has(number)) && (rest.match(AMOUNT) ?? []).every((amount) => amounts.has(amount));
}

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
