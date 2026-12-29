import { defineBlock } from "../../schema.ts";

export const catalogDefinition = defineBlock({
  type: "catalog",
  title: "Catalog",
  description:
    "Every piece in your catalog as a card with its photo, name and price estimate, with filters, a count and a Show more button. A card with two or more photos shows its second photo when a mouse rests on it or the keyboard reaches it; that photo loads only then, and on a touch screen the card stays as it is. Each card opens the piece's own page, where the visitor swipes or steps through the photos, opens them larger, chooses options and asks for a quote. Without JavaScript every piece is listed. It is left out of the page while no piece is visible.",
  source: "library",
  collection: "catalog",
  interactive: "The filter bar, the count, the empty state and Show more need JavaScript; they show and hide the cards the server already drew, so the whole catalog still lists without it.",
  fields: {
    heading: { kind: "text", label: "Heading", max: 90 },
    intro: { kind: "text", label: "Introduction", max: 280, required: false },
  },
  buttons: { none: "Each card is its own link, and the filters and Show more sit there already." },
  variants: [
    { name: "grid", looks: "four smaller cards in a row", onPhone: "they stand two in a row", description: "Four cards across on wide screens and two on phones: a tall photo, the name and a price estimate." },
    { name: "showcase", looks: "three larger cards in a row", onPhone: "they stand in one column", description: "Three larger cards across on wide screens and one on phones, with the name set larger and a quiet line of facts under it." },
  ],
  placement: { position: "any", maxPerPage: 1, rhythm: "section" },
  notInPicker: "It needs the catalog set up first.",
  motion: { entrance: "none", reason: "The filter bar reveals and hides cards itself, so the grid stays still and never moves under the visitor's pointer." },
  example: {
    heading: "A short heading for the catalog",
    intro: "A sentence that says what the pieces are and how to narrow them down.",
  },
});
