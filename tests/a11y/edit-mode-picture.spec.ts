// A section may draw its photo as a <picture> with a <source> for phones, and a <source> wins over the <img>. After any swap the owner
// sees the new photo, never the old small file: on a tap (and on Undo the old one, with its <source>), on a new list item while it is
// made and once it is there, on a new post's card, and in the demo. The page's own photos are wrapped in a <picture> here.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { collections } from "../../src/collections/definitions";
import { activate, chooseFile, isTouch, makePng, openChooser, openOwnerDemo, openThing, openTryDemo, press, sheet, subjectAtTop, support } from "./edit-sheet-support";

/** What every <source> here offers: a picture of one point, so a photo that shows it is the wrong one. */
const OLD = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const wrap = (page: Page): Promise<void> =>
  page.evaluate((old) => {
    document.querySelectorAll("[data-hl-page] img").forEach((img) => {
      const picture = document.createElement("picture");
      const source = document.createElement("source");
      source.srcset = old;
      img.replaceWith(picture);
      picture.append(source, img);
    });
  }, OLD);
const shows = (img: Locator, what: RegExp): Promise<void> => expect.poll(() => img.evaluate((node: HTMLImageElement) => node.currentSrc)).toMatch(what);
const FILE = { name: "team.png", mimeType: "image/png", buffer: makePng(1200, 900) };
const PICKED = /\/owner\/uploads\/[a-z0-9]{8}\/preview$|^data:image\/(?:png|jpeg)|^blob:/;

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("a tapped photo: the new one shows at once, and Undo brings the old one and its phone file back", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["photo-text"], { domTweak: wrap });
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  await shows(holder.locator("img"), /^data:image\/gif/);
  const dlg = await openThing(page, holder, touch, "Photo");
  await openChooser(page, dlg, touch, FILE);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await shows(holder.locator("img"), PICKED);
  await expect(holder.locator("source")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await activate(page, bar.getByRole("button", { name: /^Undo/ }), touch);
  await expect(holder.locator("source")).toHaveCount(1);
  await shows(holder.locator("img"), /^data:image\/gif/);
});

test("the demo does the same", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openTryDemo(page, browserName, ["photo-text"]);
  await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
  await wrap(page);
  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  await openChooser(page, await openThing(page, holder, touch, "Photo"), touch, FILE);
  await shows(holder.locator("img"), /^data:image\/(?:png|jpeg)/);
});

test("a new pair of photos: each shows as it is chosen, and once it is kept", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["before-after"], {
    domTweak: wrap,
    // The rig's own repo holds one photo.
    fileBlocks: (blocks) => JSON.parse(JSON.stringify(blocks).replace(/"src":"\/images\/[^"]+"/g, '"src":"/images/team.png"')) as unknown[],
  });
  const block = page.locator('[data-block="before-after"]');
  await activate(page, block.getByRole("button", { name: /^Add a pair/ }), touch);
  const card = page.locator("dialog.card[open]");
  /** How many photos of the section show a chosen file, by what the browser really drew. */
  const picked = (): Promise<number> => block.locator("img").evaluateAll((all, re) => all.filter((img) => new RegExp(re).test((img as HTMLImageElement).currentSrc)).length, PICKED.source);
  for (const name of ["Before", "After"]) {
    const chooser = page.waitForEvent("filechooser");
    await press(card.getByRole("group", { name }).getByRole("button", { name: "Choose a photo" }), touch);
    await chooseFile(page, await chooser, FILE);
    const words = card.getByRole("group", { name }).getByRole("textbox", { name: "Describe the photo" });
    await expect(words).toBeFocused();
    await words.fill(`The bench ${name.toLowerCase()} the work`);
  }
  await expect.poll(picked, "while it is made").toBe(2);
  await press(card.getByRole("button", { name: "Done", exact: true }), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pair 3 of 3: options" })).toBeVisible();
  await expect.poll(picked, "once it is kept").toBe(2);
});

test("a new post's card shows the post's photo, not the one of the card it was drawn from", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const shown = Object.fromEntries(
    collections.find((c) => c.kind === "posts")!.example.map((item) => [
      `src/content/collections/posts/${item.slug}.json`,
      JSON.stringify({ ...item.data, status: "live", description: `What ${item.slug} is about.`, image: undefined, body: [{ type: "paragraph", text: "A post the showcase draws." }] }),
    ]),
  );
  await openOwnerDemo(page, browserName, ["latest-posts"], { domTweak: wrap, files: { ...(await support()).blogFiles(), ...shown } });
  await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  const view = sheet(page, "Write a post");
  await view.getByLabel("Title").fill("Rye is back");
  await view.getByRole("textbox", { name: "Your post", exact: true }).fill("Every day this week.");
  const chooser = page.waitForEvent("filechooser");
  await press(view.getByRole("button", { name: "Choose a photo", exact: true }), touch);
  await chooseFile(page, await chooser, { ...FILE, buffer: subjectAtTop(900, 1200) });
  await view.getByLabel("What does this photo show?").fill("Two rye loaves on a board");
  await press(view.getByRole("button", { name: "Save" }), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const card = page.locator('[data-hl-newdoc="posts/rye-is-back"]');
  await expect(card.locator("source")).toHaveCount(0);
  await shows(card.locator("img"), PICKED);
});
