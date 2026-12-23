import { expect, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, sheet } from "./edit-sheet-support";
import { shot } from "./nudges-support";

// Every kind of row Your changes can hold leads somewhere (Edit mode build 12, PR 7): each case saves one change on the sample page
// through the editor's own route, taps its row and looks for the ring; a change no page shows says so and is no link.
export interface LeadCase { name: string; route?: string; body: Record<string, unknown>; ring?: string; note?: string }

export const LEAD_CASES: LeadCase[] = [
  { name: "a phone number", body: { page: "settings:business", pointer: "/phone", value: "555 0199" }, ring: '[data-hl-f="/phone"]' },
  { name: "the opening hours", body: { page: "settings:business", pointer: "/hours", value: { monday: { opens: "07:00", closes: "12:00" }, tuesday: "closed", wednesday: "closed", thursday: "closed", friday: "closed", saturday: "closed", sunday: "closed" } }, ring: '[data-hl-f="/hours"]' },
  { name: "a day off", route: "closure", body: { entry: { closed: true }, announce: null }, ring: '[data-hl-f="/specialHours"]' },
  { name: "the announcement", body: { page: "settings:notice", pointer: "/text", value: "Closed on Monday" }, ring: '[data-hl-f="/text"]' },
  { name: "the social links", body: { page: "settings:business", pointer: "/social", value: [{ network: "facebook", url: "https://www.facebook.com/example-two" }] }, ring: "footer" },
  { name: "the towns served", body: { page: "settings:business", pointer: "/serviceArea", value: "The whole county" }, note: "Shown on no page. The AI reads it." },
  { name: "the voice", body: { page: "settings:voice", pointer: "/tone", value: "Plain and warm" }, note: "Shown on no page. The AI reads it." },
  { name: "the title for Google", body: { page: "$page", pointer: "/title", value: "Another title for the bakery" }, note: "Shown on no page. The AI and Google read it." },
  { name: "the name in the menu", body: { page: "$page", pointer: "/menu/label", value: "Start" }, ring: "header a, header, footer nav a" },
  { name: "words on the page", body: { page: "$page", pointer: "/blocks/0/content/title", value: "Fresh rolls, baked every day" }, ring: '[data-hl-f="/title"]' },
  { name: "a person's name", body: { page: "item:team/$team", pointer: "/name", value: "Robin Baker" }, ring: '[data-hl-doc^="item:team/"] *, [data-hl-doc^="item:team/"]' },
  { name: "a person taken out", route: "layout", body: { page: "$page", action: "remove-doc", item: "team/$team" }, ring: '[data-hl-doc^="item:team/"]' },
  { name: "a hidden part", body: { page: "$page", pointer: "/blocks/1/hidden", value: true }, ring: '*' },
  { name: "a moved part", route: "layout", body: { page: "$page", action: "move", block: "1", direction: "down" }, ring: '[data-hl-b="1"]' },
];

/** The new values of a case with the day, the person and the page of this run. */
export const bodyOf = (body: Record<string, unknown>, day: string, team: string, at: string): Record<string, unknown> => {
  const filled = JSON.parse(JSON.stringify(body).replaceAll("$team", team).replaceAll("$page", at)) as Record<string, unknown>;
  return "entry" in filled ? { ...filled, entry: { from: day, to: day, closed: true } } : filled;
};

/** Opens Your changes, checks the one row, and follows it. */
export async function follow(page: Page, bar: Locator, entry: LeadCase, touch: boolean, project: string): Promise<void> {
  await activate(page, bar.getByRole("button", { name: "1 change", exact: true }), touch);
  const list = sheet(page, "Your changes");
  const row = list.getByRole("listitem");
  await expect(row).toHaveCount(1);
  if (entry.note) {
    await expect(row).toContainText(entry.note);
    await expect(row.getByRole("link")).toHaveCount(0);
    await axeClean(page);
    if (entry.name === "the towns served") await shot(page, `f1-no-page-${project}`);
    return;
  }
  await activate(page, row.getByRole("link"), touch);
  await expect(list).toBeHidden();
  const ring = page.locator("[data-hl-found]");
  await expect(ring).toHaveCount(1);
  expect(await ring.evaluate((node, selector) => node.matches(selector), entry.ring!), `${entry.name}: what is ringed`).toBe(true);
  await expect(ring).toBeInViewport();
  if (entry.name === "a phone number") {
    await page.waitForTimeout(700);
    await shot(page, `f1-ring-${project}`);
  }
}
