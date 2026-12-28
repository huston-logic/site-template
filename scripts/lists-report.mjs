// `npm run report:lists`: lists every block whose repeated items are not a list the owner can add to, take from, reorder and hide
// in Edit mode (the rule in docs/BLOCKS.md, "Repeated items are a list"). Three kinds of finding:
//   numbered fields   a block definition with fields named step1, step2 ... (the same word and a number);
//   lists of words    a list field whose items are plain text, photos or any other single value, not an object (never a collection's);
//   after a build     repeated sibling elements in the showcase (/blocks and /blocks/rows) whose marks (data-hl-f) carry no list index, which is how a
//                     block that draws its own repeats from fixed fields looks in the page.
// A report, not a gate: it exits 0 once the definitions are read. The template's own blocks come out clean (a test checks).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const VOID = new Set(["img", "br", "hr", "input", "meta", "link", "source", "wbr", "area", "base", "col", "embed", "track"]);
const RAW = new Set(["script", "style", "template"]);

/** The numbered families among a definition's fields, at any depth: ["step1", "step2"] when both exist. */
export function findNumberedFields(registry) {
  const found = [];
  for (const def of registry) {
    const walk = (fields, path) => {
      const stems = new Map();
      for (const name of Object.keys(fields)) {
        const m = /^(.*?[A-Za-z_-])(\d+)$/.exec(name);
        if (m) stems.set(m[1], [...(stems.get(m[1]) ?? []), name]);
      }
      for (const names of stems.values()) if (names.length > 1) found.push({ block: def.type, where: path === "" ? "content" : path.slice(0, -1), fields: names });
      for (const [name, field] of Object.entries(fields)) {
        if (field.kind === "list" && field.of.kind === "object") walk(field.of.fields, `${path}${name}/`);
        else if (field.kind === "object") walk(field.fields, `${path}${name}/`);
      }
    };
    walk(def.fields, "");
  }
  return found;
}

/** The list fields whose items are not objects, in blocks that are not a collection's. */
export function findValueLists(registry) {
  const found = [];
  for (const def of registry) {
    if (def.collection !== undefined) continue;
    const walk = (fields, path) => {
      for (const [name, field] of Object.entries(fields)) {
        if (field.kind === "list") {
          if (field.of.kind === "object") walk(field.of.fields, `${path}${name}/`);
          else found.push({ block: def.type, where: `${path}${name}`, items: field.of.kind, label: field.label });
        } else if (field.kind === "object") walk(field.fields, `${path}${name}/`);
      }
    };
    walk(def.fields, "");
  }
  return found;
}

