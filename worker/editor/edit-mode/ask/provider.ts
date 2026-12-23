// The one call to the AI (design A3): a plain `fetch` to the Messages API, no SDK. No tool results go back and nothing loops, so
// one ask is one billed request. The key, the request body and every word in it are never logged.
import { isObject } from "../../json.ts";
import { ANTHROPIC_URL, ANTHROPIC_VERSION, ASK_LIMITS, ASK_SECTION_TOOLS, ASK_TOOLS, HOURS_TOOL, REACHES, SIZE_TOOL, SIZES, type AskModel } from "./contract.ts";
import type { TokenCounts } from "./meter.ts";
import { thrownReason } from "../../fail-reason.ts";

export { thrownReason };

/** The sections the ask may add (the pieces the editor offers): the enums of the section tools. */
export interface SectionTools {
  types: string[];
  variants: string[];
}

export interface ProviderInput {
  apiKey: string;
  model: AskModel;
  system: string;
  user: string;
  /** The field ids offered in this ask (f1, f2, ...): the only values `change_text` may name. */
  fieldIds: string[];
  /** When set, the add, move and remove section tools are offered too (Edit mode, build 4). */
  sections?: SectionTools;
  /** Replaces the ask's tools (a suggestion offers its own two). */
  tools?: unknown[];
  /** The size_up tool is offered with the others (build 9, A1). */
  size?: boolean;
  /** size_up also takes `price_change` (catalog editing is on, spec B1). */
  priceChange?: boolean;
  /** The special_hours tool is offered with the others (build 12). */
  hours?: boolean;
  /** Pictures sent after the text (the plan call): base64 WebP. */
  images?: string[];
  /** The most the answer may write; the plan call needs more than an ask. */
  maxTokens?: number;
  /** Makes this tool the only answer (the plan call). */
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
  | { kind: "unusable"; usage: TokenCounts };

/** Strict tool schemas use a subset of JSON Schema: no lengths or counts. The Worker enforces those. */
export function askTools(fieldIds: string[], sections?: SectionTools, size = false, priceChange = false, hours = false): unknown[] {
  const tools: unknown[] = [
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
      description: sections
        ? "Say that the ask needs something none of the other tools can do: adding or removing list items, new pages, links, swapping photos, settings, other pages, or a section that is not in the offered list."
        : "Say that the ask needs something this tool cannot do: adding, moving or removing sections or list items, new pages, links, swapping photos, settings, or other pages.",
      strict: true,
      input_schema: { type: "object", properties: { reason: { type: "string", description: "One short sentence in plain words saying what is needed." } }, required: ["reason"], additionalProperties: false },
    },
  ];
  const last = [...(size ? [sizeTool(priceChange)] : []), ...(hours ? [HOURS_TOOL_SCHEMA] : [])];
  if (!sections) return [...tools, ...last];
  const number = (description: string) => ({ type: "integer", description });
  return [
    ...tools,
    {
      name: ASK_SECTION_TOOLS.add,
      description: "Add one new section of an offered design to the page, after the numbered section. Its words start as an example the owner then edits.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          type: { type: "string", enum: sections.types, description: "The kind of section, from the offered list." },
          variant: { type: "string", enum: sections.variants, description: "The design of that kind, from the offered list." },
          after: number("The number of the section to add it after, as listed. 0 means the very top, which is never allowed."),
        },
        required: ["type", "variant", "after"],
        additionalProperties: false,
      },
    },
    {
      name: ASK_SECTION_TOOLS.move,
      description: "Move one section to another place on the page.",
      strict: true,
      input_schema: {
        type: "object",
        properties: { section: number("The number of the section to move, as listed."), to: number("The place it should end up in, counting from 1.") },
        required: ["section", "to"],
        additionalProperties: false,
      },
    },
    {
      name: ASK_SECTION_TOOLS.remove,
      description: "Remove one section from the page. The owner can take it back until they send their changes.",
      strict: true,
      input_schema: { type: "object", properties: { section: number("The number of the section to remove, as listed.") }, required: ["section"], additionalProperties: false },
    },
    ...last,
  ];
}

