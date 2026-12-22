// The made-up business of /blocks/sample (docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md, 4.1): one page of a
// small bakery, built from library sections with example words, so the try-it demo can change every kind of thing an owner
// has. Obviously example values (a reserved example.com address, a fictional 555 number); nothing here reaches a real page,
// and the page is built and removed with /blocks. Plain data with no Node or Next imports: the page, the build
// (scripts/finish-build.mjs) and the tests all load it.
import { shiftSampleEvents } from "../blocks/event-time.ts";
import { CONTACT_PATH, type BlockInstance } from "../blocks/schema.ts";
import type { LoadedItem } from "../collections/schema.ts";
import type { OwnFrame } from "../components/layout/own-frame.ts";
import type { BusinessData } from "../settings/business.ts";
import type { NoticeData } from "../settings/notice.ts";

export const SAMPLE_PATH = "/blocks/sample";

type SampleKind = "team" | "testimonials" | "events" | "videos" | "posts";

const item = (kind: SampleKind, slug: string, data: Record<string, unknown>): LoadedItem => ({ kind, slug, status: "live", data });

const photos = {
  vase: { src: "/images/examples/vase-and-pears.jpg", alt: "A pale blue vase beside a blue pear and a rust-red pear on a table" },
  bowl: { src: "/images/examples/bowl-and-lemons.jpg", alt: "A shallow bowl holding three blue fruits beside one rust-red fruit" },
  jug: { src: "/images/examples/jug-and-cups.jpg", alt: "A tall blue jug beside two small cups on a table" },
  books: { src: "/images/examples/stacked-books.jpg", alt: "A pale ball resting on a stack of three thick books" },
  candle: { src: "/images/examples/candle-and-plate.jpg", alt: "A lit pale candle beside a blue egg-shaped object on a white plate" },
  pot: { src: "/images/examples/window-light.jpg", alt: "A blue pot with three sticks in it, beside two stacked stones on a sunny table" },
} as const;

const weekday = { opens: "08:00", closes: "17:00" } as const;

const business: BusinessData = {
  name: "Example Bakery",
  phone: "(555) 010-0143",
  email: "hello@example.com",
  address: ["123 Example Street", "Sample City, ST 00000"],
  serviceArea: "Sample City and nearby towns",
  hours: { monday: weekday, tuesday: weekday, wednesday: weekday, thursday: weekday, friday: weekday, saturday: { opens: "09:00", closes: "13:00" }, sunday: "closed" },
  hoursNote: "The first loaves are ready when the doors open.",
  social: [
    { network: "instagram", url: "https://www.instagram.com/example" },
    { network: "facebook", url: "https://www.facebook.com/example" },
  ],
};

const notice: NoticeData = { text: "Now taking holiday orders", endsOn: null };

/** The offer's last day in the data is only a stand-in: `sampleBlocks` works out the one a page shows. */
const OFFER_ENDS = "2099-01-15";

