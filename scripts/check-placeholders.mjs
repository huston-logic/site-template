// Launch gate: fails while any unresolved placeholder or unset provider setting remains.
// Run with `npm run check:placeholders` (also used by `npm run build:launch`).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const PLACEHOLDER = /\[\[([^\]]+)\]\]/g;

/**
 * The one list of files that belong to a feature switched in site.config.ts. While the feature is off the files are not
 * shipped or shown, so their placeholders cannot reach a visitor; the launch gate reports them as skipped instead of failing.
 * Skipped by exact path only: pages, other forms, collections and catalog files are always checked.
 */
export const FEATURE_CONTENT = [
  {
    feature: "booking",
    isOn: (config) => config.booking !== null,
    off: "booking is null in site.config.ts (booking is off)",
    files: ["src/content/booking.json", "src/content/booking.ts", "src/content/booking-emails.ts", "src/content/forms/booking.json"],
  },
  {
    feature: "gift cards",
    isOn: (config) => config.payments !== null,
    off: "payments is null in site.config.ts (gift cards are off)",
    files: ["src/content/gift-cards.json", "src/content/gift-cards.ts", "src/content/gift-card-emails.ts", "src/content/gift-certificate.ts"],
  },
  {
    feature: "stuck-payment email",
    isOn: (config) => config.payments !== null || config.booking !== null,
    off: "payments and booking are both null in site.config.ts (nothing takes payment)",
    files: ["src/content/stuck-payment-email.ts"],
  },
];

/** Where a match starts, as a 1-based line number, given the text and an absolute offset. */
function lineAt(text, offset) {
  let line = 1;
  for (let i = 0; i < offset; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function matchesIn(text, start, out, fullText) {
  for (const match of text.matchAll(PLACEHOLDER)) {
    out.push({ line: lineAt(fullText, start + match.index), placeholder: match[1] });
  }
}

/** Every JSON string token (keys and values), as `{ start, end }` offsets of the text between the quotes. */
function jsonStrings(text) {
  const spans = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '"') {
      i++;
      continue;
    }
    const start = i + 1;
    i++;
    while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    spans.push({ start, end: Math.min(i, text.length) });
    i++;
  }
  return spans;
}

function tsPlaceholders(text, file) {
  const found = [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const textKinds = new Set([
    ts.SyntaxKind.StringLiteral,
    ts.SyntaxKind.NoSubstitutionTemplateLiteral,
    ts.SyntaxKind.TemplateHead,
    ts.SyntaxKind.TemplateMiddle,
    ts.SyntaxKind.TemplateTail,
    ts.SyntaxKind.JsxText,
  ]);
  const commentStarts = new Set();
  const addComments = (ranges) => {
    for (const range of ranges ?? []) {
      if (commentStarts.has(range.pos)) continue;
      commentStarts.add(range.pos);
      matchesIn(text.slice(range.pos, range.end), range.pos, found, text);
    }
  };
  const visit = (node) => {
    // Comments are prose and the old line-by-line check counted them; they stay counted so nothing gets weaker.
    addComments(ts.getLeadingCommentRanges(text, node.getFullStart()));
    addComments(ts.getTrailingCommentRanges(text, node.getEnd()));
    if (textKinds.has(node.kind)) matchesIn(text.slice(node.getStart(source), node.getEnd()), node.getStart(source), found, text);
    // getChildren includes the punctuation tokens (a closing bracket, brace or paren), whose leading trivia holds the
    // comments forEachChild would miss: one before `]`, in an empty body, or in JSX braces `{/* ... */}`.
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  // The end-of-file token is not a child node, so its leading comments are read here.
  addComments(ts.getLeadingCommentRanges(text, source.endOfFileToken.getFullStart()));
  return found.sort((a, b) => a.line - b.line);
}

/** The placeholders in a file's text, as `{ line, placeholder }`. Only text that is words counts: a JSON string, a TS string, template text, JSX text or a comment. */
export function placeholdersIn(text, file) {
  const found = [];
  if (file.endsWith(".json")) {
    for (const span of jsonStrings(text)) matchesIn(text.slice(span.start, span.end), span.start, found, text);
  } else if (file.endsWith(".ts") || file.endsWith(".tsx")) {
    return tsPlaceholders(text, file);
  } else {
    matchesIn(text, 0, found, text);
  }
  return found;
}

function scanConfig(value, path, problems) {
  if (typeof value === "string") {
    for (const match of value.matchAll(PLACEHOLDER)) {
      problems.push(`site.config.ts  ${path} still has the placeholder [[${match[1]}]]`);
    }
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => scanConfig(v, `${path}[${i}]`, problems));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) scanConfig(v, path ? `${path}.${k}` : k, problems);
  }
}

