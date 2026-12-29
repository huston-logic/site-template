import { CONTACT_PATH, defineBlock } from "../../schema.ts";

export const offerDefinition = defineBlock({
  type: "offer",
  title: "Special offer",
  description: "An offer with a last day: a small line, a headline, a line of text and an optional button. After its last day the section is left out of the page.",
  source: "library",
  endsOn: "endsOn",
  fields: {
    eyebrow: { kind: "text", label: "Small heading", max: 40, required: false },
    heading: { kind: "text", label: "Headline", max: 80 },
    body: { kind: "text", label: "Paragraph", max: 240, required: false },
    action: { kind: "action", label: "Button", labelMax: 32, required: false },
    endsOn: { kind: "date", label: "Last day", required: false, help: "The last day the offer shows. Leave empty for an offer with no end." },
  },
  buttons: "row",
  variants: [
    { name: "panel", looks: "a colored background", description: "The offer sits on a tinted panel across the column. On wide screens the button is on the right; on phones it is under the text." },
    { name: "plain", looks: "no background of its own", description: "The offer sits on the page with no panel, left-aligned, with the button under the text." },
  ],
  placement: { position: "any", maxPerPage: 2, rhythm: "section" },
  motion: { entrance: "default" },
  example: {
    eyebrow: "A small line above it",
    heading: "A headline for a limited offer",
    body: "One or two plain sentences that say what the offer is and who it is for.",
    action: { label: "A short button label", href: CONTACT_PATH },
  },
});
