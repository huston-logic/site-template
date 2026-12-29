// What the Messages API refuses in a request, as its documentation says it (API version 2026-10-21; read on 2026-12-28), for the tests: every
// request the Worker can build is held to it, and the fake AIs answer 400 where the real one does. It is written from the documentation and
// not from the request's own code (provider.ts), so the two cannot be wrong together. A new rule goes here, and every request is then checked.
import { TOOL_LIMITS, countTools } from "./edit-mode/ask/tools.ts";

interface ModelRules {
  /** `tool_choice` "any" and "tool" are accepted. */
  forced: boolean;
  /** The `thinking` type that turns thinking off, which the effort levels xhigh and max refuse. */
  thinkingOff: string;
}

const MODELS: Record<string, ModelRules> = {
  "claude-haiku-5-5": { forced: true, thinkingOff: "disabled" },
  "claude-sonnet-5-5": { forced: false, thinkingOff: "between_tools" },
};

const KEYS = ["model", "max_tokens", "system", "tools", "tool_choice", "output_config", "messages", "thinking", "metadata", "stop_sequences", "stream", "service_tier", "cache_control"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const MAX_OUTPUT = 128_000;
const PICTURES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
/** JSON Schema words a strict tool may not use. */
const NOT_STRICT = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "minItems", "maxItems", "uniqueItems", "nullable"];

/**
 * Our own cap on the strict tools of one request, and on their keys, counted at every depth. The API also refuses a set of strict tools whose shapes come
 * out too large when it compiles them, and does not say at what size: 18 tools with 79 keys were refused on a live site on 2026-12-28, inside
 * every limit it publishes, and about half as many had worked. A request that needs more than this sends its tools without `strict` (ask/tools.ts).
 */
export const STRICT_CAP = { tools: 9, keys: 40 } as const;

type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function schemaProblems(schema: unknown, at: string): string[] {
  if (!isJson(schema)) return [`${at}: not a schema`];
  const problems = NOT_STRICT.filter((word) => word in schema).map((word) => `${at}: "${word}" is not supported in a strict tool`);
  if (schema.type === "object") {
    if (schema.additionalProperties !== false) problems.push(`${at}: additionalProperties must be false`);
    problems.push(...Object.entries(isJson(schema.properties) ? schema.properties : {}).flatMap(([key, inner]) => schemaProblems(inner, `${at}.${key}`)));
  }
  if (schema.type === "array") problems.push(...schemaProblems(schema.items, `${at}[]`));
  return problems;
}

const keysIn = (schema: unknown): number =>
  !isJson(schema) ? 0 : schema.type === "array" ? keysIn(schema.items) : Object.values(isJson(schema.properties) ? schema.properties : {}).reduce<number>((sum, inner) => sum + 1 + keysIn(inner), 0);

function toolProblems(tools: readonly unknown[]): string[] {
  const problems: string[] = [];
  const names = new Set<unknown>();
  for (const tool of tools) {
    if (!isJson(tool)) {
      problems.push("tools: an entry is not a tool");
      continue;
    }
    if (typeof tool.name !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(tool.name)) problems.push(`tools: ${JSON.stringify(tool.name)} is not a tool name`);
    if (names.has(tool.name)) problems.push("tools: Tool names must be unique.");
    names.add(tool.name);
    if (!isJson(tool.input_schema) || tool.input_schema.type !== "object") problems.push(`tools.${tool.name}: input_schema must be an object`);
    else if (tool.strict === true) problems.push(...schemaProblems(tool.input_schema, `tools.${tool.name}`));
  }
  const strict = tools.filter((tool): tool is Json => isJson(tool) && tool.strict === true);
  const count = countTools(strict);
  for (const what of ["strict", "optional", "unions"] as const) if (count[what] > TOOL_LIMITS[what]) problems.push(`tools: ${count[what]} ${what}, and at most ${TOOL_LIMITS[what]} are allowed`);
  const keys = strict.reduce((sum, tool) => sum + keysIn(tool.input_schema), 0);
  if (strict.length > STRICT_CAP.tools || keys > STRICT_CAP.keys) problems.push(`Schema is too complex for compilation. (${strict.length} strict tools with ${keys} keys; our own cap is ${STRICT_CAP.tools} and ${STRICT_CAP.keys})`);
  return problems;
}

