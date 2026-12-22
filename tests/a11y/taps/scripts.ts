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

/** Words: tap them, Text, Change the words, type over them, Done. */
async function words(d: TapDriver, page: Page, thing: Locator, text: string): Promise<void> {
  await d.tap(thing);
  await d.tap(press(page, "Text"));
  await d.tap(press(page, "Change the words"));
  await d.type(text, { replace: true });
  await d.tap(press(page, "Done"));
  await d.expectShown(thing, text);
}

/** A photo: tap it, Image, choose a file, Save. */
async function photo(d: TapDriver, page: Page, thing: Locator): Promise<void> {
  await d.tap(thing);
  await d.tap(press(page, "Image"));
  await d.pickFile(press(page, "Take or choose a photo"), samplePhoto());
  await d.tap(press(page, "Save"));
  await d.expectPhoto(thing);
}

/** A new item at the end of a list section: tap the section's heading, New, Item in this list. Returns the new item. */
async function addListItem(d: TapDriver, page: Page, block: string): Promise<Locator> {
  await d.tap(field(page, block, "/heading"));
  await d.tap(press(page, "New"));
  await d.tap(press(page, "Item in this list"));
  const item = page.locator(`[data-block="${block}"] [data-hl-item="new"]`);
  await expect(item).toHaveCount(1);
  return item;
}

/** A new team member, event, video or post: tap the section's heading, New, Add a ... */
async function openAddForm(d: TapDriver, page: Page, block: string, row: string): Promise<void> {
  await d.tap(field(page, block, "/heading"));
  await d.tap(press(page, "New"));
  await d.tap(press(page, row));
}

/** The Business screen, from a tap on `thing`. */
async function business(d: TapDriver, page: Page, thing: Locator): Promise<void> {
  await d.tap(thing);
  await d.tap(press(page, "Business"));
}

export const SCRIPTS: Record<string, JobScript> = {
  // The hours note is a standing line that never comes down and leaves the hours themselves saying open: no owner's "closed Friday".
  "closed-day": cannot("Hours are weekly only and the announcement cannot be edited: there is nowhere to say one day is different."),
  // Tapping the hours says they "can't be changed here"; the Business tile on that same sheet is the way.
  "regular-hours": async (d, page) => {
    await business(d, page, field(page, "business-details", "/hours"));
    await d.setDate(sheet(page).getByLabel("Monday opens", { exact: true }), "07:30");
    await d.tap(press(page, "Save facts"));
    await d.expectShown(field(page, "business-details", "/hours"), "7:30");
  },
  announcement: cannot('Tapping the announcement says "Huston Logic can change it for you", and it has no end date to set.'),
  "fix-words": (d, page) => words(d, page, headline(page), "Fresh bread, every morning"),
  "swap-photo": (d, page) => photo(d, page, page.locator("main [data-hl-photo]").first()),
  "change-price": cannot("The sample page has no price, and no section has a price to change."),
  // The phone number (the part named first). For a business detail, Text opens the words at once.
  "contact-details": async (d, page) => {
    await d.tap(field(page, "business-details", "/phone"));
    await d.tap(press(page, "Text"));
    await d.type("(555) 010-0199", { replace: true });
    await d.tap(press(page, "Done"));
    await d.expectShown(field(page, "business-details", "/phone"), "(555) 010-0199");
  },
  // One photo and its caption (the new item copies both from the last photo).
  "gallery-photos": async (d, page) => {
    const item = await addListItem(d, page, "gallery");
    await photo(d, page, item.locator("[data-hl-photo]"));
    await words(d, page, item.locator('[data-hl-f$="/caption"]'), "A tray of warm rolls.");
  },
  "add-review": cannot('"Add a testimonial" is switched off: new reviews need the client\'s written OK first.'),
  // Adds a service: its name and its words.
  services: async (d, page) => {
    const item = await addListItem(d, page, "highlights");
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
  "special-offer": cannot("There is no offer section and nothing on a page has a last day."),
  "question-answer": async (d, page) => {
    const item = await addListItem(d, page, "faq");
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
  "price-list-item": cannot("There is no menu or price-list section."),
  // The button's words.
  "button-words": async (d, page) => {
    await d.tap(field(page, "hero", "/action/label"));
    await d.tap(press(page, "Button"));
    await d.tap(press(page, "Change the words"));
    await d.type("Order today", { replace: true });
    await d.tap(press(page, "Done"));
    await d.expectShown(field(page, "hero", "/action/label"), "Order today");
  },
  // To one of the site's pages. A web address instead (a booking service) takes a tap into the box and "Use this address": one more.
  "book-now": async (d, page) => {
    await d.tap(field(page, "hero", "/action/label"));
    await d.tap(press(page, "Button"));
    await d.tap(press(page, "Change where it goes"));
    await d.tap(sheet(page).getByRole("group", { name: "One of your pages" }).getByRole("button").first());
  },
  "social-links": async (d, page) => {
    await business(d, page, headline(page));
    await d.tap(box(page, "Instagram"));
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
    await d.tap(field(page, "highlights", "/heading"));
    await d.tap(press(page, "Section"));
    await d.tap(press(page, "Hide this section"));
    expect(await d.saved(), "hiding the section saved a change").toBe(true);
    const show = page.getByRole("button", { name: /^Show again:/ });
    await d.tap(show);
    await expect(show).toHaveCount(0);
  },
  // The service area is a Business fact. It is on no page yet, so the owner sees nothing change.
  "areas-served": async (d, page) => {
    await business(d, page, headline(page));
    await d.tap(box(page, "Service area"));
    await d.type("Sample City, Northside and Riverside", { replace: true });
    await d.tap(press(page, "Save facts"));
    await d.expectDrafted("Sample City, Northside and Riverside");
  },
  // Renames this page's menu link (the part named first). The row puts the cursor in the box.
  "menu-links": async (d, page) => {
    await d.tap(headline(page));
    await d.tap(press(page, "Switch page"));
    await d.tap(sheet(page).getByRole("button", { name: /^Name in the menu:/ }));
    await d.type("Our bakery", { replace: true });
    await d.tap(press(page, "Save"));
    await d.expectDrafted("Our bakery");
  },
  "new-page": async (d, page) => {
    await d.tap(headline(page));
    await d.tap(press(page, "New"));
    await d.tap(press(page, "Page"));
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
  hiring: cannot('There is no "We\'re hiring" section, and none to add.'),
  "before-and-after": cannot("There is no before-and-after section."),
  "booking-days": cannot("Booking is off on the sample site, and the editor has no screen for days that cannot be booked."),
  "catalog-piece": cannot("The sample site has no catalog."),
  "gift-card-amounts": cannot("Gift cards are off on the sample site, and the editor has no screen for their amounts."),
  // A ready-made look: colors and fonts together.
  "logo-colors": async (d, page) => {
    await d.tap(headline(page));
    await d.tap(press(page, "Style"));
    await d.tap(sheet(page).getByRole("button", { name: /Try the look/ }).first());
  },
  // The title for search (the part named first). The row puts the cursor in the box.
  "search-text": async (d, page) => {
    await d.tap(headline(page));
    await d.tap(press(page, "Switch page"));
    await d.tap(sheet(page).getByRole("button", { name: /^Title for search:/ }));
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
