import assert from "node:assert/strict";
import { test } from "node:test";
import { ANTHROPIC_URL, ANTHROPIC_VERSION, ASK_LIMITS } from "./edit-mode/ask/contract.ts";
import { askBody, callAsk, demoTools, parseAnswer } from "./edit-mode/ask/provider.ts";
import { anthropicReply, toolReply } from "./edit-mode-rig.ts";

const input = { apiKey: "sk-test-key", model: "claude-haiku-5-5" as const, system: "SYSTEM", user: "USER", tools: demoTools(["f1", "f2"]) };

test("the request body: model, caps, cached system, the demo's three strict tools, auto tool choice, low effort, no sampling or thinking", () => {
  const body = askBody(input);
  assert.equal(body.model, "claude-haiku-5-5");
  assert.equal(body.max_tokens, ASK_LIMITS.maxOutputTokens);
  assert.deepEqual(body.system, [{ type: "text", text: "SYSTEM", cache_control: { type: "ephemeral" } }]);
  assert.deepEqual(body.tool_choice, { type: "auto", disable_parallel_tool_use: true });
  assert.deepEqual(body.output_config, { effort: "low" });
  assert.deepEqual(body.messages, [{ role: "user", content: "USER" }]);
  for (const forbidden of ["temperature", "top_p", "top_k", "thinking"]) assert.equal(forbidden in body, false, forbidden);
  const tools = body.tools as { name: string; strict: boolean; input_schema: Record<string, unknown> }[];
  assert.deepEqual(tools.map((tool) => tool.name), ["change_text", "ask_owner", "cannot_do_here"]);
  for (const tool of tools) {
    assert.equal(tool.strict, true);
    assert.equal(tool.input_schema.additionalProperties, false);
    assert.ok(Array.isArray(tool.input_schema.required));
  }
  const changes = (tools[0].input_schema.properties as { changes: { items: Record<string, unknown> } }).changes;
  assert.deepEqual(changes.items.required, ["field", "text"]);
  assert.equal(changes.items.additionalProperties, false);
  assert.deepEqual((changes.items.properties as { field: unknown }).field, { type: "string", enum: ["f1", "f2"], description: "The id of the field." });
  assert.doesNotMatch(JSON.stringify(tools), /minLength|maxLength|maxItems|minItems|minimum|maximum/);
});

test("an owner's ask may be answered with several calls, read in order; a plan must be answered with calls", async () => {
  assert.deepEqual(askBody({ ...input, several: true }).tool_choice, { type: "auto" });
  assert.deepEqual(askBody({ ...input, several: true, mustCall: true }).tool_choice, { type: "any" });
  const calls = [{ type: "tool_use", id: "a", name: "button", input: { x: 1 } }, { type: "text", text: "And then" }, { type: "tool_use", id: "b", name: "section", input: {} }];
  const read = parseAnswer(await anthropicReply(calls, "tool_use").json(), true);
  assert.deepEqual(read.kind === "tools" ? read.calls : null, [{ name: "button", input: { x: 1 } }, { name: "section", input: {} }]);
  // A reply cut off at its limit may be missing a step, so none of it is used.
  assert.equal(parseAnswer(await anthropicReply(calls, "max_tokens").json(), true).kind, "unusable");
  assert.equal(parseAnswer(await anthropicReply([{ type: "text", text: "Sure" }], "end_turn").json(), true).kind, "unusable");
});

test("one POST with the key and version headers, and a timeout signal", async () => {
  const seen: { url: string; init: RequestInit }[] = [];
  const result = await callAsk({ ...input, fetch: (async (url: string, init: RequestInit) => (seen.push({ url, init }), toolReply("ask_owner", { question: "Which days?" }))) as unknown as typeof fetch });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, ANTHROPIC_URL);
  assert.equal(seen[0].init.method, "POST");
  assert.deepEqual(seen[0].init.headers, { "x-api-key": "sk-test-key", "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" });
  assert.ok(seen[0].init.signal instanceof AbortSignal);
  assert.deepEqual(result, { kind: "tool", name: "ask_owner", input: { question: "Which days?" }, usage: { input: 1200, output: 60, cacheWrite: 0, cacheRead: 0 } });
});

test("a thrown fetch and a non-200 reply are no answer; a 200 that cannot be read was billed, so it is unusable", async () => {
  assert.deepEqual(await callAsk({ ...input, fetch: (async () => { throw new Error("offline"); }) as typeof fetch }), { kind: "no-answer", status: 0, reason: "network" });
  assert.deepEqual(await callAsk({ ...input, fetch: (async () => new Response("{}", { status: 500 })) as typeof fetch }), { kind: "no-answer", status: 500, reason: "http" });
  assert.deepEqual(await callAsk({ ...input, fetch: (async () => new Response("not json")) as typeof fetch }), { kind: "unusable", usage: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 } });
});

