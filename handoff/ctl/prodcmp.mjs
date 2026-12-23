// Compares two production builds file by file (docs/CLOUD-RUNS.md, "Proving pixel-identical"): node prodcmp.mjs <base-out> <head-out>
// Next's build id and chunk file names change on every build, so both are masked in text files and chunk names are compared by content.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const [, , baseDir, headDir] = process.argv;
const walk = (dir, root = dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path, root) : [relative(root, path)];
});
const TEXT = /\.(html|txt|js|css|json|xml|svg)$/;
const mask = (text) => text
  .replace(/"b":"[^"]+"/g, '"b":"ID"')
  .replace(/\\"b\\":\\"[^"\\]+\\"/g, '\\"b\\":\\"ID\\"')
  .replace(/\/_next\/static\/[A-Za-z0-9_-]{16,}\//g, "/_next/static/BUILD/")
  .replace(/\/_next\/static\/(chunks|css|media)\/[A-Za-z0-9_.~-]+\.(js|css|woff2)/g, "/_next/static/$1/NAME.$2")
  .replace(/static\/(chunks|css|media)\/[A-Za-z0-9_.~-]+\.(js|css|woff2)/g, "static/$1/NAME.$2")
  .replace(/"builtAt":"[^"]+"/g, '"builtAt":"T"');
const hash = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 16);
const read = (dir, file) => (TEXT.test(file) ? Buffer.from(mask(readFileSync(join(dir, file), "utf8"))) : readFileSync(join(dir, file)));

const isStatic = (file) => file.startsWith("_next/static/");
const baseFiles = walk(baseDir);
const headFiles = walk(headDir);
const plain = (files) => files.filter((f) => !isStatic(f)).sort();
const onlyBase = plain(baseFiles).filter((f) => !headFiles.includes(f));
const onlyHead = plain(headFiles).filter((f) => !baseFiles.includes(f));
const differ = plain(baseFiles).filter((f) => headFiles.includes(f) && hash(read(baseDir, f)) !== hash(read(headDir, f)));

// Static chunks: compare the multiset of contents by kind (names differ per build).
const kinds = (dir, files) => {
  const out = {};
  for (const f of files.filter(isStatic)) {
    const ext = f.split(".").pop();
    (out[ext] ??= []).push(hash(read(dir, f)) + ":" + statSync(join(dir, f)).size);
  }
  for (const k of Object.keys(out)) out[k].sort();
  return out;
};
const kb = kinds(baseDir, baseFiles);
const kh = kinds(headDir, headFiles);
const staticDiff = {};
for (const ext of new Set([...Object.keys(kb), ...Object.keys(kh)])) {
  const a = kb[ext] ?? [];
  const b = kh[ext] ?? [];
  const gone = a.filter((x) => !b.includes(x));
  const added = b.filter((x) => !a.includes(x));
  if (gone.length || added.length) staticDiff[ext] = { base: a.length, head: b.length, changedInBase: gone, changedInHead: added };
}
console.log(JSON.stringify({ files: { base: baseFiles.length, head: headFiles.length }, onlyBase, onlyHead, differ, staticDiff }, null, 1));