const HOURS_TOOL_SCHEMA = {
  name: HOURS_TOOL,
  description: "Set the days the business is closed or open at different hours than usual. Use it for certain days only, never for the hours of every week.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      from: { type: "string", description: "The first day, written YYYY-MM-DD." },
      to: { type: "string", description: "The last day, written YYYY-MM-DD. The same as from for one day." },
      closed: { type: "boolean", description: "true when the business is closed on those days, false when it opens at different hours." },
      opens: { type: ["string", "null"], description: "When closed is false: the opening time in 24-hour time, like 09:00. Null when closed, or when the owner did not say." },
      closes: { type: ["string", "null"], description: "When closed is false: the closing time in 24-hour time, like 14:00. Null when closed, or when the owner did not say." },
      announce: { type: "boolean", description: "true only when the owner asked to tell visitors, for example at the top of the site. false otherwise." },
    },
    required: ["from", "to", "closed", "opens", "closes", "announce"],
    additionalProperties: false,
  },
};

/** The one optional key of size_up, only while catalog editing is on: null unless the owner asked to raise or lower prices by a percent. */
const PRICE_CHANGE_SCHEMA = {
  type: ["object", "null"],
  description: "Only for medium, and only when the owner asked to raise or lower prices by a percent: the change to make. Null otherwise.",
  properties: {
    target: { type: "string", enum: ["choice", "base"], description: "choice: one option choice's price. base: every piece's base price." },
    group: { type: ["string", "null"], description: "choice only: the option group id from <catalog_prices>." },
    choice: { type: ["string", "null"], description: "choice only: the choice id from <catalog_prices>." },
    percent: { type: "number", description: "From -50 to 100; up is positive, down negative. Only a number the owner gave." },
    filter: { type: ["string", "null"], description: "base only: a filter id from <catalog_prices>, to change only pieces with one of its values; null for every piece." },
    value: { type: ["string", "null"], description: "base only: that filter's value id; null when filter is null." },
  },
  required: ["target", "group", "choice", "percent", "filter", "value"],
  additionalProperties: false,
};

function sizeTool(priceChange = false): unknown {
  return {
    name: SIZE_TOOL,
    description: "Say that the ask is not a small one: a medium ask the owner can have built after they say yes, or one that needs something Huston Logic has to build. Use it only when the other tools cannot do the whole ask.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        size: { type: "string", enum: [...SIZES], description: "medium, big or huston." },
        understood: { type: "array", description: "One to three short plain lines saying what you think the owner wants.", items: { type: "string" } },
        needs: { type: "string", description: "For big and huston: what would have to be built or set up. Empty for medium." },
        pages: { type: "array", description: "For medium: the paths of the pages involved, at most 5. Empty otherwise.", items: { type: "string" } },
        photos: { type: "array", description: "For medium: the ids of the owner's files to look at, at most 6. Empty otherwise.", items: { type: "string" } },
        huston_part: { type: "string", description: "For medium: a short phrase, with no full stop, for the part of the ask the allowed steps cannot do and only Huston Logic can, like \"Connecting your calendar\" or \"Taking payments\". It is shown as \"<phrase> needs a one-time setup with Huston Logic.\" Empty when there is none." },

        reach: { type: "string", enum: [...REACHES], description: "For medium: page when the ask is about the page the owner is on only, site when it touches other pages or the whole site. page otherwise." },
        ...(priceChange ? { price_change: PRICE_CHANGE_SCHEMA } : {}),
      },
      required: ["size", "understood", "needs", "pages", "photos", "huston_part", "reach", ...(priceChange ? ["price_change"] : [])],
      additionalProperties: false,
    },
  };
}

/** The request body: no sampling parameters and no thinking setting (the API version refuses the first, and the model's default is fine). */
export function askBody(input: Pick<ProviderInput, "model" | "system" | "user" | "fieldIds" | "sections" | "tools" | "size" | "priceChange" | "hours" | "images" | "maxTokens" | "forceTool">): Record<string, unknown> {
  const content = input.images && input.images.length > 0 ? [{ type: "text", text: input.user }, ...input.images.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/webp", data } }))] : input.user;
  return {
    model: input.model,
    max_tokens: input.maxTokens ?? ASK_LIMITS.maxOutputTokens,
    system: [{ type: "text", text: input.system, cache_control: { type: "ephemeral" } }],
    tools: input.tools ?? askTools(input.fieldIds, input.sections, input.size === true, input.priceChange === true, input.hours === true),
    tool_choice: input.forceTool ? { type: "tool", name: input.forceTool, disable_parallel_tool_use: true } : { type: "auto", disable_parallel_tool_use: true },
    output_config: { effort: "low" },
    messages: [{ role: "user", content }],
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
    return parseAnswer(await response.json());
  } catch {
    return { kind: "unusable", usage: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 } };
  }
}
