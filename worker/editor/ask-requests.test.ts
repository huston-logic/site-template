// Every request the Worker sends to the AI, held to what the API's documentation says it refuses (anthropic-rules.ts). A build once sent a
// choice of tool that its model does not take: every Build of a medium ask would have been refused, and a fake AI that takes anything said
// nothing. The requests here come out of the real routes, for each model a site may choose.
import assert from "node:assert/strict";
import { test } from "node:test";
import { refusalOf, requestProblems } from "./anthropic-rules.ts";
import { ASK_MODELS, type AskModel } from "./edit-mode/ask/contract.ts";
import { askBody, demoTools, type ProviderInput } from "./edit-mode/ask/provider.ts";
import { askTools } from "./edit-mode/ask/tools.ts";
import { accessToken, callOf, makeOwnerRig, RIG_SITE, toolsReply, userMessageOf, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";
import { JPEG } from "./uploads-test-support.ts";

const HOME = JSON.stringify({ path: "/", title: "Example Co", description: "A small shop that does things well.", status: "live", blocks: [{ type: "hero", content: { title: "Things done well", intro: "Come in and see what we make." } }] }) + "\n";

async function post(rig: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: { outcome?: string } }> {
  const response = await rig.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as { outcome?: string } };
}

type Sent = { model: string; tool_choice: { type: string; name?: string } };

/** The five requests an owner can cause, each through its own route, with every answer the fake AI gave. */
async function everyRequest(model: AskModel): Promise<{ what: string; sent: Sent; outcome: string | undefined }[]> {
  const rig = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": HOME }, { ai: { model, planModel: model }, strictKv: true });
  const added = await rig.t.store.add(JPEG, "front window.jpg");
  assert.ok(added.ok);
  const photo = added.upload.id;
  const seen: { what: string; sent: Sent; outcome: string | undefined }[] = [];
  const run = async (what: string, path: string, body: unknown): Promise<void> => {
    const { body: answer } = await post(rig, path, body);
    assert.equal(rig.requests.length, seen.length + 1, `${what} reached the AI once: ${JSON.stringify(answer)}`);
    seen.push({ what, sent: rig.requests[seen.length] as Sent, outcome: answer.outcome });
    rig.clock.advance(61_000);
  };
  rig.queue.push(() => toolsReply([callOf.size({ understood: ["You want it friendlier."], pages: ["/"], photos: [photo] })]));
  await run("ask", "/owner/edit/ask", { page: "/", block: null, ask: "make the whole site friendlier" });
  rig.queue.push(() => toolsReply([["set_announcement", { do: "put_up", text: "Open late on Friday.", last_day: "" }]]));
  await run("plan", "/owner/edit/ask/build", {});
  await run("suggest", "/owner/edit/ask/suggest", { page: "/", pointer: "/blocks/0/content/title", style: "shorter" });
  await run("describe", "/owner/edit/ask/describe", { uploads: [photo] });
  await run("tidy", "/owner/edit/ask/tidy", { notes: "Open late on 19 December, until 8 pm." });
  return seen;
}

for (const model of ASK_MODELS) {
  test(`every request an owner can cause is one the API takes, on ${model}`, async () => {
    const seen = await everyRequest(model);
    for (const { what, sent } of seen) {
      assert.equal(sent.model, model, what);
      assert.deepEqual(requestProblems(sent), [], what);
    }
    assert.deepEqual(seen.map(({ what, outcome }) => [what, outcome]), [["ask", "say-back"], ["plan", "done"], ["suggest", "options"], ["describe", "done"], ["tidy", "done"]]);
  });
}

const ALL = { menu: true, style: true, files: true, catalog: false };
const strictly = (tools: unknown[]): unknown[] => tools.map((tool) => ({ ...(tool as object), strict: true }));
const input = { system: "SYSTEM", user: "USER", tools: demoTools(["f1"]) };
const bodyFor = (model: string, more: Partial<ProviderInput> = {}): { tool_choice: unknown; user: string } => {
  const body = askBody({ ...input, model: model as AskModel, ...more });
  return { tool_choice: body.tool_choice, user: userMessageOf(body) };
};

