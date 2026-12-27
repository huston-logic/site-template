// The rule that keeps an owner's change from ever failing a check: no test may read the content the site editor can write
// (src/settings/owner-writable.ts). A test that needs particular words, colors, fonts, items or an empty announcement
// brings its own fixture (worker/editor/fixtures holds the template's own seed files); only the few files in
// ALLOWED may read the site's own, and they may require no more than that it is valid.
//
// This reads the source of every test and test helper. It finds imports of those files, and reads of them
// (readFileSync and friends, through helpers in the same or an imported module, such as readPageFiles()). A read of the
// same path under a made-up folder is not a read of the site.
//
// It does not follow an ordinary module that itself imports the content (worker/booking/routes.ts brings booking.json, src/lib/forms.ts the
// form list). For those the proof is a run, not a reading. On every pull request with code, the required `check` job runs ALL of
// `test:worker` on both of the busy owner's copies (worker/editor/busy-owner.test.ts, its slow stage: scripts/busy-owner.mjs --stage checks),
// where every settings file, booking and gift cards among them, has been changed through the editor. On an owner's own publish (change/...)
// the same job runs all of `test:worker` on the very content being published. What that would miss: a test that fails only on a value neither
// session happens to write, and a test only `test:scripts` runs, which no required job runs (scripts/owner-edits.test.mjs runs the ones that
// read content directly). The busy owner's first stage and scripts/owner-edits.test.mjs do not run every test.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { isOwnerWritable, OWNER_WRITABLE_DIRS, OWNER_WRITABLE_FILES } from "../settings/owner-writable.ts";

// Each entry asks no more of the site's files than that they are valid or agree with one another, never for a value. That the
// files are valid at all is the build's job (validateSite), in the same required check.
const ALLOWED: readonly { file: string; why: string }[] = [
  { file: "src/brand/fonts.test.ts", why: "consistency: the committed fonts file is what brand.json generates, whichever fonts it names" },
  { file: "scripts/brand-files.test.mjs", why: "consistency: the committed palette and fonts files are what brand.json generates" },
  { file: "scripts/config-rules-fixed-brand.test.mjs", why: "validity: the committed palette has every color name and brand.json generates" },
  { file: "src/forms/registry.test.ts", why: "consistency: the generated form registry lists exactly the form files there are" },
  { file: "src/edit-mode/try-it-pages.test.ts", why: "validity: every page file, whatever it holds, builds its try-it data" },
  { file: "src/lib/routes.test.ts", why: "consistency: the route lists agree with each other and with the live page files" },
  { file: "src/lib/built-routes.test.ts", why: "imports ownerRoutes, which reads only the folder it is given; its module also lists the pages" },
  { file: "tests/a11y/site.a11y.spec.ts", why: "validity: scans whatever pages the site has for accessibility" },
  { file: "tests/a11y/", why: "the editor's browser specs: on a site with owners they run against a frozen snapshot of the content (design 4.2)" },
];

const inSpecs = (file: string): boolean => file.startsWith("tests/a11y/") && !file.endsWith(".a11y.spec.ts");
const allowed = (file: string): boolean => ALLOWED.some((entry) => (entry.file === "tests/a11y/" ? inSpecs(file) : entry.file === file));

/** Concrete paths a pattern with a wildcard is tried against. */
const SAMPLES = [
  ...OWNER_WRITABLE_FILES,
  "src/content/pages/home.json",
  "src/content/collections/posts/example.json",
  "src/content/forms/quote.json",
  "public/images/uploads/abcd1234.webp",
  "public/files/sheet-abcd1234.pdf",
];
const FOLDERS = ["src/content", ...OWNER_WRITABLE_DIRS.map((dir) => dir.replace(/\/$/, ""))];

