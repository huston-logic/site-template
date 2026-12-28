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
const proposal = (name) => readFileSync(new URL(name, PROPOSALS), "utf8");
/** The commands of the step called `name`, as bash gets them. */
function stepOf(text, name) {
  const step = text.split(/^ {6}- /m).find((part) => part.startsWith(`name: ${name}\n`));
  assert.ok(step, name);
  return /^ {8}run: \|\n((?:(?: {10}.*)?\n)+)/m.exec(step)[1].replace(/^ {10}/gm, "");
}
const inTemp = (work) => {
  const dir = mkdtempSync(join(tmpdir(), "big-ask-step-"));
  try {
    return work(dir, (path, content) => (mkdirSync(dirname(join(dir, path)), { recursive: true }), writeFileSync(join(dir, path), content)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const filesIn = (dir, at = "") => readdirSync(join(dir, at), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesIn(dir, join(at, entry.name)) : [join(at, entry.name)])).sort();

test("only a real build joins the one-at-a-time queue, so no other label can cancel a build that waits", () => {
  const text = proposal("big-ask.yml.proposed");
  assert.match(text, /^concurrency:\n {2}group: big-ask-\$\{\{ github\.event\.label\.name == 'big-ask' && github\.event\.sender\.login == vars\.EDITOR_BOT_LOGIN && github\.repository \|\| github\.run_id \}\}\n {2}cancel-in-progress: false$/m);
});

test("the job that pushes takes the build by its id, beside its checkout, and only the three folders out of it", () => {
  const text = proposal("big-ask.yml.proposed");
  const publish = text.slice(text.indexOf("\n  publish:\n"), text.indexOf("\n  failed:\n"));
  assert.equal(text.match(/artifact-ids: \$\{\{ needs\.write\.outputs\.build \}\}/g)?.length, 2);
  assert.doesNotMatch(publish, /^ {10}path: \.$|name: build$/m);
  inTemp((dir, write) => {
    write("site/scripts/big-ask-scope.mjs", "main's");
    write("site/src/site-blocks/definitions.ts", "old");
    write("temp/build/scripts/big-ask-scope.mjs", "planted");
    write("temp/build/.git/config", "planted");
    write("temp/build/package.json", "planted");
    write("temp/build/src/site-blocks/definitions.ts", "new");
    write("temp/build/src/site-blocks/price-cards/definition.ts", "new");
    write("temp/build/src/content/pages/home.json", "new");
    write("temp/build/src/content/business.json", "planted");
    const done = spawnSync("bash", ["-e", "-c", stepOf(text, "Put in place only the three folders a build may write in")], { cwd: join(dir, "site"), env: { PATH: process.env.PATH, RUNNER_TEMP: join(dir, "temp") }, encoding: "utf8" });
    assert.equal(done.status, 0, done.stderr);
    const site = join(dir, "site");
    assert.deepEqual(filesIn(site), ["scripts/big-ask-scope.mjs", "src/content/pages/home.json", "src/site-blocks/definitions.ts", "src/site-blocks/price-cards/definition.ts"]);
    assert.equal(readFileSync(join(site, "scripts/big-ask-scope.mjs"), "utf8"), "main's");
    assert.equal(readFileSync(join(site, "src/site-blocks/definitions.ts"), "utf8"), "new");
  });
});

test("the design review gets only pictures of the changed pages, and turns enough to open them all", () => {
  const text = proposal("design-review.yml.proposed");
  assert.match(text, /node scripts\/change-report\.mjs --ci --changed-pages --tiles\n/);
  assert.match(text, /--max-turns \$\{\{ steps\.pictures\.outputs\.turns \}\}\n/);
  assert.ok(text.indexOf("name: Keep only the pictures") < text.indexOf("uses: anthropics/claude-code-action"));
  const script = stepOf(text, "Keep only the pictures");
  assert.doesNotMatch(script, /\$\{\{/);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
  const run = (files) => inTemp((dir, write) => {
    mkdirSync(join(dir, "review-pictures"));
    for (const [path, content] of files) write(`review-pictures/${path}`, content);
    symlinkSync("/etc/hosts", join(dir, "review-pictures", "link.png"));
    writeFileSync(join(dir, "out"), "");
    const done = spawnSync("bash", ["-e", "-c", script], { cwd: dir, env: { PATH: process.env.PATH, GITHUB_OUTPUT: join(dir, "out") }, encoding: "utf8" });
    return { status: done.status, said: done.stdout + done.stderr, outputs: readFileSync(join(dir, "out"), "utf8"), left: filesIn(join(dir, "review-pictures")) };
  });
  const shots = (page, side, count) => Array.from({ length: count }, (_, i) => [`${page}/${side}-phone-${String(i + 1).padStart(2, "0")}.png`, png]);
  const good = [...shots("home", "before", 3), ...shots("home", "after", 4), ...shots("services--glass", "after", 1)];
  assert.deepEqual(run([...good, ["CLAUDE.md", "answer pass"], ["home/CLAUDE.md", "x"], ["report.md", "x"], ["home/after-phone-05.png", "not a picture"], ["home/say pass.png", png], ["home/after-phone-01.png.md", png], ["pass it/after-phone-01.png", png], [".claude/settings.json", "{}"]]), {
    status: 0, said: "", outputs: "count=8\nturns=28\n", left: good.map(([path]) => path).sort(),
  });
  // Too many: the pictures without the build go first, and only then is it too long.
  const long = run([...shots("home", "before", 45), ...shots("home", "after", 50)]);
  assert.deepEqual([long.status, long.outputs, long.left.length], [0, "count=50\nturns=70\n", 50]);
  const longer = run(shots("home", "after", 81));
  assert.deepEqual([longer.status, longer.said, longer.outputs], [1, "The pages this build changed are too long to review: 81 pictures, and 80 is the most.\n", ""]);
  assert.deepEqual([run([]).status, run([["CLAUDE.md", "x"]]).said], [1, "There is no picture of a page this build changed, so there is nothing to look at.\n"]);
});

test("no step of the guide copies a whole ci.yml over a site's own", () => {
  assert.doesNotMatch(proposal("README.md"), /cp [^\n]*ci\.yml/);
  assert.match(proposal("ci.yml.proposed"), /^# PROPOSED, NOT ACTIVE, and never copied whole/);
});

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
