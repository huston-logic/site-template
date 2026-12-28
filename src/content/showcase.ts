import { BOOKING_LINK, CONTACT_PATH } from "../blocks/schema.ts";
import type { BusinessData } from "../settings/business.ts";

/** The words of the /blocks page, and of /blocks/rows (every button row and every mark): the block showcase (not in the menu, search results or sitemap). */
export const showcase = {
  title: "Block showcase",
  description: "Every section design this site has, with example content.",
  intro: "Each section below shows one block and one of its designed variants with its example content. This page is not in the menu or in search results.",
  blockWord: "Block",
  variantWord: "variant",
  rowsHeading: "Every section with a button row",
  rowsIntro: "Each section that can hold its own buttons, drawn once with them. A section that already has a button takes one more.",
  withButtons: "with buttons",
  marksWord: "marks",
} as const;

/**
 * The buttons the showcase puts on each section of /blocks/rows. They are not part of any section's example, so a
 * section an owner adds never starts with them.
 */
export const showcaseRowButtons = [
  { action: { label: "Book a free consultation", href: BOOKING_LINK } },
  { action: { label: "Ask us a question", href: CONTACT_PATH } },
] as const;

/** A second example of the text section that uses every mark an owner's words may carry (src/lib/marks.ts), so the accessibility scan covers them (on /blocks/rows). */
export const marksExample = {
  heading: "A heading with ==accent words== in it",
  paragraphs: [
    { text: `A paragraph with **bold words**, *italic words*, [a link to the contact page](${CONTACT_PATH}) and [a link to another site](https://example.com).\nThis sentence starts on a new line.` },
    { text: `A short line before a list:\n- The first thing in the list\n- The second thing, with **bold words**\n- The third thing, with [*an italic link*](${CONTACT_PATH})` },
  ],
};

const open = { opens: "09:00", closes: "17:00" } as const;

/**
 * The business the /blocks showcase shows in the business-details block, so the example has a full address, phone, email,
 * hours and links to judge the design by, whatever the real business.json holds. Obviously example values (a reserved
 * example.com address and a fictional 555 number); nothing here reaches a real page.
 */
export const exampleBusiness: BusinessData = {
  name: "Example Business",
  phone: "(555) 010-0199",
  email: "hello@example.com",
  address: ["123 Example Street", "Sample City, ST 00000"],
  hours: { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open, saturday: { opens: "10:00", closes: "14:00" }, sunday: "closed" },
  specialHours: [{ from: "2099-12-24", to: "2099-12-26", closed: true }],
  hoursNote: "Example hours only.",
  social: [
    { network: "instagram", url: "https://www.instagram.com/example" },
    { network: "linkedin", url: "https://www.linkedin.com/company/example" },
  ],
};
