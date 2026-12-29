// What a step is about, by the names that stay the same between asks (about.ts): for a step that waits for the owner's yes, so that a later
// "not that one" can be read.
import type { PlanOutline } from "../drafts.ts";
import type { About, Was } from "./about.ts";
import type { Step } from "./steps.ts";

export function aboutOf(step: Step, outline: PlanOutline): About[] {
  const section = (page: string, key: string): About => {
    const entry = outline.pages.find((item) => item.path === page)?.layout?.entries.find((item) => item.key === key);
    return { kind: "section", page, key, was: { type: entry?.type ?? "", says: entry ? entry.heading || entry.title : "" } };
  };
  const field = (target: string, pointer: string, says: string): About => (target.startsWith("/") || target.startsWith("item:") ? { kind: "field", page: target, pointer, was: { type: "", says } } : { kind: "doc", doc: target });
  const words = (says: string): Was => ({ type: "", says });
  switch (step.do) {
    case "words": return [field(step.ref.target, step.ref.pointer, step.text)];
    case "photo": return [field(step.ref.target, step.ref.pointer, step.alt), ...(step.file ? [{ kind: "file" as const, upload: step.file.id }] : [])];
    case "section": return [section(step.page, step.key)];
    case "section-add": return [...(step.instead ? [section(step.page, step.instead.key)] : []), ...step.words.flatMap((word) => (word.src?.startsWith("upload:") ? [{ kind: "file" as const, upload: word.src.slice("upload:".length) }] : []))];
    case "item-add": return [section(step.list.page, step.list.section)];
    case "item": return [{ kind: "item", page: step.list.page, key: step.list.section, list: step.list.pointer, item: String(step.ref), was: words(step.says) }];
    case "button-add": return [section(step.page, step.section)];
    case "button":
    case "button-move":
    case "button-out": return [{ kind: "field", page: step.ref.page, pointer: step.ref.pointer, was: words(step.do === "button" && step.words !== "" ? step.words : step.ref.words) }];
    case "doc": return [step.doc.kind === "pages" ? { kind: "page", page: step.doc.key } : { kind: "doc", doc: `item:${step.doc.key}` }];
    case "announce":
    case "announce-down": return [{ kind: "doc", doc: "settings:notice" }];
    case "closure":
    case "closure-out":
    case "hours":
    case "social": return [{ kind: "doc", doc: "settings:business" }];
    case "style": return [{ kind: "doc", doc: "settings:brand" }];
    case "menu": return [{ kind: "page", page: step.page }];
    default: return [];
  }
}
