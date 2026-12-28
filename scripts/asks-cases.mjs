// `npm run asks:cases`: writes one file for each ask of the corpus (tests/asks/corpus.json) with the exact request the Worker would send for
// it, for a model to answer. A file stands alone: it says what to do, holds the system text, the message and the tools, and says how to
// write the answer. No key and no network. `-- --only 13,31s` writes some of them; `-- --out <folder>` writes them elsewhere.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

export const arg = (args, name) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};

/** Runs with the Worker's log lines kept off the screen. */
export async function quietly(work) {
  const { log } = console;
  console.log = () => {};
  try {
    return await work();
  } finally {
    console.log = log;
  }
}

const textOf = (content) => (typeof content === "string" ? content : (content.find((part) => part.type === "text")?.text ?? ""));

/** The file a model is given. */
export function caseFile(entry, request) {
  const pictures = Array.isArray(request.messages[0].content) ? request.messages[0].content.filter((part) => part.type === "image").length : 0;
  return [
    "You are the AI in this request. Answer it as the model named below would: read the system text, the message and the tools, then make the tool calls.",
    "Work only from this file. Open no other file and look nothing up.",
    "",
    "Write your answer as JSON and nothing else: a list of your tool calls, in order, each { \"name\": \"<tool>\", \"input\": { ... } }. Every key of a",
    "tool's input_schema is required, and no other key is allowed. Write [] only if you would call no tool.",
    ...(pictures > 0 ? ["", `(The real request also carries ${pictures} pictures, which this file cannot hold: go by the files' names.)`] : []),
    "",
    `===== MODEL =====\n${request.model}`,
    `===== SYSTEM =====\n${request.system.map((part) => part.text).join("\n")}`,
    `===== TOOLS =====\n${JSON.stringify(request.tools, null, 1)}`,
    `===== MESSAGE =====\n${textOf(request.messages[0].content)}`,
    "",
  ].join("\n");
}

export async function writeCases(out, only) {
  const { readCorpus } = await import("../tests/asks/corpus.ts");
  const { requestOf } = await import("../tests/asks/judge.ts");
  const cases = readCorpus().filter((entry) => only === undefined || only.includes(entry.id));
  mkdirSync(out, { recursive: true });
  const written = [];
  for (const entry of cases) {
    const request = await quietly(() => requestOf(entry));
    const path = join(out, `${entry.id}.txt`);
    writeFileSync(path, caseFile(entry, request));
    written.push({ id: entry.id, kind: entry.kind, model: request.model, path, chars: request.system[0].text.length + JSON.stringify(request.tools).length + textOf(request.messages[0].content).length });
  }
  writeFileSync(join(out, "index.json"), `${JSON.stringify(written, null, 2)}\n`);
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  // Only its own folder is emptied first, never one it was pointed at.
  if (arg(args, "out") === undefined) rmSync(join(root, "out-asks"), { recursive: true, force: true });
  const written = await writeCases(arg(args, "out") ?? join(root, "out-asks"), arg(args, "only")?.split(","));
  for (const { id, kind, model, path, chars } of written) console.log(`${id.padEnd(4)} ${kind.padEnd(5)} ${model.padEnd(17)} about ${Math.round(chars / 4).toLocaleString("en-US")} tokens  ${path}`);
  console.log(`${written.length} requests written. Put each answer in tests/asks/answers/<model>/<id>.json, then run: npm run asks:judge -- --model <model>`);
}
