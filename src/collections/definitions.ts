// The seven collection kinds: their fields, limits, sort and example items. Import-free apart from its siblings. Fields use
// the block field schema, so one validator judges blocks and items. Labels and help are template UI copy.
import { CONTACT_PATH } from "../blocks/schema.ts";
import type { Fields } from "../blocks/schema.ts";
import { MAX_ITEM_OPTIONS, MAX_PHOTOS } from "../catalog/schema.ts";
import { exampleCatalog } from "../catalog/example.ts";
import type { CollectionDefinition, LoadedItem } from "./schema.ts";

const example = (kind: LoadedItem["kind"], slug: string, data: Record<string, unknown>): LoadedItem => ({ kind, slug, status: "live", data });

const postFields = {
  title: { kind: "text", label: "Title", max: 90 },
  description: { kind: "text", label: "Summary", max: 170, help: "The search description, and the summary shown in lists." },
  date: { kind: "date", label: "Date", help: "The day the post was written, like 2026-03-27." },
  updated: { kind: "date", label: "Updated", required: false, help: "Only when the post was changed later." },
  image: { kind: "image", shape: "3:2", label: "Photo", required: false },
  body: { kind: "body", label: "Post", maxParts: 200, maxChars: 40000 },
} as const satisfies Fields;

const videoFields = {
  title: { kind: "text", label: "Title", max: 90 },
  url: { kind: "video", label: "Video address", help: "A YouTube or Vimeo address." },
  caption: { kind: "text", label: "Caption", max: 200, required: false },
  date: { kind: "date", label: "Date" },
} as const satisfies Fields;

const episodeFields = {
  title: { kind: "text", label: "Title", max: 90 },
  url: { kind: "audio", label: "Episode address", help: "A Spotify or Apple Podcasts episode address." },
  summary: { kind: "text", label: "Summary", max: 300, required: false },
  date: { kind: "date", label: "Date" },
} as const satisfies Fields;

const testimonialFields = {
  quote: { kind: "text", label: "Quote", max: 600, help: "Only words the client really said." },
  name: { kind: "text", label: "Name", max: 80, help: "The named person who said it." },
  role: { kind: "text", label: "Role", max: 60, required: false },
  organization: { kind: "text", label: "Business", max: 80, required: false },
  order: { kind: "number", label: "Order", min: 0, max: 999, help: "Lower numbers come first." },
} as const satisfies Fields;

const teamFields = {
  name: { kind: "text", label: "Name", max: 80 },
  role: { kind: "text", label: "Role", max: 60 },
  bio: { kind: "text", label: "Bio", max: 400, required: false },
  photo: { kind: "image", shape: "4:5", label: "Photo", required: false },
  order: { kind: "number", label: "Order", min: 0, max: 999, help: "Lower numbers come first." },
} as const satisfies Fields;

const eventFields = {
  name: { kind: "text", label: "Name", max: 90 },
  start: { kind: "datetime", label: "Starts", dayAlone: true, help: "The day it is on, with the time it begins when it has one, in your business's time zone: 2026-03-27 or 2026-03-27T18:30." },
  end: { kind: "datetime", label: "Ends", required: false },
  place: { kind: "text", label: "Place", max: 120, required: false },
  description: { kind: "text", label: "Description", max: 300, required: false },
  link: { kind: "link", label: "Link", required: false, help: "A page with more about the event, like tickets or a sign-up." },
} as const satisfies Fields;

const catalogFields = {
  name: { kind: "text", label: "Name", max: 80 },
  photos: {
    kind: "list",
    label: "Photos",
    of: { kind: "image", shape: "4:5", label: "Photo" },
    min: 1,
    max: MAX_PHOTOS,
    help: "The first photo is the cover. Each needs a few words of alt text that say what it shows.",
  },
  description: { kind: "text", label: "Description", word: "Description", max: 600 },
  filters: { kind: "filter-values", label: "Filters", required: false, help: "For each filter, the values that fit this piece. Leave a filter out when it does not apply." },
  price: { kind: "price", label: "Price", help: 'A low and a high in whole currency units, or "ask" to show "Price on request".' },
  options: { kind: "option-groups", label: "Options", required: false, help: `Up to ${MAX_ITEM_OPTIONS} option groups from the pricing table that change this piece's estimate.` },
  perPerson: { kind: "boolean", label: "Per-person fee", required: false, help: "The pricing table's per-person fee applies to this piece." },
  available: { kind: "boolean", label: "Available", required: false, help: 'Write false for a piece that stays on the site but cannot be ordered right now. Leave it out when it is available.' },
  order: { kind: "number", label: "Order", min: 0, max: 9999, help: "Lower numbers come first." },
} as const satisfies Fields;

const postBody = [
  { type: "heading", level: 2, text: "[[A heading that opens the first section]]" },
  { type: "paragraph", text: ["[[A paragraph that explains the first idea. Questions? ]]", { text: "Get in touch", href: CONTACT_PATH }, "."] },
  { type: "list", style: "bullet", items: ["[[First point]]", "[[Second point]]"] },
  { type: "quote", text: "[[A short quote worth pulling out]]", source: "[[Who said it]]" },
  {
    type: "photo",
    image: { src: "/images/examples/window-light.jpg", alt: "Soft light falling through a window onto a wooden table" },
    caption: "[[A caption for the photo]]",
  },
];

