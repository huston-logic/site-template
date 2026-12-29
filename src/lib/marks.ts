// The marks an owner's words may carry (build 13, Format), read by one tokenizer: **bold**, *italic*, [words](where),
// ==accent== and, in a long text, new lines and "- " list lines. Words are drawn as React text only, never as HTML. Import-free,
// so the site, the Worker, the content check and the editor (HLMarks, scripts/shared-rules.mjs) read a string the same way.

export type Mark = "bold" | "italic" | "link" | "accent" | "list" | "newline";

/** The marks inside one line, in the order the editor's row shows them. */
export const INLINE_MARKS: readonly Mark[] = ["bold", "italic", "link", "accent"];
export const ALL_MARKS: readonly Mark[] = ["bold", "italic", "link", "accent", "list", "newline"];

export type Token =
  | { kind: "text"; value: string }
  | { kind: "bold"; value: string }
  | { kind: "italic"; value: string }
  | { kind: "accent"; value: string }
  | { kind: "placeholder"; value: string }
  | { kind: "link"; href: string; children: Token[] }
  | { kind: "break" }
  | { kind: "list"; items: Token[][] };

/** The longest address a link in words may have, as a button's (validate.ts linkProblem). */
const MARK_HREF_MAX = 300;

/** One of the owner's own files while the change is a draft: publishing puts the file on the site and writes its address (worker/editor/uploads.ts). */
const UPLOAD_ADDRESS = /^upload:[a-z0-9]{8}$/;

/**
 * Whether an address is one of the shapes a button's link may take: a page or file on the site, https, one email address, a phone
 * number, the booking link or an owner's file that is not published yet (the content check refuses that one in a page file). A script, data, plain http or protocol-relative address is not, and a link with one is drawn as the
 * words that were typed. The content check judges it further (the page exists, the file is there).
 */
