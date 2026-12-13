// `npm run report:fixed-images`: lists the images that are part of a section's design, so the owner cannot change them
// in Edit mode, and the words drawn inside a section's picture that no field marks (text in an <svg>, or inside role="img",
// aria-hidden="true" or a <figure>). Reads the built pages in ./out and reports every <img> inside a section (data-hl-b) that
// is not an image field (data-hl-f). A report, not a gate: it always exits 0 once a build exists.
// Markers exist only in builds that carry them (local and CI builds always do), so run it on a local build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const VOID = new Set(["img", "br", "hr", "input", "meta", "link", "source", "wbr", "area", "base", "col", "embed", "track"]);
const RAW = new Set(["script", "style", "template"]);

const decode = (text) => text.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function parseAttrs(text) {
  const attrs = {};
  for (const m of text.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

/**
 * Walks the tags of `html` (comments, scripts, styles and templates skipped) and tells `visit` about each opening tag and each
 * piece of text, with the stack of elements the tag or text sits in. An element is { name, section, type, field, doc, picture, svg, svgText }.
 */
function walk(html, visit) {
  const stack = [];
  const token = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let last = 0;
  const text = (end) => {
    if (visit.text && end > last) visit.text(decode(html.slice(last, end)).replace(/\s+/g, " ").trim(), stack);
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
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].name === name) {
          stack.length = i;
          break;
        }
      }
    } else {
      const attrs = parseAttrs(m[3].replace(/\/\s*$/, ""));
      if (RAW.has(name) && !/\/\s*$/.test(m[3])) {
        // Skip the element's text; a template may nest templates.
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
      visit.open(name, attrs, stack);
      if (!VOID.has(name) && !/\/\s*$/.test(m[3])) {
        const section = attrs["data-hl-b"] !== undefined;
        const inSvg = name === "svg" || stack.some((el) => el.svg);
        stack.push({
          name,
          section,
          type: section ? (attrs["data-block"] ?? "") : "",
          field: attrs["data-hl-f"] !== undefined,
          doc: attrs["data-hl-doc"] !== undefined,
          picture: attrs.role === "img" || attrs["aria-hidden"] === "true" || name === "figure",
          svg: inSvg,
          svgText: inSvg && (name === "text" || name === "tspan"),
        });
      }
    }
    m = token.exec(html);
  }
  text(html.length);
}

/** The images in `html` that sit inside a section (data-hl-b) and are not a field (data-hl-f) as [{ page, block, src, alt }]. */
export function findFixedImages(html, page = "") {
  const found = [];
  walk(html, {
    open(name, attrs, stack) {
      if (name !== "img") return;
      const block = [...stack].reverse().find((el) => el.section);
      const inField = attrs["data-hl-f"] !== undefined || stack.some((el) => el.field);
      if (block !== undefined && !inField) found.push({ page, block: block.type, src: attrs.src ?? "", alt: attrs.alt ?? "" });
    },
  });
  return found;
}

/**
 * Words drawn inside a section's picture that no field marks, as [{ page, block, text, where }]: text in an <svg> (<text>, <tspan>),
 * or any text inside an element with role="img", aria-hidden="true" or a <figure>, in a section and outside every field (data-hl-f)
 * and document (data-hl-doc). Plain body copy outside a picture is not listed, nor a mark with no word in it (a number, an arrow).
 */
export function findFixedWords(html, page = "") {
  const found = [];
  walk(html, {
    open() {},
    text(words, stack) {
      // A number, an arrow or a sign is a mark, not words an owner would change (a step's number, a "+" button).
      if (!/\p{L}{2}/u.test(words)) return;
      const block = [...stack].reverse().find((el) => el.section);
      if (block === undefined || stack.some((el) => el.field || el.doc)) return;
      const inSvg = stack.some((el) => el.svgText);
      if (!inSvg && !stack.some((el) => el.picture)) return;
      found.push({ page, block: block.type, text: words, where: inSvg ? "text in a drawing" : "text in a picture or hidden decoration" });
    },
  });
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

/** The plain report for a list of findings. */
export function renderReport(images) {
  if (images.length === 0) return "Every image in a section is a field the owner can change.\n";
  const byBlock = new Map();
  for (const image of images) byBlock.set(image.block, [...(byBlock.get(image.block) ?? []), image]);
  const lines = [
    "Images that are part of a section's design. The owner cannot change them in Edit mode.",
    "To let the owner change one, make it an image field in the block's definition (src/site-blocks/README.md).",
    "(Markers exist only in builds that carry them: a production build without Edit mode has none, so run this on a local build.)",
    "",
  ];
  for (const [block, list] of [...byBlock].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`${block}`);
    const seen = new Set();
    for (const image of list) {
      const key = `${image.src}|${image.alt}`;
      const where = image.page;
      if (seen.has(key + where)) continue;
      seen.add(key + where);
      lines.push(`  ${image.src}  (alt: ${image.alt === "" ? "none" : `"${image.alt}"`})  on ${where}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

/** The plain report for words found inside pictures. */
export function renderWordsReport(words) {
  if (words.length === 0) return "No words are drawn inside a section's picture without a field.\n";
  const lines = [
    "Words drawn inside a section's picture that no field marks. The owner cannot change them in Edit mode.",
    "If an owner may want to change them, make them content fields in the block's definition; words that are only decoration (never read as content) can stay in the design (src/site-blocks/README.md).",
    "",
  ];
  const byBlock = new Map();
  for (const word of words) byBlock.set(word.block, [...(byBlock.get(word.block) ?? []), word]);
  for (const [block, list] of [...byBlock].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`${block}`);
    const seen = new Set();
    for (const word of list) {
      const key = `${word.text}|${word.where}|${word.page}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(`  "${word.text}"  (${word.where})  on ${word.page}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

export function run(outDir = join(process.cwd(), "out")) {
  if (!existsSync(join(outDir, "index.html"))) {
    process.stdout.write("Run npm run build first.\n");
    return 1;
  }
  const images = [];
  const words = [];
  for (const file of htmlFiles(outDir, outDir)) {
    const rel = relative(outDir, file);
    if (rel === "404.html") continue;
    const page = rel === "index.html" ? "/" : `/${rel.replace(/(\/index)?\.html$/, "")}`;
    const html = readFileSync(file, "utf8");
    images.push(...findFixedImages(html, page));
    words.push(...findFixedWords(html, page));
  }
  process.stdout.write(`${renderReport(images)}\n${renderWordsReport(words)}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = run();
