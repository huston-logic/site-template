import { defineBlock } from "../../schema.ts";

export const eventListDefinition = defineBlock({
  type: "event-list",
  title: "Events",
  description: "The upcoming events from your Events collection, soonest first, each with its day, time, place and a short description. Events that have passed leave the list when the site is next published. Add events in the collection; this block shows them.",
  source: "library",
  collection: "events",
  showsWhenEmpty: true,
  fields: {
    heading: { kind: "text", label: "Heading", max: 90, help: "Names the list of events for everyone, including screen reader users." },
    intro: { kind: "text", label: "Intro", max: 240, required: false },
    emptyText: { kind: "text", label: "Text while there are no events", max: 160, help: "Shown when no event is coming up." },
  },
  buttons: "row",
  variants: [
    { name: "list", looks: "the events as a list", description: "One row per event, divided by soft lines, with its day and time above its name, place and description." },
    { name: "cards", looks: "the events as cards", description: "The events are cards in a grid, each with its day and time, name, place and description." },
  ],
  placement: { position: "any", maxPerPage: 1, rhythm: "section" },
  motion: { entrance: "default" },
  example: {
    heading: "A short heading that introduces the events",
    intro: "A sentence about what is coming up.",
    emptyText: "No events yet",
  },
});
