// `npm run test:asks`: runs the 30 sample asks (sample-list.ts) through the real ask service, once per model, against the real
// Anthropic API, and prints what each model got right and what it cost. Never part of CI. The site is the template's own pages on
// the editor's fake GitHub, so nothing real is written; only the asks and the page words go to the API.
// Without ANTHROPIC_API_KEY it sends nothing and exits 0. `--model <id>` runs one model.
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { FakeGitHub } from "../../fake-github.ts";
import { makeTestEditor, seedFiles } from "../../test-support.ts";
import { ASK_MODELS, type AskModel } from "./contract.ts";
import { createAsk } from "./service.ts";
import { fillPlaceholders, formatReport, judge, SAMPLE_ASKS, SAMPLE_PHOTO_PAGE, type ModelReport, type SampleAsk, type SampleRow } from "./sample-list.ts";

const OWNER = { email: "owner@example.test" };

/** The editor's seeded site with the template's own page files (placeholders filled with sample words) and the photo page. */
export function sampleSiteFiles(root = process.cwd()): Record<string, string> {
  const files = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => !path.startsWith("src/content/pages/")));
  const dir = `${root}/src/content/pages`;
  for (const name of readdirSync(dir)) if (name.endsWith(".json")) files[`src/content/pages/${name}`] = fillPlaceholders(readFileSync(`${dir}/${name}`, "utf8"));
  files["src/content/pages/our-shop.json"] = JSON.stringify(SAMPLE_PHOTO_PAGE, null, 2) + "\n";
  return files;
}

export interface RunOptions {
  model: AskModel;
  apiKey: string;
  fetch?: typeof fetch;
  samples?: readonly SampleAsk[];
  files?: Record<string, string>;
  onAsk?: (row: SampleRow) => void;
}

/** Where a sample asks on the site as it is today: its owner may have taken out the part it names (then the whole page is meant) or the page (then Home). */
function whereNow(sample: SampleAsk, files: Record<string, string>): { page: string; block: number | null } {
  const live = Object.values(files).flatMap((text) => {
    const page = text.startsWith("{") ? (JSON.parse(text) as { path?: string; status?: string; blocks?: { hidden?: boolean }[] }) : {};
    return page.path === sample.page && page.status === "live" ? [page] : [];
  })[0];
  if (live === undefined) return { page: "/", block: null };
  const part = sample.block === null ? undefined : live.blocks?.[sample.block];
  return { page: sample.page, block: part === undefined || part.hidden === true ? null : sample.block };
}

/** Every sample, one after another, each from a fresh draft and a minute later (the per-minute cap is the service's own). */
export async function runModel(options: RunOptions): Promise<ModelReport> {
  const samples = options.samples ?? SAMPLE_ASKS;
  const files = options.files ?? sampleSiteFiles();
  const t = makeTestEditor({ github: new FakeGitHub(files) });
  const clock = { at: t.now.value.getTime() };
  const ask = createAsk({
    editor: t.editor,
    kv: t.kv.asNamespace(),
    settings: { enabled: true, model: options.model, planModel: options.model, monthlyCredits: 1000, dailyCredits: 1000, bigAsks: { perMonth: 0, selfServe: false } },
    timeZone: "UTC",
    env: { ANTHROPIC_API_KEY: options.apiKey },
    ...(options.fetch ? { fetch: options.fetch } : {}),
    now: () => new Date(clock.at),
  });
  const rows: SampleRow[] = [];
  for (const sample of samples) {
    clock.at += 61_000;
    const { page, block } = whereNow(sample, files);
    const answer = await ask.ask(OWNER, { page, block, ask: sample.ask });
    const state = await t.editor.editState(OWNER, page);
    const draftText = (state.data?.draft.edits ?? []).map((edit) => JSON.stringify(edit.value)).join("\n");
    const row = judge(sample, answer.body.outcome, draftText);
    rows.push(row);
    options.onAsk?.(row);
    await t.editor.editDiscard(OWNER);
  }
  const usage = await ask.usage();
  return { model: options.model, rows, tokensIn: usage.tokensIn, tokensOut: usage.tokensOut, cacheRead: usage.cacheRead, cacheWrite: usage.cacheWrite, costMicros: usage.costMicros };
}

async function main(): Promise<void> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.log("No ANTHROPIC_API_KEY set: nothing was sent.");
    return;
  }
  const args = process.argv.slice(2);
  const at = args.indexOf("--model");
  const wanted = at === -1 ? null : args[at + 1];
  const models = wanted === null ? [...ASK_MODELS] : ASK_MODELS.filter((model) => model === wanted);
  if (models.length === 0) {
    console.log(`Unknown model ${JSON.stringify(wanted)}. The models are: ${ASK_MODELS.join(", ")}.`);
    process.exitCode = 1;
    return;
  }
  const files = sampleSiteFiles();
  const reports: ModelReport[] = [];
  for (const model of models) {
    process.stderr.write(`${model}: `);
    reports.push(await runModel({ model, apiKey, files, onAsk: () => void process.stderr.write(".") }));
    process.stderr.write("\n");
  }
  console.log(formatReport(reports));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
