// A reply's calls run against a draft as the ask box runs them (outline, map, steps, one step of history), without the box itself: for the tests of
// what each step does. The words the AI would have sent are the test's own.
import assert from "node:assert/strict";
import type { AskMarks } from "./edit-mode/ask/about.ts";
import type { LeftPart } from "./edit-mode/ask/contract.ts";
import { buildContext, offerOf, type AskMap } from "./edit-mode/ask/context.ts";
import { readCalls, runSteps, saidBack, stepLine, type Call, type Run } from "./edit-mode/ask/steps.ts";
import { askTools, wholeInput } from "./edit-mode/ask/tools.ts";
import type { PlanOutline } from "./edit-mode/drafts.ts";
import type { TestEditor } from "./test-support.ts";

let asks = 0;
export const OWNER = { email: "owner@example.test" };

export interface Ran {
  run: Run;
  lines: string[];
  left: LeftPart[];
  question?: string;
  back: boolean;
  step: string | null;
  map: AskMap;
}

export interface Asked {
  page?: string;
  block?: number | string | null;
  tapped?: string;
  said?: string;
  last?: AskMap["last"];
  plan?: boolean;
}

export const outlineOf = async (t: TestEditor): Promise<PlanOutline> => {
  const { data } = await t.editor.planOutline(OWNER);
  assert.ok(data);
  return data;
};

/** Runs the calls `calls` makes from the map of this request, as one ask. */
export async function runCalls(t: TestEditor, calls: (map: AskMap, outline: PlanOutline) => [string, Record<string, unknown>][], asked: Asked = {}): Promise<Ran> {
  const outline = await outlineOf(t);
  const page = asked.page ?? "/";
  const { map } = buildContext({ outline, choices: (await t.editor.editSections()).data ?? [], page, block: asked.block ?? null, ...(asked.tapped === undefined ? {} : { tapped: asked.tapped }), ...(asked.plan ? { plan: [page] } : {}) });
  map.last = asked.last ?? null;
  const tools = askTools(offerOf(outline, false), asked.plan);
  const made: Call[] = calls(map, outline).map(([name, input]) => ({ name, input: wholeInput(tools, name, input) ?? input }));
  const read = readCalls(made, tools, map, asked.said ?? "");
  const applied = await t.editor.planApply(
    OWNER,
    async (ops) => {
      const run = await runSteps(ops, OWNER, read.steps, outline);
      return { landed: run.count, value: run };
    },
    { id: `message-${(asks += 1)}`, after: null, said: ({ value, label }) => ({ said: label, did: value.landed }), again: () => assert.fail("made before") },
  );
  assert.ok(applied.data, applied.text);
  return { run: applied.data.value, lines: read.steps.map((step) => stepLine(step, outline.site.today)), left: [...read.left, ...applied.data.value.left], question: read.question, back: saidBack(read.steps, map), step: applied.data.step, map };
}

export const marksOf = (t: TestEditor): Promise<AskMarks> => t.editor.askMarks(OWNER);

/** An id of the map by what the thing is called. */
export const idOf = <V extends object>(among: Map<string, V>, is: (value: V) => boolean): string => {
  const found = [...among].find(([, value]) => is(value));
  assert.ok(found, "no such id");
  return found[0];
};

/** What a page's blocks hold once the draft is published: the file as the change writes it. */
export async function publishedPage(t: TestEditor, file: string): Promise<{ blocks: { type: string; variant?: string; hidden?: boolean; content: Record<string, unknown> }[] }> {
  t.kv.resetRequest();
  const review = await t.editor.editReview(OWNER);
  assert.ok(!review.isError && review.data && "proposal" in review.data, review.text);
  t.kv.resetRequest();
  const sent = await t.editor.publish(review.data.proposal, "Yes", OWNER);
  assert.ok(!sent.isError, sent.text);
  const pull = t.github.pulls.at(-1);
  assert.ok(pull);
  t.github.merge(pull.number);
  return JSON.parse(String(t.github.filesOn("main")[`src/content/pages/${file}`]));
}
