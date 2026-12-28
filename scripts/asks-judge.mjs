// `npm run asks:judge -- --model haiku`: feeds each answer in tests/asks/answers/<model>/ to the real ask service as the AI's reply, runs that
// case's check (tests/asks/checks.ts) on what the site would then be, and prints a table. An
// answer the real API could not return (a strict tool's input off its schema) is `redo`: gather it again. Exit 1 when a case fails or is to redo. `-- --only 13,31s` judges
// some; `-- --missing` also counts the cases of the corpus with no answer as failures. No key and no network.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { arg, quietly } from "./asks-cases.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

/** The tool calls in an answer file: a list, whatever a model wrote around it. */
export function readAnswer(text) {
  const from = text.indexOf("[");
  const to = text.lastIndexOf("]");
  if (from === -1 || to < from) throw new Error("holds no list of tool calls");
  const calls = JSON.parse(text.slice(from, to + 1));
  if (!Array.isArray(calls) || !calls.every((call) => typeof call?.name === "string" && "input" in call)) throw new Error("is not a list of { name, input }");
  return calls;
}

export async function judgeFolder(folder, only) {
  const { readCorpus } = await import("../tests/asks/corpus.ts");
  const { impossible, judge, requestOf } = await import("../tests/asks/judge.ts");
  const rows = [];
  for (const entry of readCorpus()) {
    if (only !== undefined && !only.includes(entry.id)) continue;
    const path = join(folder, `${entry.id}.json`);
    if (!existsSync(path)) {
      rows.push({ id: entry.id, ask: entry.ask, state: "missing", problems: [] });
      continue;
    }
    try {
      const calls = readAnswer(readFileSync(path, "utf8"));
      const off = await quietly(async () => impossible((await requestOf(entry)).tools, calls));
      if (off !== null) {
        rows.push({ id: entry.id, ask: entry.ask, state: "redo", problems: [off] });
        continue;
      }
      const { problems, judged } = await quietly(() => judge(entry, calls));
      rows.push({ id: entry.id, ask: entry.ask, state: problems.length === 0 ? "pass" : "FAIL", problems, answer: judged.done ?? judged.answer });
    } catch (caught) {
      rows.push({ id: entry.id, ask: entry.ask, state: "FAIL", problems: [`the answer file ${caught instanceof Error ? caught.message : "could not be read"}`] });
    }
  }
  return rows;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const answers = join(root, "tests/asks/answers");
  const model = arg(args, "model") ?? "hand";
  const folder = join(answers, model);
  if (!existsSync(folder)) {
    console.error(`There are no answers in ${folder}. There are: ${existsSync(answers) ? readdirSync(answers).join(", ") : "none"}.`);
    process.exit(1);
  }
  const rows = await judgeFolder(folder, arg(args, "only")?.split(","));
  for (const { id, ask, state, problems, answer } of rows) {
    if (state === "missing" && !args.includes("--missing")) continue;
    console.log(`${state.padEnd(7)} ${id.padEnd(4)} ${ask.slice(0, 90)}`);
    for (const problem of problems) console.log(`             ${problem}`);
    if (state === "FAIL" && answer) console.log(`             The owner read: ${answer.message}${answer.lines ? ` ${answer.lines.join(" | ")}` : ""}`);
  }
  const count = (state) => rows.filter((row) => row.state === state).length;
  console.log(`${model}: ${count("pass")} passed, ${count("FAIL")} failed, ${count("redo")} to redo, ${count("missing")} with no answer.`);
  process.exit(count("FAIL") + count("redo") > 0 || (args.includes("--missing") && count("missing") > 0) ? 1 : 0);
}
