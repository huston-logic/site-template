// What the conversation keeps of a step that landed (design 2026-12-29, section 2): one line with the words before and after, and what the step
// touched by the names it has now that it is made, so that "make it shorter" or "no, the other one" in the next message finds it.
import { plainText } from "../../../../src/lib/marks.ts";
import { aboutOf } from "./about-steps.ts";
import type { About, Was } from "./about.ts";
import type { PlanOutline } from "../drafts.ts";
import { doneLine } from "./done.ts";
import { empties, type NewPhoto, type Step } from "./steps.ts";

/** Where a step's change stands now: the names the draft gave, which the request did not have. */
export interface Stands {
  /** The words under a photo that was swapped, when they still stand: they told of the old one. */
  under?: string;
  /** The key or id of what was made: a section, an item of a list, a document ("<kind>/<slug>") or a page's path. */
  made?: string;
  /** A field's pointer as it is now, in a part whose items moved. */
  pointer?: string;
  /** The page, for a step on a page made in the same ask. */
  page?: string;
  /** The words, or the photo's description, that stood there before. */
  before?: string;
  /** What the layout said when a part or an item could not go where it was asked. */
  said?: string;
  /** For a change that was taken back: what it had been about. */
  about?: About[];
}

const SAID_MAX = 160;
const clip = (text: string): string => { const said = plainText(text).replace(/\s+/g, " ").trim(); return said.length > SAID_MAX ? `${said.slice(0, SAID_MAX - 1).trimEnd()}…` : said; };
const says = (text: string): Was => ({ type: "", says: clip(text) });
const files = (photos: readonly (string | undefined)[]): About[] => photos.flatMap((src) => (src?.startsWith("upload:") ? [{ kind: "file" as const, upload: src.slice("upload:".length) }] : []));
const brought = (photo: NewPhoto | undefined): About[] => (photo ? [{ kind: "file", upload: photo.id }] : []);

/** What a step touched, what it made first. */
export function touchedNow(step: Step, outline: PlanOutline, now: Stands): About[] {
  const known = aboutOf(step, outline);
  const { made } = now;
  switch (step.do) {
    case "words":
    case "photo": return known.map((about) => (about.kind === "field" && now.pointer !== undefined ? { ...about, pointer: now.pointer } : about));
    case "button": return known.map((about) => (about.kind === "field" && now.pointer !== undefined ? { ...about, pointer: now.pointer } : about));
    case "section-add": {
      const heading = step.words.find((word) => word.name === "heading" || word.name === "title")?.text ?? step.title;
      return [...(made === undefined ? [] : [{ kind: "section" as const, page: now.page ?? step.page, key: made, was: { type: step.type, says: clip(heading) } }]), ...files(step.words.map((word) => word.src))];
    }
    case "section": {
      const [first] = known;
      return step.act === "duplicate" && made !== undefined && first?.kind === "section" ? [{ ...first, key: made }, first] : known;
    }
    case "item-add": {
      const first = step.words.find((word) => word.src === undefined && word.href === undefined && word.text.trim() !== "")?.text ?? step.words[0]?.text ?? "";
      return [...(made === undefined ? [] : [{ kind: "item" as const, page: step.list.page, key: step.list.section, list: step.list.pointer, item: made, was: says(first) }]), ...known, ...files(step.words.map((word) => word.src))];
    }
    case "item": {
      const [first] = known;
      return step.act === "duplicate" && made !== undefined && first?.kind === "item" ? [{ ...first, item: made }, first] : known;
    }
    case "doc-add": return [...(made === undefined ? [] : [{ kind: "doc" as const, doc: `item:${made}` }]), ...brought(step.photo)];
    case "doc": return step.act === "duplicate" && made !== undefined ? [{ kind: "doc", doc: `item:${made}` }, ...known] : known;
    case "page": return [...(made === undefined ? [] : [{ kind: "page" as const, page: made }]), ...brought(step.photo)];
    case "take_back": return now.about ?? [];
    default: return known;
  }
}

/** The step in one line. Words that took others' place carry both, so the ones before can be asked for again. */
export function landedLine(step: Step, now: Stands, today: string): string {
  const line = doneLine(step, now, today);
  const before = clip(now.before ?? "");
  if (before === "" || empties(step)) return line;
  if (step.do === "words" && step.ref.kind !== "date" && step.ref.kind !== "datetime") return `${step.ref.name.charAt(0).toUpperCase()}${step.ref.name.slice(1)}${step.ref.where === "" || step.ref.target.startsWith("/") ? "" : ` of ${step.ref.where}`}: “${before}” → “${clip(step.text)}”`;
  return `${line}, instead of “${before}”`;
}
