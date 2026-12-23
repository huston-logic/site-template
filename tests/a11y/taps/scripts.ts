// One script per job (ids in src/edit-mode/jobs.ts): the shortest way an owner has in today's editor, on the sample page in
// the demo. A job with no way throws CannotDo with the reason. Every tap goes through the driver; find things with locators,
// never with fixed words from the page (the sample page's words may change).
//
// Where a job has parts, the script does the part named first, and says so. Today a new item starts as a copy of the list's
// last one, so an "add" job is done when the new item has none of the copied words left in sight (a photo's hidden
// description is left as it is, here and in swap-photo).
//
// The count rising is not proof: after its last tap a script proves what it typed or picked, on the page (expectShown,
// expectPhoto) or, where the editor draws nothing before publishing, in the draft (expectDrafted).
import { expect, type Locator, type Page } from "@playwright/test";
import { JOBS } from "../../../src/edit-mode/jobs";
import { siteConfig } from "../../../site.config";
import { todayIn } from "../../../src/settings/notice";
import { dayAfter, formatDates } from "../../../src/settings/special-hours";
import { CannotDo, samplePhoto, type TapDriver } from "./driver";

export { CannotDo };
export type JobScript = (d: TapDriver, page: Page) => Promise<void>;

const sheet = (page: Page): Locator => page.getByRole("dialog");
/** A button of the open sheet, card or dialog, by its exact name. */
const press = (page: Page, name: string): Locator => sheet(page).getByRole("button", { name, exact: true });
const box = (page: Page, name: string | RegExp): Locator => sheet(page).getByRole("textbox", { name, exact: typeof name === "string" });
/** A marked field of one section of the page. */
const field = (page: Page, block: string, pointer: string): Locator => page.locator(`[data-block="${block}"] [data-hl-f="${pointer}"]`).first();
/** The hero's headline: what a script taps when any tap will do to open the sheet. */
const headline = (page: Page): Locator => field(page, "hero", "/title");

const cannot = (reason: string): JobScript => async () => {
  throw new CannotDo(reason);
};

/** Words: tap them, type over them, Done. */
async function words(d: TapDriver, page: Page, thing: Locator, text: string): Promise<void> {
  await d.tap(thing);
  await d.type(text, { replace: true });
  await d.tap(press(page, "Done"));
  await d.expectShown(thing, text);
}

/** A photo: tap it, choose a file. It is saved as soon as it is chosen. */
async function photo(d: TapDriver, page: Page, thing: Locator): Promise<void> {
  await d.tap(thing);
  await d.pickFile(press(page, "Choose a photo"), samplePhoto());
  await d.expectPhoto(thing);
}

/** A new item at the end of a list section: tap the section's heading, More, Add a ... Returns the new item. */
async function addListItem(d: TapDriver, page: Page, block: string, row: string): Promise<Locator> {
  await openAddForm(d, page, block, row);
  const item = page.locator(`[data-block="${block}"] [data-hl-item="new"]`);
  await expect(item).toHaveCount(1);
  return item;
}

/** A new team member, event, video or post: tap the section's heading, More, Add a ... */
async function openAddForm(d: TapDriver, page: Page, block: string, row: string): Promise<void> {
  await d.tap(field(page, block, "/heading"));
  await d.tap(press(page, "More"));
  await d.tap(press(page, row));
}

/** Quick changes from the bar, with nothing tapped first. */
const quick = (d: TapDriver, page: Page): Promise<void> => d.tap(page.getByRole("region", { name: "Edit mode demo" }).getByRole("button", { name: "Quick changes", exact: true }));

/** A job of Quick changes, by its words; past the first eight it is under "More things you can do". */
async function job(d: TapDriver, page: Page, id: string): Promise<void> {
  await quick(d, page);
  const words = JOBS.find((entry) => entry.id === id)!.words;
  await expect(press(page, "More things you can do")).toBeVisible();
  if (!(await press(page, words).isVisible())) await d.tap(press(page, "More things you can do"));
  await d.tap(press(page, words));
}