test("a tool is forced only on a model that takes it; any other, one that is not known yet too, is told so at the end of the message", () => {
  const haiku = "claude-haiku-5-5";
  assert.deepEqual(bodyFor(haiku, { several: true, mustCall: true }), { tool_choice: { type: "any" }, user: "USER" });
  assert.deepEqual(bodyFor(haiku, { forceTool: "ask_owner" }), { tool_choice: { type: "tool", name: "ask_owner", disable_parallel_tool_use: true }, user: "USER" });
  for (const model of ["claude-sonnet-5-5", "claude-next-9"]) {
    assert.deepEqual(bodyFor(model, { several: true, mustCall: true }), { tool_choice: { type: "auto" }, user: "USER\nAnswer only with calls to your tools, and write no text." });
    assert.deepEqual(bodyFor(model, { forceTool: "ask_owner" }), { tool_choice: { type: "auto", disable_parallel_tool_use: true }, user: "USER\nAnswer only by calling the tool ask_owner, once, and write no text." });
  }
  // A call that forces nothing is sent as it was written: its system text says how to answer, and the owner's words stay last.
  for (const model of ASK_MODELS) assert.deepEqual(bodyFor(model, { several: true }), { tool_choice: { type: "auto" }, user: "USER" });
  // With pictures it ends the text, which comes before them.
  const pictures = askBody({ ...input, model: "claude-sonnet-5-5", forceTool: "ask_owner", images: ["AAAA"] }).messages as { content: { type: string; text?: string }[] }[];
  assert.deepEqual(pictures[0].content.map((block) => block.type), ["text", "image"]);
  assert.match(pictures[0].content[0].text ?? "", /^USER\nAnswer only by calling the tool ask_owner/);
});

test("the rules see what they are for, one broken request each", async () => {
  const good = askBody({ ...input, model: "claude-haiku-5-5" });
  const strict = (properties: object, more: object = {}) => ({ tools: [{ name: "t", strict: true, input_schema: { type: "object", properties, required: Object.keys(properties), additionalProperties: false, ...more } }] });
  assert.deepEqual(requestProblems(good), []);
  const broken: [string, object, RegExp][] = [
    ["any, on a model without it", { model: "claude-sonnet-5-5", tool_choice: { type: "any" } }, /^tool_choice: type "tool" and "any" are not supported for this model\.$/],
    ["a named tool, on a model without it", { model: "claude-sonnet-5-5", tool_choice: { type: "tool", name: "ask_owner" } }, /are not supported for this model/],
    ["a tool that is not there", { tool_choice: { type: "tool", name: "gone" } }, /"gone" is not one of the tools/],
    ["a model with no rules", { model: "claude-next-9" }, /no rules are written here/],
    ["a temperature", { temperature: 1 }, /temperature: Extra inputs/],
    ["a thinking budget", { thinking: { type: "enabled", budget_tokens: 2000 } }, /thinking\.type\.enabled/],
    ["thinking off the other model's way", { model: "claude-sonnet-5-5", thinking: { type: "disabled" } }, /thinking\.type\.disabled/],
    ["thinking off at the top effort", { thinking: { type: "disabled" }, output_config: { effort: "max" } }, /effort 'max' is not supported/],
    ["an effort that does not exist", { output_config: { effort: "tiny" } }, /output_config\.effort/],
    ["an answer already begun", { messages: [{ role: "user", content: "Hi" }, { role: "assistant", content: "{" }] }, /must end with a user message/],
    ["an empty message", { messages: [{ role: "user", content: " " }] }, /a message is empty/],
    ["a picture it does not read", { messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/heic", data: "AAAA" } }] }] }, /a picture the API does not read/],
    ["no room to answer", { max_tokens: 0 }, /max_tokens/],
    ["a length in a strict tool", strict({ a: { type: "string", maxLength: 5 } }), /tools\.t\.a: "maxLength" is not supported/],
    ["an open object, inside a list", strict({ a: { type: "array", items: { type: "object", properties: {} } } }), /tools\.t\.a\[\]: additionalProperties must be false/],
    ["two tools of one name", { tools: [...(good.tools as unknown[]), ...(good.tools as unknown[])] }, /must be unique/],
    ["too many strict tools", { tools: Array.from({ length: 21 }, (_, at) => ({ ...strict({}).tools[0], name: `t${at}` })) }, /21 strict, and at most 20/],
    ["the tools of an ask, strict: the set a live site was refused", { tools: strictly(askTools(ALL)) }, /^Schema is too complex for compilation\. \(19 strict tools with 82 keys;/],
    ["more keys than our cap, in few tools", { tools: strictly(askTools(ALL)).slice(0, 8) }, /too complex .*8 strict tools with 4[1-9] keys/],
  ];
  for (const [what, change, says] of broken) {
    const problems = requestProblems({ ...good, ...change });
    assert.equal(problems.length > 0 && problems.some((problem) => says.test(problem)), true, `${what}: ${JSON.stringify(problems)}`);
  }
  assert.equal(refusalOf(good), null);
  const refused = refusalOf({ ...good, model: "claude-sonnet-5-5", tool_choice: { type: "any" } });
  assert.equal(refused?.status, 400);
  assert.equal(((await refused?.json()) as { error: { type: string } }).error.type, "invalid_request_error");
});
