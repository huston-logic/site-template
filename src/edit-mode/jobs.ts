// The changes owners make most, as data (design build 12, sections 4.2 and 11): the tap budgets, `npm run report:taps` and,
// later, the Quick changes screen read this one list. Import-free.

/** What a site needs for a job to make sense there; a screen that lists jobs offers only those the site can do. */
export type Need =
  | "hours"
  | "announcement"
  | "photo"
  | "price"
  | "contact"
  | "gallery"
  | "reviews"
  | "services"
  | "team"
  | "offer"
  | "faq"
  | "blog"
  | "events"
  | "priceList"
  | "button"
  | "booking"
  | "social"
  | "video"
  | "pdf"
  | "menu"
  | "pages"
  | "hiring"
  | "beforeAfter"
  | "catalog"
  | "giftCards"
  | "brand"
  | "uploads";

/** The needs a site's own section can answer (`serves` in its definition). A photo, a price and a button are found in the content itself. */
export type ServedNeed = Extract<Need, "hours" | "faq" | "services" | "gallery" | "priceList" | "team" | "offer" | "hiring" | "beforeAfter" | "video">;

/**
 * Where the Quick changes screen takes the owner: a screen of the sheet (`focus` is the fact to start on), a thing to add,
 * a kind of thing to point at, or the ask line with words filled in. Where a job's own screen is not built yet, it names
 * the nearest one there is, and the change that builds it changes this one line.
 */
export type Go =
  | { screen: "closure" | "hours" | "announcement" | "business" | "post" | "new-page" | "style" | "search-text" | "menu" | "catalog" | "contact" | "social" | "areas"; focus?: string }
  | { add: Need }
  | { point: "words" | "photo" | "price" | "button" | "section" }
  | { ask: string };

export type Job = {
  id: string;
  /** The number in the design's table. */
  n: number;
  /** 1: every owner, often. 2: most owners, a few times a year. 3: some owners, about once a year. */
  tier: 1 | 2 | 3;
  /** Taps from "Edit mode is open" to "saved as a draft". */
  budget: 2 | 3 | 4;
  /** The job in the owner's words. */
  words: string;
  needs: readonly Need[];
  go: Go;
  /** For a job that adds something: the thing, as the New screen lists it. */
  adds?: string;
};

