import { readdirSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, askAbout, axeClean, editorHost, isTouch, openMore, openOwnerDemo, openTryDemo, press, sheet } from "./edit-sheet-support";

// What the screens call a thing (docs/EDITING.md, "What a thing is called"): by what a visitor reads on it, and by which one it is where
// two read the same; and after it is taken out, the place where it stood is what the page shows. Signed in, and in the demo.
/** The example photos the rig's repo holds. */
const FILES = Object.fromEntries(readdirSync("public/images/examples").map((name) => [`public/images/examples/${name}`, "photo-bytes"]));
const bar = (page: Page): Locator => page.getByRole("region", { name: /^Edit mode/ });
const photos = (page: Page): Locator => page.locator('[data-block="gallery"] img').filter({ visible: true });

async function item(page: Page, at: number, action: string, touch: boolean): Promise<void> {
  await press(page.locator('[data-block="gallery"]').getByRole("button", { name: /: options$/ }).nth(at), touch);
  await press(page.getByRole("dialog").getByRole("button", { name: action, exact: true }), touch);
}
const top = (thing: Locator): Promise<number> => thing.evaluate((node) => node.getBoundingClientRect().top / window.innerHeight);

for (const demo of [false, true]) {
  test.describe(demo ? "in the demo" : "signed in", () => {
    const here = demo ? "Try demo" : "Edit demo";
    const open = (page: Page, browserName: string, types: readonly string[]) => (demo ? openTryDemo(page, browserName, types) : openOwnerDemo(page, browserName, types, { files: FILES }));

    test("a photo goes by its caption, one without by its place, and its place is what shows after it is taken out", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await open(page, browserName, ["gallery", "faq"]);
      const count = await photos(page).count();
      await item(page, 1, "Remove", touch);
      await expect(photos(page)).toHaveCount(count - 1);
      await expect(bar(page).getByRole("button", { name: `Undo: took out the photo “A short caption for the second photo” on ${here}` })).toBeAttached();
      const strip = page.getByRole("group", { name: "Item taken out, not published: the photo “A short caption for the second photo”" });
      await expect(strip).toBeVisible();
      await expect.poll(() => top(strip), { message: "its place, near the top of the page" }).toBeLessThan(0.4);
      expect(await top(strip)).toBeGreaterThan(0);
      await axeClean(page);
      await item(page, 1, "Remove", touch);
      await expect(bar(page).getByRole("button", { name: `Undo: took out photo 3 on ${here}` })).toBeAttached();
      await item(page, 0, "Hide", touch);
      await expect(page.getByRole("group", { name: "Hidden, not published: the photo “A short caption for the first photo”" })).toBeVisible();
      await expect(bar(page).getByRole("button", { name: `Undo: hid the photo “A short caption for the first photo” on ${here}` })).toBeAttached();
      await activate(page, bar(page).getByRole("button", { name: "3 changes", exact: true }), touch);
      const rows = sheet(page, "Your changes").getByRole("listitem");
      await expect(rows.filter({ hasText: "Took out photo 2: A short caption for the second photo." })).toHaveCount(1);
      await expect(rows.filter({ hasText: /Took out photo 3 in “A short heading that names the photos” \(“Abstract still life: a tall jug/ })).toHaveCount(1);
    });

    test("the copy of a part is told from the first in what is said and in Undo", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await open(page, browserName, ["highlights", "faq"]);
      const heading = page.locator('[data-hl-b="1"] [data-hl-f="/heading"]');
      const words = (await heading.innerText()).trim();
      const dlg = await openMore(page, heading, touch);
      await press(dlg.getByRole("group", { name: "This part of the page" }).getByRole("button", { name: "Duplicate", exact: true }), touch);
      const copy = page.locator('[data-hl-b^="@"] [data-hl-f="/heading"]');
      await expect(copy).toHaveText(words);
      await askAbout(page, copy, touch, "take this out");
      await expect(copy).toHaveCount(0);
      await expect(editorHost(page).getByText(/^Took out the section: the second “[^”]+” \(the copy\)\./).filter({ visible: true }).first()).toBeVisible();
      await activate(page, bar(page).getByRole("button", { name: "No changes yet", exact: true }), touch);
      await expect(sheet(page, "Your changes").getByRole("button", { name: new RegExp(`^Undo: removed this part of the page: the second “[^”]+” \\(the copy\\) from ${here}`) })).toBeAttached();
    });
  });
}
