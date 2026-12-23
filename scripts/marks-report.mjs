// `npm run report:marks`: checks the Edit mode marks (data-hl-f) a build carries, against the rule in docs/BLOCKS.md ("Edit mode
// marks"): a mark goes on the element that holds exactly that field's words or picture and nothing else.
//   1. Marks that wrap: a mark on an element that holds another mark, or words that are not its own field (a card, a link around
//      a card). A tap on such a wrapper hides the words inside it, or makes a heading read as the button around it.
//   2. Text fields of a block definition that no element in the /blocks showcase marks, for the template's blocks and for
//      the site's own blocks (src/site-blocks/, listed apart so a port knows what to mark).
// Reads the built pages in ./out. A report, not a gate: it always exits 0 once a build exists. Markers exist only in builds that
// carry them (local and CI builds always do), so run it on a local build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const VOID = new Set(["img", "br", "hr", "input", "meta", "link", "source", "wbr", "area", "base", "col", "embed", "track"]);
const RAW = new Set(["script", "style", "template"]);
/** Elements that hold a paragraph of their own words: one of these inside a mark, outside every other mark, is words the mark does not own. */
const BLOCK_WORDS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "figcaption", "blockquote", "dt", "dd"]);
/** Fields drawn as a whole structure on purpose (the opening hours are a list of days and times), so their own words are many elements. */
const WHOLE_STRUCTURE = /^\/(hours|social)$/;
/** A post's body is one field of many paragraphs, headings and lists, opened on a screen of its own (a block's own `/body` is one text). */
const isPostBody = (pointer, doc) => pointer === "/body" && doc.startsWith("item:posts/");

/** Text fields that are drawn only in a state the showcase does not show; each says why, so the report stays clean for the template. */
export const STATE_ONLY = {
  "contact-form": { "/buttonLabel": "the booking button shows only when the site has a booking link" },
  "post-index": { "/emptyText": "shown only while there are no posts" },
  "event-list": { "/emptyText": "shown only while there are no events" },
};

const decode = (text) => text.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function parseAttrs(text) {
  const attrs = {};
  for (const m of text.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

/** The page as a tree: { name, attrs, children } with text as plain strings. Comments, scripts, styles and templates are left out. */
export function parseTree(html) {
  const root = { name: "#root", attrs: {}, children: [] };
  const stack = [root];
  const token = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let last = 0;
  const text = (end) => {
    if (end > last) {
      const words = decode(html.slice(last, end));
      if (words.trim() !== "") stack[stack.length - 1].children.push(words);
    }
  };
  let m = token.exec(html);
  while (m !== null) {
    text(m.index);
    last = token.lastIndex;
    if (m[0].startsWith("<!--")) {
      m = token.exec(html);
      continue;
    }
    const closing = m[1] === "/";
    const name = m[2].toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].name === name) {
          stack.length = i;
          break;
        }
      }
    } else {
      const selfClosed = /\/\s*$/.test(m[3]);
      const attrs = parseAttrs(m[3].replace(/\/\s*$/, ""));
      if (RAW.has(name) && !selfClosed) {
        const close = new RegExp(`<(/?)${name}\\b[^>]*>`, "gi");
        close.lastIndex = token.lastIndex;
        let depth = 1;
        for (let c = close.exec(html); c !== null; c = close.exec(html)) {
          depth += c[1] === "/" ? -1 : 1;
          if (depth === 0) break;
        }
        token.lastIndex = close.lastIndex > token.lastIndex ? close.lastIndex : html.length;
        last = token.lastIndex;
        m = token.exec(html);
        continue;
      }
      const node = { name, attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!VOID.has(name) && !selfClosed) stack.push(node);
    }
    m = token.exec(html);
  }
  text(html.length);
  return root;
}

const elements = (node) => node.children.filter((child) => typeof child !== "string");
const hasWords = (node) => node.children.some((child) => (typeof child === "string" ? child.trim() !== "" : hasWords(child)));

function* descendants(node) {
  for (const child of elements(node)) {
    yield child;
    yield* descendants(child);
  }
}

/** The block words (a paragraph, a heading, a list item) inside `mark` that sit outside every mark nested in it. */
function otherWords(node, found = []) {
  for (const child of elements(node)) {
    if (child.attrs["data-hl-f"] !== undefined) continue;
    if (BLOCK_WORDS.has(child.name) && hasWords(child)) found.push(child);
    otherWords(child, found);
  }
  return found;
}

/**
 * Marks that wrap: [{ page, block, pointer, why }]. A mark wraps when it holds another mark, or block words (a paragraph, a
 * heading, a list item) outside any mark of their own. `block` is the data-block type of the section it sits in ("" outside one).
 */
export function findWrappingMarks(html, page = "") {
  const found = [];
  const visit = (node, block, doc) => {
    for (const child of elements(node)) {
      const here = child.attrs["data-hl-b"] !== undefined ? (child.attrs["data-block"] ?? "") : block;
      const inDoc = child.attrs["data-hl-doc"] ?? doc;
      const pointer = child.attrs["data-hl-f"];
      if (pointer !== undefined && !WHOLE_STRUCTURE.test(pointer)) {
        const inner = [...descendants(child)].find((d) => d.attrs["data-hl-f"] !== undefined);
        if (inner !== undefined) found.push({ page, block: here, pointer, why: `holds another mark (${inner.attrs["data-hl-f"]})` });
        else if (!isPostBody(pointer, inDoc) && otherWords(child).length > 0) found.push({ page, block: here, pointer, why: `holds words that are not its own field (inside a <${otherWords(child)[0].name}>)` });
      }
      visit(child, here, inDoc);
    }
  };
  visit(parseTree(html), "", "");
  return found;
}