const blocks: BlockInstance[] = [
  {
    type: "hero",
    content: {
      eyebrow: "Your neighborhood bakery",
      title: "Fresh bread, baked every morning",
      intro: "Loaves, pastries and birthday cakes, made by hand on Example Street.",
      action: { label: "Order a cake", href: CONTACT_PATH },
    },
  },
  {
    type: "offer",
    content: {
      eyebrow: "This month only",
      heading: "Two rye loaves for the price of one",
      body: "Say the word at the counter, any weekday before noon.",
      endsOn: OFFER_ENDS,
    },
  },
  {
    type: "photo-text",
    content: {
      image: photos.vase,
      heading: "A small bakery with a big oven",
      paragraphs: [
        { text: "Example Bakery is a family shop. The dough is mixed the night before and baked before sunrise." },
        { text: "Stop in for a warm loaf, or sit by the window with a coffee." },
      ],
    },
  },
  {
    type: "highlights",
    variant: "three-column",
    content: {
      heading: "What the bakery makes",
      items: [
        { title: "Daily bread", body: "Sourdough, rye and soft white loaves, baked each morning." },
        { title: "Birthday cakes", body: "Pick a size and a flavor, and add a name on top." },
        { title: "Office breakfasts", body: "A box of pastries for the team, ready to pick up at 8." },
      ],
    },
  },
  {
    type: "price-list",
    content: {
      heading: "Bread and cake prices",
      items: [
        { name: "Sourdough loaf", detail: "Baked every morning.", price: "$7.50" },
        { name: "Seeded rye", detail: "Dark, with caraway.", price: "$8.00" },
        { name: "Cinnamon roll", price: "$4.25" },
        { name: "Birthday cake", detail: "Serves twelve. Pick a flavor and a name for the top.", price: "from $45" },
      ],
      note: "Ask at the counter about large orders.",
    },
  },
  {
    type: "gallery",
    content: {
      heading: "From the shop",
      photos: [
        { image: photos.bowl, caption: "Fruit for the morning tarts." },
        { image: photos.jug, caption: "Coffee is always on." },
        { image: photos.books },
        { image: photos.candle, caption: "Ready for a birthday." },
        { image: photos.pot },
        { image: photos.vase, caption: "The table by the window." },
      ],
    },
  },
  {
    type: "before-after",
    content: {
      heading: "The shop, before and after",
      intro: "A new window and a fresh coat of paint.",
      beforeWord: "Before",
      afterWord: "After",
      pairs: [
        { before: photos.pot, after: photos.vase, caption: "The table by the window." },
        { before: photos.candle, after: photos.bowl, caption: "The counter where the tarts sit." },
      ],
    },
  },
  { type: "testimonials", content: { heading: "What customers say" } },
  { type: "team", content: { heading: "Meet the bakers", intro: "The people behind the counter." } },
  {
    type: "faq",
    content: {
      heading: "Common questions",
      items: [
        { question: "How early should a cake be ordered?", answer: "Three days ahead is best. Call the shop if you need one sooner." },
        { question: "Is there anything without nuts?", answer: "Yes. Ask at the counter and we will show you what was baked without nuts that day." },
        { question: "Can I pay by card?", answer: "Yes, by card, phone or cash." },
      ],
    },
  },
  { type: "event-list", content: { heading: "Coming up", intro: "Classes and tastings at the shop.", emptyText: "Nothing is planned right now." } },
  { type: "video-list", content: { heading: "Watch the bakers at work", intro: "Two short sample videos." } },
  { type: "latest-posts", content: { heading: "News from the bakery" } },
  { type: "business-details", content: { heading: "Visit the shop" } },
  {
    type: "hiring",
    content: {
      heading: "Come and bake with us",
      intro: "Two jobs are open at the shop. No experience is needed for the first.",
      jobs: [
        { title: "Counter helper", detail: "Mornings, Thursday to Saturday." },
        { title: "Early baker", detail: "Five days a week, from four in the morning." },
      ],
      action: { label: "Ask about a job", href: CONTACT_PATH },
    },
  },
  {
    type: "closing-cta",
    content: {
      heading: "Have a cake in mind?",
      body: "Say what the day is for and how many people are coming.",
      action: { label: "Ask about a cake", href: CONTACT_PATH },
      note: "Most questions are answered the same day.",
    },
  },
];