export const SCRIPTS: Record<string, JobScript> = {
  // Closed for one day. A sentence does it in one go (SENTENCES).
  "closed-day": async (d, page) => {
    const day = dayAfter(todayIn(siteConfig.business.timeZone, new Date()), 5);
    await d.tap(field(page, "business-details", "/hours"));
    await d.tap(press(page, "A day off or different hours"));
    await d.setDate(sheet(page).getByLabel("Which day?"), day);
    await d.tap(press(page, "Save"));
    await d.expectShown(field(page, "business-details", "/specialHours"), formatDates(day, day));
  },
  // A tap on the hours opens them.
  "regular-hours": async (d, page) => {
    await d.tap(field(page, "business-details", "/hours"));
    await d.setDate(sheet(page).getByLabel("Monday opens", { exact: true }), "07:30");
    await d.tap(press(page, "Save"));
    await d.expectShown(field(page, "business-details", "/hours"), "7:30");
  },
  // New words and a last day, in the card a tap opens.
  announcement: async (d, page) => {
    const day = dayAfter(todayIn(siteConfig.business.timeZone, new Date()), 5);
    const line = page.locator('[data-hl-doc="settings:notice"] [data-hl-f="/text"]');
    await d.tap(line);
    await d.type("Holiday orders close soon", { replace: true });
    await d.setDate(sheet(page).getByLabel("Show until", { exact: true }), day);
    await d.tap(press(page, "Done"));
    await d.expectShown(line, "Holiday orders close soon");
    await d.expectDrafted(day);
  },
  "fix-words": (d, page) => words(d, page, headline(page), "Fresh bread, every morning"),
  "swap-photo": (d, page) => photo(d, page, page.locator("main [data-hl-photo]").first()),
  "change-price": cannot("The sample page has no price, and no section has a price to change."),
  // The phone number (the part named first).
  "contact-details": (d, page) => words(d, page, field(page, "business-details", "/phone"), "(555) 010-0199"),
  // One photo and its caption (the new item copies both from the last photo).
  "gallery-photos": async (d, page) => {
    const item = await addListItem(d, page, "gallery", "Add a photo");
    await photo(d, page, item.locator("[data-hl-photo]"));
    await d.tap(press(page, "Close"));
    await words(d, page, item.locator('[data-hl-f$="/caption"]'), "A tray of warm rolls.");
  },
  "add-review": cannot('"Add a review" is switched off: new reviews need the client\'s written OK first.'),
  // Adds a service: its name and its words.
  services: async (d, page) => {
    const item = await addListItem(d, page, "highlights", "Add an item");
    await words(d, page, item.locator('[data-hl-f$="/title"]'), "Wedding cakes");
    await words(d, page, item.locator('[data-hl-f$="/body"]'), "Tiered cakes, tasted and planned with you.");
  },
  // Adds a team member.
  "team-member": async (d, page) => {
    await openAddForm(d, page, "team", "Add a team member");
    await d.type("Pat Example");
    await d.tap(box(page, "Role"));
    await d.type("Pastry cook");
    await d.tap(press(page, "Add this team member"));
    await d.expectDrafted("Pat Example");
    await d.expectDrafted("Pastry cook");
  },
  "special-offer": cannot("The sample page has no offer section yet, so there is no last day to change."),
  "question-answer": async (d, page) => {
    const item = await addListItem(d, page, "faq", "Add a question");
    await words(d, page, item.locator('[data-hl-f$="/question"]'), "Do you deliver?");
    await words(d, page, item.locator('[data-hl-f$="/answer"]'), "Yes, within Sample City.");
  },
  "write-post": async (d, page) => {
    await openAddForm(d, page, "latest-posts", "Add a post");
    await d.type("A new rye loaf");
    await d.tap(box(page, "Summary"));
    await d.type("Rye is back on the shelf this week.");
    await d.tap(box(page, "First paragraph"));
    await d.type("Come by early, it goes fast.");
    await d.tap(press(page, "Add this post"));
    await d.expectDrafted("A new rye loaf");
    await d.expectDrafted("Rye is back on the shelf this week.");
    await d.expectDrafted("Come by early, it goes fast.");
  },
  "add-event": async (d, page) => {
    await openAddForm(d, page, "event-list", "Add an event");
    await d.type("Pie day");
    await d.setDate(sheet(page).getByLabel("Starts", { exact: true }), "2027-03-05T10:00");
    await d.tap(box(page, "Place"));
    await d.type("At the shop");
    await d.tap(box(page, "Description"));
    await d.type("Slices and coffee all morning.");
    await d.tap(press(page, "Add this event"));
    await d.expectDrafted("Pie day");
    await d.expectDrafted("2027-03-05");
    await d.expectDrafted("At the shop");
    await d.expectDrafted("Slices and coffee all morning.");
  },
  "price-list-item": cannot("The sample page has no price list yet."),
  // The button's words.
  "button-words": (d, page) => words(d, page, field(page, "hero", "/action/label"), "Order today"),
  // To one of the site's pages. A web address instead (a booking service) takes a tap into the box and "Use this address": one more.
  "book-now": async (d, page) => {
    await d.tap(field(page, "hero", "/action/label"));
    await d.tap(sheet(page).getByRole("button", { name: /^Where it goes: / }));
    await d.tap(sheet(page).getByRole("group", { name: "One of your pages" }).getByRole("button").first());
  },
  // The job opens Business with the first network's box ready.
  "social-links": async (d, page) => {
    await job(d, page, "social-links");
    await d.type("https://www.instagram.com/example.bakery", { replace: true });
    await d.tap(press(page, "Save facts"));
    await d.expectDrafted("https://www.instagram.com/example.bakery");
  },
  "add-video": async (d, page) => {
    await openAddForm(d, page, "video-list", "Add a video");
    await d.type("Kneading the dough");
    await d.tap(box(page, "Video address"));
    await d.type("https://www.youtube.com/watch?v=aqz-KE-bpKQ");
    await d.tap(press(page, "Add this video"));
    await d.expectDrafted("Kneading the dough");
    await d.expectDrafted("aqz-KE-bpKQ");
  },
  "replace-pdf": cannot("The sample page has no PDF, and a button can only go to a page or a web address, not to a file the owner adds."),
  // Hide, then Show again. Showing it again takes the count back to none, so the save is checked between the two.
  "hide-and-show": async (d, page) => {
    await d.tap(page.locator('[data-block="highlights"]'), { at: { x: 4, y: 4 } });
    await d.tap(press(page, "Hide"));
    expect(await d.saved(), "hiding the section saved a change").toBe(true);
    const show = page.getByRole("button", { name: /^Show again:/ });
    await d.tap(show);
    await expect(show).toHaveCount(0);
  },
  // The service area is a Business fact. It is on no page yet, so the owner sees nothing change.
  "areas-served": async (d, page) => {
    await job(d, page, "areas-served");
    await d.type("Sample City, Northside and Riverside", { replace: true });
    await d.tap(press(page, "Save facts"));
    await d.expectDrafted("Sample City, Northside and Riverside");
  },
  // Renames this page's menu link (the part named first). The job puts the cursor in the box.
  "menu-links": async (d, page) => {
    await job(d, page, "menu-links");
    await d.type("Our bakery", { replace: true });
    await d.tap(press(page, "Save"));
    await d.expectDrafted("Our bakery");
  },
  "new-page": async (d, page) => {
    await job(d, page, "new-page");
    await d.type("Catering");
    await d.tap(box(page, /^Title for search/));
    await d.type("Catering from Example Bakery");
    await d.tap(box(page, /^Description for search/));
    await d.type("Trays of bread and pastries for offices and events, baked the same morning.");
    await d.tap(press(page, "Make the page"));
    await d.expectDrafted("Catering");
    await d.expectDrafted("Catering from Example Bakery");
    await d.expectDrafted("Trays of bread and pastries for offices and events, baked the same morning.");
  },
  // The story about the shop is the first paragraph beside the photo.
  "about-story": (d, page) => words(d, page, field(page, "photo-text", "/paragraphs/0/text"), "Three generations have baked here."),
  hiring: cannot('The sample page has no "We\'re hiring" section yet.'),
  "before-and-after": cannot("The sample page has no before-and-after section yet."),
  "booking-days": cannot("Booking is off on the sample site, and the editor has no screen for days that cannot be booked."),
  "catalog-piece": cannot("The sample site has no catalog."),
  "gift-card-amounts": cannot("Gift cards are off on the sample site, and the editor has no screen for their amounts."),
  // A ready-made look: colors and fonts together. Style is on Quick changes itself, under "Everything else".
  "logo-colors": async (d, page) => {
    await quick(d, page);
    await d.tap(press(page, "Style"));
    await d.tap(sheet(page).getByRole("button", { name: /Try the look/ }).first());
  },
  // The title for search (the part named first). The job puts the cursor in the box.
  "search-text": async (d, page) => {
    await job(d, page, "search-text");
    await d.type("Example Bakery | Fresh bread in Sample City", { replace: true });
    await d.tap(press(page, "Save"));
    await d.expectDrafted("Example Bakery | Fresh bread in Sample City");
  },
};

/** For a tier 1 job, the one sentence an owner would type into the ask line instead. */
export const SENTENCES: Record<string, string> = {
  "closed-day": "We're closed Friday",
  "regular-hours": "We now open at 7:30 on Mondays",
  announcement: "Put up a note until Friday that we're taking holiday orders",
  "fix-words": "Change the headline to Fresh bread, every morning",
  "swap-photo": "Swap the first photo",
  "change-price": "A sourdough loaf is now 8 dollars",
  "contact-details": "Our phone number is now (555) 010-0199",
};