export const JOBS: readonly Job[] = [
  { id: "closed-day", n: 1, tier: 1, budget: 2, words: "We're closed or have different hours for a day", needs: ["hours"], go: { screen: "closure" } },
  { id: "regular-hours", n: 2, tier: 1, budget: 2, words: "Change our regular hours", needs: ["hours"], go: { screen: "hours" } },
  { id: "announcement", n: 3, tier: 1, budget: 2, words: "Put an announcement at the top of the site", needs: ["announcement"], go: { screen: "announcement" } },
  { id: "fix-words", n: 4, tier: 1, budget: 2, words: "Fix or change some words", needs: [], go: { point: "words" } },
  { id: "swap-photo", n: 5, tier: 1, budget: 2, words: "Swap a photo", needs: ["photo", "uploads"], go: { point: "photo" } },
  { id: "change-price", n: 6, tier: 1, budget: 2, words: "Change a price", needs: ["price"], go: { point: "price" } },
  { id: "contact-details", n: 7, tier: 1, budget: 2, words: "Change our phone, email or address", needs: ["contact"], go: { screen: "contact", focus: "/phone" } },
  { id: "gallery-photos", n: 8, tier: 2, budget: 3, words: "Add photos of recent work", needs: ["gallery", "uploads"], go: { add: "gallery" }, adds: "Photos" },
  { id: "add-review", n: 9, tier: 2, budget: 3, words: "Add a review", needs: ["reviews"], go: { add: "reviews" }, adds: "A review" },
  { id: "services", n: 10, tier: 2, budget: 3, words: "Add, change or remove a service", needs: ["services"], go: { add: "services" }, adds: "A service" },
  { id: "team-member", n: 11, tier: 2, budget: 3, words: "Add or remove a team member, or change a bio or photo", needs: ["team"], go: { add: "team" }, adds: "A team member" },
  { id: "special-offer", n: 12, tier: 2, budget: 3, words: "Run a special offer with a last day", needs: ["offer"], go: { point: "words" } },
  { id: "question-answer", n: 13, tier: 2, budget: 3, words: "Add a question and answer", needs: ["faq"], go: { add: "faq" }, adds: "A question and answer" },
  { id: "write-post", n: 14, tier: 2, budget: 3, words: "Write a post or some news", needs: ["blog"], go: { screen: "post" }, adds: "A post or some news" },
  { id: "add-event", n: 15, tier: 2, budget: 3, words: "Add an event", needs: ["events"], go: { add: "events" }, adds: "An event" },
  { id: "price-list-item", n: 16, tier: 2, budget: 3, words: "Change something on our menu or price list", needs: ["priceList"], go: { point: "price" } },
  { id: "button-words", n: 17, tier: 2, budget: 3, words: "Change a button's words or where it goes", needs: ["button"], go: { point: "button" } },
  { id: "book-now", n: 18, tier: 2, budget: 3, words: "Change where a button goes", needs: ["button"], go: { point: "button" } },
  { id: "social-links", n: 19, tier: 3, budget: 4, words: "Change our social media links", needs: ["social"], go: { screen: "social" } },
  { id: "add-video", n: 20, tier: 3, budget: 4, words: "Add a video by its link", needs: ["video"], go: { add: "video" }, adds: "A video" },
  { id: "replace-pdf", n: 21, tier: 3, budget: 4, words: "Replace a PDF, such as a menu or a form", needs: ["pdf", "uploads"], go: { point: "button" } },
  { id: "hide-and-show", n: 22, tier: 3, budget: 4, words: "Hide part of a page for the season, then show it again", needs: [], go: { point: "section" } },
  { id: "areas-served", n: 23, tier: 3, budget: 4, words: "Change the towns or areas we serve", needs: [], go: { screen: "areas" } },
  { id: "menu-links", n: 24, tier: 3, budget: 4, words: "Rename, add or reorder a menu link", needs: ["menu"], go: { screen: "menu" } },
  { id: "new-page", n: 25, tier: 3, budget: 4, words: "Make a new page", needs: ["pages"], go: { screen: "new-page" } },
  { id: "about-story", n: 26, tier: 3, budget: 4, words: "Change the story about us", needs: [], go: { point: "words" } },
  { id: "hiring", n: 27, tier: 3, budget: 4, words: "Turn \"We're hiring\" on or off", needs: ["hiring"], go: { point: "section" } },
  { id: "before-and-after", n: 28, tier: 3, budget: 4, words: "Add a before and after pair of photos", needs: ["beforeAfter", "uploads"], go: { add: "beforeAfter" }, adds: "Before and after photos" },
  { id: "booking-days", n: 29, tier: 3, budget: 4, words: "Stop bookings on some days", needs: ["booking"], go: { ask: "Stop bookings on these days: " } },
  { id: "catalog-piece", n: 30, tier: 3, budget: 4, words: "Change a piece for sale or its price", needs: ["catalog"], go: { screen: "catalog" } },
  { id: "gift-card-amounts", n: 31, tier: 3, budget: 4, words: "Change the gift card amounts", needs: ["giftCards"], go: { ask: "Change the gift card amounts to " } },
  { id: "logo-colors", n: 32, tier: 3, budget: 4, words: "Change our logo, colors or look", needs: ["brand"], go: { screen: "style" } },
  { id: "search-text", n: 33, tier: 3, budget: 4, words: "Change how a page looks on Google", needs: [], go: { screen: "search-text" } },
  { id: "add-button", n: 34, tier: 3, budget: 4, words: "Add a button", needs: [], go: { point: "section" } },
];
