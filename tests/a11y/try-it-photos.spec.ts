// Many photos at once (Edit mode build 12, section 7.3) in the demo on the sample page: the owner's own screens, the photos kept in the
// tab, a sample answer that fills no box; nothing is asked of /owner/ and nothing is sent.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, isTouch, sheet, subjectAtTop, watch } from "./edit-sheet-support";
import { THREE, threeByHand } from "./photos-support";
import { openSample, samplePhoto, type FilePayload } from "./taps/driver";

const SAMPLE_LINE = "Sample answer. On your own site the AI writes a line like this for each photo: \u201cA round cake with white icing on a stand.\u201d";
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const gallery = (page: Page): Locator => page.locator('[data-block="gallery"]');
const add = (page: Page): Locator => gallery(page).getByRole("button", { name: /^Add photos to / });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const view = (page: Page): Locator => sheet(page, "Your new photos");
const boxes = (page: Page): Locator => view(page).getByRole("textbox", { name: /^What does this photo show\?/ });
const real = (count: number): FilePayload[] => Array.from({ length: count }, (_, n) => ({ ...samplePhoto(n % 2 === 0 ? "bowl-and-lemons.jpg" : "vase-and-pears.jpg"), name: `work-${n + 1}.jpg` }));
async function choose(page: Page, touch: boolean, files: FilePayload[]): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await activate(page, add(page), touch);
  await (await chooser).setFiles(files);
}

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("three photos, a sample answer that fills nothing, the owner's words, Save: one change, kept across a reload, and one Undo", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  await choose(page, touch, real(3));
  await expect(boxes(page)).toHaveCount(3);
  await expect(view(page).getByText("Sample. On your own site this uses 1 of your monthly AI asks.")).toBeVisible();
  await axeClean(page);
  await boxes(page).nth(1).fill("Two pears by the window");
  await activate(page, view(page).getByRole("button", { name: "Describe them for me" }), touch);
  // The demo cannot see a photo: it says what the AI would do, and the boxes stay the owner's.
  await expect(view(page).getByRole("status")).toHaveText(SAMPLE_LINE);
  await expect(boxes(page).nth(0)).toHaveValue("");
  await expect(boxes(page).nth(0)).toBeFocused();
  await expect(boxes(page).nth(0)).toHaveAccessibleDescription("");
  await expect(boxes(page).nth(1), "words typed by the owner stay").toHaveValue("Two pears by the window");
  await expect(boxes(page).nth(2)).toHaveValue("");
  await axeClean(page);
  await boxes(page).nth(0).fill("A bowl of lemons on the counter");
  await boxes(page).nth(2).fill("The same bowl, seen from above");
  await activate(page, view(page).getByRole("button", { name: "Save" }), touch);
  await closed(page);
  const fresh = gallery(page).locator('[data-hl-item="new"]');
  await expect(fresh).toHaveCount(3);
  await expect(fresh.locator("img").first()).toHaveAttribute("src", /^data:image\/jpeg/);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await page.reload();
  await expect(gallery(page).locator('[data-hl-item="new"]')).toHaveCount(3);
  await activate(page, bar(page).getByRole("button", { name: "1 change", exact: true }), touch);
  const row = sheet(page, "Your changes").getByText("Added 3 photos to this part of the page: “From the shop”");
  await expect(row).toBeVisible();
  await activate(page, sheet(page, "Your changes").getByRole("button", { name: /^Take back: Added 3 photos/ }), touch);
  await expect(gallery(page).locator('[data-hl-item="new"]')).toHaveCount(0);
  // With nothing left to publish, Undo is in the same list.
  await activate(page, sheet(page, "Your changes").getByRole("button", { name: /^Undo/ }), touch);
  await expect(gallery(page).locator('[data-hl-item="new"]')).toHaveCount(3);
  expectNoWrites(seen);
});

test("three photos by hand, with only Enter between them", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  await choose(page, touch, real(3));
  await threeByHand(page, view(page), touch);
  await closed(page);
  await expect(gallery(page).locator('[data-hl-item="new"]')).toHaveCount(3);
  for (const words of THREE) await expect(gallery(page).locator(`[data-hl-item="new"] img[alt="${words}"]`)).toHaveCount(1);
  expectNoWrites(seen);
});

test("a full gallery takes the first that fit and says so, and a small photo is asked about", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  await choose(page, touch, [{ name: "tiny.png", mimeType: "image/png", buffer: subjectAtTop(120, 90) }, ...real(8)]);
  await expect(view(page).locator("p.snote").filter({ hasText: "This gallery holds 12 photos. The first 6 were added." })).toBeVisible();
  await expect(boxes(page)).toHaveCount(6);
  await expect(view(page).getByText("This photo is small and will look blurry here.")).toHaveCount(1);
  // Nothing wraps or is cut off at 320 either.
  await page.setViewportSize(touch ? { width: 320, height: 640 } : { width: 1280, height: 800 });
  for (const name of ["Describe them for me", "Leave out photo 1", "Save"]) expect((await view(page).getByRole("button", { name }).boundingBox())!.height, name).toBeLessThanOrEqual(56);
  expect(await view(page).evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
  await activate(page, view(page).getByRole("button", { name: "Leave out photo 1" }), touch);
  await expect(boxes(page)).toHaveCount(5);
  await activate(page, view(page).getByRole("button", { name: "Close" }), touch);
  await closed(page);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  expectNoWrites(seen);
});
