"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { GIFT_CERTIFICATE_PATH, GIFT_FIELD, type GiftCertificateAnswer } from "@/booking/api";
import { bookingWords } from "@/content/booking";
import { normalizeGiftCode } from "@/gift-cards/code";
import { ErrorLine, inputClass, labelClass } from "../form/controls";
import type { GiftCodeProps, GiftProblem } from "./gift-code-types";

const words = bookingWords.gift;
const buttonClass =
  "inline-flex min-h-13 shrink-0 items-center justify-center rounded-btn border border-ink px-5 font-ui text-btn font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-rust aria-disabled:cursor-wait aria-disabled:opacity-70";

/**
 * The gift certificate step (design G1, G10, G11): a code, an Apply button, then what the certificate takes off and what is left
 * on it. Enter in the field applies and never sends the booking. The code is asked about at the Worker, kept in the flow's state
 * only, and never written anywhere else. Looked up by POST, so it is not in an address.
 */
export function GiftCode({ applied, split, money, problem, notice, focusCount, onApply, onRemove, onProblem }: GiftCodeProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  const moveFocus = useRef<"message" | "input" | null>(null);
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState(0);

  // After Apply the applied message is read out; after Remove, or a refusal at checkout, the field is.
  useEffect(() => {
    if (moveFocus.current === "message") message.current?.focus();
    else if (moveFocus.current === "input") input.current?.focus();
    moveFocus.current = null;
  }, [applied]);
  // Focus waits for the render that ties the problem to the field, so it is read with the field.
  useEffect(() => {
    if (focusCount > 0 || failures > 0) input.current?.focus();
  }, [focusCount, failures]);

  /** The problem is cleared first, so the same one twice in a row is still read out twice. */
  function fail(next: GiftProblem) {
    onProblem(null);
    window.setTimeout(() => {
      onProblem(next);
      setFailures((count) => count + 1);
    }, 60);
  }

  async function apply() {
    if (busy) return;
    const text = input.current?.value ?? "";
    if (text.trim() === "") return fail("blank");
    const code = normalizeGiftCode(text);
    if (code === null) return fail("format");
    onProblem(null);
    setBusy(true);
    let answer: GiftCertificateAnswer | null = null;
    try {
      const response = await fetch(GIFT_CERTIFICATE_PATH, { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ code }) });
      answer = (await response.json().catch(() => null)) as GiftCertificateAnswer | null;
    } catch {
      answer = null;
    }
    setBusy(false);
    if (answer === null || typeof answer !== "object" || typeof answer.ok !== "boolean") return fail("unavailable");
    if (!answer.ok) {
      const known = answer.error;
      return fail(known === "not_found" || known === "expired" || known === "refunded" || known === "empty" || known === "rate_limited" ? known : "unavailable");
    }
    if (typeof answer.ending !== "string" || answer.ending.length > 8 || !Number.isSafeInteger(answer.balanceMinor)) return fail("unavailable");
    if (answer.balanceMinor <= 0) return fail("empty");
    onProblem(null);
    moveFocus.current = "message";
    onApply({ code, ending: answer.ending, balanceMinor: answer.balanceMinor });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void apply();
  }

  const errorId = `${id}-error`;
  const helpId = `${id}-help`;
  // One live region, outside both states below, so it is there before any message is and is never swapped for another.
  const status = (
    <div role="status">
      {busy ? <span className="sr-only">{words.checking}</span> : null}
      {notice ? <p className="mt-3 rounded-card bg-tint p-3 text-label text-ink">{notice}</p> : null}
    </div>
  );

  if (applied !== null && split !== null) {
    const left = Math.max(0, applied.balanceMinor - split.appliedMinor);
    return (
      <div>
        <div key="applied" className="flex flex-col gap-3 rounded-card border border-hairline p-4 sm:flex-row sm:items-start sm:justify-between">
          <p ref={message} tabIndex={-1} className="space-y-1 text-list focus:outline-none">
            <span className="block font-ui font-bold">{words.applied(applied.ending)}</span>
            <span className="block text-ink-2">{split.appliedMinor > 0 ? words.takesOff(money(split.appliedMinor)) : words.takesOffNothing}</span>
            <span className="block text-ink-2">{left > 0 ? words.left(money(left)) : words.leftNothing}</span>
          </p>
          <button
            type="button"
            aria-label={`${words.remove}: ${words.applied(applied.ending)}`}
            onClick={() => {
              moveFocus.current = "input";
              onRemove();
            }}
            className="inline-flex min-h-11 shrink-0 items-center self-start rounded-btn border border-ink-2 px-4 font-ui text-chip font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-rust"
          >
            {words.remove}
          </button>
        </div>
        {status}
      </div>
    );
  }

  return (
    <div>
      <div key="entry">
        <label htmlFor={`${id}-code`} className={labelClass}>
          {words.label}
        </label>
        <div className="grid gap-x-3 sm:grid-cols-[1fr_auto] sm:items-start">
          <input
            ref={input}
            id={`${id}-code`}
            name={GIFT_FIELD}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            aria-invalid={problem ? "true" : undefined}
            aria-describedby={problem ? `${helpId} ${errorId}` : helpId}
            onKeyDown={onKeyDown}
            className={inputClass}
          />
          {/* Kept with the field on a phone, where the button drops below; the button comes back beside the field on wider screens. */}
          <div className="sm:col-span-2">
            <p id={helpId} className="mt-2 text-small text-ink-2">
              {words.help}
            </p>
            <ErrorLine id={errorId} message={problem ? words.problems[problem] : undefined} />
          </div>
          <button type="button" aria-disabled={busy ? "true" : undefined} aria-busy={busy ? "true" : undefined} onClick={() => void apply()} className={`${buttonClass} mt-3 sm:col-start-2 sm:row-start-1 sm:mt-2`}>
            {busy ? words.checking : words.apply}
          </button>
        </div>
      </div>
      {status}
    </div>
  );
}
