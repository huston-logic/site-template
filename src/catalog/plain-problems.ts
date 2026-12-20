// The price check's sentences in the owner's words. The validators (validate.ts) write for a developer: file paths, quoted keys. The Prices screen shows the
// owner a refusal, so each known sentence is turned into plain words here and any other (a client's own check) has its file names and quotes taken out.
// Import-free apart from siblings.
import {
  PER_PERSON_AMOUNT_MAX,
  PER_PERSON_LIMIT_MAX,
  PRICE_MAX,
  SPREAD_MAX,
} from "./schema.ts";

/** The names the owner knows things by: piece slug, option group id and choice id to words; and the currency's sign. */
export interface PlainNames {
  pieces?: Readonly<Record<string, string>>;
  groups?: Readonly<Record<string, string>>;
  choices?: Readonly<Record<string, string>>;
  /** Defaults to "$". */
  symbol?: string;
}

const humanize = (id: string): string => id.replace(/-/g, " ");
const upperFirst = (text: string): string => (text === "" ? text : text[0].toUpperCase() + text.slice(1));
const money = (symbol: string, n: number): string => `${n < 0 ? "-" : ""}${symbol}${Math.abs(n).toLocaleString("en-US")}`;

const Q = '"([^"]*)"';

/** A text field the way the checks name it (`"note"`, `option group 2 "name"`, `"perPerson" "label"`) in words. */
function thing(what: string): string {
  if (what === '"note"') return "The note";
  if (what === '"perPerson" "label"') return "The per-person label";
  const inGroup = /^(option group \d+(?: choice \d+)?) "(name|label)"$/.exec(what);
  return inGroup ? `The ${inGroup[2]} of ${inGroup[1]}` : upperFirst(what.replace(/"/g, ""));
}
const TEXT = '("note"|option group \\d+(?: choice \\d+)? "(?:name|label)"|"perPerson" "label")';
type Rule = [RegExp, (m: string[], say: Say) => string];
interface Say {
  piece: (slug: string) => string;
  group: (id: string) => string;
  choice: (id: string) => string;
  money: (n: number) => string;
}

// Each rule matches a whole sentence, once the file path in front of it is taken off.
const RULES: Rule[] = [
  [/^the file must be an object with .*$/, () => "The price table couldn't be read."],
  [new RegExp(`^${Q} is not (?:a|an) [a-z -]+ setting\\. It accepts: .*$`), (m) => `The price table has a setting called ${m[1]}, which this site doesn't use.`],
  [new RegExp(`^${Q} is missing\\.$`), (m) => `The price table is missing its ${m[1]}.`],
  [new RegExp(`^"currency" must be one of (.*)\\.$`), (m) => `The currency must be one of ${m[1]}.`],
  [new RegExp(`^"rounding" must be one of (.*)\\.$`), (m) => `Prices can be rounded to one of ${m[1]}.`],
  [/^"spread" must be a whole percent from 0 to (\d+)\.$/, (m) => `The spread must be a whole percent from 0 to ${m[1] ?? SPREAD_MAX}.`],
  [new RegExp(`^${TEXT} must be text\\.$`), (m) => `${thing(m[1])} must be words.`],
  [new RegExp(`^${TEXT} is empty; it needs some text\\.$`), (m) => `${thing(m[1])} needs some words.`],
  [new RegExp(`^${TEXT} is (\\d+) characters; it takes at most (\\d+)\\.$`), (m) => `${thing(m[1])} is ${m[2]} characters long; it can be at most ${m[3]}.`],
  [new RegExp(`^${TEXT} contains an? (HTML tag|HTML entity|markdown link) \\(.*$`), (m) => `${thing(m[1])} can only hold plain words, not ${m[2] === "HTML tag" ? "an HTML tag" : m[2] === "HTML entity" ? "an HTML code" : "a link"}.`],
  [new RegExp(`^${TEXT} contains a control character .*$`), (m) => `${thing(m[1])} must be one plain line.`],
  [/^"groups" must be a list\.$/, () => "The options must be a list of groups."],
  [/^"groups" has (\d+) option groups; a pricing table takes at most (\d+)\.$/, (m) => `There are ${m[1]} option groups, and a price table takes at most ${m[2]}.`],
  [/^(option group \d+(?: choice \d+)?) must be an object with .*$/, (m) => `${upperFirst(m[1])} isn't filled in properly.`],
  [/^option group (\d+) "choices" must be a list\.$/, (m) => `Option group ${m[1]} needs a list of choices.`],
  [/^option group (\d+) has (\d+) choices; a group takes (\d+) to (\d+)\.$/, (m) => `Option group ${m[1]} has ${m[2]} ${m[2] === "1" ? "choice" : "choices"}, and a group takes ${m[3]} to ${m[4]}.`],
  [/^(option group \d+(?: choice \d+)?) needs exactly one of "add" or "multiply"\.$/, (m) => `${upperFirst(m[1])} must either add an amount or multiply the price, not both and not neither.`],
  [/^(option group \d+ choice \d+) "add" must be a whole number from (-?\d+) to (\d+)\.$/, (m) => `${upperFirst(m[1])}: the amount it adds must be a whole number from ${Number(m[2]).toLocaleString("en-US")} to ${Number(m[3]).toLocaleString("en-US")}.`],
  [/^(option group \d+ choice \d+) "multiply" must be a number from ([\d.]+) to ([\d.]+) with at most (\d+) decimals\.$/, (m) => `${upperFirst(m[1])}: the number it multiplies by must be from ${m[2]} to ${m[3]}, with at most ${m[4]} decimals.`],
  [/^"perPerson" must be null or an object .*$/, () => "The per-person fee isn't filled in properly."],
  [/^"perPerson" "amount" must be a whole number from 0 to (\d+)\.$/, (m) => `The per-person fee must be a whole number from 0 to ${Number(m[1] ?? PER_PERSON_AMOUNT_MAX).toLocaleString("en-US")}.`],
  [/^"perPerson" "(min|max)" must be a whole number from 1 to (\d+)\.$/, (m) => `The ${m[1] === "min" ? "fewest" : "most"} people must be a whole number from 1 to ${Number(m[2] ?? PER_PERSON_LIMIT_MAX).toLocaleString("en-US")}.`],
  [/^"perPerson" "min" is above "max"\.$/, () => "The fewest people can't be more than the most."],
  [/^(.*?) id must be lowercase words and digits joined by hyphens, 1 to (\d+) characters\.$/, (m) => `${upperFirst(m[1].replace(/^an? /, "").trim())} names use lowercase words and digits joined by hyphens, up to ${m[2]} characters.`],
  [new RegExp(`^the id ${Q} is used twice; every (.*) needs its own id\\.$`), (m) => `Two ${m[2]}s are called ${m[1]}; each needs its own name.`],
  [new RegExp(`^${Q} must be an object of item slugs\\.$`), (m) => `The ${m[1] === "exact" ? "exact prices" : "added amounts"} aren't filled in properly.`],
  [new RegExp(`^${Q} has ${Q}, which is not a piece slug .*$`), (m) => `${m[2]} can't be the name of a piece.`],
  [new RegExp(`^${Q} ${Q} must be an object of option group ids\\.$`), (m, say) => `The prices for ${say.piece(m[2])} aren't filled in properly.`],
  [new RegExp(`^${Q} ${Q} ${Q} must be an object of choice ids\\.$`), (m, say) => `The prices for ${say.piece(m[2])} with ${say.group(m[3])} aren't filled in properly.`],
  [new RegExp(`^${Q} ${Q} ${Q} ${Q} must be a whole amount from 0 to (\\d+)\\.$`), (m, say) => `The amount for ${say.piece(m[2])} with ${say.choice(m[4])} must be a whole amount from ${say.money(0)} to ${say.money(Number(m[5] ?? PRICE_MAX))}.`],
  // The rules that join the files.
  [new RegExp(`^the filter ${Q} is not in .*$`), (m) => `A piece uses the filter ${humanize(m[1])}, which this site doesn't have.`],
  [new RegExp(`^${Q} is not a value of the filter ${Q} in .*$`), (m) => `A piece uses ${humanize(m[1])}, which isn't one of the choices of the filter ${humanize(m[2])}.`],
  [new RegExp(`^the option group ${Q} is not in .*$`), (m, say) => `A piece uses the option group ${say.group(m[1])}, which isn't in the price table.`],
  [/^"perPerson" is true, but .* has no per-person fee\.$/, () => "A piece is priced per person, but the price table has no per-person fee."],
  [new RegExp(`^${Q} has (?:prices|amounts) for ${Q}, which is not a piece in the catalog\\.$`), (m, say) => `There are ${m[1] === "exact" ? "exact prices" : "added amounts"} for ${say.piece(m[2])}, which isn't a piece in the catalog.`],
  [new RegExp(`^"exact" gives ${Q} prices for (\\d+) option groups; only one group per piece may have exact prices\\.$`), (m, say) => `${upperFirst(say.piece(m[1]))} has exact prices for ${m[2]} option groups; only one group per piece may have exact prices.`],
  [new RegExp(`^${Q} ${Q} names the option group ${Q}, which is not in the table\\.$`), (m, say) => `${upperFirst(say.piece(m[2]))} has ${m[1] === "exact" ? "exact prices" : "amounts"} for ${say.group(m[3])}, which isn't in the price table.`],
  [new RegExp(`^${Q} ${Q} names the option group ${Q}, which .* does not use\\.$`), (m, say) => `${upperFirst(say.piece(m[2]))} has ${m[1] === "exact" ? "exact prices" : "amounts"} for ${say.group(m[3])}, but it doesn't use that option group.`],
  [new RegExp(`^${Q} ${Q} ${Q} names the choice ${Q}, which is not in that group\\.$`), (m, say) => `${upperFirst(say.piece(m[2]))} has ${m[1] === "exact" ? "an exact price" : "an amount"} for ${say.choice(m[4])}, which isn't one of the choices of ${say.group(m[3])}.`],
  [new RegExp(`^${Q} has both exact prices and amounts for the option group ${Q}: two kinds of price for the same option\\. Keep one\\.$`), (m, say) => `${upperFirst(say.piece(m[1]))} has both an exact price and an added amount for ${say.group(m[2])}. Keep one of them.`],
  [new RegExp(`^"amounts" ${Q} has no amount for ${Q}, the first choice of ${Q}, which the piece's card shows\\. Add one\\.$`), (m, say) => `${upperFirst(say.piece(m[1]))}'s card shows ${say.choice(m[2])} first, so it needs an amount for it. Add one.`],
];

/** An unknown sentence: the file paths and the quotes around keys taken out, the rest kept. */
function stripped(sentence: string): string {
  const text = sentence
    .replace(/(?:^|(?<=\s))(?:src|public|docs|scripts|worker)\/[A-Za-z0-9_./-]*[A-Za-z0-9_]\.[a-z]+:?\s*/g, "")
    .replace(/"([^"]*)"/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  return upperFirst(text);
}

/** Whether a sentence is one the rules above know (not left to the fallback that only takes the file names out). */
export const isKnownProblem = (sentence: string): boolean => {
  const body = sentence.replace(/^(?:src|public)\/[A-Za-z0-9_./-]+\.[a-z]+: /, "");
  return RULES.some(([pattern]) => pattern.test(body)) || /^src\/content\/collections\/catalog\/[a-z0-9-]+\.json: Price (?:needs a whole|has a low of) /.test(sentence);
};

/** One validator sentence in owner words. `names` puts a piece, option group or choice by its name instead of its id. */
export function plainProblem(sentence: string, names: PlainNames = {}): string {
  const say: Say = {
    piece: (slug) => names.pieces?.[slug] ?? humanize(slug),
    group: (id) => names.groups?.[id] ?? humanize(id),
    choice: (id) => names.choices?.[id] ?? humanize(id),
    money: (n) => money(names.symbol ?? "$", n),
  };
  // A piece's own price field, as the content check words it.
  const field = /^src\/content\/collections\/catalog\/[a-z0-9-]+\.json: ([\s\S]*)$/.exec(sentence)?.[1];
  if (field !== undefined && /^Price needs a whole .* from 0 to .*\.$/.test(field)) return `A price must be from ${say.money(0)} to ${say.money(PRICE_MAX)}.`;
  if (field !== undefined && /^Price has a low of .* above its high of .*\.$/.test(field)) return "The low price can't be above the high price.";
  // The part before the first ": " is the file when it names one.
  const body = sentence.replace(/^(?:src|public)\/[A-Za-z0-9_./-]+\.[a-z]+: /, "");
  for (const [pattern, words] of RULES) {
    const found = pattern.exec(body);
    if (found) return words(found.slice(), say);
  }
  return stripped(sentence);
}

/** The sentences in owner words, the same one only once. */
export function plainProblems(sentences: readonly string[], names: PlainNames = {}): string[] {
  return [...new Set(sentences.map((sentence) => plainProblem(sentence, names)))];
}
