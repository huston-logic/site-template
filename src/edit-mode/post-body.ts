// A post's body as the lines the post screen edits (Edit mode build 12, spec 7.4), and back: headings, paragraphs and lists as runs of
// words (bold, a link or plain), with a quote or a photo as a fixed row that is saved back untouched. Import-free apart from types, so
// the Worker, the editor, the demo (scripts/brand-judge.mjs) and the tests share it.
import type { BodyPart, Inline } from "../blocks/schema.ts";

/** Words with one look. */
export type BodyRun = { text: string; bold?: boolean; href?: string };

/**
 * One line or list of the post. `runs` holds one line for a paragraph or a heading and one per item for a list ("ul" bullets, "ol"
 * numbers). `level: 3` marks a smaller heading an older post holds; a heading without it is the usual one. A `fixed` part is shown by its
 * `label` and never changed.
 */
export type BodyNode = { kind: "p" | "h" | "ul" | "ol"; runs: BodyRun[][]; level?: 3 } | { kind: "fixed"; part: BodyPart; label: string };

const BODY_MAX_LETTERS = 40000;
/** The site's own limits for one part (src/blocks/validate.ts), so a post past one is refused in the owner's words. */
const BODY_LIMITS = { parts: 200, heading: 120, paragraph: 5000, line: 500, lines: 30 };

/** The site's own marks in a text (src/lib/placeholders.ts): **bold**, and a [[placeholder]], whose asterisks mean nothing. */
const BODY_MARKS = /(\*\*[^*]+\*\*|\[\[[^\]]+\]\])/;

function addRun(runs: BodyRun[], text: string, bold: boolean, href: string | undefined): void {
  if (text === "") return;
  const last = runs[runs.length - 1];
  if (last && (last.bold === true) === bold && last.href === href) last.text += text;
  else runs.push({ text, ...(bold ? { bold: true } : {}), ...(href === undefined ? {} : { href }) });
}

/** A text with links in it as runs. */
function runsFromInline(value: Inline): BodyRun[] {
  const runs: BodyRun[] = [];
  for (const piece of typeof value === "string" ? [value] : value) {
    const text = typeof piece === "string" ? piece : piece.text;
    const href = typeof piece === "string" ? undefined : piece.href;
    for (const token of text.split(BODY_MARKS)) {
      const bold = token.length > 4 && token.startsWith("**") && token.endsWith("**");
      addRun(runs, bold ? token.slice(2, -2) : token, bold, href);
    }
  }
  return runs;
}

/** Runs as the text a post file holds: a plain string, or a list of strings and links when there is a link. */
function inlineFromRuns(given: readonly BodyRun[]): Inline {
  const runs: BodyRun[] = [];
  // A line break or a tab typed or pasted into a line is a space.
  for (const run of given) addRun(runs, run.text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " "), run.bold === true, run.href);
  const pieces: (string | { text: string; href: string })[] = [];
  let href: string | undefined;
  for (const run of runs) {
    // Words with an asterisk in them can't be written as **bold**, so they stay plain.
    const text = run.bold && !run.text.includes("*") ? `**${run.text}**` : run.text;
    const last = pieces[pieces.length - 1];
    if (last !== undefined && run.href === href) {
      if (typeof last === "string") pieces[pieces.length - 1] = last + text;
      else last.text += text;
    } else pieces.push(run.href === undefined ? text : { text, href: run.href });
    href = run.href;
  }
  return pieces.length === 0 ? "" : pieces.length === 1 && typeof pieces[0] === "string" ? pieces[0] : pieces;
}

const blankLine = (runs: readonly BodyRun[]): boolean => runs.every((run) => run.text.trim() === "");