test("a reply is one tool call or unusable, with its usage either way", async () => {
  const tool = { type: "tool_use", id: "t1", name: "change_text", input: { changes: [] } };
  assert.equal(parseAnswer(await anthropicReply([tool], "tool_use").json()).kind, "tool");
  assert.equal(parseAnswer(await anthropicReply([tool], "end_turn").json()).kind, "tool");
  const unusable = [
    parseAnswer(await anthropicReply([{ type: "text", text: "Sure" }], "end_turn").json()),
    parseAnswer(await anthropicReply([tool, { ...tool, id: "t2" }], "tool_use").json()),
    parseAnswer(await anthropicReply([tool], "max_tokens").json()),
    parseAnswer(await anthropicReply([tool], "refusal").json()),
    parseAnswer(null),
  ];
  for (const answer of unusable) assert.equal(answer.kind, "unusable");
  assert.deepEqual(unusable[0].kind === "unusable" ? unusable[0].usage : null, { input: 1200, output: 60, cacheWrite: 0, cacheRead: 0 });
  const cached = parseAnswer({ content: [tool], stop_reason: "tool_use", usage: { input_tokens: 5, output_tokens: 6, cache_creation_input_tokens: 7, cache_read_input_tokens: 8 } });
  assert.deepEqual(cached.kind === "tool" ? cached.usage : null, { input: 5, output: 6, cacheWrite: 7, cacheRead: 8 });
  const bare = parseAnswer({ content: [tool], stop_reason: "tool_use" });
  assert.deepEqual(bare.kind === "tool" ? bare.usage : null, { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 });
});

const failWith = (caught: unknown) => callAsk({ ...input, fetch: (async () => { throw caught; }) as typeof fetch });
const named = (name: string, message = "x") => Object.assign(new Error(message), { name });

test("a no-answer carries one fixed reason word, never the error's text", async () => {
  assert.deepEqual(await failWith(named("TimeoutError")), { kind: "no-answer", status: 0, reason: "timeout" });
  assert.deepEqual(await failWith(named("AbortError")), { kind: "no-answer", status: 0, reason: "timeout" });
  assert.deepEqual(await failWith(new TypeError("Invalid header value.")), { kind: "no-answer", status: 0, reason: "request" });
  assert.deepEqual(await failWith(new Error("Too many subrequests by single Worker invocation.")), { kind: "no-answer", status: 0, reason: "limit" });
  assert.deepEqual(await failWith(new Error("Too many API requests by single Worker invocation.")), { kind: "no-answer", status: 0, reason: "limit" });
  assert.deepEqual(await failWith(new Error("sk-secret offline")), { kind: "no-answer", status: 0, reason: "network" });
});

test("a refusal's reason is the API's error type only when it is a short word", async () => {
  const refuse = (type: string) => callAsk({ ...input, fetch: (async () => new Response(JSON.stringify({ error: { type, message: "bad key sk-secret" } }), { status: 401 })) as typeof fetch });
  assert.deepEqual(await refuse("authentication_error"), { kind: "no-answer", status: 401, reason: "authentication_error" });
  assert.deepEqual(await refuse("Has Spaces And sk-secret"), { kind: "no-answer", status: 401, reason: "http" });
});

test("the refusals that need a person each have a word of their own, and the log never holds the API's text", async () => {
  const refuse = async (status: number, error: unknown): Promise<unknown> => {
    const result = await callAsk({ ...input, fetch: (async () => new Response(JSON.stringify({ type: "error", error }), { status })) as typeof fetch });
    assert.ok(result.kind === "no-answer" && result.status === status);
    return result.reason;
  };
  const invalid = (message: unknown): Promise<unknown> => refuse(400, { type: "invalid_request_error", message });
  assert.equal(await invalid("You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC."), "spend_limit_workspace");
  assert.equal(await invalid("You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC."), "spend_limit_organization");
  assert.equal(await refuse(429, { type: "rate_limit_error", message: "sk-secret", details: { error_code: "enforced_spend_limit_reached" } }), "spend_limit_tier");
  assert.equal(await invalid("Schema is too complex for compilation. Simplify the tools."), "schema_too_complex");
  assert.equal(await invalid('tool_choice: type "tool" and "any" are not supported for this model.'), "tool_choice_refused");
  assert.equal(await refuse(402, { type: "billing_error", message: "Pay sk-secret" }), "billing");
  assert.equal(await refuse(402, {}), "billing");
  // Only a message that opens with the documented words counts: one that quotes them, as a reply about what the owner typed could, does not.
  for (const other of ["messages.0: \"Schema is too complex for compilation.\" sk-secret", "Your credit balance is too low", 7, null, undefined]) assert.equal(await invalid(other), "invalid_request_error", String(other));
  assert.equal(await refuse(429, { type: "rate_limit_error", message: "Slow down", details: "enforced_spend_limit_reached" }), "rate_limit_error");
  assert.equal(await refuse(500, "sk-secret"), "http");
});

test("the key is trimmed before it is sent", async () => {
  let sent: unknown;
  await callAsk({ ...input, apiKey: "  sk-test\n", fetch: (async (_url: string, init: RequestInit) => (sent = (init.headers as Record<string, string>)["x-api-key"], toolReply("ask_owner", { question: "Q" }))) as unknown as typeof fetch });
  assert.equal(sent, "sk-test");
});
