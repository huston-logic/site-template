// One script per job (ids in src/edit-mode/jobs.ts): the shortest way an owner has in today's editor, on the sample page in
// the demo. A job with no way throws CannotDo with the reason. Every tap goes through the driver; find things with locators,
// never with fixed words from the page (the sample page's words may change).
//
// Where a job has parts, the script does the part named first, and says so. In swap-photo the
// photo's hidden description is left as it is.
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

/** The plain Add at the end of a section's list. */
const add = (d: TapDriver, page: Page, block: string, name: string): Promise<void> => d.tap(page.locator(`[data-block="${block}"]`).getByRole("button", { name: new RegExp(`^${name} to `) }));
/** The item just added, as the page draws it. */
const added = (page: Page, block: string): Locator => page.locator(`[data-block="${block}"] [data-hl-item="new"]`);

/** A new item of two lines: Add, the first, Next, the second, Done. */
async function twoLines(d: TapDriver, page: Page, block: string, name: string, first: string, second: string): Promise<void> {
  await add(d, page, block, name);
  await d.type(first);
  await d.tap(press(page, "Next"));
  await d.type(second);
  await d.tap(press(page, "Done"));
  await d.expectShown(added(page, block), first);
  await d.expectShown(added(page, block), second);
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

/** Hide, then Show again. Showing it again takes the count back to none, so the save is checked between the two. */
async function hideAndShow(d: TapDriver, page: Page, block: string): Promise<void> {
  await d.tap(page.locator(`[data-block="${block}"]`), { at: { x: 4, y: 4 } });
  await d.tap(press(page, "Hide"));
  expect(await d.saved(), "hiding the section saved a change").toBe(true);
  const show = page.getByRole("button", { name: /^Show again:/ });
  await d.tap(show);
  await expect(show).toHaveCount(0);
}

export const SCRIPTS: Record<string, JobScript> = {
  // Closed for one day. A sentence does it in one go (SENTENCES).
  // Quick changes, the job, the day (not a tap), Save.
  "closed-day": async (d, page) => {
    const day = dayAfter(todayIn(siteConfig.business.timeZone, new Date()), 5);
    await job(d, page, "closed-day");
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
  "change-price": async (d, page) => {
    const price = field(page, "price-list", "/items/0/price");
    await d.tap(price);
    await d.type("8", { replace: true });
    await d.tap(press(page, "Done"));
    await d.expectShown(price, "$8.00");
  },
  // The phone number (the part named first).
  "contact-details": (d, page) => words(d, page, field(page, "business-details", "/phone"), "(555) 010-0199"),
  // Three photos at once, their words filled in by the button that does it, and one Save.
  "gallery-photos": async (d, page) => {
    const photos = ["bowl-and-lemons.jpg", "vase-and-pears.jpg", "bowl-and-lemons.jpg"].map((name, n) => ({ ...samplePhoto(name), name: `work-${n + 1}.jpg` }));
    await d.pickFile(page.locator('[data-block="gallery"]').getByRole("button", { name: /^Add photos to / }), photos);
    await d.tap(press(page, "Describe them for me"));
    await d.tap(press(page, "Save"));
    await expect(added(page, "gallery")).toHaveCount(photos.length);
    await d.expectShown(page.getByRole("region", { name: "Edit mode demo" }), "1 change");
  },
  "add-review": async (d, page) => {
    await add(d, page, "testimonials", "Add a review");
    await d.type("The best rye in town.");
    await d.tap(box(page, "Their name"));
    await d.type("Jo Park");
    await d.tap(sheet(page).getByRole("checkbox"));
    await d.tap(press(page, "Save"));
    await d.expectShown(added(page, "testimonials"), "The best rye in town.");
    await d.expectShown(added(page, "testimonials"), "Jo Park");
  },
  // Adds a service: its name and its words.
  services: (d, page) => twoLines(d, page, "highlights", "Add an item", "Wedding cakes", "Tiered cakes, tasted and planned with you."),
  // Adds a team member.
  "team-member": async (d, page) => {
    await add(d, page, "team", "Add a team member");
    await d.type("Pat Example");
    await d.tap(box(page, "Role"));
    await d.type("Pastry cook");
    await d.tap(press(page, "Save"));
    await d.expectShown(added(page, "team"), "Pat Example");
    await d.expectShown(added(page, "team"), "Pastry cook");
  },
  // Its last day (the part that ends it); its words are words like any others.
  "special-offer": async (d, page) => {
    const day = field(page, "offer", "/endsOn");
    await d.tap(day);
    await d.setDate(sheet(page).getByLabel("Day", { exact: true }), `${new Date().getFullYear() + 1}-12-24`);
    await d.tap(press(page, "Done"));
    await d.expectShown(day, "Ends December 24");
  },
  "question-answer": (d, page) => twoLines(d, page, "faq", "Add a question", "Do you deliver?", "Yes, within Sample City."),
  "write-post": async (d, page) => {
    await add(d, page, "latest-posts", "Add a post");
    await d.type("Warm rolls on Sundays");
    // The summary fills itself with the post's own first words.
    await d.tap(box(page, "Your post"));
    await d.type("Rye is back on the shelf this week. Come by early, it goes fast.");
    await d.tap(press(page, "Save"));
    await d.expectShown(added(page, "latest-posts"), "Warm rolls on Sundays");
    await d.expectShown(added(page, "latest-posts"), "Rye is back on the shelf this week.");
  },
  "add-event": async (d, page) => {
    const year = new Date().getFullYear() + 1;
    await add(d, page, "event-list", "Add an event");
    await d.type("Pie day");
    await d.setDate(sheet(page).getByLabel("Day", { exact: true }), `${year}-03-05`);
    await d.tap(box(page, "Description (optional)"));
    await d.type("Slices and coffee all morning.");
    await d.tap(press(page, "Save"));
    for (const words of ["Pie day", `March 5, ${year}`, "Slices and coffee all morning."]) await d.expectShown(added(page, "event-list"), words);
  },
  "price-list-item": (d, page) => words(d, page, field(page, "price-list", "/items/1/name"), "Dark rye loaf"),
  // The button's words.
  "button-words": (d, page) => words(d, page, field(page, "hero", "/action/label"), "Order today"),
  // Under a part's words: the part, Add a button, its words (not a tap), Where it goes, a page, Save.
  "add-button": async (d, page) => {
    await d.tap(page.locator(`[data-block="faq"]`), { at: { x: 4, y: 4 } });
    await d.tap(press(page, "Add a button"));
    await d.type("Order today");
    await d.tap(press(page, "Where it goes"));
    await d.tap(sheet(page).getByRole("group", { name: "One of your pages" }).getByRole("button").first());
    await d.tap(press(page, "Save"));
    await d.expectDrafted("Order today");
  },
  // To one of the site's pages. A web address instead (a booking service) takes a tap into the box and "Use this address": one more.
  "book-now": async (d, page) => {
    await d.tap(field(page, "hero", "/action/label"));
    await d.tap(sheet(page).getByRole("button", { name: /^Where it goes: / }));
    await d.tap(sheet(page).getByRole("group", { name: "One of your pages" }).getByRole("button").first());
  },
  // The job opens its own short screen with the first network's box ready; an address needs no https://.
  "social-links": async (d, page) => {
    await job(d, page, "social-links");
    await d.type("instagram.com/example.bakery2", { replace: true });
    await d.tap(press(page, "Save"));
    await d.expectDrafted("https://instagram.com/example.bakery2");
  },
  "add-video": async (d, page) => {
    await add(d, page, "video-list", "Add a video");
    await d.type("Kneading the dough");
    await d.tap(box(page, "Video address"));
    await d.type("https://www.youtube.com/watch?v=aqz-KE-bpKQ");
    await d.tap(press(page, "Save"));
    await d.expectShown(added(page, "video-list"), "Kneading the dough");
    await d.expectDrafted("aqz-KE-bpKQ");
  },
  "replace-pdf": cannot("The sample page has no PDF, and the demo uploads nothing, so it has no file for a button to go to. In the real editor, Where it goes lists the owner's files."),
  "hide-and-show": (d, page) => hideAndShow(d, page, "highlights"),
  // The service area is a Business fact. It is on no page yet, so the owner sees nothing change.
  "areas-served": async (d, page) => {
    await job(d, page, "areas-served");
    await d.type("Sample City, Northside and Riverside", { replace: true });
    await d.tap(press(page, "Save"));
    await d.expectDrafted("Sample City, Northside and Riverside");
  },
  // Renames a menu link where it is, in the footer (the part named first); the header's is one tap further on a phone.
  "menu-links": async (d, page) => {
    const link = page.locator("footer nav a").first();
    await d.tap(link);
    if (siteConfig.fixedMenu) {
      await expect(press(page, "Go to this page")).toBeVisible();
      await expect(press(page, "Change its name in the menu")).toHaveCount(0);
      throw new CannotDo("This site's menu is code, so the editor has nothing to rename it with.");
    }
    await d.tap(press(page, "Change its name in the menu"));
    await d.type("Our bakery", { replace: true });
    await d.tap(press(page, "Save"));
    await d.expectShown(link, "Our bakery");
    await d.expectDrafted("Our bakery");
  },
  // One question; the two Google boxes are filled in from the name.
  "new-page": async (d, page) => {
    await job(d, page, "new-page");
    await d.type("Catering");
    await d.tap(press(page, "Make the page"));
    await d.expectDrafted("Catering");
    await d.expectDrafted("Catering from Example Bakery");
  },
  // The story about the shop is the first paragraph beside the photo.
  "about-story": (d, page) => words(d, page, field(page, "photo-text", "/paragraphs/0/text"), "Three generations have baked here."),
  hiring: (d, page) => hideAndShow(d, page, "hiring"),
  "before-and-after": async (d, page) => {
    await add(d, page, "before-after", "Add a pair");
    for (const [i, said] of ["The old counter with peeling paint", "The same counter painted blue"].entries()) {
      await d.pickFile(press(page, "Choose a photo").nth(i), samplePhoto());
      await d.type(said);
    }
    await d.tap(press(page, "Done"));
    for (const i of [0, 1]) await d.expectPhoto(added(page, "before-after").locator("img").nth(i));
  },
  "booking-days": cannot("Booking is off on the sample site, and the editor has no screen for days that cannot be booked."),
  "catalog-piece": cannot("The sample site has no catalog."),
  "gift-card-amounts": cannot("Gift cards are off on the sample site, and the editor has no screen for their amounts."),
  // A ready-made look: colors and fonts together. Style is on Quick changes itself, under "Everything else".
  "logo-colors": async (d, page) => {
    await quick(d, page);
    await d.tap(press(page, "Style"));
    if (siteConfig.fixedBrand) {
      await expect(sheet(page).getByText("Your brand is set by Huston Logic.")).toBeVisible();
      await expect(sheet(page).getByRole("button", { name: /Try the look/ })).toHaveCount(0);
      throw new CannotDo("This site's brand is set by Huston Logic.");
    }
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
