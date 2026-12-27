// The fence of a build ("Build it for me"; docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md, B3), judged from git. The list
// itself is BIG_ASK_FENCE in worker/editor/edit-mode/ask/big-fence.ts, which the site editor uses too. Two ways in:
//
//   node scripts/big-ask-scope.mjs --base <ref> --head <ref>    the paths and file modes only. Needs no package installed and runs nothing the
//                                                               build wrote, so the workflow can run it beside a token that may push.
//   scripts/check-change-scope.mjs --big-ask                    the same, and what is in the files (codeProblem below), as the check big-ask-scope.
//
// Exit codes: 0 pass, 1 fail, 2 could not run.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { BIG_ASK_FENCE, fenceProblems } from "../worker/editor/edit-mode/ask/big-fence.ts";

export const BUILD_BRANCH_RE = /^build\//i;
const REGULAR = "100644";
const STATUS = { A: "added", M: "modified", D: "removed", R: "renamed", C: "copied", T: "changed" };
const safe = (text) => String(text).replace(/[\u0000-\u001f\u007f]/g, "?");

/** Why these files leave the fence: `entries` are parseRawDiff's ({ status, path, newMode }). A link, a submodule or a program is refused wherever it is. */
export function buildProblems(entries) {
  const modes = entries.filter((entry) => entry.status !== "D" && entry.newMode !== REGULAR).map((entry) => ({ path: entry.path, reason: "only plain files are allowed, no links, submodules or programs" }));
  return [...fenceProblems(entries.map((entry) => ({ path: entry.path, status: STATUS[entry.status] ?? "changed" }))), ...modes].map(({ path, reason }) => ({ path: safe(path), reason: safe(reason) }));
}

/** What a section's own files may import. Anything else is refused, relative paths out of the folder first of all. */
const IMPORTS = [
  /^\.\/[A-Za-z][A-Za-z0-9-]*(?:\.tsx?)?$/, /^\.\.\/\.\.\/blocks\/schema\.ts$/, /^@\/blocks\/types$/, /^@\/components\/(?:hl|ui)\/[A-Za-z][A-Za-z0-9-]*$/, /^@\/edit-mode\/(?:markers|Marked)$/,
  /^@\/lib\/photo-files$/, /^@\/motion\/attrs$/, /^react$/, /^next\/(?:image|link)$/,
];
/** definition.ts is read by the Worker as well as by the site, so it may name the block's shape and nothing more. */
const DEFINITION_IMPORTS = [/^\.\.\/\.\.\/blocks\/schema\.ts$/];
/** Names that reach the network, the environment, the page's storage or raw HTML. A section draws; it needs none of them. */
const BANNED = new Set([
  "process", "globalThis", "window", "eval", "Function", "require", "fetch", "XMLHttpRequest", "WebSocket", "EventSource", "Worker", "SharedWorker", "importScripts",
  "navigator", "localStorage", "sessionStorage", "indexedDB", "caches", "cookie", "dangerouslySetInnerHTML", "innerHTML", "outerHTML", "insertAdjacentHTML", "srcDoc", "constructor", "__proto__", "prototype",
]);

/**
 * Why a section's TypeScript is refused, or null. A second look at what the fence lets through: it reads the code and runs none of it.
 * It narrows what a build can do; the required checks and a person's look stay the judges of what it does do. `ts` is the TypeScript
 * package, passed in so that the path check above needs nothing installed.
 */
export function codeProblem(path, text, ts) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  if (file.parseDiagnostics?.length > 0) return "it cannot be read as TypeScript";
  const allowed = path.endsWith("/definition.ts") ? DEFINITION_IMPORTS : IMPORTS;
  let problem = null;
  const visit = (node) => {
    if (problem) return;
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const from = node.moduleSpecifier.text;
      if (!allowed.some((pattern) => pattern.test(from))) problem = `it imports ${JSON.stringify(from)}`;
      return;
    }
    if (ts.isImportEqualsDeclaration(node) || ts.isImportTypeNode(node)) problem = "it imports in a way a section may not";
    else if (node.kind === ts.SyntaxKind.ImportKeyword || ts.isMetaProperty(node)) problem = "it loads code while it runs";
    else if (ts.isIdentifier(node) && BANNED.has(node.text)) problem = `it uses ${node.text}`;
    else if (ts.isStringLiteralLike(node) && BANNED.has(node.text) && (ts.isElementAccessExpression(node.parent) || ts.isPropertyAssignment(node.parent) || ts.isComputedPropertyName(node.parent))) problem = `it uses ${node.text}`;
    else ts.forEachChild(node, visit);
  };
  visit(file);
  return problem;
}