const decode = (text) => text.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function parseAttrs(text) {
  const attrs = {};
  for (const m of text.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  return attrs;
}

/** The element tree of `html` (comments, scripts, styles and templates left out). */
function parse(html) {
  const root = { name: "#root", attrs: {}, children: [], parent: null };
  let at = root;
  const token = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  for (let m = token.exec(html); m !== null; m = token.exec(html)) {
    if (m[0].startsWith("<!--")) continue;
    const name = m[2].toLowerCase();
    if (m[1] === "/") {
      for (let up = at; up !== null; up = up.parent) {
        if (up.name === name) {
          at = up.parent ?? root;
          break;
        }
      }
      continue;
    }
    const selfClosed = /\/\s*$/.test(m[3]);
    if (RAW.has(name) && !selfClosed) {
      const close = new RegExp(`<(/?)${name}\\b[^>]*>`, "gi");
      close.lastIndex = token.lastIndex;
      let depth = 1;
      for (let c = close.exec(html); c !== null; c = close.exec(html)) {
        depth += c[1] === "/" ? -1 : 1;
        if (depth === 0) break;
      }
      token.lastIndex = close.lastIndex > token.lastIndex ? close.lastIndex : html.length;
      continue;
    }
    const node = { name, attrs: parseAttrs(m[3].replace(/\/\s*$/, "")), children: [], parent: at };
    at.children.push(node);
    if (!VOID.has(name) && !selfClosed) at = node;
  }
  return root;
}

const marksIn = (node) => {
  const out = [];
  const visit = (n) => {
    if (n.attrs["data-hl-f"] !== undefined) out.push(n.attrs["data-hl-f"]);
    n.children.forEach(visit);
  };
  visit(node);
  return out;
};
const holdsDoc = (node) => node.attrs["data-hl-doc"] !== undefined || node.children.some(holdsDoc);
const LIST_MARK = /^\/[A-Za-z][A-Za-z0-9_-]*\/(?:\d+|@\d+)(?:\/|$)/;

/**
 * Repeated sibling elements (the same tag and class, at least two) that each hold a mark, none of them a mark inside a list
 * (`/items/0/title`): the repeats are drawn from fixed fields, so the owner cannot add to them. As [{ page, block, repeated, marks }].
 */
export function findUnindexedRepeats(html, page = "") {
  const found = [];
  const walk = (node, block) => {
    const here = node.attrs["data-block"] ?? block;
    const groups = new Map();
    for (const child of node.children) {
      const key = `${child.name}|${child.attrs.class ?? ""}`;
      groups.set(key, [...(groups.get(key) ?? []), child]);
    }
    for (const members of groups.values()) {
      if (members.length < 2 || members.some(holdsDoc)) continue;
      const marks = members.map(marksIn);
      if (marks.some((list) => list.length === 0)) continue;
      if (marks.some((list) => list.some((mark) => LIST_MARK.test(mark)))) continue;
      found.push({ page, block: here ?? "", repeated: `${members.length} <${members[0].name}>`, marks: marks.map((list) => list[0]) });
    }
    node.children.forEach((child) => walk(child, here));
  };
  walk(parse(html), "");
  const seen = new Set();
  return found.filter((row) => {
    const key = `${row.block}|${row.repeated}|${row.marks.join(",")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The plain report. */
export function renderReport({ numbered, values, repeats }) {
  const lines = [
    "Blocks whose repeated items are not a list the owner can add to, take from, reorder and hide in Edit mode.",
    "Repeated items are one list field of objects (src/site-blocks/README.md, docs/BLOCKS.md): never numbered fields, never a list of plain words.",
    "",
  ];
  let any = false;
  const add = (title, rows) => {
    if (rows.length === 0) return;
    any = true;
    lines.push(title, ...rows.map((row) => `  ${row}`), "");
  };
  add("Numbered fields", numbered.map((n) => `${n.block}: ${n.fields.join(", ")} (in ${n.where})`));
  add("Lists of words, not objects", values.map((v) => `${v.block}: "${v.where}" (${v.label}) holds ${v.items} values; make it a list of { text } objects`));
  add("Repeats in the /blocks showcase whose marks have no list index", repeats.map((r) => `${r.block}: ${r.repeated} in a row, marks like ${r.marks.slice(0, 2).join(", ")}`));
  if (!any) lines.push("Every block's repeated items are a list the owner can change.", "");
  return `${lines.join("\n")}`;
}

/** The showcase pages of a build: every section in every variant, and every section with a row of buttons. */
const SHOWCASE_PAGES = [{ file: "blocks.html", page: "/blocks" }, { file: "blocks/rows.html", page: "/blocks/rows" }];

export async function run(outDir = join(process.cwd(), "out")) {
  const { registry } = await import("../src/blocks/definitions.ts");
  const showcase = join(outDir, "blocks.html");
  // The button rows are drawn on a showcase page of their own.
  const repeats = SHOWCASE_PAGES.flatMap(({ file, page }) => (existsSync(join(outDir, file)) ? findUnindexedRepeats(readFileSync(join(outDir, file), "utf8"), page) : []));
  process.stdout.write(renderReport({ numbered: findNumberedFields(registry), values: findValueLists(registry), repeats }));
  if (!existsSync(showcase)) process.stdout.write("(No build found: the showcase check was skipped. Run npm run build first.)\n");
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await run();
