// A new button in the demo on the sample page, at 390 wide: after Save it is in view, looks like a button of the page, stands where the
// section's buttons stand, and says it is not published; its two rows in Your changes are named in an owner's words and both have a way back.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, isTouch, openMore, openTryDemo, sheet, watch } from "./edit-sheet-support";

const block = (page: Page, type: string): Locator => page.locator(`[data-block="${type}"]`).first();
const fresh = (page: Page, says: string): Locator => page.getByRole("button", { name: `New button, not published: ${says}` });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

async function openSample(page: Page): Promise<void> {
  await page.goto("/blocks/sample?try-it");
  await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
}

async function addButton(page: Page, type: string, says: string, touch: boolean): Promise<void> {
  const more = await openMore(page, block(page, type).locator('[data-hl-f="/title"],[data-hl-f="/heading"]').first(), touch);
  await activate(page, more.getByRole("button", { name: "Add a button", exact: true }), touch);
  const form = sheet(page, "New button");
  await form.getByRole("textbox", { name: "What the button says" }).fill(says);
  await activate(page, form.getByRole("button", { name: "Where it goes", exact: true }), touch);
  await activate(page, sheet(page, "Where it goes").getByRole("button", { name: /^Call \(/ }).or(sheet(page, "Where it goes").getByRole("group", { name: "One of your pages" }).getByRole("button").last()).first(), touch);
  await activate(page, sheet(page, "New button").getByRole("button", { name: "Save", exact: true }), touch);
  await expect(fresh(page, says)).toBeVisible();
}

/** The button is wholly on screen and nothing of the editor or the site's header lies over it. */
async function expectInSight(button: Locator): Promise<void> {
  // The sheet's close puts the page back where it was; the button must be in view after that too.
  await button.page().waitForTimeout(700);
  await expect(button).toBeInViewport({ ratio: 1 });
  const covered = await button.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const host = (node.getRootNode() as ShadowRoot).host;
    return [box.top + 2, box.bottom - 2].map((y) => document.elementFromPoint(box.left + box.width / 2, y)).some((hit) => hit !== host);
  });
  expect(covered, "nothing lies over it").toBe(false);
}
const look = (button: Locator) => button.evaluate((node) => {
  const now = getComputedStyle(node);
  return { background: now.backgroundColor, color: now.color, corner: now.borderTopLeftRadius, font: now.fontFamily, size: now.fontSize, weight: now.fontWeight };
});

for (const type of ["faq", "team"]) {
  test(`the first button of a part looks like the page's own buttons and is in view (${type})`, async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await openSample(page);
    test.skip((await block(page, type).count()) === 0, "the sample page has no such part");
    const seen = watch(page);
    await addButton(page, type, "Order a cake", touch);
    const made = fresh(page, "Order a cake");
    await expectInSight(made);
    const own = page.locator('[data-hl-look="button"]').first();
    expect(await look(made)).toEqual(await look(own));
    await expect(block(page, type).getByText("New, not published", { exact: true })).toBeVisible();
    // Under the whole list, its Add included, as the published button will stand.
    expect((await made.boundingBox())!.y).toBeGreaterThan((await block(page, type).getByRole("button", { name: /^Add an? / }).last().boundingBox())!.y);
    await axeClean(page);
    expectNoWrites(seen);
  });
}

test("where the part has a button already, the new one stands with it", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page);
  await addButton(page, "hero", "Order a cake", touch);
  const made = fresh(page, "Order a cake");
  await expectInSight(made);
  const own = await block(page, "hero").locator("[data-hl-look]").first().boundingBox();
  const box = await made.boundingBox();
  // A section's second button is words with a line under them, as the site will draw it.
  await expect(made).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(Math.abs((box?.y ?? 0) - ((own?.y ?? 0) + (own?.height ?? 0)))).toBeLessThan(40);
  await expect(made).toHaveCSS("font-family", await block(page, "hero").locator("[data-hl-look]").first().evaluate((node) => getComputedStyle(node).fontFamily));
  await axeClean(page);
});

test("what a button does is said by its words and the place's name, and it can be taken back from another page", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await openTryDemo(page, browserName, ["faq", "steps"]);
  await addButton(page, "faq", "Order a cake", touch);
  await activate(page, fresh(page, "Order a cake"), touch);
  await activate(page, sheet(page, "This button").getByRole("button", { name: /^Where it goes/ }), touch);
  await activate(page, sheet(page, "Change where it goes").getByRole("group", { name: "One of your pages" }).getByRole("button").first(), touch);
  await activate(page, sheet(page, "This button").getByRole("button", { name: "Save", exact: true }), touch);
  await expectInSight(fresh(page, "Order a cake"));
  const bar = page.getByRole("region", { name: "Edit mode demo" });
  const list = sheet(page, "Your changes");
  const row = list.getByRole("listitem").filter({ hasText: "Added button: Order a cake" });
  const open = async (): Promise<void> => {
    await activate(page, bar.getByRole("button", { name: /^\d changes?$/ }), touch);
    await expect(row).toHaveCount(1);
  };
  await open();
  await expect(list.getByRole("listitem").filter({ hasText: /^Button \u201cOrder a cake\u201d goes to \w/ })).toHaveCount(1);
  await expect(list.getByText(/\blink:|goes to \//)).toHaveCount(0);
  await expect(row.getByRole("button", { name: /^Take back/ })).toBeVisible();
  // The same list opened on another page of the site.
  await page.goto("/services?try-it");
  await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  await open();
  await activate(page, row.getByRole("button", { name: /^Take back/ }), touch);
  await expect(list.getByText("No changes yet.")).toBeVisible();
});

for (const width of [320, 390]) {
  test(`what can be done to one of two buttons stays inside its box in any letter, at ${width}`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize({ width, height: 844 });
    await openTryDemo(page, browserName, ["steps"]);
    await addButton(page, "steps", "Order a cake", touch);
    await activate(page, block(page, "steps").locator('[data-hl-f="/buttons/0/action/label"]'), touch);
    const remove = page.getByRole("button", { name: "Remove this button", exact: true });
    await expect(page.getByRole("button", { name: "Put this button second", exact: true })).toBeVisible();
    for (const font of ["", "600 20px monospace"]) {
      const out = await remove.evaluate((node, wanted) => {
        const row = [...(node.parentElement?.children ?? [])] as HTMLElement[];
        for (const act of row) if (wanted) act.style.font = wanted;
        return row.flatMap((act) => {
          const words = document.createRange();
          words.selectNodeContents(act);
          const [box, ink] = [act.getBoundingClientRect(), words.getBoundingClientRect()];
          return ink.left < box.left || ink.right > box.right || box.right > innerWidth ? [act.textContent] : [];
        });
      }, font);
      expect(out, font || "the editor's own letters").toEqual([]);
    }
    await axeClean(page);
  });
}
