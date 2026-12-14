// The handoff facts (docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md, B1). Import-free: the guide, the
// monthly note and their tests share these rules. These are words in a guide only; nothing here reads or sets a credit setting.
// Any value may be blank (an empty string or null). A blank is listed by its plain name, and while any is blank the guide is a DRAFT.

export interface HandoffPlan {
  name?: string | null;
  price?: string | null;
  lines?: (string | null)[] | null;
  note?: string | null;
}

export interface HandoffFile {
  plan?: string | null;
  fee?: string | null;
  plans?: Record<string, HandoffPlan | undefined> | null;
  both?: (string | null)[] | null;
  from?: { name?: string | null; business?: string | null } | null;
}

export interface ResolvedFacts {
  /** The plan key as written ("standard" or "plus"), or "" when blank or unknown. */
  planKey: string;
  planName: string;
  /** What the owner pays, in words: the fee override when one is set, else the plan's price. */
  priceText: string;
  /** True when the fee override replaces the plan's price. */
  feeOverride: boolean;
  /** True when the fee override says the plan costs nothing ("No charge"); the guide then shows no price. */
  free: boolean;
  lines: string[];
  note: string;
  both: string[];
  fromName: string;
  fromBusiness: string;
  /** The AI credits a month, read from the plan's lines ("100 AI credits a month"); null when no line says. */
  credits: number | null;
  /** Plain names of every blank fact. */
  missing: string[];
  draft: boolean;
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter((item) => item !== "") : []);

/** The AI credits a month from a plan's lines. "Everything in Standard" lines are skipped; the plan's own line wins. */
export function creditsFromLines(lines: readonly string[]): number | null {
  for (const line of lines) {
    const match = /(\d[\d,]*)\s+AI credits?/i.exec(line);
    if (match?.[1] !== undefined) return Number(match[1].replace(/,/g, ""));
  }
  return null;
}

/** An explicit "costs nothing" fee: "No charge", "Free", "Free for now", "No cost", "Included", "Complimentary", "Waived", "$0". */
export function isFreeFee(fee: unknown): boolean {
  const value = text(fee).replace(/[.!\s]+$/, "");
  return /^(no[ -]?(charge|cost|fee)|free\b|at no (charge|cost)|included\b|complimentary\b|waived\b|nil$|\$?0(\.0+)?(\s*(a|per|\/)\s*month)?$)/i.test(value);
}

export type Speaker = "we" | "I" | "neutral";

/**
 * Who the site speaks as, from `speaks` in voice.json. "we", "our", "us" or "the business's own voice" is we; "I", "my",
 * "first person", "one person" or "solo" is I; blank, both, or neither is neutral (the business is "the business"/"your").
 * A word after never, not, no, without or avoid ("never we") does not count.
 */
export function speakerFor(speaks: unknown): Speaker {
  const words = text(speaks).replace(/\b(never|not|no|without|avoid|don't|do not)\s+["'“‘]?(we|our|us|I|my|me|first person)\b/gi, " ");
  const we = /\b(we|our|us)\b/i.test(words) || /business['’]?s? own voice|voice of the business/i.test(words);
  const one = /\bI\b/.test(words) || /\b(my|me)\b|first[ -]person|one person|solo|sole/i.test(words);
  if (we && !one) return "we";
  if (one && !we) return "I";
  return "neutral";
}

export function resolveFacts(input: unknown): ResolvedFacts {
  const file: HandoffFile = typeof input === "object" && input !== null ? (input as HandoffFile) : {};
  const missing: string[] = [];
  const planKey = text(file.plan).toLowerCase();
  const plan = planKey !== "" ? file.plans?.[planKey] : undefined;
  if (planKey === "") missing.push("Which plan the client is on");
  else if (plan === undefined || plan === null) missing.push(`The details of the "${planKey}" plan`);
  const planName = text(plan?.name);
  const planPrice = text(plan?.price);
  const fee = text(file.fee);
  if (plan && planName === "") missing.push("The plan's name");
  if (plan && planPrice === "" && fee === "") missing.push("The plan's price (or a fee to show instead)");
  const lines = list(plan?.lines);
  if (plan && lines.length === 0) missing.push("What the plan includes");
  const both = list(file.both);
  if (both.length === 0) missing.push("What both plans include (the answer time and the six weeks)");
  const fromName = text(file.from?.name);
  const fromBusiness = text(file.from?.business);
  if (fromName === "") missing.push("Who the guide comes from (name)");
  if (fromBusiness === "") missing.push("Who the guide comes from (business)");
  // The Plus plan's first line points at Standard; its credits are on its own line, which creditsFromLines reads first.
  const credits = creditsFromLines(lines);
  if (plan && credits === null && lines.length > 0) missing.push("How many AI credits a month the plan has");
  return {
    planKey: plan ? planKey : "",
    planName,
    priceText: fee !== "" ? fee : planPrice,
    feeOverride: fee !== "",
    free: isFreeFee(fee),
    lines,
    note: text(plan?.note),
    both,
    fromName,
    fromBusiness,
    credits,
    missing,
    draft: missing.length > 0,
  };
}
