// How a step is said once it is made: things as they are after it, never what to do. `stepLine` (steps.ts) is the other half: what will change,
// for a say-back. Both are made from the step and from what the draft answered, never from what the AI said about it.
import { looksOf } from "../../../../src/blocks/schema.ts";
import { plainText } from "../../../../src/lib/marks.ts";
import { ITEM_WORD } from "../../../../src/edit-mode/item-forms.ts";
import { clockWords, formatHours } from "../../../../src/settings/business-facts.ts";
import { formatDates, isDay } from "../../../../src/settings/special-hours.ts";
import type { PlanOutline } from "../drafts.ts";
import { called } from "../../../../src/edit-mode/thing-names.ts";
import { stepSentence } from "../../../../src/edit-mode/step-words.ts";
import type { About } from "./about.ts";
import { insteadLine } from "./instead.ts";
import type { Stands } from "./landed.ts";
import { entryKey, namesOn, partCalled } from "./names.ts";
import { buttonName, empties, eventWhen, itemName, nameOf, quote, sideWords, stepLine, upper, type Step } from "./steps.ts";

const lower = (text: string): string => (text.length > 1 && text[1] !== text[1].toLowerCase() ? text : text.charAt(0).toLowerCase() + text.slice(1));
/** "Bold opening words are", "Address lines are", "Headline is". */
const be = (name: string): string => (/\b(?:words|lines|hours)$/i.test(name) ? "are" : "is");
/** Where a thing is, for a line that is read away from its page: none on the page itself (`short`). */
const placeWords = ({ where, target }: { where: string; target: string }, short: boolean): string => (where === "" ? "" : target.startsWith("/") ? (short ? "" : ` on ${where}`) : ` of ${where}`);
/** What the layout said about where a thing went, when that is not where it was asked. */
const went = (line: string, said: string | undefined): string => (said === undefined ? line : `${line}. ${said}`);
const itsHeading = (step: Step & { do: "section-add" }): string => { const heading = step.words.find((word) => word.name === "heading" || word.name === "title"); return heading ? quote(heading.text) : step.title.toLowerCase(); };