// Phone, email, address, socials and the logo are not here: they are in src/content/business.json and brand.json, which the
// scan of src/content covers like the rest of the copy.
// Optional on purpose: legalName (falls back to the business name),
// prices.website (empty means none published),
// the csp.extra* lists and the analytics flag.
function requiredKeysFor(config) {
  return [
    "business.name", "business.tagline", "business.oneLiner",
    "owner.name", "owner.givenName", "owner.familyName", "owner.role", "owner.regionLine",
    "domain.url", "domain.workerName", "domain.previewHostSuffix",
    "contact.siteEmail", "contact.fromName", "contact.replyFromName", "contact.schedulerUrl", "contact.bookingFallbackPath",
    "contact.turnstileSiteKey", "contact.sheetWriter", "contact.sheetTabs.production", "contact.sheetTabs.preview",
    "contact.rateLimitIds.production", "contact.rateLimitIds.preview",
    ...(config.contact.destination === "pipeline" ? ["contact.pipelineUrl"] : []),
  ];
}

/** Scans the copy folders under `root` and the config object. `skipped` lists feature files left out because their feature is off. */
export function checkPlaceholders({ root, config }) {
  const problems = [];
  const skipped = [];
  // Copy lives in content modules and route files; components and lib hold no copy.
  const scanDirs = [join(root, "src", "content"), join(root, "src", "app")];

  const offFiles = new Map();
  for (const entry of FEATURE_CONTENT) {
    if (entry.isOn(config)) continue;
    for (const file of entry.files) offFiles.set(file, entry);
  }

  const scan = (full) => {
    const rel = relative(root, full).split(sep).join("/");
    const found = placeholdersIn(readFileSync(full, "utf8"), full);
    const off = offFiles.get(rel);
    if (off) skipped.push({ file: rel, feature: off.feature, reason: off.off, count: found.length });
    else for (const { line, placeholder } of found) problems.push(`${rel}:${line}  [[${placeholder}]]`);
  };
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      // A test file is code that ships nowhere: its fixtures may hold double brackets.
      else if (/\.(ts|tsx|md|mdx|json)$/.test(entry) && !/\.test\.tsx?$/.test(entry)) scan(full);
    }
  };
  scanDirs.forEach(walk);

  // site.config.ts: no [[placeholder]] anywhere, and every required value filled in.
  scanConfig(config, "", problems);

  for (const key of requiredKeysFor(config)) {
    const value = key.split(".").reduce((obj, part) => obj?.[part], config);
    if (value === undefined) problems.push(`site.config.ts  ${key} is missing`);
    else if (value === null) problems.push(`site.config.ts  ${key} is still null (provider/value not chosen)`);
    else if (typeof value === "string" && value.trim() === "") problems.push(`site.config.ts  ${key} is empty`);
  }

  if (!["apps-script", "service-account"].includes(config.contact.sheetWriter)) {
    problems.push(`site.config.ts  contact.sheetWriter must be "apps-script" or "service-account", not ${JSON.stringify(config.contact.sheetWriter)}`);
  }

  // The starter ships with a valid stand-in URL so the build runs; a real client site must not launch on it.
  if (/^https?:\/\/(www\.)?example\.(com|org|net)(\/|$)/.test(config.domain.url)) {
    problems.push("site.config.ts  domain.url is still the example.com stand-in");
  }

  return { problems, skipped };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const { siteConfig: config } = await import(pathToFileURL(join(root, "site.config.ts")).href);
  const { problems, skipped } = checkPlaceholders({ root, config });

  if (skipped.length > 0) {
    console.log("\nSkipped (feature off in site.config.ts):");
    for (const s of skipped) console.log(`  - ${s.file}  ${s.count} placeholder(s), ${s.reason}`);
  }
  if (problems.length > 0) {
    console.error(`\nLaunch check failed: ${problems.length} unresolved item(s)\n`);
    for (const p of problems) console.error(`  - ${p}`);
    console.error("\nResolve or remove each item before launch (see README, \"Launch checklist\").\n");
    process.exit(1);
  }
  console.log("Launch check passed: no unresolved placeholders.");
}
