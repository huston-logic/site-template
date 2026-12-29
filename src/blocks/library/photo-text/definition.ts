import { CONTACT_PATH, defineBlock } from "../../schema.ts";

export const photoTextDefinition = defineBlock({
  type: "photo-text",
  title: "Photo with text",
  description: "One photo beside a heading, a few paragraphs and an optional button. Good for an about section, a place or a service.",
  source: "library",
  fields: {
    image: { kind: "image", shape: "4:3", label: "Photo", help: "Cropped to a 4 by 3 shape." },
    heading: { kind: "text", label: "Heading", max: 90 },
    paragraphs: { kind: "list", label: "Paragraphs", min: 1, max: 4, of: { kind: "object", label: "Paragraph", fields: { text: { kind: "text", label: "Paragraph", max: 600, format: "paragraph" } } } },
    action: { kind: "action", label: "Button", labelMax: 40, required: false },
  },
  buttons: "row",
  variants: [
    { name: "photo-start", looks: "the photo on the left", onPhone: "it stays above the words", description: "The photo sits on the left on wide screens, the text on the right. On phones the photo is above the text." },
    { name: "photo-end", looks: "the photo on the right", onPhone: "it stays above the words", description: "The photo sits on the right on wide screens, the text on the left. On phones the photo is above the text." },
  ],
  placement: { position: "any", maxPerPage: 4, rhythm: "section" },
  motion: { entrance: "default" },
  example: {
    image: {
      src: "/images/examples/vase-and-pears.jpg",
      alt: "Abstract still life: a pale vase and two pears in soft window light",
    },
    heading: "A short heading that says what the photo is about",
    paragraphs: [
      { text: "A few sentences that tell the story behind the photo in plain words." },
      { text: "A second paragraph for the detail a visitor would ask about next." },
    ],
    action: { label: "A short button label", href: CONTACT_PATH },
  },
});