/** Whether a path, or a path pattern (`*` for a part only known at run time), can name something the editor writes. */
function namesOwnerContent(path: string): boolean {
  const clean = path.replace(/\/$/, "");
  if (clean.startsWith("*")) return false;
  if (!clean.includes("*")) return isOwnerWritable(clean) || FOLDERS.includes(clean) || clean.startsWith("src/content/collections/");
  // A walk over all of src or public is a scan of the code, not a read of the content: the fixed part must reach the content.
  if (!/^(src\/content|public\/(images\/uploads|files))(\/|\*|$)/.test(clean)) return false;
  const pattern = new RegExp(`^${clean.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
  return [...SAMPLES, ...FOLDERS].some((sample) => pattern.test(sample));
}

/** A path as far as the source says it: `anchored` is true when it starts at this repository, not at a made-up folder. */
interface Value {
  path: string;
  anchored: boolean;
}

const UNKNOWN: Value = { path: "*", anchored: false };
const READS = new Set(["readFileSync", "readFile", "readdirSync", "readdir", "cpSync", "cp", "copyFileSync", "copyFile", "createReadStream"]);
const JOINS = new Set(["join", "resolve"]);
const PASSES = new Set(["pathToFileURL", "fileURLToPath", "normalize", "String"]);

type Env = Map<string, Value>;
type Fn = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;

interface Source {
  file: string;
  tree: ts.SourceFile;
}

const parsed = new Map<string, Source>();

function parse(file: string): Source {
  let source = parsed.get(file);
  if (source === undefined) {
    source = { file, tree: ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true) };
    parsed.set(file, source);
  }
  return source;
}

/** The repo file an import names, or null for a package. */
function resolveImport(from: string, specifier: string): string | null {
  if (!specifier.startsWith(".") && !specifier.startsWith("@/")) return null;
  const base = specifier.startsWith("@/") ? `src/${specifier.slice(2)}` : posix.join(posix.dirname(from), specifier);
  return [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}/index.ts`].find((path) => /\.[a-z]+$/.test(path) && existsSync(path)) ?? base;
}

/** The declaration a name refers to where it is used: a const, a parameter, a loop variable or a function, here or imported. */
function lookup(name: string, at: ts.Node, source: Source): { node: ts.Node; source: Source } | null {
  for (let scope: ts.Node | undefined = at; scope !== undefined; scope = scope.parent) {
    if (ts.isFunctionLike(scope) && scope.parameters.some((p) => ts.isIdentifier(p.name) && p.name.text === name)) {
      return { node: scope.parameters.find((p) => ts.isIdentifier(p.name) && p.name.text === name) as ts.Node, source };
    }
    if ((ts.isForOfStatement(scope) || ts.isForInStatement(scope)) && ts.isVariableDeclarationList(scope.initializer)) {
      const bound = scope.initializer.declarations[0];
      if (bound && ts.isIdentifier(bound.name) && bound.name.text === name) return { node: scope, source };
    }
    if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
    for (const statement of scope.statements) {
      if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return { node: statement, source };
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.name.text === name) return { node: declaration, source };
      }
    }
  }
  for (const statement of source.tree.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const named = statement.importClause?.namedBindings;
    if (named === undefined || !ts.isNamedImports(named)) continue;
    const found = named.elements.find((element) => element.name.text === name);
    const target = found && resolveImport(source.file, statement.moduleSpecifier.text);
    if (!found || !target || !existsSync(target) || !/\.(ts|tsx|mjs)$/.test(target)) continue;
    const other = parse(target);
    return lookup((found.propertyName ?? found.name).text, other.tree, other);
  }
  return null;
}

type At = { node: ts.Expression; source: Source };

/** The expression without `as`, `satisfies`, `!` and brackets. */
function bare(node: ts.Expression): ts.Expression {
  return ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) ? bare(node.expression) : node;
}

/** The module a name stands for, when it is `import * as name`. */
function moduleNamed(name: string, source: Source): Source | null {
  for (const statement of source.tree.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings === undefined || !ts.isNamespaceImport(bindings) || bindings.name.text !== name) continue;
    const target = resolveImport(source.file, statement.moduleSpecifier.text);
    return target !== null && existsSync(target) && /\.(ts|tsx|mjs)$/.test(target) ? parse(target) : null;
  }
  return null;
}

