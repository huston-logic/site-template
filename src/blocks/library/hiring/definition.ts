import { CONTACT_PATH, defineBlock } from "../../schema.ts";

export const hiringDefinition = defineBlock({
  type: "hiring",
  title: "We're hiring",
  description: "Open jobs: a headline, a line of text, a list of jobs with a title and a line each, and one button. Hide the section when nothing is open.",
  source: "library",
  fields: {
    heading: { kind: "text", label: "Headline", max: 80 },
    intro: { kind: "text", label: "Paragraph", max: 300, required: false },
    jobs: {
      kind: "list",
      label: "Jobs",
      min: 1,
      max: 10,
      of: {
        kind: "object",
        label: "Job",
        fields: {
          title: { kind: "text", label: "Name", max: 80, format: "none" },
          detail: { kind: "text", label: "Line under the name", max: 200, required: false },
        },
      },
    },
    action: { kind: "action", label: "Button", labelMax: 32, required: false },
  },
  buttons: "row",
  variants: [
    { name: "list", looks: "the jobs as a list", description: "One row per job, divided by soft lines. On wide screens the headline and the button sit beside the rows; on phones the button is under them." },
    { name: "cards", looks: "the jobs as cards", description: "The jobs are cards, two across on wide screens and tablets and one across on phones, with the button under them." },
  ],
  placement: { position: "any", maxPerPage: 1, rhythm: "section" },
  motion: { entrance: "default" },
  example: {
    heading: "A short headline that says you are hiring",
    intro: "One or two plain sentences about working here.",
    jobs: [
      { title: "The name of the first job", detail: "A line with the hours, the place and what the work is." },
      { title: "The name of the second job", detail: "A line with the hours, the place and what the work is." },
    ],
    action: { label: "Ask about a job", href: CONTACT_PATH },
  },
});