/** The post's parts from the screen's lines. Empty paragraphs and empty list lines are dropped; an empty heading and a list with no lines stay, so `bodyProblems` can name them. */
export function bodyFromNodes(nodes: readonly BodyNode[]): BodyPart[] {
  const out: BodyPart[] = [];
  for (const node of nodes) {
    if (node.kind === "fixed") out.push(node.part);
    else if (node.kind === "h") {
      const text = inlineFromRuns((node.runs[0] ?? []).map((run) => ({ text: run.text, ...(run.bold ? { bold: true } : {}) })));
      out.push({ type: "heading", level: node.level ?? 2, text: typeof text === "string" ? text : "" });
    } else if (node.kind === "p") {
      for (const line of node.runs) if (!blankLine(line)) out.push({ type: "paragraph", text: inlineFromRuns(line) });
    } else out.push({ type: "list", style: node.kind === "ol" ? "number" : "bullet", items: node.runs.filter((line) => !blankLine(line)).map(inlineFromRuns) });
  }
  return out;
}

/** The screen's lines from a post's parts. */
export function nodesFromBody(body: readonly BodyPart[]): BodyNode[] {
  return body.map((part): BodyNode => {
    switch (part.type) {
      case "heading":
        return { kind: "h", ...(part.level === 3 ? { level: 3 as const } : {}), runs: [runsFromInline(part.text)] };
      case "paragraph":
        return { kind: "p", runs: [runsFromInline(part.text)] };
      case "list":
        return { kind: part.style === "number" ? "ol" : "ul", runs: part.items.map(runsFromInline) };
      default:
        return { kind: "fixed", part, label: part.type === "quote" ? "A quote" : "A photo" };
    }
  });
}

/** Whether two bodies say the same thing: a lone text and a list holding only that text are one body. Both must be real bodies. */
export function sameBody(a: readonly BodyPart[], b: readonly BodyPart[]): boolean {
  return JSON.stringify(nodesFromBody(a)) === JSON.stringify(nodesFromBody(b));
}

const bodyMap = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const bodyWords = (value: unknown): string => (typeof value === "string" ? value : Array.isArray(value) ? value.map((piece) => (typeof piece === "string" ? piece : bodyWords(bodyMap(piece)["text"]))).join("") : "");

/**
 * What is wrong with a body, in the owner's words, each sentence once; none when it is fine. `body` may be anything a request holds. The
 * collection's own rules (src/blocks/validate.ts) judge the rest, and count the letters the same way.
 */
export function bodyProblems(body: unknown): string[] {
  const parts = Array.isArray(body) ? body.map(bodyMap) : [];
  const found = new Set<string>();
  const grouped = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  let letters = 0;
  let holds = false;
  for (const part of parts) {
    const items = Array.isArray(part["items"]) ? part["items"].map(bodyWords) : [];
    const words = bodyWords(part["text"]);
    letters += words.length + bodyWords(part["source"]).length + bodyWords(part["caption"]).length + bodyWords(bodyMap(part["image"])["alt"]).length + items.reduce((sum, item) => sum + item.length, 0);
    if (part["type"] === "heading" && words.trim() === "") found.add("A heading can't be empty.");
    if (part["type"] === "heading" && words.length > BODY_LIMITS.heading) found.add(`A heading can have at most ${BODY_LIMITS.heading} letters. One has ${grouped(words.length)}.`);
    if (part["type"] === "paragraph" && words.length > BODY_LIMITS.paragraph) found.add(`One paragraph has ${grouped(words.length)} letters and fits ${grouped(BODY_LIMITS.paragraph)}. Press Enter to break it up.`);
    const longest = items.reduce((most, item) => Math.max(most, item.length), 0);
    if (longest > BODY_LIMITS.line) found.add(`One line of a list has ${grouped(longest)} letters and fits ${BODY_LIMITS.line}.`);
    if (items.length > BODY_LIMITS.lines) found.add(`A list can have at most ${BODY_LIMITS.lines} lines. One has ${items.length}.`);
    if (part["type"] === "list" && items.every((item) => item.trim() === "")) found.add("A list needs at least one line.");
    if (part["type"] === "photo" || words.trim() !== "" || items.some((item) => item.trim() !== "")) holds = true;
  }
  if (!holds && found.size === 0) return ["A post needs some words."];
  if (parts.length > BODY_LIMITS.parts) found.add(`This post has ${parts.length} paragraphs, headings and lists. It fits ${BODY_LIMITS.parts}.`);
  if (letters > BODY_MAX_LETTERS) found.add(`This post is too long: it has ${grouped(letters)} letters and fits ${grouped(BODY_MAX_LETTERS)}.`);
  return [...found];
}
