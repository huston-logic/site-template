import { expect, test, type Page } from "@playwright/test";
import { sampleSite } from "../../src/content/sample-site";
import { bodyOf, follow, LEAD_CASES } from "./changes-lead-cases";
import { activate, HEADLINE, isTouch, openOwnerDemo, OTHER_PAGE, ownerSession, pageFiles, sheet } from "./edit-sheet-support";
import { dayAfter, SAMPLE } from "./hours-support";

// A tap on a change in Your changes leads to where it shows, for every kind of row, for the signed-in owner over the rig. What stands on
// the site (its details, the announcement, a person) is tried on the sample page, which shows them all; the parts of one page on a page
// the rig has the file of. The demo's twin is try-it-changes-lead.spec.ts.
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const page1 = (path: string, block: unknown): string => json({ path, title: `The page at ${path} of the shop`, description: `What the shop shows at ${path}, all in one place for everyone.`, status: "live", blocks: [{ type: "hero", content: { title: "Hello" } }, block] });
const team = sampleSite.items.team[0];
const files = {
  "src/content/business.json": json({ ...sampleSite.business, listings: [], staffedLocation: false }),
  "src/content/notice.json": json(sampleSite.notice),
  "src/content/pages/visit.json": page1("/visit", { type: "business-details", content: { heading: "Find us" } }),
  "src/content/pages/people.json": page1("/people", { type: "team", content: { heading: "Meet us" } }),
  [`src/content/collections/team/${team.slug}.json`]: json({ status: "live", name: "Sam Baker", role: "Baker", bio: "Bakes the bread every morning.", order: 1 }),
};
const send = async (page: Page, route: string, body: unknown): Promise<void> => {
  const reply = await page.evaluate(async ([to, text]) => (await fetch(`/owner/edit/${to}`, { method: "POST", headers: { "content-type": "application/json" }, body: text })).json(), [route, JSON.stringify(body)]);
  expect(reply).toMatchObject({ ok: true });
};
const barOf = (page: Page) => page.getByRole("region", { name: "Edit mode", exact: true });

test.beforeEach(({ page }, testInfo) => page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 }));

for (const entry of LEAD_CASES) {
  const onPage = entry.body.page === "$page" && !JSON.stringify(entry.body).includes("$team");
  // The page the rig holds stands in no menu, so its menu name is the demo's and the Worker's test.
  if (entry.name === "the name in the menu") continue;
  test(`Your changes: ${entry.name}`, async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    if (onPage) {
      await openOwnerDemo(page, browserName, ["faq", "highlights"], { domTweak: (at) => send(at, entry.route ?? "draft", bodyOf(entry.body, "", "", "/edit-demo")) });
    } else {
      await ownerSession(page, context, browserName, { ...pageFiles(), ...files });
      const state = page.waitForResponse((response) => response.url().includes("/owner/edit/state"));
      await page.goto(SAMPLE);
      const { today } = (await (await state).json()) as { today: string };
      await send(page, entry.route ?? "draft", bodyOf(entry.body, dayAfter(today, 9), team.slug, "/people"));
      await page.reload();
    }
    await follow(page, barOf(page), entry, touch, testInfo.project.name);
  });
}

test("a change that shows on another page goes there first", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto(OTHER_PAGE.path);
  await expect(barOf(page).getByText("No changes yet")).toBeVisible();
  await send(page, "draft", { page: "/", pointer: `/blocks/0/content${HEADLINE.pointer}`, value: "Fresh rolls, baked every day" });
  await page.reload();
  await activate(page, barOf(page).getByRole("button", { name: "1 change", exact: true }), touch);
  await activate(page, sheet(page, "Your changes").getByRole("listitem").getByRole("link"), touch);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("[data-hl-found]")).toHaveText("Fresh rolls, baked every day");
  await expect(page.locator("[data-hl-found]")).toBeInViewport();
});
