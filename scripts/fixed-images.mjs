// `npm run report:fixed-images`: lists the images that are part of a section's design, so the owner cannot change them
// in Edit mode. Reads the built pages in ./out and reports every <img> inside a section (data-hl-b) that is not an image
// field (data-hl-f). A report, not a gate: it always exits 0 once a build exists.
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

/** The images in `html` that sit inside a section (data-hl-b) and are not a field (data-hl-f) as [{ page, block, src, alt }]. */
export function findFixedImages(html, page = "") {
  const found = [];
  const stack = [];
  const token = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let m = token.exec(html);
  while (m !== null) {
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
        m = token.exec(html);
        continue;
      }
      if (name === "img") {
        const block = [...stack].reverse().find((el) => el.section);
        const inField = attrs["data-hl-f"] !== undefined || stack.some((el) => el.field);
        if (block !== undefined && !inField) found.push({ page, block: block.type, src: attrs.src ?? "", alt: attrs.alt ?? "" });
      } else if (!VOID.has(name) && !/\/\s*$/.test(m[3])) {
        const section = attrs["data-hl-b"] !== undefined;
        stack.push({ name, section, type: section ? (attrs["data-block"] ?? "") : "", field: attrs["data-hl-f"] !== undefined });
      }
    }
    m = token.exec(html);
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

export function run(outDir = join(process.cwd(), "out")) {
  if (!existsSync(join(outDir, "index.html"))) {
    process.stdout.write("Run npm run build first.\n");
    return 1;
  }
  const images = [];
  for (const file of htmlFiles(outDir, outDir)) {
    const rel = relative(outDir, file);
    if (rel === "404.html") continue;
    const page = rel === "index.html" ? "/" : `/${rel.replace(/(\/index)?\.html$/, "")}`;
    images.push(...findFixedImages(readFileSync(file, "utf8"), page));
  }
  process.stdout.write(renderReport(images));
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = run();