/** What an expression is written as: a name is followed to its const, and a member to its place in an object or a list written out. Itself when that is as far as it goes. */
function written(expression: ts.Expression, source: Source, depth = 0): At {
  const node = bare(expression);
  const itself = { node, source };
  if (depth > 8) return itself;
  if (ts.isIdentifier(node)) {
    const found = lookup(node.text, node, source);
    return found && ts.isVariableDeclaration(found.node) && found.node.initializer ? written(found.node.initializer, found.source, depth + 1) : itself;
  }
  const member = ts.isPropertyAccessExpression(node) ? node.name.text : ts.isElementAccessExpression(node) && (ts.isStringLiteralLike(node.argumentExpression) || ts.isNumericLiteral(node.argumentExpression)) ? node.argumentExpression.text : null;
  if (member === null || !(ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node))) return itself;
  const within = ts.isIdentifier(node.expression) ? moduleNamed(node.expression.text, source) : null;
  if (within !== null) {
    const found = lookup(member, within.tree, within);
    return found && ts.isVariableDeclaration(found.node) && found.node.initializer ? written(found.node.initializer, found.source, depth + 1) : itself;
  }
  const owner = written(node.expression, source, depth + 1);
  if (ts.isArrayLiteralExpression(owner.node)) {
    const element = owner.node.elements[Number(member)];
    return element ? written(element, owner.source, depth + 1) : itself;
  }
  if (!ts.isObjectLiteralExpression(owner.node)) return itself;
  const value = valueOf(owner.node, member);
  return value ? written(value, owner.source, depth + 1) : itself;
}

/** A member of an object written out. */
function valueOf(object: ts.ObjectLiteralExpression, name: string): ts.Expression | null {
  for (const property of object.properties) {
    const key = property.name && (ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name)) ? property.name.text : null;
    if (key !== name) continue;
    if (ts.isPropertyAssignment(property)) return property.initializer;
    if (ts.isShorthandPropertyAssignment(property)) return property.name;
  }
  return null;
}

/** The items of a list written out, or of `Object.values` of an object written out; null when it is not. */
function itemsOf(expression: ts.Expression, source: Source): At[] | null {
  const { node, source: from } = written(expression, source);
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap((element) => (ts.isSpreadElement(element) ? (itemsOf(element.expression, from) ?? []) : [{ node: element, source: from }]));
  if (!ts.isCallExpression(node) || node.expression.getText(from.tree) !== "Object.values" || !node.arguments[0]) return null;
  const object = written(node.arguments[0], from);
  if (!ts.isObjectLiteralExpression(object.node)) return null;
  return object.node.properties.flatMap((property) => (ts.isPropertyAssignment(property) ? [{ node: property.initializer, source: object.source }] : []));
}

/** `env` with a loop's or a callback's name standing for one item: `x`, `[a, b]` or `{ a, b: c }`. */
function withItem(name: ts.BindingName, item: At, env: Env): Env {
  const inner: Env = new Map(env);
  const bind = (to: ts.BindingName, value: At | null): void => {
    if (ts.isIdentifier(to)) inner.set(to.text, value === null ? UNKNOWN : evaluate(value.node, value.source, env));
    else {
      const whole = value && written(value.node, value.source);
      to.elements.forEach((element, index) => {
        if (!ts.isBindingElement(element)) return;
        const key = element.propertyName ?? element.name;
        const part = whole === null ? undefined : ts.isArrayBindingPattern(to) ? ts.isArrayLiteralExpression(whole.node) && whole.node.elements[index] : ts.isObjectLiteralExpression(whole.node) && ts.isIdentifier(key) && valueOf(whole.node, key.text);
        bind(element.name, part && whole ? { node: part, source: whole.source } : null);
      });
    }
  };
  bind(name, item);
  return inner;
}

const joined = (parts: Value[]): Value => {
  const anchored = parts[0]?.anchored ?? false;
  const path = posix.normalize(parts.map((part) => part.path).filter((part) => part !== "").join("/") || ".");
  return { path: path === "." ? "" : path, anchored };
};

