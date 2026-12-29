// What an ask is told of a section's lists and designs: how many more a list has room for, what a new entry takes, and which designs there are
// to choose from. The rules behind the numbers are the draft's own; this is only how they are said to the AI.
import type { PlanOutlinePage, SectionChoice } from "../drafts.ts";
import type { Need, Take } from "./new-words.ts";
import type { SectionRef } from "./context.ts";

type ListView = PlanOutlinePage["lists"][number];
type ListField = ListView["fields"][number];

const kindOf = (field: ListField): Take["kind"] & Need["kind"] => (field.kind === "image" ? "photo" : field.kind === "date" ? "day" : "text");
const isNeeded = (list: ListView, field: ListField): boolean => field.required || (field.kind === "image" && list.needsPhoto);

/** How many more entries a list takes: in the roomiest of the section's designs, since adding changes to it. */
export const roomFor = (list: ListView): number => Math.max(0, list.canAdd ? Math.max(list.max, ...(list.designs ?? []).map((design) => design.max)) - list.refs.length : 0);

/** The lines a new entry of a list takes. */
export const takesOf = (list: ListView): Take[] =>
  list.fields.map((field) => ({ name: field.name, kind: kindOf(field), ...(field.max === undefined ? {} : { max: field.max }), ...(isNeeded(list, field) ? { required: true as const } : {}), ...(field.format ? { marks: field.format } : {}) }));

/** The lines a new entry can't do without, as the owner is asked for them. */
export const needsOf = (list: ListView): Need[] =>
  list.fields.filter((field) => isNeeded(list, field)).map((field) => ({ name: field.name, label: field.box ?? field.word, kind: kindOf(field), ...(field.max === undefined ? {} : { max: field.max }), ...(field.format ? { marks: field.format } : {}) }));

/** A section's design and the others it may have, where there is a choice. */
export const designsOf = (ref: Pick<SectionRef, "design" | "designs" | "looks">): { design?: string; designs?: Record<string, string> } => (ref.designs.length > 1 ? { design: ref.design, designs: ref.looks ?? {} } : {});

/** The sections this site can add, one entry per kind with its designs and the lines it takes. */
export function sectionChoices(choices: readonly SectionChoice[]): { designs: string[]; is: string; takes: Take[] }[] {
  const types = [...new Set(choices.map((choice) => choice.type))];
  return types.map((type) => {
    const mine = choices.filter((choice) => choice.type === type);
    return { designs: mine.map((choice) => `${choice.type}/${choice.variant}`), is: `${mine[0].title}. ${mine[0].description}`.slice(0, 160), takes: mine[0].takes };
  });
}
