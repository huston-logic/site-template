import { defineBlock } from "../../schema.ts";

export const beforeAfterDefinition = defineBlock({
  type: "before-after",
  title: "Before and after",
  description: "Pairs of photos that show a change: one before, one after, with a short line under each pair. The photos sit side by side; nothing slides.",
  source: "library",
  fields: {
    heading: { kind: "text", label: "Headline", max: 90 },
    intro: { kind: "text", label: "Paragraph", max: 240, required: false },
    beforeWord: { kind: "text", label: "Word over the first photo", max: 20 },
    afterWord: { kind: "text", label: "Word over the second photo", max: 20 },
    pairs: {
      kind: "list",
      label: "Pairs",
      min: 1,
      max: 6,
      of: {
        kind: "object",
        label: "Pair",
        fields: {
          before: { kind: "image", shape: "4:3", label: "Photo before", help: "Cropped to a 4 by 3 shape, the same as the photo after." },
          after: { kind: "image", shape: "4:3", label: "Photo after", help: "Cropped to a 4 by 3 shape, the same as the photo before." },
          caption: { kind: "text", label: "Caption", max: 140, required: false },
        },
      },
    },
  },
  buttons: "row",
  variants: [
    { name: "side-by-side", looks: "the two photos side by side", description: "The two photos of a pair sit beside each other on every screen." },
    { name: "stacked", looks: "the two photos one above the other on a phone", description: "The two photos of a pair sit beside each other on wide screens and tablets, and one above the other on phones, where each is larger." },
  ],
  placement: { position: "any", maxPerPage: 2, rhythm: "section" },
  motion: { entrance: "default" },
  example: {
    heading: "A short heading that names the change",
    intro: "A sentence that says what the photos show.",
    beforeWord: "Before",
    afterWord: "After",
    pairs: [
      {
        before: { src: "/images/examples/window-light.jpg", alt: "Abstract still life: a round stool and a plant pot beneath a bright window" },
        after: { src: "/images/examples/vase-and-pears.jpg", alt: "Abstract still life: a pale vase and two pears in soft window light" },
        caption: "A short line that says what changed in the first pair.",
      },
      {
        before: { src: "/images/examples/candle-and-plate.jpg", alt: "Abstract still life: a candle in front of a plate, with a long soft shadow" },
        after: { src: "/images/examples/bowl-and-lemons.jpg", alt: "Abstract still life: a shallow bowl with three lemons on a pale table" },
        caption: "A short line that says what changed in the second pair.",
      },
    ],
    buttons: [{ action: { label: "Book a time to talk it over", href: "@booking" } }],
  },
});