/** `short`: for the phone's bar, on the page itself. */
export function doneLine(step: Step, now: Stands, today: string, short = false): string {
  const max = short ? 60 : 80;
  switch (step.do) {
    case "words": {
      const what = `${upper(step.ref.name)}${placeWords(step.ref, short)}`;
      const is = be(step.ref.name);
      if (empties(step)) return `${what}: ${quote(step.ref.now, max)} is taken out`;
      if (step.text === "") return `${what} ${is} empty now`;
      const day = (step.ref.kind === "date" || step.ref.kind === "datetime") && isDay(step.text.slice(0, 10));
      return `${what} ${is} now ${day ? eventWhen(step.text, today).slice(2) : quote(step.text, max)}`;
    }
    case "photo": {
      const what = `${upper(step.ref.name)}${placeWords(step.ref, short)}`;
      return step.file ? `${what} is now your photo ${quote(step.file.name, max)}${now.under ? `. The words under it still say ${quote(now.under.replace(/[.\s]+$/, ""), max)}` : ""}` : `${what} now shows ${step.shows === "center" ? "the middle" : step.shows === "left" || step.shows === "right" ? `the ${step.shows} side` : `the ${step.shows}`}`;
    }
    case "section-add": return step.instead ? insteadLine(step.instead, true) : went(stepLine(now.said === undefined ? step : { ...step, after: { ...step.after, says: "" } }, today), now.said);
    case "section": {
      const it = upper(nameOf(step));
      if (step.act === "move") return now.said === undefined ? `${it} is now ${sideWords(step.next?.side ?? "after")} ${nameOf(step.next)}` : went(`${it} moved`, now.said);
      if (step.act === "design") {
        const line = `${step.onPhone === undefined ? it : nameOf(step)} has ${looksOf({ name: step.design ?? "", looks: step.looks })} now`;
        // The page may be read on either: what a wide screen shows is not what a phone does.
        return step.onPhone === undefined ? line : `On a computer, ${line}. On a phone ${step.onPhone}`;
      }
      return { hide: `${it} is hidden now`, show: `${it} shows again`, remove: `${it} is taken out`, put_back: `${it} is back`, duplicate: went(`${it} has a copy right below it`, now.said) }[step.act];
    }
    case "item": {
      const it = upper(itemName(step));
      if (step.act === "move") return `${it} is now ${sideWords(step.next?.side ?? "after")} ${nameOf(step.next)}`;
      return { hide: `${it} is hidden now`, show: `${it} shows again`, remove: `${it} is taken out`, put_back: `${it} is back`, duplicate: `${it} has a copy right below it` }[step.act];
    }
    case "button": {
      const parts = [
        ...(step.words === "" ? [] : [`says ${quote(step.words)}`]),
        ...(step.goes === null ? [] : [/^(calls|emails) /.test(step.goes.says) ? step.goes.says : `goes to ${step.goes.says}`]),
        ...(step.look === "same" ? [] : [`looks like a ${step.look === "link" ? "link" : "filled button"}`]),
      ];
      return `${upper(buttonName(step.ref))} now ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]}`;
    }
    case "button-move": return `${upper(buttonName(step.ref))} is now ${step.direction === "up" ? "before" : "after"} ${quote(step.other ?? "")}`;
    case "button-out": return `${upper(buttonName(step.ref))} is taken out`;
    case "doc": {
      const it = `${step.doc.state === "new page" ? "new page" : step.doc.word} ${quote(step.doc.name)}`;
      return step.act === "duplicate" ? `The ${it} has a copy` : step.act === "put_back" ? `The ${it} is back on the site` : step.doc.state === "new page" ? `The ${it} is dropped` : `The ${it} is off the site`;
    }
    case "announce": {
      const until = step.lastDay === null ? "" : ` until ${formatDates(step.lastDay, step.lastDay, today)}`;
      return step.text === null ? `The announcement at the top ${until === "" ? "has no last day now" : `now shows${until}`}` : `The announcement at the top is now ${quote(step.text, 160)}${until === "" ? "" : `,${until}`}`;
    }
    case "announce-down": return "The announcement at the top is taken down";
    case "closure": return `${step.closed || step.opens === null || step.closes === null ? "Closed" : `Open ${clockWords(step.opens)} to ${clockWords(step.closes)}`} ${formatDates(step.from, step.to, today)}`;
    case "closure-out": return `${formatDates(step.from, step.to, today)}: back to the regular hours`;
    case "hours": return `Your hours are now ${formatHours(step.hours).filter((row) => row.time !== "closed").map((row) => `${row.days} ${row.time}`).join(", ")}`;
    case "social": return step.url === "" ? `Your ${step.label} link is taken out` : `Your ${step.label} link is now ${step.url.replace(/^https:\/\//, "")}`;
    case "menu": {
      const it = quote(step.name);
      return step.act === "add" ? `${it} is in the menu now${step.label === step.name ? "" : ` as ${quote(step.label)}`}` : step.act === "take_out" ? `${it} is out of the menu` : step.act === "rename" ? `${it} is called ${quote(step.label)} in the menu now` : `${it} is now ${step.next?.side ?? "after"} ${quote(step.next?.says ?? "")} in the menu`;
    }
    case "take_back": return step.label !== undefined ? stepSentence("Undid", step.label).replace(/\.$/, "") : `Taken back. ${step.says === "" ? "It is as it was before" : upper(step.says)}`;
    // Something new, a look, a color or a font is said as a thing, not as a thing to do.
    case "item-add":
    case "button-add":
    case "doc-add":
    case "style":
    case "page": return stepLine(step, today);
  }
}

/** What stands again once this step is taken back, as one part of a sentence. */
export function undoneLine(step: Step, now: Stands, today: string): string {
  switch (step.do) {
    case "words": {
      const what = `${upper(step.ref.name)}${step.ref.target.startsWith("/") ? "" : placeWords(step.ref, true)} ${be(step.ref.name)}`;
      const before = plainText(now.before ?? "").trim();
      const day = (step.ref.kind === "date" || step.ref.kind === "datetime") && isDay(before.slice(0, 10));
      return before === "" ? `${what} empty again` : `${what} ${day ? eventWhen(before, today).slice(2) : quote(before)} again`;
    }
    case "photo": return `${upper(step.ref.name)} is as it was`;
    case "section-add": return step.instead ? `${upper(nameOf(step.instead))} is as it was` : `The new part ${itsHeading(step)} is gone`;
    case "section": {
      const it = upper(nameOf(step));
      return { move: `${it} is back where it was`, design: `${it} looks as it did`, hide: `${it} shows again`, show: `${it} is hidden again`, remove: `${it} is back`, put_back: `${it} is taken out again`, duplicate: `The copy of ${nameOf(step)} is gone` }[step.act];
    }
    case "item-add": {
      const read = step.words.find((word) => word.src === undefined && word.href === undefined)?.text;
      return `The new ${step.list.word.toLowerCase()}${read !== undefined ? ` ${called(read)}` : step.list.part ? ` in ${step.list.part}` : ""} is gone`;
    }
    case "item": {
      const it = itemName(step);
      return { move: `${upper(it)} is back where it was`, hide: `${upper(it)} shows again`, show: `${upper(it)} is hidden again`, remove: `${upper(it)} is back`, put_back: `${upper(it)} is taken out again`, duplicate: `The copy of ${it} is gone` }[step.act];
    }
    case "button-add": return `The new button ${quote(step.words)} is gone`;
    case "button": return `${upper(buttonName(step.ref))} is as it was`;
    case "button-move": return `${upper(buttonName(step.ref))} is back where it was`;
    case "button-out": return `${upper(buttonName(step.ref))} is back`;
    case "doc-add": return `The new ${ITEM_WORD[step.kind] ?? "item"} ${quote(step.name)} is gone`;
    case "doc": {
      const it = `the ${step.doc.state === "new page" ? "new page" : step.doc.word} ${quote(step.doc.name)}`;
      return step.act === "duplicate" ? `The copy of ${it} is gone` : `${upper(it)} is ${step.act === "put_back" ? "off the site again" : "back"}`;
    }
    case "announce":
    case "announce-down": return "The announcement at the top is as it was";
    case "closure":
    case "closure-out": return `Your hours for ${formatDates(step.from, step.to, today)} are as they were`;
    case "hours": return "Your hours are as they were";
    case "social": return `Your ${step.label} link is as it was`;
    case "menu": return "The menu is as it was";
    case "style": return `${step.line.replace(/: .*$/, "")} is as it was`;
    case "page": return `The new page ${quote(step.name)} is gone`;
    case "take_back": return "The change you took back is there again";
  }
}