/** The name a call is made by: `f(...)` or `x.f(...)`. */
const calleeName = (call: ts.CallExpression): string | null =>
  ts.isIdentifier(call.expression) ? call.expression.text : ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : null;

/** What a path expression says. */
function evaluate(node: ts.Expression, source: Source, env: Env, depth = 0): Value {
  if (depth > 8) return UNKNOWN;
  const at = (child: ts.Expression) => evaluate(child, source, env, depth + 1);
  if (ts.isStringLiteralLike(node)) return { path: node.text, anchored: false };
  if (bare(node) !== node) return at(bare(node));
  if (ts.isTemplateExpression(node)) {
    let path = node.head.text;
    let anchored = false;
    for (const span of node.templateSpans) {
      const value = at(span.expression);
      if (path === "" && value.anchored) anchored = true;
      path += value.path + span.literal.text;
    }
    return { path: path.replace(/^\//, ""), anchored };
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = at(node.left);
    return { path: left.path + at(node.right).path, anchored: left.anchored };
  }
  const text = node.getText(source.tree);
  if (text === "process.cwd()") return { path: "", anchored: true };
  if (text === "import.meta.url") return { path: source.file, anchored: true };
  if (text === "import.meta.dirname" || text === "__dirname") return { path: posix.dirname(source.file), anchored: true };
  if (ts.isNewExpression(node) && node.expression.getText(source.tree) === "URL") {
    const [first, base] = node.arguments ?? [];
    if (first === undefined) return UNKNOWN;
    if (base === undefined) return at(first);
    const from = at(base);
    const isFile = base.getText(source.tree) === "import.meta.url";
    return joined([isFile ? { path: posix.dirname(from.path), anchored: true } : from, at(first)]);
  }
  if (ts.isCallExpression(node)) {
    const name = calleeName(node);
    if (name !== null && JOINS.has(name)) return joined(node.arguments.map(at));
    if (name === "dirname" && node.arguments[0]) {
      const value = at(node.arguments[0]);
      return { path: posix.dirname(value.path), anchored: value.anchored };
    }
    if (name !== null && PASSES.has(name) && node.arguments[0]) return at(node.arguments[0]);
    return UNKNOWN;
  }
  if (ts.isIdentifier(node)) {
    const given = env.get(node.text);
    if (given !== undefined) return given;
    const found = lookup(node.text, node, source);
    if (found && ts.isVariableDeclaration(found.node) && found.node.initializer) return evaluate(found.node.initializer, found.source, env, depth + 1);
    if (found && ts.isParameter(found.node) && found.node.initializer) return evaluate(found.node.initializer, found.source, env, depth + 1);
    return UNKNOWN;
  }
  if (ts.isPropertyAccessExpression(node) && node.name.text === "href") return at(node.expression);
  const meant = written(node, source);
  return meant.node === node ? UNKNOWN : evaluate(meant.node, meant.source, env, depth + 1);
}

/** The function a call names, when its body is in this repository. */
function functionNamed(callee: ts.Expression, source: Source): { fn: Fn; source: Source } | null {
  const within = ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) ? moduleNamed(callee.expression.text, source) : null;
  const found = ts.isIdentifier(callee) ? lookup(callee.text, callee, source) : within && ts.isPropertyAccessExpression(callee) ? lookup(callee.name.text, within.tree, within) : null;
  if (found && ts.isFunctionDeclaration(found.node)) return { fn: found.node, source: found.source };
  const meant = written(callee, source);
  return ts.isArrowFunction(meant.node) || ts.isFunctionExpression(meant.node) ? { fn: meant.node, source: meant.source } : null;
}
const calledFunction = (call: ts.CallExpression, source: Source) => functionNamed(call.expression, source);

/** Whether a call loads a module: `import(x)`, `require(x)` or what `createRequire` gives. */
function loadsModule(call: ts.CallExpression, source: Source): boolean {
  if (call.expression.kind === ts.SyntaxKind.ImportKeyword) return true;
  const { node } = written(call.expression, source);
  return (ts.isIdentifier(node) && node.text === "require") || (ts.isCallExpression(node) && calleeName(node) === "createRequire");
}

/** Methods that hand a list's items to a function one by one. */
const EACH = new Set(["map", "forEach", "flatMap", "filter", "some", "every", "find", "reduce"]);

/** What each function reads with given arguments, so one helper called everywhere is read once. */
const walked = new Map<Fn, Map<string, string[]>>();
/** The functions being read now: one that calls itself is not followed the second time round. */
const reading = new Set<Fn>();

/** Notes a path that is read, when it is this repository's and the owner can change it. */
function readAt(value: Value, found: Set<string>): void {
  // A bare relative path is read from the folder the tests run in: this repository.
  const real = value.anchored || /^(\.\/)?(src|public)(\/|$)/.test(value.path);
  const path = value.path.replace(/^\.\//, "");
  if (real && namesOwnerContent(path)) found.add(path);
}

/** The owner-writable paths a node reads when it runs, following calls into this repository's own functions. */
function readsIn(node: ts.Node, source: Source, env: Env, found: Set<string>): void {
  const visit = (child: ts.Node): void => {
    // A function declared here reads nothing until it is called.
    if (child !== node && ts.isFunctionDeclaration(child)) return;
    if (ts.isVariableDeclaration(child) && child.initializer && (ts.isArrowFunction(child.initializer) || ts.isFunctionExpression(child.initializer))) return;
    if (ts.isForOfStatement(child) && ts.isVariableDeclarationList(child.initializer) && child.initializer.declarations[0]) {
      const items = itemsOf(child.expression, source);
      if (items !== null) {
        visit(child.expression);
        for (const item of items) readsIn(child.statement, source, withItem(child.initializer.declarations[0].name, item, env), found);
        return;
      }
    }
    if (ts.isCallExpression(child)) {
      const name = calleeName(child);
      const [first] = child.arguments;
      const items = first && name !== null && EACH.has(name) && ts.isPropertyAccessExpression(child.expression) ? itemsOf(child.expression.expression, source) : null;
      if (first && items !== null) {
        visit(child.expression);
        const reads = READS.has(ts.isIdentifier(first) ? first.text : ts.isPropertyAccessExpression(first) ? first.name.text : "");
        const each = reads ? null : functionNamed(first, source);
        const parameter = each?.fn.parameters[name === "reduce" ? 1 : 0];
        for (const item of items) {
          if (reads) readAt(evaluate(item.node, item.source, env), found);
          else if (each?.fn.body) readsIn(each.fn.body, each.source, parameter ? withItem(parameter.name, item, env) : env, found);
        }
        return;
      }
      if (first && loadsModule(child, source)) {
        const value = evaluate(first, source, env);
        const target = value.anchored ? value.path : resolveImport(source.file, value.path);
        if (target !== null && (namesOwnerContent(target) || LOADS_CONTENT.includes(target))) found.add(target);
      } else if (name !== null && READS.has(name) && first) readAt(evaluate(first, source, env), found);
      else {
        const called = calledFunction(child, source);
        // The code under test is followed only where the call leaves it to read this repository: no argument, or a path in it.
        const own = called !== null && (called.source.file === source.file || TEST_FILE.test(called.source.file));
        if (called && (own || child.arguments.length === 0 || child.arguments.some((argument) => evaluate(argument, source, env).anchored))) for (const path of readsOfCall(child, source, env, called)) found.add(path);
      }
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
}

/** What one call to a function of this repository reads: its body, with its parameters standing for the arguments given. */
function readsOfCall(call: ts.CallExpression, source: Source, env: Env, called: { fn: Fn; source: Source }): string[] {
  const { fn } = called;
  if (!fn.body) return [];
  const inner: Env = new Map();
  fn.parameters.forEach((parameter, index) => {
    const argument = call.arguments[index];
    if (!ts.isIdentifier(parameter.name)) return;
    if (argument) inner.set(parameter.name.text, evaluate(argument, source, env));
    else if (parameter.initializer) inner.set(parameter.name.text, evaluate(parameter.initializer, called.source, env));
  });
  const key = JSON.stringify([...inner]);
  const known = walked.get(fn) ?? new Map<string, string[]>();
  walked.set(fn, known);
  const before = known.get(key);
  if (before) return before;
  if (reading.has(fn)) return [];
  reading.add(fn);
  const found = new Set<string>();
  readsIn(fn.body, called.source, inner, found);
  reading.delete(fn);
  const paths = [...found];
  known.set(key, paths);
  return paths;
}

/** The owner-writable files a module imports, or reads as it runs or is tested. */
function findings(file: string): string[] {
  const source = parse(file);
  const found = new Set<string>();
  const imports = (node: ts.Node): void => {
    let specifier: ts.Expression | undefined;
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) specifier = node.moduleSpecifier;
    else if (ts.isExportDeclaration(node) && !node.isTypeOnly) specifier = node.moduleSpecifier;
    if (specifier && ts.isStringLiteral(specifier)) {
      const target = resolveImport(file, specifier.text);
      if (target !== null && isOwnerWritable(target)) found.add(target);
      // A module that reads the site's content as soon as it is imported.
      else if (target !== null && LOADS_CONTENT.includes(target)) found.add(target);
    }
    ts.forEachChild(node, imports);
  };
  imports(source.tree);
  // The module's own code, test callbacks included, and then every function declared in it, run with its parameters unknown.
  readsIn(source.tree, source, new Map(), found);
  const declared = (node: ts.Node): void => {
    const made = ts.isFunctionDeclaration(node) ? node : ts.isVariableDeclaration(node) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)) ? node.initializer : null;
    if (made?.body) readsIn(made.body, source, new Map(), found);
    ts.forEachChild(node, declared);
  };
  declared(source.tree);
  return [...found].sort();
}

/** Modules under src/ that read the site's content when imported. */
const LOADS_CONTENT = [
  "src/lib/routes.ts",
  "src/lib/pages.ts",
  "src/lib/settings.ts",
  "src/lib/booking.ts",
  "src/content/site.ts",
  "src/content/nav.ts",
];

const TEST_FILE = /(\.test\.(ts|mjs)|\.spec\.ts|[-.]support(\.test)?\.(ts|mjs))$/;

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name === "fixtures" ? [] : testFiles(path);
    return TEST_FILE.test(entry.name) || (dir.startsWith("tests") && entry.name.endsWith(".ts")) ? [path] : [];
  });
}