export function safeAddress(href: string): boolean {
  if (href.length > MARK_HREF_MAX || /[\s\u0000-\u001f\u007f-\u009f\\]/.test(href)) return false;
  if (href === "@booking" || UPLOAD_ADDRESS.test(href)) return true;
  if (/^https:\/\//i.test(href)) return /^https:\/\/[^/?#@]+(?:[/?#].*)?$/i.test(href);
  if (/^mailto:/i.test(href)) return /^mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(href);
  if (/^tel:/i.test(href)) return /^tel:\+?\d[\d().-]*$/.test(href) && href.replace(/\D/g, "").length >= 3;
  return href.startsWith("/") && !href.startsWith("//");
}

// Each pattern's source. A placeholder is always read, so it wins over a link; `**` is read as it always was, except that it no
// longer swallows a link. A single star or `==` needs words right inside it, and a star between two digits is a sum, not a mark. A star
// right after a word and right before a comma or full stop is a footnote's ("Free quote*, free visit*"), so it opens nothing.
const MARK_PLACEHOLDER = String.raw`\[\[[^\]\n]+\]\]`;
const MARK_PATTERNS: Record<"bold" | "link" | "italic" | "accent", string> = {
  bold: String.raw`\*\*(?:(?!\]\()[^*\n])+\*\*`,
  link: String.raw`\[(?!\[)(?:[^\[\]\n]|\[(?!\[)[^\[\]\n]*\])+\]\((?:[^\s()]|\([^\s()]*\))+\)`,
  italic: String.raw`(?<!\*)(?!(?<=\d)\*\d)(?!(?<=[^\s*])\*[,.;:!?)])\*(?![\s*])(?:(?!\[\[|\]\()[^*\n])+?(?<![\s*])(?!(?<=\d)\*\d)\*(?!\*)`,
  accent: String.raw`(?<!=)==(?![\s=])(?:(?!\[\[|\]\()[^=\n])+?(?<![\s=])==(?!=)`,
};

/** The last `](` of a link splits its words from its address: an address holds none. */
const splitLink = (written: string): [string, string] => {
  const at = written.lastIndexOf("](");
  return [written.slice(1, at), written.slice(at + 2, -1)];
};

/** Every pattern above has one of these in it, so a line with none is plain words. The content check reads every text of the site on every change an owner makes, and nearly all of them are. */
const MARK_SIGN = /[*[=]/;

/** One pattern for each set of marks a line may hold, made once. */
const patterns = new Map<string, RegExp>();
function patternFor(allowed: readonly Mark[]): RegExp {
  const names = (["bold", "link", "italic", "accent"] as const).filter((name) => allowed.includes(name));
  const key = names.join(" ");
  const pattern = patterns.get(key) ?? new RegExp([MARK_PLACEHOLDER, ...names.map((name) => MARK_PATTERNS[name])].join("|"), "g");
  patterns.set(key, pattern);
  return pattern;
}

function inlineTokens(line: string, allowed: readonly Mark[]): Token[] {
  if (!MARK_SIGN.test(line)) return line === "" ? [] : [{ kind: "text", value: line }];
  // matchAll reads a copy of the pattern, so a link's own words can be read in the middle of it.
  const pattern = patternFor(allowed);
  const out: Token[] = [];
  let plain = "";
  let from = 0;
  const push = (token: Token) => {
    if (plain !== "") out.push({ kind: "text", value: plain });
    plain = "";
    out.push(token);
  };
  for (const match of line.matchAll(pattern)) {
    const written = match[0];
    plain += line.slice(from, match.index);
    from = match.index + written.length;
    if (written.startsWith("[[")) push({ kind: "placeholder", value: written });
    else if (written.startsWith("**")) push({ kind: "bold", value: written.slice(2, -2) });
    else if (written.startsWith("*")) push({ kind: "italic", value: written.slice(1, -1) });
    else if (written.startsWith("==")) push({ kind: "accent", value: written.slice(2, -2) });
    else {
      const [words, href] = splitLink(written);
      // Inside a link's words only bold and italic nest.
      if (safeAddress(href) && words.trim() !== "") push({ kind: "link", href, children: inlineTokens(words, allowed.filter((mark) => mark === "bold" || mark === "italic")) });
      else plain += written;
    }
  }
  plain += line.slice(from);
  if (plain !== "") out.push({ kind: "text", value: plain });
  return out;
}

/** The address of every link in a string's words, in order. */
export const linksInWords = (text: string): string[] =>
  tokenize(text, ALL_MARKS).flatMap(function find(token): string[] {
    if (token.kind === "list") return token.items.flatMap((item) => item.flatMap(find));
    return token.kind === "link" ? [token.href] : [];
  });

const isItem = (line: string): boolean => line.startsWith("- ");

/** A content string as tokens. A mark that is not in `allowed`, unpaired or unknown stays as the words that were typed. */
export function tokenize(text: string, allowed: readonly Mark[]): Token[] {
  const lists = allowed.includes("list");
  const breaks = allowed.includes("newline");
  if (!lists && !breaks) return inlineTokens(text, allowed);
  const lines = text.split("\n");
  const out: Token[] = [];
  let items: Token[][] | null = null;
  let plain: string[] = [];
  const flush = () => {
    if (plain.length === 0) return;
    if (breaks) {
      plain.forEach((line, index) => {
        if (index > 0) out.push({ kind: "break" });
        out.push(...inlineTokens(line, allowed));
      });
    } else out.push(...inlineTokens(plain.join("\n"), allowed));
    plain = [];
  };
  for (const line of lines) {
    if (lists && isItem(line)) {
      flush();
      if (items === null) {
        items = [];
        out.push({ kind: "list", items });
      }
      items.push(inlineTokens(line.slice(2), allowed));
    } else {
      items = null;
      plain.push(line);
    }
  }
  flush();
  return out;
}

export type RichPart = { kind: "p"; tokens: Token[] } | { kind: "list"; items: Token[][] };

/** A long text's tokens as paragraphs and lists: an empty line starts a new paragraph. */
export function richBlocks(tokens: readonly Token[]): RichPart[] {
  const out: RichPart[] = [];
  let open: Token[] = [];
  const close = () => {
    while (open.at(-1)?.kind === "break") open.pop();
    if (open.length > 0) out.push({ kind: "p", tokens: open });
    open = [];
  };
  tokens.forEach((token, index) => {
    if (token.kind === "list") {
      close();
      out.push({ kind: "list", items: token.items });
    } else if (token.kind !== "break") open.push(token);
    // Two breaks in a row are an empty line.
    else if (open.at(-1)?.kind === "break" || (index > 0 && tokens[index - 1].kind === "break")) close();
    else if (open.length > 0) open.push(token);
  });
  close();
  return out;
}

/** Whether a long text needs more than one element: it holds a list or an empty line. Without, its element stays as it was. */
export function isStructured(text: string): boolean {
  return text.includes("\n\n") || text.split("\n").some(isItem);
}

const wordsOf = (tokens: readonly Token[]): string =>
  tokens
    .map((token, index) => {
      if (token.kind === "break") return "\n";
      if (token.kind === "link") return wordsOf(token.children);
      if (token.kind !== "list") return token.value;
      const before = index > 0 ? "\n" : "";
      const after = index < tokens.length - 1 ? "\n" : "";
      return before + token.items.map(wordsOf).join("\n") + after;
    })
    .join("");

/** What a visitor reads: the words without the marks or a link's address. `allowed` names the marks that are read as marks. */
export function plainText(text: string, allowed: readonly Mark[] = ALL_MARKS): string {
  return wordsOf(tokenize(text, allowed));
}

/** The length a field's limit counts. */
export function visibleLength(text: string, allowed: readonly Mark[] = ALL_MARKS): number {
  return plainText(text, allowed).length;
}

const NOT_ALLOWED: Record<Exclude<Mark, "list">, string> = {
  bold: "This line can't hold bold words. Use plain words here.",
  italic: "This line can't hold italic words. Use plain words here.",
  link: "This line can't hold a link. Use plain words here.",
  accent: "This line can't hold accent words. Use plain words here.",
  newline: "This line can't hold a new line. Keep it to one line.",
};

/** Anything written like a link, usable or not. */
const LINK_LIKE = /\[[^\]\n]*\]\([^)\n]*\)/;
const LINKS = new RegExp(MARK_PATTERNS.link, "g");

