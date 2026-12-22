import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chrome } from "../content/chrome.ts";
import { registry } from "./definitions.ts";
import { blockEnded, endLine, leftOutAs } from "./ends.ts";
import type { AnyBlockDefinition } from "./schema.ts";
import { validateContent, validateRegistry } from "./validate.ts";
import type { Context } from "./validate.ts";

const ctx: Context = { repo: { imageExists: () => true, fileExists: () => true }, pages: null };
const def = (type: string): AnyBlockDefinition => {
  const found = registry.find((entry) => entry.type === type);
  assert.ok(found, type);
  return found;
};
const example = (): Record<string, unknown> => def("offer").example as Record<string, unknown>;

describe("a section with a last day", () => {
  it("shows on its last day and has ended the day after", () => {
    const content = { heading: "An offer", endsOn: "2026-12-26" };
    assert.equal(blockEnded(def("offer"), content, "2026-12-25"), false);
    assert.equal(blockEnded(def("offer"), content, "2026-12-26"), false);
    assert.equal(blockEnded(def("offer"), content, "2026-12-27"), true);
    assert.equal(blockEnded(def("offer"), content, "2027-01-01"), true);
  });
  it("never ends without a day, or in a section that has no last day", () => {
    assert.equal(blockEnded(def("offer"), { heading: "An offer" }, "2026-12-27"), false);
    assert.equal(blockEnded(def("offer"), { heading: "An offer", endsOn: "" }, "2026-12-27"), false);
    assert.equal(blockEnded(def("offer"), null, "2026-12-27"), false);
    assert.equal(blockEnded(def("faq"), { heading: "Questions", endsOn: "2020-01-01" }, "2026-12-27"), false);
  });
});

describe("the words for a last day", () => {
  it("are the month and the day, with the year only when it is not this one", () => {
    assert.equal(endLine(chrome.endsWord, "2026-12-26"), "Ends December 26");
    assert.equal(endLine("Ends", "2026-12-06", "2026-12-01"), "Ends December 6");
    assert.equal(endLine("Ends", "2027-01-03", "2026-12-28"), "Ends January 3, 2027");
    assert.equal(endLine("Until", "2026-12-26"), "Until December 26");
  });
});

describe("what the page leaves out", () => {
  const offer = (more: object) => ({ type: "offer", content: { heading: "An offer", endsOn: "2026-12-26" }, ...more });
  it("is nothing for a section that shows", () => {
    assert.equal(leftOutAs(offer({}), def("offer"), "2026-12-26", chrome.endedWord), null);
    assert.equal(leftOutAs({ type: "faq", content: {} }, def("faq"), "2026-12-26", chrome.endedWord), null);
  });
  it("names an ended section by its day, and a hidden one by its title even after its last day", () => {
    assert.deepEqual(leftOutAs(offer({}), def("offer"), "2026-12-27", chrome.endedWord), { name: "Ended December 26: Special offer", ended: "2026-12-26" });
    assert.deepEqual(leftOutAs(offer({ hidden: true }), def("offer"), "2026-12-27", chrome.endedWord), { name: "Special offer" });
    assert.deepEqual(leftOutAs({ type: "no-such-block", hidden: true, content: {} }, undefined, "2026-12-27", chrome.endedWord), { name: "no-such-block" });
  });
});

describe("the special offer section", () => {
  it("takes its own example, which has no last day, so the showcase always shows it", () => {
    assert.deepEqual(validateContent(def("offer"), example(), "page.json", ctx), []);
    assert.equal(example()["endsOn"], undefined);
  });
  it("needs only a headline, and takes a day that has passed", () => {
    assert.deepEqual(validateContent(def("offer"), { heading: "An offer" }, "page.json", ctx), []);
    assert.deepEqual(validateContent(def("offer"), { heading: "An offer", endsOn: "2020-01-31" }, "page.json", ctx), []);
    assert.ok(validateContent(def("offer"), { heading: "An offer", endsOn: "December 26" }, "page.json", ctx).length > 0);
  });
});

describe("a definition's last-day field", () => {
  it("must be one of its date fields", () => {
    assert.deepEqual(validateRegistry([def("offer")]), []);
    assert.ok(validateRegistry([{ ...def("offer"), endsOn: "heading" }]).some((p) => p.includes("endsOn")));
    assert.ok(validateRegistry([{ ...def("offer"), endsOn: "nothing" }]).some((p) => p.includes("endsOn")));
  });
});