const NAME = "[A-Za-z][A-Za-z0-9]*";
/** The two lists a section is added to gain lines and lose none but the empty list's own: `added` and `removed` are the changed lines. */
export function registrationProblem(path, { added, removed }, folders) {
  const from = (extension) => new RegExp(`^import (?:type )?\\{ ${NAME}(?: as ${NAME})? \\} from "\\./(${folders.join("|")})/[A-Za-z][A-Za-z0-9-]*${extension}";$`);
  const line = path.endsWith("definitions.ts")
    ? [from("\\.ts"), new RegExp(`^export const siteBlocks: AnyBlockDefinition\\[\\] = \\[(?:${NAME}(?:, )?)*,?\\];$`), new RegExp(`^${NAME},$`), /^export const siteBlocks: AnyBlockDefinition\[\] = \[$/, /^\];$/]
    : [from(""), new RegExp(`^export const siteBlockComponents: Record<string, BlockComponent> = \\{ ?(?:"?[a-zA-Z][a-zA-Z0-9-]*"?: ${NAME}(?: as BlockComponent)?(?:, )?)*,? ?\\};$`), new RegExp(`^"?[a-zA-Z][a-zA-Z0-9-]*"?: ${NAME}(?: as BlockComponent)?,$`), /^export const siteBlockComponents: Record<string, BlockComponent> = \{$/, /^\};$/];
  const list = /^export const site(?:Blocks|BlockComponents)\b/;
  const bad = added.find((text) => text.trim() !== "" && !line.some((pattern) => pattern.test(text.trim())));
  if (bad !== undefined) return `a build may only add its own section to this list, and it adds: ${bad.trim().slice(0, 80)}`;
  const gone = removed.find((text) => text.trim() !== "" && !list.test(text.trim()));
  if (gone !== undefined) return `a build may not take a line out of this list, and it takes out: ${gone.trim().slice(0, 80)}`;
  // A list written on one line is replaced whole: every name it held must still be there.
  const names = (lines) => lines.flatMap((text) => text.split("=").slice(1).join("=").match(/[A-Za-z][A-Za-z0-9]*/g) ?? []);
  const kept = new Set(names(added));
  const lost = names(removed).find((name) => !kept.has(name));
  return lost === undefined ? null : `a build may not take a section out of this list, and it takes out ${lost}`;
}

/** The new section's folder names in a list of paths. */
export const sectionFolders = (paths) => [...new Set(paths.flatMap((path) => BIG_ASK_FENCE.section.exec(path)?.[1] ?? []))];

/** `git diff --raw -z --no-renames` as entries; the same shape as parseRawDiff in check-change-scope.mjs, kept here so this file imports nothing that runs the site's code. */
export function rawEntries(raw) {
  const tokens = String(raw).split("\0");
  const entries = [];
  for (let i = 0; i + 1 < tokens.length && tokens[i] !== ""; i += 2) {
    const [, newMode, , , status] = tokens[i].replace(/^:/, "").split(" ");
    entries.push({ status: status[0], path: tokens[i + 1], newMode });
  }
  return entries;
}

export function main({ argv, git = (args) => execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024 }), out = console.log }) {
  const at = (name) => argv[argv.indexOf(name) + 1];
  const [base, head] = [argv.includes("--base") ? at("--base") : undefined, argv.includes("--head") ? at("--head") : undefined];
  if (argv.length !== 4 || !base || !head || base.startsWith("-") || head.startsWith("-")) {
    out("Build fence could not run: give --base <ref> and --head <ref>.");
    return 2;
  }
  let entries;
  try {
    entries = rawEntries(git(["diff", "--raw", "-z", "--no-renames", `${base}...${head}`]));
  } catch {
    out("Build fence could not read the git history.");
    return 2;
  }
  const problems = buildProblems(entries);
  for (const { path, reason } of problems) out(`  - ${path}: ${reason}`);
  out(problems.length === 0 ? `Build fence: PASS (${entries.length} files).` : `Build fence: FAIL (${problems.length}).`);
  return problems.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main({ argv: process.argv.slice(2) });
