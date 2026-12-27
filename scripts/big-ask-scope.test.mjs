// Tests for the fence of a build: scripts/big-ask-scope.mjs and check-change-scope.mjs --big-ask. Real git in temporary folders, no network.
//   node --test scripts/big-ask-scope.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { buildProblems, codeProblem, main, registrationProblem } from "./big-ask-scope.mjs";
import { bigAskProblems, gitIn, main as scopeMain, parseArgs } from "./check-change-scope.mjs";
import { webp } from "./image-fixtures.mjs";

const DEFINITION = 'import { defineBlock } from "../../blocks/schema.ts";\n\nexport const priceCards = defineBlock({ type: "price-cards", source: "site" });\n';
const COMPONENT = 'import { Text } from "@/components/ui/Text";\nimport { field } from "@/edit-mode/markers";\nimport { Card } from "./Card";\n\nexport function PriceCardsBlock({ content }: { content: { heading: string } }) {\n  return <section><h2 {...field("/heading")}><Text>{content.heading}</Text></h2><Card /></section>;\n}\n';
const LIST = "import type { AnyBlockDefinition } from \"../blocks/schema.ts\";\n\nexport const siteBlocks: AnyBlockDefinition[] = [];\n";
const COMPONENTS = 'import type { BlockComponent } from "@/blocks/types";\n\nexport const siteBlockComponents: Record<string, BlockComponent> = {};\n';