/**
 * Why a text may not be saved in a field that allows `allowed`, in the owner's words; empty when it may. `linkCheck` is the site's own
 * judgement of an address (validate.ts linkProblem). A "- " line is a list only where one is allowed, so it is never refused.
 */
export function markProblems(text: string, allowed: readonly Mark[], linkCheck: (href: string) => string | null): string[] {
  if (!MARK_SIGN.test(text) && !text.includes("\n")) return [];
  const found = new Set<Exclude<Mark, "list">>();
  const bad: string[] = [];
  const unused = (words: string) => `That link can't be used${words}`;
  const see = (tokens: readonly Token[]): void => {
    for (const token of tokens) {
      if (token.kind === "bold" || token.kind === "italic" || token.kind === "accent") found.add(token.kind);
      else if (token.kind === "link") see(token.children);
    }
  };
  for (const line of text.split("\n")) see(inlineTokens(isItem(line) && allowed.includes("list") ? line.slice(2) : line, INLINE_MARKS));
  if (text.includes("\n")) found.add("newline");

  const links = text.match(LINKS) ?? [];
  // Written like a link and not readable as one, such as one with no words or a space in its address.
  const broken = LINK_LIKE.test(text.replace(new RegExp(MARK_PLACEHOLDER, "g"), "").replace(LINKS, ""));
  if (links.length > 0 || broken) found.add("link");
  if (allowed.includes("link")) {
    for (const written of links) {
      const [words, href] = splitLink(written);
      const problem = linkCheck(href) ?? (safeAddress(href) && words.trim() !== "" ? null : "is not an address a link can have");
      if (problem !== null) bad.push(unused(`: "${href}" ${problem}.`));
    }
    if (broken) bad.push(unused(". Write the words first, then pick where they go."));
  }
  return [...ALL_MARKS.flatMap((mark) => (mark !== "list" && found.has(mark) && !allowed.includes(mark) ? [NOT_ALLOWED[mark]] : [])), ...bad];
}