/** The pointers of every mark inside each block type's sections in `html`: Map(type -> Set(pointer)). */
export function marksByBlock(html) {
  const out = new Map();
  const visit = (node, type) => {
    for (const child of elements(node)) {
      const here = child.attrs["data-hl-b"] !== undefined || child.attrs["data-block"] !== undefined ? (child.attrs["data-block"] ?? type) : type;
      if (here && child.attrs["data-hl-f"] !== undefined) {
        if (!out.has(here)) out.set(here, new Set());
        out.get(here).add(child.attrs["data-hl-f"]);
      }
      visit(child, here);
    }
  };
  const seen = new Set();
  const collect = (node) => {
    for (const child of elements(node)) {
      if (child.attrs["data-block"] !== undefined) seen.add(child.attrs["data-block"]);
      collect(child);
    }
  };
  const tree = parseTree(html);
  collect(tree);
  visit(tree, "");
  for (const type of seen) if (!out.has(type)) out.set(type, new Set());
  return out;
}

/**
 * The text fields a block definition offers for its example content that no element in the showcase marks, as
 * [{ block, source, pointer, label }]. `entries` is [{ type, source, fields }] where `fields` is editableFields(definition.fields,
 * definition.example) and `source` is "template" or "site"; a block the showcase does not draw at all is one entry with pointer "".
 * The one place a later check of a site's own blocks plugs in: it passes entries with source "site".
 */
export function findUnmarkedFields(entries, marked) {
  const found = [];
  for (const entry of entries) {
    const marks = marked.get(entry.type);
    if (marks === undefined) {
      found.push({ block: entry.type, source: entry.source, pointer: "", label: "the showcase does not draw this block" });
      continue;
    }
    for (const field of entry.fields) {
      if (field.kind !== "text") continue;
      if (!marks.has(field.pointer) && STATE_ONLY[entry.type]?.[field.pointer] === undefined) found.push({ block: entry.type, source: entry.source, pointer: field.pointer, label: field.label });
    }
  }
  return found;
}

function htmlFiles(dir, root, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (dir === root && (entry.name === "blocks" || entry.name.startsWith("_"))) continue;
      htmlFiles(path, root, out);
    } else if (entry.name.endsWith(".html") && !(dir === root && entry.name === "blocks.html")) out.push(path);
  }
  return out.sort();
}

/** The plain report for the marks that wrap. */
export function renderWrapReport(list) {
  if (list.length === 0) return "No mark wraps another mark or words that are not its own field.\n";
  const lines = [
    "Marks that wrap another mark or words that are not their own field. A tap on the words inside such a mark opens the wrong thing.",
    "Put the mark on the element that holds exactly that field's words and nothing else (src/site-blocks/README.md).",
    "",
  ];
  const byBlock = new Map();
  for (const item of list) byBlock.set(item.block || "(outside a section)", [...(byBlock.get(item.block || "(outside a section)") ?? []), item]);
  for (const [block, items] of [...byBlock].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(block);
    const seen = new Set();
    for (const item of items) {
      const key = `${item.pointer}|${item.why}|${item.page}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(`  ${item.pointer}  ${item.why}  on ${item.page}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

/** The plain report for text fields the showcase leaves unmarked, the site's own blocks apart from the template's. */
export function renderUnmarkedReport(list) {
  if (list.length === 0) return "Every text field of every block definition is marked somewhere in the /blocks showcase.\n";
  const lines = [];
  for (const [source, title] of [["template", "Template blocks"], ["site", "This site's own blocks (src/site-blocks/)"]]) {
    const mine = list.filter((item) => item.source === source);
    if (mine.length === 0) continue;
    lines.push(`${title}: text fields that no element in the /blocks showcase marks. The owner cannot tap them in Edit mode.`, "");
    const byBlock = new Map();
    for (const item of mine) byBlock.set(item.block, [...(byBlock.get(item.block) ?? []), item]);
    for (const [block, items] of [...byBlock].sort(([a], [b]) => a.localeCompare(b))) {
      lines.push(block);
      for (const item of items) lines.push(item.pointer === "" ? `  ${item.label}` : `  ${item.pointer}  (${item.label})`);
    }
    lines.push("");
  }
  return `${lines.join("\n").replace(/\n+$/, "")}\n`;
}

export async function run(outDir = join(process.cwd(), "out")) {
  if (!existsSync(join(outDir, "index.html"))) {
    process.stdout.write("Run npm run build first.\n");
    return 1;
  }
  const wrapping = [];
  for (const file of htmlFiles(outDir, outDir)) {
    const rel = relative(outDir, file);
    if (rel === "404.html") continue;
    const page = rel === "index.html" ? "/" : `/${rel.replace(/(\/index)?\.html$/, "")}`;
    wrapping.push(...findWrappingMarks(readFileSync(file, "utf8"), page));
  }
  const showcase = existsSync(join(outDir, "blocks.html")) ? readFileSync(join(outDir, "blocks.html"), "utf8") : null;
  let unmarked = null;
  if (showcase !== null) {
    const { registry } = await import("../src/blocks/definitions.ts");
    const { siteBlocks } = await import("../src/site-blocks/definitions.ts");
    const { editableFields } = await import("../src/edit-mode/fields.ts");
    const siteTypes = new Set(siteBlocks.map((definition) => definition.type));
    const entries = registry.map((definition) => ({
      type: definition.type,
      source: siteTypes.has(definition.type) ? "site" : "template",
      fields: editableFields(definition.fields, definition.example),
    }));
    unmarked = findUnmarkedFields(entries, marksByBlock(showcase));
  }
  process.stdout.write(`${renderWrapReport(wrapping)}\n${unmarked === null ? "The /blocks showcase is not in this build (a production build leaves it out), so the unmarked text fields were not checked.\n" : renderUnmarkedReport(unmarked)}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await run();