export const collections: CollectionDefinition[] = [
  {
    kind: "posts",
    title: "Posts",
    singular: "post",
    description: "Blog posts. Each one is a page at /blog/<slug>, listed newest first on /blog.",
    fields: postFields,
    sort: "date",
    labelField: "title",
    example: [
      example("posts", "example", {
        title: "[[Post title]]", description: "[[A sentence that says what the post is about]]", date: "2026-03-27",
        image: { src: "/images/examples/vase-and-pears.jpg", alt: "A pale blue vase beside a blue pear and a rust-red pear on a table" },
        body: postBody,
      }),
      example("posts", "example-two", {
        title: "[[Second post title]]", description: "[[A sentence that says what this post is about]]", date: "2026-02-20",
        image: { src: "/images/examples/bowl-and-lemons.jpg", alt: "A shallow bowl holding three blue fruits beside one rust-red fruit" },
        body: postBody.slice(0, 2),
      }),
      example("posts", "example-three", { title: "[[Third post title]]", description: "[[A sentence that says what this post is about]]", date: "2026-01-12", body: postBody.slice(0, 2) }),
    ],
  },
  {
    kind: "videos",
    title: "Videos",
    singular: "video",
    description: "Videos from YouTube or Vimeo. A video plays on the page only when a visitor presses play.",
    fields: videoFields,
    sort: "date",
    labelField: "title",
    example: [
      example("videos", "example", { title: "[[Video title]]", url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", caption: "[[A sentence that says what to expect]]", date: "2026-03-27" }),
      example("videos", "example-two", { title: "[[Second video title]]", url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", date: "2026-02-20" }),
      example("videos", "example-three", { title: "[[Third video title]]", url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", date: "2026-01-12" }),
    ],
  },
  {
    kind: "episodes",
    title: "Podcast episodes",
    singular: "episode",
    description: "Podcast episodes from Spotify or Apple Podcasts. An episode plays on the page only when a visitor presses play.",
    fields: episodeFields,
    sort: "date",
    labelField: "title",
    example: [
      example("episodes", "example", { title: "[[Episode title]]", url: "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk", summary: "[[A sentence or two about the episode]]", date: "2026-03-27" }),
      example("episodes", "example-two", { title: "[[Second episode title]]", url: "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk", date: "2026-02-20" }),
      example("episodes", "example-three", { title: "[[Third episode title]]", url: "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk", date: "2026-01-12" }),
    ],
  },
  {
    kind: "testimonials",
    title: "Testimonials",
    singular: "testimonial",
    description: "Quotes from named clients, in the order you choose. Never write one the client did not say.",
    fields: testimonialFields,
    sort: "order",
    labelField: "name",
    example: [
      example("testimonials", "example", { quote: "[[Client quote, from a named client]]", name: "[[Client name]]", role: "[[Client role]]", organization: "[[Client business]]", order: 1 }),
      example("testimonials", "example-two", { quote: "[[Second client quote, from a named client]]", name: "[[Second client name]]", order: 2 }),
      example("testimonials", "example-three", { quote: "[[Third client quote, from a named client]]", name: "[[Third client name]]", order: 3 }),
    ],
  },
  {
    kind: "team",
    title: "Team",
    singular: "team member",
    description: "The people on the team, in the order you choose.",
    fields: teamFields,
    sort: "order",
    labelField: "name",
    example: [
      example("team", "example", {
        name: "[[Team member name]]", role: "[[Team member role]]", bio: "[[Two sentences about this person]]",
        photo: { src: "/images/examples/jug-and-cups.jpg", alt: "A tall blue jug beside two small cups on a table" },
        order: 1,
      }),
      example("team", "example-two", {
        name: "[[Second team member name]]", role: "[[Second team member role]]",
        photo: { src: "/images/examples/candle-and-plate.jpg", alt: "A lit pale candle beside a blue egg-shaped object on a white plate" },
        order: 2,
      }),
      example("team", "example-three", { name: "[[Third team member name]]", role: "[[Third team member role]]", order: 3 }),
    ],
  },
  {
    kind: "catalog",
    title: "Catalog",
    singular: "piece",
    description: "The pieces in the catalog, in the order you choose. Each is a page under the catalog page, with a price estimate and a quote request.",
    fields: catalogFields,
    sort: "order",
    labelField: "name",
    example: exampleCatalog.items.slice(0, 3),
  },
  {
    kind: "events",
    title: "Events",
    singular: "event",
    description: "Events with a day, and a time, a place and a short description when they have them. The list shows the upcoming ones, soonest first, and leaves out events that have passed (at the next publish: the site is static).",
    fields: eventFields,
    sort: "start",
    labelField: "name",
    example: [
      // Sample events, far in the future so the showcase always lists them; Edit mode's section pieces shift them to the coming weeks.
      example("events", "example", { name: "Open evening", start: "2099-03-27T18:30", end: "2099-03-27T20:00", place: "At the shop", description: "Come in, look around and ask me anything." }),
      example("events", "example-two", { name: "Saturday workshop", start: "2099-04-10T10:00", place: "At the shop", description: "A hands-on morning for beginners. Everything is provided." }),
      example("events", "example-three", { name: "Spring showcase", start: "2099-05-02T17:00", place: "Main Street", description: "A look at what I have been working on this season." }),
    ],
  },
];

export function collectionFor(kind: string): CollectionDefinition | undefined {
  return collections.find((c) => c.kind === kind);
}