function messageProblems(messages: readonly unknown[]): string[] {
  const last = messages.at(-1);
  // An answer already begun ("prefill") is refused by both models.
  if (!isJson(last) || last.role !== "user") return ["messages: the conversation must end with a user message"];
  return messages.flatMap((message) => {
    const content = isJson(message) ? message.content : undefined;
    if (typeof content === "string") return content.trim() === "" ? ["messages: a message is empty"] : [];
    if (listOf(content).length === 0) return ["messages: a message is empty"];
    return listOf(content).flatMap((block) => {
      if (isJson(block) && block.type === "text") return typeof block.text === "string" && block.text.trim() !== "" ? [] : ["messages: a text block is empty"];
      const source = isJson(block) && block.type === "image" && isJson(block.source) ? block.source : {};
      return source.type === "base64" && PICTURES.includes(String(source.media_type)) && typeof source.data === "string" && source.data !== "" ? [] : ["messages: a picture the API does not read"];
    });
  });
}

/** What the API would refuse in a request body, in its own words where they are documented; empty when it would take it. */
export function requestProblems(body: unknown): string[] {
  if (!isJson(body)) return ["the body is not an object"];
  const rules = typeof body.model === "string" ? MODELS[body.model] : undefined;
  if (!rules) return [`model: no rules are written here for ${JSON.stringify(body.model)}`];
  const tools = listOf(body.tools);
  const choice = isJson(body.tool_choice) ? body.tool_choice : { type: "auto" };
  const effort = isJson(body.output_config) ? (body.output_config.effort ?? "medium") : "medium";
  const thinking = isJson(body.thinking) ? body.thinking.type : "adaptive";
  const cached = [...listOf(body.system), ...tools].filter((entry) => isJson(entry) && "cache_control" in entry).length;
  const problems: string[] = [];

  for (const key of Object.keys(body)) if (!KEYS.includes(key)) problems.push(`${key}: Extra inputs are not permitted`);
  if (!Number.isInteger(body.max_tokens) || Number(body.max_tokens) < 1 || Number(body.max_tokens) > MAX_OUTPUT) problems.push(`max_tokens: must be 1 to ${MAX_OUTPUT}`);
  if (!EFFORTS.includes(String(effort))) problems.push(`output_config.effort: must be one of ${EFFORTS.join(", ")}`);
  if (thinking !== "adaptive" && thinking !== rules.thinkingOff) problems.push(`"thinking.type.${String(thinking)}" is not supported for this model.`);
  if (thinking === rules.thinkingOff && ["xhigh", "max"].includes(String(effort))) problems.push(`output_config.effort '${String(effort)}' is not supported when thinking is disabled on this model.`);
  if (cached > 4) problems.push("cache_control: at most 4 blocks may have it");

  if (!["auto", "any", "tool", "none"].includes(String(choice.type))) problems.push(`tool_choice: unknown type ${JSON.stringify(choice.type)}`);
  if ((choice.type === "any" || choice.type === "tool") && !rules.forced) problems.push('tool_choice: type "tool" and "any" are not supported for this model.');
  if (choice.type === "tool" && !tools.some((tool) => isJson(tool) && tool.name === choice.name)) problems.push(`tool_choice: ${JSON.stringify(choice.name)} is not one of the tools`);
  if (choice.type !== "none" && body.tool_choice !== undefined && tools.length === 0) problems.push("tool_choice: may only be specified while providing tools");

  return [...problems, ...toolProblems(tools), ...messageProblems(listOf(body.messages))];
}

/** The API's 400 for a request it would refuse, or null: a fake AI answers this before its own reply. */
export function refusalOf(body: unknown): Response | null {
  const [problem] = requestProblems(body);
  return problem === undefined ? null : Response.json({ type: "error", error: { type: "invalid_request_error", message: problem } }, { status: 400 });
}
