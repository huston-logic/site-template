import { defineBlock } from "../../schema.ts";

export const priceListDefinition = defineBlock({
  type: "price-list",
  title: "Price list",
  description: "A heading and a list of things with a price each, such as services, a menu or a price list. Each has a name, an optional line and a price.",
  source: "library",
  fields: {
    heading: { kind: "text", label: "Headline", max: 90 },
    intro: { kind: "text", label: "Paragraph", max: 240, required: false },
    items: {
      kind: "list",
      label: "Items",
      min: 1,
      max: 30,
      of: {
        kind: "object",
        label: "Item",
        fields: {
          name: { kind: "text", label: "Name", max: 60, format: "none" },
          detail: { kind: "text", label: "Line under the name", max: 140, required: false },
          price: { kind: "text", label: "Price", max: 24, format: "none" },
        },
      },
    },
    note: { kind: "text", label: "Line at the end", max: 160, required: false },
  },
  buttons: "row",
  variants: [
    { name: "list", looks: "the prices in one column", onPhone: "they stay in one column", description: "One column of rows: the name and its line on the left, the price on the right, with soft dividers. On wide screens the headline sits beside the rows." },
    { name: "two-column", looks: "the prices in two columns", onPhone: "they stay in one column", description: "The rows sit in two columns on wide screens and tablets, read down one and then the other, and in one column on phones." },
  ],
  placement: { position: "any", maxPerPage: 4, rhythm: "section" },
  motion: { entrance: "default" },
  example: {
    heading: "A short heading for the price list",
    intro: "A sentence that says what the prices cover.",
    items: [
      { name: "A short name for the first thing", detail: "A line that says what is included.", price: "$00" },
      { name: "A short name for the second thing", price: "$00.00" },
      { name: "A short name for the third thing", detail: "A line that says what is included.", price: "from $00" },
      { name: "A longer name for the fourth thing, with one more detail", detail: "A line that says what is included, and what a visitor should know before asking.", price: "$000" },
    ],
    note: "A small line about the prices, such as what is extra.",
  },
});