/** What taking a whole ask back brings, for "Take back the last change: …" and "Taken back. …": "" when nothing is known of it. */
export function undoneAll(backs: readonly string[]): string {
  if (backs.length > 3) return `these ${backs.length} things are as they were`;
  const parts = backs.map(lower);
  return parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * A step written before the last change was taken back names its section, item or button as it was called then. It is called what it is called
 * now: a section by the page as it is, an item or a button by the words that change had put there (`about`).
 */
export function calledNow(step: Step, outline: PlanOutline, about: readonly About[], held: ReadonlyMap<string, unknown>): Step {
  const page = "list" in step ? step.list.page : step.do === "button" || step.do === "button-out" || step.do === "button-move" ? step.ref.page : step.do === "section" || step.do === "section-add" || step.do === "button-add" ? step.page : null;
  const now = outline.pages.find((one) => one.path === page);
  if (now === undefined) return step;
  const names = namesOn(now, outline.draftEdits);
  const part = (key: string): string => partCalled(now, names.parts, key);
  const named = <N extends { says: string; called?: string }>(key: string, one: N): N => { const entry = now.layout?.entries.find((other) => other.key === key); return entry ? { ...one, says: plainText(entry.heading).trim() || entry.title, called: names.parts.get(key) } : one; };
  const words = (key: string, says: string): string => {
    const wrote = about.find((one) => one.kind === "field" && one.page === page && one.pointer.startsWith(`/blocks/${key}/`) && one.was.says === says);
    const back = wrote?.kind === "field" ? (held.get(`${page}|${wrote.pointer}/label`) ?? held.get(`${page}|${wrote.pointer}`)) : undefined;
    return typeof back === "string" && plainText(back).trim() !== "" ? plainText(back).trim() : says;
  };
  // An entry that is not there any more keeps its name: in its place there may be another one.
  const entry = <N extends { says: string; called?: string }>(list: { section: string; pointer: string }, ref: number | string, one: N): N => {
    const says = words(list.section, one.says);
    const found = names.entries.get(entryKey(list.section, list.pointer, ref));
    return found?.says === says ? { ...one, says, called: found.called } : { ...one, says, called: says === one.says ? one.called : undefined };
  };
  const button = <R extends { section: string; words: string; inPart?: string }>(ref: R): R => ({ ...ref, words: words(ref.section, ref.words), ...(ref.inPart === undefined ? {} : { inPart: part(ref.section) }) });
  switch (step.do) {
    case "section": return { ...named(step.key, step), ...(step.next ? { next: named(step.next.to, step.next) } : {}) };
    case "section-add": return step.after.key === null ? step : { ...step, after: named(step.after.key, step.after) };
    case "item": return { ...entry(step.list, step.ref, step), list: { ...step.list, part: part(step.list.section) }, ...(step.next ? { next: entry(step.list, step.next.to, step.next) } : {}) };
    case "item-add": return { ...step, list: { ...step.list, part: part(step.list.section) } };
    case "button-add": return named(step.section, step);
    case "button":
    case "button-out": return { ...step, ref: button(step.ref) };
    case "button-move": return { ...step, ref: button(step.ref), other: step.other === null ? null : words(step.ref.section, step.other) };
    default: return step;
  }
}