const items: Record<SampleKind, LoadedItem[]> = {
  team: [
    item("team", "alex-example", { name: "Alex Example", role: "Head baker", bio: "Alex starts the ovens at four and shapes every sourdough loaf.", photo: photos.jug, order: 1 }),
    item("team", "sam-sample", { name: "Sam Sample", role: "Cake maker", bio: "Sam draws each cake on paper before it is made.", photo: photos.candle, order: 2 }),
    item("team", "jo-sample", { name: "Jo Sample", role: "Shop manager", bio: "Jo runs the counter and takes the orders.", order: 3 }),
  ],
  testimonials: [
    item("testimonials", "a-customer", { quote: "The sourdough is the reason I walk the long way to work.", name: "A. Customer", order: 1 }),
    item("testimonials", "b-customer", { quote: "They wrote my son's name on the cake just the way he spells it.", name: "B. Customer", order: 2 }),
    item("testimonials", "c-customer", { quote: "The office breakfast box was ready on time and still warm.", name: "C. Customer", organization: "Example Office", order: 3 }),
  ],
  // The times of day are what counts here: `sampleEvents` moves the days, so a page never shows these dates.
  events: [
    item("events", "bread-class", { name: "Bread class for beginners", start: "2099-01-05T18:00", end: "2099-01-05T20:00", place: "At the shop", description: "Shape a loaf, bake it and take it home. Flour and aprons are provided." }),
    item("events", "cake-tasting", { name: "Cake tasting", start: "2099-01-06T10:00", end: "2099-01-06T12:00", place: "At the shop", description: "Try five cakes and pick a favorite. Free, no booking needed." }),
    item("events", "kids-morning", { name: "Cookie morning for kids", start: "2099-01-07T09:30", place: "At the shop", description: "Children decorate their own cookies while grown-ups have coffee." }),
  ],
  videos: [
    item("videos", "shaping-a-loaf", { title: "Shaping a loaf", url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", caption: "A sample video. Your own would show here.", date: "2026-03-27" }),
    item("videos", "icing-a-cake", { title: "Icing a cake", url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", caption: "Another sample video.", date: "2026-02-20" }),
  ],
  posts: [
    // Their cards lead to /blog/<slug> pages that do not exist: accepted, as the sample page never reaches a production build.
    item("posts", "sample-holiday-orders", {
      title: "Holiday orders are open", description: "Pies, rolls and iced cookies for the holidays, and how to order them.", date: "2026-03-27", image: photos.candle,
      body: [{ type: "paragraph", text: "Call or stop in to order. Pick up any morning before the holiday." }],
    }),
    item("posts", "sample-new-rye", {
      title: "A new rye loaf", description: "A darker loaf with caraway seeds joins the shelf.", date: "2026-02-20", image: photos.bowl,
      body: [{ type: "paragraph", text: "It is baked with the other loaves each morning. Ask for a taste at the counter." }],
    }),
  ],
};

/** The sample business: its page (title and description for search, and its sections), its details, its announcement, its items and the words of its header and footer. */
export const sampleSite: {
  path: typeof SAMPLE_PATH;
  title: string;
  description: string;
  business: BusinessData;
  notice: NoticeData;
  /** The header, footer and announcement: only the sample's own words and links. */
  frame: OwnFrame;
  blocks: BlockInstance[];
  items: Record<SampleKind, LoadedItem[]>;
} = {
  path: SAMPLE_PATH,
  title: "Example Bakery | Bread and cakes in Sample City",
  description: "Fresh bread, pastries and birthday cakes, baked every morning on Example Street in Sample City. A made-up business for trying the editor.",
  business,
  notice,
  frame: {
    business,
    notice,
    tagline: "Bread, pastries and cakes, baked fresh every day.",
    brandLine: "A. Baker · Sample City",
    menu: [{ label: "Home", href: SAMPLE_PATH }],
    home: SAMPLE_PATH,
  },
  blocks,
  items,
};

/** The sample events with their days worked out from `today` (YYYY-MM-DD): the first a week ahead, then every two weeks. */
export function sampleEvents(today: string): LoadedItem[] {
  return shiftSampleEvents(items.events, today);
}

/** The sample page's sections, the offer's last day three weeks after `today` (YYYY-MM-DD), so it is always ahead. */
export function sampleBlocks(today: string): BlockInstance[] {
  const ends = new Date(Date.parse(`${today}T00:00:00Z`) + 21 * 86_400_000).toISOString().slice(0, 10);
  return blocks.map((block) => (block.type === "offer" ? { ...block, content: { ...(block.content as Record<string, unknown>), endsOn: ends } } : block));
}
