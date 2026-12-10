// The one call to the AI (design A3): a plain `fetch` to the Messages API, no SDK. No tool results go back and nothing loops, so
// one ask is one billed request. The key, the request body and every word in it are never logged.
import { isObject } from "../../json.ts";
import { ANTHROPIC_URL, ANTHROPIC_VERSION, ASK_LIMITS, ASK_TOOLS, type AskModel } from "./contract.ts";
import type { TokenCounts } from "./meter.ts";

export interface ProviderInput {
  apiKey: string;
  model: AskModel;
  system: string;
  user: string;
  /** The field ids offered in this ask (f1, f2, ...): the only values `change_text` may name. */
  fieldIds: string[];
  fetch?: typeof fetch;
}

/** No answer at all (network, timeout, a non-200 reply): the credit is given back. */
export type ProviderResult =
  | { kind: "no-answer"; status: number }
  | { kind: "tool"; name: string; input: unknown; usage: TokenCounts }
  | { kind: "unusable"; usage: TokenCounts };

/** Strict tool schemas use a subset of JSON Schema: no lengths or counts. The Worker enforces those. */
export function askTools(fieldIds: string[]): unknown[] {
  return [
    {
      name: ASK_TOOLS.change,
      description: "Change the words of one or more of the offered fields. Use it when the owner's ask can be done by rewording the offered fields. Give the complete new text of each field you change.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          changes: {
            type: "array",
            description: "One entry per field to change.",
            items: {
              type: "object",
              properties: { field: { type: "string", enum: fieldIds, description: "The id of the field." }, text: { type: "string", description: "The complete new text, or for a photo the new description of it." } },
              required: ["field", "text"],
              additionalProperties: false,
            },
          },
        },
        required: ["changes"],
        additionalProperties: false,
      },
    },
    {
      name: ASK_TOOLS.question,
      description: "Ask the owner one short question. Use it only when a detail you need is missing and you must not guess it, such as a date, a time or a price.",
      strict: true,
      input_schema: { type: "object", properties: { question: { type: "string", description: "One short question in plain words." } }, required: ["question"], additionalProperties: false },
    },
    {
      name: ASK_TOOLS.cannot,
      description: "Say that the ask needs something this tool cannot do: adding, moving or removing sections or list items, new pages, links, swapping photos, settings, or other pages.",
      strict: true,
      input_schema: { type: "object", properties: { reason: { type: "string", description: "One short sentence in plain words saying what is needed." } }, required: ["reason"], additionalProperties: false },
    },
  ];
}

/** The request body: no sampling parameters and no thinking setting (the API version refuses the first, and the model's default is fine). */
export function askBody(input: Pick<ProviderInput, "model" | "system" | "user" | "fieldIds">): Record<string, unknown> {
  return {
    model: input.model,
    max_tokens: ASK_LIMITS.maxOutputTokens,
    system: [{ type: "text", text: input.system, cache_control: { type: "ephemeral" } }],
    tools: askTools(input.fieldIds),
    tool_choice: { type: "auto", disable_parallel_tool_use: true },
    output_config: { effort: "low" },
    messages: [{ role: "user", content: input.user }],
  };
}

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

function usageOf(body: Record<string, unknown>): TokenCounts {
  const usage = isObject(body.usage) ? body.usage : {};
  return { input: count(usage.input_tokens), output: count(usage.output_tokens), cacheWrite: count(usage.cache_creation_input_tokens), cacheRead: count(usage.cache_read_input_tokens) };
}

/** Reads a 200 reply: exactly one tool call, or unusable. */
export function parseAnswer(body: unknown): Exclude<ProviderResult, { kind: "no-answer" }> {
  if (!isObject(body)) return { kind: "unusable", usage: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 } };
  const usage = usageOf(body);
  const blocks = Array.isArray(body.content) ? body.content : [];
  const calls = blocks.filter((block) => isObject(block) && block.type === "tool_use");
  const stopped = body.stop_reason === "tool_use" || body.stop_reason === "end_turn";
  const [call] = calls;
  if (calls.length !== 1 || !stopped || !isObject(call) || typeof call.name !== "string") return { kind: "unusable", usage };
  return { kind: "tool", name: call.name, input: call.input, usage };
}

export async function callAsk(input: ProviderInput): Promise<ProviderResult> {
  const doFetch = input.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(ANTHROPIC_URL, {
      method: "POST",
      headers: { "x-api-key": input.apiKey, "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" },
      body: JSON.stringify(askBody(input)),
      signal: AbortSignal.timeout(ASK_LIMITS.timeoutMs),
    });
  } catch {
    return { kind: "no-answer", status: 0 };
  }
  if (response.status !== 200) return { kind: "no-answer", status: response.status };
  // A 200 was billed even when its body cannot be read in time: it counts as an answer that cannot be used, never a refund.
  try {
    return parseAnswer(await response.json());
  } catch {
    return { kind: "unusable", usage: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 } };
  }
}