test("the finder sees a read of the site's content, and only of the site's", () => {
  const look = (text: string): string[] => {
    const file = "src/content/made-up.test.ts";
    parsed.set(file, { file, tree: ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true) });
    const found = findings(file);
    parsed.delete(file);
    return found;
  };
  assert.deepEqual(look('import seed from "../content/notice.json" with { type: "json" };'), ["src/content/notice.json"]);
  assert.deepEqual(look('const read = (path: string) => readFileSync(new URL(path, ROOT)); const ROOT = pathToFileURL(`${process.cwd()}/`); read("src/content/brand.json");'), ["src/content/brand.json"]);
  assert.deepEqual(look('for (const name of NAMES) readFileSync(join(process.cwd(), `src/content/${name}.json`));'), ["src/content/*.json"]);
  assert.deepEqual(look('import { readPageFiles } from "../lib/page-files.ts"; test("x", () => readPageFiles());'), ["src/content/pages", "src/content/pages/*"]);
  assert.deepEqual(look('const dir = mkdtempSync("x"); readFileSync(join(dir, "src/content/notice.json"));'), []);
  assert.deepEqual(look('import { readPageFiles } from "../lib/page-files.ts"; readPageFiles(mkdtempSync("x"));'), []);
  // A path that is an item of a list or a member of an object written in the test.
  assert.deepEqual(look('for (const file of ["src/content/notice.json", "docs/x.md"]) readFileSync(file);'), ["src/content/notice.json"]);
  assert.deepEqual(look('const FILES = ["notice", "brand"] as const; for (const name of FILES) test(name, () => readFileSync(`src/content/${name}.json`));'), ["src/content/brand.json", "src/content/notice.json"]);
  assert.deepEqual(look('for (const [name, file] of [["x", "src/content/notice.json"]]) readFileSync(file);'), ["src/content/notice.json"]);
  assert.deepEqual(look('for (const { file } of [{ file: "src/content/notice.json" }]) readFileSync(file);'), ["src/content/notice.json"]);
  assert.deepEqual(look('["src/content/notice.json"].map((file) => readFileSync(file, "utf8"));'), ["src/content/notice.json"]);
  assert.deepEqual(look('const read = (file: string) => readFileSync(file); ["src/content/notice.json"].forEach(read);'), ["src/content/notice.json"]);
  assert.deepEqual(look('["src/content/notice.json"].map(readFileSync);'), ["src/content/notice.json"]);
  assert.deepEqual(look('const PATHS = { notice: "src/content/notice.json", more: { brand: "src/content/brand.json" } }; readFileSync(PATHS.notice); readFileSync(PATHS["more"].brand);'), ["src/content/brand.json", "src/content/notice.json"]);
  assert.deepEqual(look('const PATHS = { notice: "src/content/notice.json" }; Object.values(PATHS).forEach((file) => readFileSync(file));'), ["src/content/notice.json"]);
  assert.deepEqual(look('const PATHS = { notice: "docs/x.md" }; for (const file of ["docs/x.md"]) readFileSync(file); readFileSync(PATHS.notice);'), []);
  // A function reached through a namespace import or an object.
  assert.deepEqual(look('import * as pages from "../lib/page-files.ts"; pages.readPageFiles();'), ["src/content/pages", "src/content/pages/*"]);
  assert.deepEqual(look('const disk = { read: (file: string) => readFileSync(file) }; disk.read("src/content/notice.json");'), ["src/content/notice.json"]);
  assert.deepEqual(look('import * as fs from "node:fs"; fs.readFileSync("src/content/notice.json");'), ["src/content/notice.json"]);
  // An import whose address is made as it runs, and require.
  assert.deepEqual(look('const path = "./notice.json"; await import(path, { with: { type: "json" } });'), ["src/content/notice.json"]);
  assert.deepEqual(look('for (const name of ["notice"]) await import(`./${name}.json`);'), ["src/content/notice.json"]);
  assert.deepEqual(look('await import(new URL("./notice.json", import.meta.url).href);'), ["src/content/notice.json"]);
  assert.deepEqual(look('const path = "../lib/routes.ts"; await import(path);'), ["src/lib/routes.ts"]);
  assert.deepEqual(look('const load = createRequire(import.meta.url); load("./notice.json");'), ["src/content/notice.json"]);
  assert.deepEqual(look('createRequire(import.meta.url)("./notice.json");'), ["src/content/notice.json"]);
  assert.deepEqual(look('const path = "./contact-fields.ts"; await import(path); createRequire(import.meta.url)("typescript");'), []);
  assert.deepEqual(look('readFileSync("src/content/contact-fields.ts"); const files = { "src/content/notice.json": "{}" };'), []);
});

test("no test reads or imports content the site's owner can change, outside the short list", () => {
  const problems = ["worker", "src", "scripts", "tests"]
    .flatMap(testFiles)
    .filter((file) => !allowed(file))
    .flatMap((file) => findings(file).map((path) => `${file} reads ${path}`));
  assert.deepEqual(
    problems,
    [],
    [
      "A test reads content the site's owner can change, so an owner's change could fail a check.",
      "Use a fixture instead: write the content in the test, or take the template's own from worker/editor/fixtures.",
      "The build already checks that every content file is valid. A test that only compares files with one another may go in",
      "ALLOWED, in src/content/no-content-pins.test.ts, with why.",
      "",
      ...problems,
    ].join("\n"),
  );
});

test("every entry of the short list says why, and is still needed", () => {
  for (const entry of ALLOWED) {
    assert.ok(entry.why.length > 20, entry.file);
    assert.ok(existsSync(entry.file), entry.file);
    if (!entry.file.endsWith("/")) assert.ok(findings(entry.file).length > 0, `${entry.file} no longer reads the site's content: take it off the list`);
  }
});