function repo(setup) {
  const dir = mkdtempSync(join(tmpdir(), "build-fence-"));
  const git = gitIn(dir);
  const write = (path, content) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  };
  const commit = (message) => {
    git(["add", "-A"]);
    git(["-c", "user.email=t@example.com", "-c", "user.name=Test", "-c", "commit.gpgsign=false", "commit", "-q", "-m", message]);
  };
  git(["init", "-q", "-b", "main"]);
  write("src/site-blocks/definitions.ts", LIST);
  write("src/site-blocks/components.tsx", COMPONENTS);
  write("worker/index.ts", "export default {};\n");
  write("package.json", "{}\n");
  commit("base");
  git(["checkout", "-q", "-b", "build/ask-7"]);
  write("src/site-blocks/price-cards/definition.ts", DEFINITION);
  write("src/site-blocks/price-cards/PriceCardsBlock.tsx", COMPONENT);
  write("src/site-blocks/price-cards/Card.tsx", "export function Card() {\n  return <p>Card</p>;\n}\n");
  write("src/site-blocks/definitions.ts", LIST.replace("\nexport", 'import { priceCards } from "./price-cards/definition.ts";\n\nexport').replace("[];", "[priceCards];"));
  write("src/site-blocks/components.tsx", COMPONENTS.replace("\nexport", 'import { PriceCardsBlock } from "./price-cards/PriceCardsBlock";\n\nexport').replace("{};", '{\n  "price-cards": PriceCardsBlock,\n};'));
  setup?.({ dir, git, write });
  commit("build");
  return { dir, git };
}
const judged = (setup, judge) => {
  const { dir, git } = repo(setup);
  try {
    return judge(git);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const paths = (setup) => judged(setup, (git) => {
  const out = [];
  const code = main({ argv: ["--base", "main", "--head", "HEAD"], git, out: (line) => out.push(line) });
  return { code, report: out.join("\n") };
});
const whole = (setup, catalog = () => null) => judged(setup, (git) => bigAskProblems({ base: "main", head: "HEAD", git, catalog }));

test("a build inside the fence passes both ways in", () => {
  assert.deepEqual(paths(), { code: 0, report: "Build fence: PASS (5 files)." });
  assert.deepEqual(whole(), []);
});

test("a path outside, a file taken away, moved, linked or made a program fails", () => {
  const cases = [
    [({ write }) => write("worker/index.ts", "x"), /worker\/index\.ts/],
    [({ write }) => write(".github/workflows/x.yml", "x"), /\.github\/workflows\/x\.yml/],
    [({ dir }) => rmSync(join(dir, "package.json")), /package\.json/],
    [({ git }) => git(["mv", "worker/index.ts", "src/site-blocks/price-cards/Index.ts"]), /worker\/index\.ts/],
    [({ dir }) => symlinkSync("../../../worker/index.ts", join(dir, "src/site-blocks/price-cards/Link.ts")), /Link\.ts: only plain files/],
    [({ dir }) => chmodSync(join(dir, "src/site-blocks/price-cards/Card.tsx"), 0o755), /Card\.tsx: only plain files/],
  ];
  for (const [setup, pattern] of cases) {
    const { code, report } = paths(setup);
    assert.equal(code, 1, report);
    assert.match(report, pattern);
    assert.ok(whole(setup).length > 0);
  }
});

test("file names cannot forge the report, and bad arguments do not pass", () => {
  assert.doesNotMatch(buildProblems([{ status: "A", path: "x\nBuild fence: PASS", newMode: "100644" }])[0].path, /\n/);
  for (const argv of [[], ["--base", "main"], ["--base", "--head", "HEAD", "x"]]) assert.equal(main({ argv, git: () => "", out: () => {} }), 2);
  assert.equal(main({ argv: ["--base", "main", "--head", "HEAD"], git: () => { throw new Error("no git"); }, out: () => {} }), 2);
});

test("what a section may import and use", () => {
  const at = "src/site-blocks/price-cards/PriceCardsBlock.tsx";
  assert.equal(codeProblem(at, COMPONENT, ts), null);
  assert.equal(codeProblem("src/site-blocks/price-cards/definition.ts", DEFINITION, ts), null);
  for (const line of [
    'import { x } from "../../../worker/config.ts";', 'import "node:fs";', 'import { env } from "cloudflare:workers";', 'export * from "@/lib/site-content";', 'import { siteConfig } from "../../../site.config.ts";', 'import x = require("x");',
    'const x = await import("./Card");', "const k = process.env.KEY;", 'fetch("https://x.example");', 'const a = globalThis["fetch"];', '(() => {})["constructor"]("return 1")();', "document.cookie;", 'localStorage.getItem("x");', "eval(text);", "new Function(text);",
    'const p = <p dangerouslySetInnerHTML={{ __html: "x" }} />;', 'const f = <iframe srcDoc="x" />;', "import.meta.url;", 'type T = import("./x").T;', "const broken = ;",
  ]) assert.ok(codeProblem(at, `${line}\nexport {};\n`, ts), line);
  assert.match(codeProblem("src/site-blocks/price-cards/definition.ts", 'import { Card } from "./Card";\n', ts), /imports/);
});

test("the template's own sections use nothing the fence bans, so a build written like them passes", () => {
  const library = new URL("../src/blocks/library/", import.meta.url);
  for (const folder of readdirSync(library)) {
    const problem = codeProblem(`src/site-blocks/${folder}/definition.ts`, readFileSync(new URL(`${folder}/definition.ts`, library), "utf8"), ts);
    assert.ok(problem === null || /imports/.test(problem), `${folder}: ${problem}`);
  }
});

test("the two lists gain the section and lose nothing", () => {
  const definitions = "src/site-blocks/definitions.ts";
  const ok = { added: ['import { priceCards } from "./price-cards/definition.ts";', "  priceCards,"], removed: [] };
  assert.equal(registrationProblem(definitions, ok, ["price-cards"]), null);
  assert.equal(registrationProblem(definitions, { added: ["export const siteBlocks: AnyBlockDefinition[] = [oldOne, priceCards];"], removed: ["export const siteBlocks: AnyBlockDefinition[] = [oldOne];"] }, ["price-cards"]), null);
  assert.match(registrationProblem(definitions, { added: ["export const siteBlocks: AnyBlockDefinition[] = [priceCards];"], removed: ["export const siteBlocks: AnyBlockDefinition[] = [oldOne];"] }, ["price-cards"]), /takes out oldOne/);
  assert.match(registrationProblem(definitions, { added: [], removed: ["  oldOne,"] }, ["price-cards"]), /take a line out/);
  for (const line of ['import { x } from "../../worker/config.ts";', 'import { x } from "./other/definition.ts";', "fetch(1);", "  ...steal(),", "export const x = 1;"]) assert.match(registrationProblem(definitions, { added: [line], removed: [] }, ["price-cards"]), /only add its own section/, line);
});

test("a stale generated file, a picture nothing uses and a page that breaks the content rules fail the check", () => {
  assert.match(whole(undefined, () => "docs/BLOCKS.md is out of date")[0].reason, /out of date/);
  assert.match(whole(({ write }) => write("public/images/desk.webp", webp()))[0].reason, /nothing in src\/ uses it|alt/i);
  assert.ok(whole(({ write }) => write("src/content/pages/home.json", "{")).some((problem) => /not valid JSON/.test(problem.reason)));
});

test("on a build's branch both scope checks use this fence, and big-ask-scope has nothing to say on any other", () => {
  const env = (ref) => ({ GITHUB_BASE_REF: "main", GITHUB_HEAD_REF: ref });
  for (const ref of ["build/ask-7", "Build/x"]) for (const argv of [["--ci"], ["--ci", "--big-ask"]]) assert.equal(parseArgs(argv, env(ref)).bigAsk, true);
  assert.equal(parseArgs(["--ci"], env("change/hours")).bigAsk, undefined);
  assert.match(parseArgs(["--ci", "--big-ask"], env("feat/x")).skip, /not a build's branch/);
  assert.match(parseArgs(["--ci", "--big-ask"], {}).skip, /not a pull request/i);
  const out = [];
  const code = judged(({ write }) => write("worker/index.ts", "x"), (git) => scopeMain({ argv: ["--big-ask", "--base", "main", "--head", "HEAD"], env: {}, git, out: (line) => out.push(line) }));
  assert.equal(code, 1);
  assert.match(out.join("\n"), /worker\/index\.ts: a build may not touch this file\n.*FAIL/);
});

test("the proposed workflows keep the key, the right to push and the build's own code apart", () => {
  const read = (name) => readFileSync(new URL(`../docs/proposals/big-ask-files/${name}`, import.meta.url), "utf8");
  const jobs = (text) => Object.fromEntries(text.split(/^jobs:$/m)[1].split(/^ {2}(?=[a-z-]+:$)/m).slice(1).map((job) => [job.slice(0, job.indexOf(":")), job]));
  const build = jobs(read("big-ask.yml.proposed"));
  assert.deepEqual(Object.keys(build), ["begin", "write", "generate", "publish", "failed"]);
  const withKey = Object.keys(build).filter((name) => build[name].includes("secrets."));
  const canPush = Object.keys(build).filter((name) => build[name].includes("contents: write"));
  const runsBuild = Object.keys(build).filter((name) => /npm (?:ci|run)/.test(build[name]));
  assert.deepEqual([withKey, canPush, runsBuild], [["write"], ["publish"], ["generate"]]);
  for (const condition of ["vars.BIG_ASKS == 'on'", "github.event.label.name == 'big-ask'", "github.event.sender.login == vars.EDITOR_BOT_LOGIN", "github.event.issue.user.login == vars.EDITOR_BOT_LOGIN"]) assert.ok(build.begin.includes(condition), condition);
  assert.match(build.publish, /big-ask-scope\.mjs[\s\S]*git push/, "the fence is checked before anything is pushed");
  const review = jobs(read("design-review.yml.proposed"));
  assert.ok(!review.pictures.includes("secrets.") && review["design-review"].includes("secrets."));
  assert.doesNotMatch(review["design-review"], /npm |contents: write/);
  for (const name of ["big-ask.yml.proposed", "design-review.yml.proposed"]) {
    const text = read(name);
    // Text from the issue or the pull request never becomes part of a command or of the prompt.
    assert.doesNotMatch(text, /\$\{\{[^}]*(?:issue\.(?:title|body)|pull_request\.(?:title|body)|comment)/);
    for (const [, line] of text.matchAll(/^\s+run: (.*)$/gm)) assert.doesNotMatch(line, /\$\{\{/);
  }
  assert.match(read("ci.yml.proposed"), /^ {2}big-ask-scope:\n {4}runs-on/m);
});

const PROPOSALS = new URL("../docs/proposals/big-ask-files/", import.meta.url);

test("every proposed workflow can be copied in as it is: nothing left to fill in, and each action pinned to a commit with its version beside it", () => {
  const names = readdirSync(PROPOSALS).filter((name) => name.endsWith(".proposed"));
  assert.deepEqual(names.sort(), ["big-ask-ready.yml.proposed", "big-ask.yml.proposed", "ci.yml.proposed", "design-review.yml.proposed"]);
  for (const name of names) {
    const text = readFileSync(new URL(name, PROPOSALS), "utf8");
    // ci.yml's own comment names the site's `[[placeholder]]` marker; that is the word, not a gap.
    assert.ok(!text.replaceAll("[[placeholder]]", "").includes("[["), name);
    for (const line of text.split("\n").filter((entry) => /^\s*(?:- )?uses:/.test(entry))) assert.match(line, /uses: [\w./-]+@[0-9a-f]{40} # v\d+(?:\.\d+)*$/, `${name}: ${line.trim()}`);
  }
});

test("big-ask-ready proves the setup: each thing wrong fails with one line that names it, and no value is ever printed", () => {
  const read = (name) => readFileSync(new URL(name, PROPOSALS), "utf8");
  const text = read("big-ask-ready.yml.proposed");
  assert.match(text, /^on:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n/m);
  assert.match(text, /^permissions: \{\}\n\njobs:\n {2}big-ask-ready:\n {4}name: big-ask-ready\n {4}if: vars\.BIG_ASKS == 'on'\n/m, "the check's name is the one the site editor reads, and it is skipped while builds are switched off");
  assert.deepEqual([...text.matchAll(/^ {4}permissions:\n((?: {6}.*\n)+)/gm)].map(([, body]) => body), ["      contents: read\n"]);
  assert.deepEqual([...text.matchAll(/uses: ([\w./-]+)@/g)].map(([, action]) => action), ["actions/checkout"]);
  assert.match(text, /persist-credentials: false\n {10}sparse-checkout: site\.config\.ts\n {10}sparse-checkout-cone-mode: false\n/);
  // The model that is proved is the one that builds and the one that reviews.
  const [proved, ...more] = [...text.matchAll(/"model":"([^"]+)"/g)].map(([, model]) => model);
  assert.deepEqual(more, []);
  for (const name of ["big-ask.yml.proposed", "design-review.yml.proposed"]) assert.deepEqual([...read(name).matchAll(/--model (\S+)/g)].map(([, model]) => model), [proved], name);
  const scripts = [...text.matchAll(/^ {8}run: \|\n((?: {10}.*\n)+)/gm)].map(([, body]) => body.replace(/^ {10}/gm, ""));
  assert.equal(scripts.length, 4);
  for (const script of scripts) assert.doesNotMatch(script, /\$\{\{/);

  const dir = mkdtempSync(join(tmpdir(), "big-ask-ready-"));
  try {
    writeFileSync(join(dir, "site.config.ts"), 'export const siteConfig = { editor: { github: {\n      botLogin: "example-bot[bot]" as string | null,\n} } };\n');
    // Stands in for curl: answers with $CODE when the key came in through the pipe and the message is the one meant.
    writeFileSync(join(dir, "curl"), `#!/bin/bash
read -r line
[ "$line" = "x-api-key: sk-secret" ] || exit 9
case "$*" in *sk-secret*) exit 9;; esac
case "$*" in *'--data {"model":"${proved}","max_tokens":1,"messages":[{"role":"user","content":"hi"}]} https://api.anthropic.com/v1/messages') ;; *) exit 9;; esac
printf %s "$CODE"
[ "$CODE" != "000" ]
`);
    chmodSync(join(dir, "curl"), 0o755);
    /** Runs the steps as GitHub does, in order, until one fails. */
    const run = (over) => {
      const env = { PATH: `${dir}:${process.env.PATH}`, EDITOR_BOT_LOGIN: "example-bot[bot]", KEY: "sk-secret", CODE: "200", ...over };
      let out = "";
      for (const script of scripts) {
        const done = spawnSync("bash", ["-e", "-c", script], { cwd: dir, env, encoding: "utf8" });
        out += done.stdout + done.stderr;
        if (done.status !== 0) return { ok: false, out };
      }
      return { ok: true, out };
    };
    assert.deepEqual(run({}), { ok: true, out: "" });
    const other = "The repository variable EDITOR_BOT_LOGIN must equal editor.github.botLogin in site.config.ts.";
    const refused = (code) => `A test message with the repository secret ANTHROPIC_API_KEY failed: Anthropic answered ${code} (000 means no answer). Check the key, its workspace's credit and limits, and that it may use the builds' model.`;
    for (const [over, line] of [
      [{ EDITOR_BOT_LOGIN: "" }, "The repository variable EDITOR_BOT_LOGIN is not set."],
      [{ EDITOR_BOT_LOGIN: "example-bot" }, other],
      [{ EDITOR_BOT_LOGIN: "other-bot[bot]" }, other],
      [{ EDITOR_BOT_LOGIN: ".*" }, other],
      [{ KEY: "" }, "The repository secret ANTHROPIC_API_KEY is not set."],
      [{ CODE: "400" }, refused("400")],
      [{ CODE: "401" }, refused("401")],
      [{ CODE: "000" }, refused("000")],
    ]) assert.deepEqual(run(over), { ok: false, out: `${line}\n` });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
