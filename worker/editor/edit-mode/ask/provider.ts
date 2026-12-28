// The one call to the AI (design A3): a plain `fetch` to the Messages API, no SDK. No tool results go back and nothing loops, so
// one ask is one billed request, however many tool calls its reply holds. The key, the request body and every word in it are never logged.
import { isObject } from "../../json.ts";
import { ANTHROPIC_URL, ANTHROPIC_VERSION, ASK_LIMITS, ASK_TOOLS, FORCED_TOOL_MODELS, type AskModel } from "./contract.ts";
import type { TokenCounts } from "./meter.ts";
import { thrownReason } from "../../fail-reason.ts";

export { thrownReason };

export interface ProviderInput {
  apiKey: string;
  model: AskModel;
  system: string;
  user: string;
  tools: unknown[];
  /** The reply may hold several tool calls, read in order (an owner's ask and its plan). Otherwise it holds exactly one. */
  several?: boolean;
  /** The reply must be tool calls (the plan). Forced where the model takes that; see `askBody`. */
  mustCall?: boolean;
  /** Pictures sent after the text: base64 WebP. */
  images?: string[];
  /** The most the answer may write; the plan call needs more than an ask. */
  maxTokens?: number;
  /** Makes this tool the only answer, forced in the same way. */
  forceTool?: string;
  /** How long to wait for the answer; a small ask's `ASK_LIMITS.timeoutMs` when absent. */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/**
 * No answer at all (network, timeout, a non-200 reply): the credit is given back. `reason` is one fixed word for the log:
 * "timeout", "limit" (the platform's call limit), "request" (the request could not be built or sent as written, such as a
 * key that cannot be a header), "network", the API's own error type ("authentication_error", "invalid_request_error", ...)
 * or "http".
 */
export type ProviderResult =
  | { kind: "no-answer"; status: number; reason: string }
  | { kind: "tool"; name: string; input: unknown; usage: TokenCounts }
  | { kind: "tools"; calls: { name: string; input: unknown }[]; usage: TokenCounts }
  | { kind: "unusable"; usage: TokenCounts };

/** The demo's three tools: rewording, one question, and saying it is more than the demo does. Strict schemas take no lengths or counts, so the Worker enforces those. */
export function demoTools(fieldIds: string[]): unknown[] {
  return [
    {
      name: ASK_TOOLS.change,
      description: "Change the words of one or more of the offered fields. Give the complete new text of each field you change.",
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
      description: "Say that the ask is more than rewording the offered fields.",
      strict: true,
      input_schema: { type: "object", properties: { reason: { type: "string", description: "One short sentence in plain words saying what is needed." } }, required: ["reason"], additionalProperties: false },
    },
  ];
}

/**
 * The request body, right for its model. A call that must be answered with a tool forces it only where the model takes that
 * (`FORCED_TOOL_MODELS`); on any other the message ends by saying so in words, and an answer in words is still one that cannot be used.
 * No sampling parameters and no thinking setting (the API version refuses the first, and the model's default is fine). What the API refuses is
 * written down in anthropic-rules.ts, and the tests hold every request to it.
 */
export function askBody(input: Omit<ProviderInput, "apiKey" | "fetch" | "timeoutMs">): Record<string, unknown> {
  const forced = input.forceTool ? { type: "tool", name: input.forceTool } : input.mustCall === true ? { type: "any" } : null;
  const takes = FORCED_TOOL_MODELS.includes(input.model);
  const inWords = input.forceTool ? `Answer only by calling the tool ${input.forceTool}, once, and write no text.` : "Answer only with calls to your tools, and write no text.";
  const text = forced === null || takes ? input.user : `${input.user}\n${inWords}`;
  const content = input.images && input.images.length > 0 ? [{ type: "text", text }, ...input.images.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/webp", data } }))] : text;
  return {
    model: input.model,
    max_tokens: input.maxTokens ?? ASK_LIMITS.maxOutputTokens,
    system: [{ type: "text", text: input.system, cache_control: { type: "ephemeral" } }],
    tools: input.tools,
    tool_choice: { ...(forced !== null && takes ? forced : { type: "auto" }), ...(input.several === true ? {} : { disable_parallel_tool_use: true }) },
    output_config: { effort: "low" },
    messages: [{ role: "user", content }],
  };
}

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

function usageOf(body: Record<string, unknown>): TokenCounts {
  const usage = isObject(body.usage) ? body.usage : {};
  return { input: count(usage.input_tokens), output: count(usage.output_tokens), cacheWrite: count(usage.cache_creation_input_tokens), cacheRead: count(usage.cache_read_input_tokens) };
}

/** Reads a 200 reply: its tool calls in order (`several`), or exactly one; anything else is unusable, a reply cut off at its limit too. */
export function parseAnswer(body: unknown, several = false): Exclude<ProviderResult, { kind: "no-answer" }> {
  if (!isObject(body)) return { kind: "unusable", usage: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 } };
  const usage = usageOf(body);
  const blocks = Array.isArray(body.content) ? body.content : [];
  const calls = blocks.filter((block) => isObject(block) && block.type === "tool_use");
  const stopped = body.stop_reason === "tool_use" || body.stop_reason === "end_turn";
  const [call] = calls;
  if (several) {
    const read = calls.flatMap((entry) => (isObject(entry) && typeof entry.name === "string" ? [{ name: entry.name, input: entry.input }] : []));
    return read.length === 0 || read.length !== calls.length || !stopped ? { kind: "unusable", usage } : { kind: "tools", calls: read, usage };
  }
  if (calls.length !== 1 || !stopped || !isObject(call) || typeof call.name !== "string") return { kind: "unusable", usage };
  return { kind: "tool", name: call.name, input: call.input, usage };
}

/** The API's own error type when it is a short word, else "http". The message is never read. */
async function refusedReason(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const type = isObject(body) && isObject(body.error) ? body.error.type : null;
    return typeof type === "string" && /^[a-z_]{1,40}$/.test(type) ? type : "http";
  } catch {
    return "http";
  }
}

export async function callAsk(input: ProviderInput): Promise<ProviderResult> {
  const doFetch = input.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(ANTHROPIC_URL, {
      method: "POST",
      headers: { "x-api-key": input.apiKey.trim(), "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" },
      body: JSON.stringify(askBody(input)),
      signal: AbortSignal.timeout(input.timeoutMs ?? ASK_LIMITS.timeoutMs),
    });
  } catch (caught) {
    return { kind: "no-answer", status: 0, reason: thrownReason(caught) };
  }
  if (response.status !== 200) return { kind: "no-answer", status: response.status, reason: await refusedReason(response) };
  // A 200 was billed even when its body cannot be read in time: it counts as an answer that cannot be used, never a refund.
  try {
    return parseAnswer(await response.json(), input.several === true);
  } catch {
    return { kind: "unusable", usage: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 } };
  }
}
