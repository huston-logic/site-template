// Duplicate, and limits that bend before they refuse, on the page (docs/EDITING.md, "When something is full"): a part, an item and a person
// get a copy right after the original; a full design changes to the one that holds more and says so first; a full list says what can be done.
// Signed in as the owner over the Worker's real routes, and in the demo. Phone (390 wide, touch) and 1280 by 800.
import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, exampleItems, holding, isTouch, openMore, openOwnerDemo, openTryDemo, press, sheet, say } from "./edit-sheet-support";
import { openSample } from "./taps/driver";

const COUNT = exampleItems("highlights", "items");
const SECTIONS = holding("highlights", { "two-column": { items: { max: COUNT } }, "three-column": { items: { max: COUNT + 1 } } });
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const part = (page: Page): Locator => page.locator('[data-hl-b="1"]');
const copy = (page: Page): Locator => page.locator('[data-hl-b^="@"]');
const titles = (within: Locator): Locator => within.locator('[data-hl-f$="/title"]').filter({ visible: true });
const cardButton = (page: Page, name: string): Locator => page.locator("dialog.card[open]").getByRole("button", { name, exact: true });
const partGroup = (dlg: Locator): Locator => dlg.getByRole("group", { name: "This part of the page" });

async function item(page: Page, within: Locator, at: number, action: string, touch: boolean): Promise<void> {
  await press(within.getByRole("button", { name: /: options$/ }).nth(at), touch);
  await press(page.getByRole("dialog").getByRole("button", { name: action, exact: true }), touch);
}

for (const demo of [false, true]) {
  const open = (page: Page, browserName: string, types: readonly string[]) => (demo ? openTryDemo(page, browserName, types, SECTIONS) : openOwnerDemo(page, browserName, types, { registry: SECTIONS }));
  test.describe(demo ? "in the demo" : "signed in", () => {
    test.beforeEach(async ({ page }, testInfo) => {
      await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    });

    test("a part's copy stands right after it with the words typed so far, and is changed on its own", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await open(page, browserName, ["highlights", "faq"]);
      // The bar is there a moment before the page's words can take the keyboard.
      await expect(titles(part(page)).first()).toHaveAttribute("tabindex", "0");
      await activate(page, titles(part(page)).first(), touch);
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("Baked at five");
      await press(page.getByRole("button", { name: "Done", exact: true }), touch);
      const dlg = await openMore(page, part(page).locator('[data-hl-f="/heading"]'), touch);
      await axeClean(page);
      await press(partGroup(dlg).getByRole("button", { name: "Duplicate", exact: true }), touch);
      await expect(titles(copy(page))).toHaveCount(COUNT);
      await expect(titles(copy(page)).first()).toHaveText("Baked at five");
      await expect(part(page).locator("xpath=following-sibling::*[@data-hl-b][1]")).toHaveAttribute("data-hl-b", /^@/);
      await expect(page.getByRole("button", { name: /^Section 3 of \d+: .+, new, not published$/ })).toBeFocused();
      await axeClean(page);
      await activate(page, titles(copy(page)).first(), touch);
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("Baked at six");
      await press(page.getByRole("button", { name: "Done", exact: true }), touch);
      await expect(titles(part(page)).first()).toHaveText("Baked at five");
      await expect(titles(copy(page)).first()).toHaveText("Baked at six");
      await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
      await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
      await expect(copy(page)).toHaveCount(0);
    });

    test("a part a page has once says why, and what else there is", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await open(page, browserName, ["highlights", "faq"]);
      const dlg = await openMore(page, page.locator('[data-block="faq"] [data-hl-f="/heading"]'), touch);
      await expect(partGroup(dlg).getByRole("button", { name: "Duplicate", exact: true })).toBeDisabled();
      await expect(dlg.getByText(/^A page takes one part like this, and this page has it\. .+ put this one on a new page\.$/)).toBeVisible();
      await axeClean(page);
    });

    test("an item's copy changes a full design to the one that holds more, said before and after", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await open(page, browserName, ["highlights", "faq"]);
      const before = part(page).getByText(new RegExp(`^This design holds ${COUNT} .+ changes it to the design that holds ${COUNT + 1}\\.$`));
      await expect(before).toBeVisible();
      const first = String(await titles(part(page)).first().textContent());
      await item(page, part(page), 0, "Duplicate", touch);
      await expect(titles(part(page))).toHaveCount(COUNT + 1);
      await expect(titles(part(page)).nth(1)).toHaveText(first);
      await expect(bar(page).getByRole("status").getByText(new RegExp(`^That design holds ${COUNT} .+, so I changed it to the one that holds ${COUNT + 1}\\.`))).toBeVisible();
      await axeClean(page);
      // Now nothing holds more: the reason, and what can be done.
      await expect(part(page).getByText(new RegExp(`^This part holds ${COUNT + 1} .+, and it is full\\.$`))).toBeVisible();
      await press(part(page).getByRole("button", { name: /^Need more / }), touch);
      const full = sheet(page, "Room for more");
      await expect(full.getByRole("button", { name: "Duplicate this part", exact: true })).toBeEnabled();
      await expect(full.getByRole("button", { name: /person/i })).toBeVisible();
      await axeClean(page);
      await press(full.getByRole("button", { name: "Duplicate this part", exact: true }), touch);
      await expect(titles(copy(page))).toHaveCount(COUNT + 1);
      for (let n = 0; n < 2; n += 1) await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
      await expect(titles(part(page))).toHaveCount(COUNT);
      await expect(before).toBeVisible();
    });

    test("a copy typed in the ask box says the change of design too, and a full list says what can be done", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await open(page, browserName, ["highlights", "faq"]);
      const askHere = async (words: string): Promise<void> => {
        await press(part(page).getByRole("button", { name: /: options$/ }).first(), touch);
        await say(page, words, touch);
      };
      const wide = new RegExp(`Duplicated .+\\. That design holds ${COUNT} .+, so I changed it to the one that holds ${COUNT + 1}\\.`);
      await askHere("duplicate this");
      await expect(titles(part(page))).toHaveCount(COUNT + 1);
      await expect(page.getByText(wide).filter({ visible: true }).first()).toBeVisible();
      await askHere("duplicate this");
      const full = sheet(page, "Room for more");
      await expect(full.getByText(new RegExp(`^This part holds ${COUNT + 1} .+, and it is full\\.$`))).toBeVisible();
      await expect(full.getByRole("button", { name: "Duplicate this part", exact: true })).toBeEnabled();
      await expect(titles(part(page))).toHaveCount(COUNT + 1);
    });

    test("a change of design is read out beside what was done, once each", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await open(page, browserName, ["highlights", "faq"]);
      await item(page, part(page), 0, "Duplicate", touch);
      await expect(titles(part(page))).toHaveCount(COUNT + 1);
      // The bar's line is a live region of its own; the other one keeps what was done.
      await expect(bar(page).getByRole("status").getByText(/^That design holds/)).toBeVisible();
      const heard = bar(page).locator(".sr").filter({ hasText: /^Duplicated .+, not published\.$/ });
      await expect(heard).toHaveCount(1);
    });

    test("what can be done about a full list is on screen when it opens, at 320 by 480 too", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await page.setViewportSize({ width: 320, height: 480 });
      await open(page, browserName, ["highlights", "faq"]);
      await item(page, part(page), 0, "Duplicate", touch);
      await expect(titles(part(page))).toHaveCount(COUNT + 1);
      await press(part(page).getByRole("button", { name: /^Need more / }), touch);
      await expect(sheet(page, "Room for more").getByRole("button", { name: "Duplicate this part", exact: true })).toBeInViewport({ ratio: 1 });
    });

    test("a new item bends it too", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await open(page, browserName, ["highlights", "faq"]);
      await activate(page, part(page).getByRole("button", { name: /^Add an? .+ to / }), touch);
      await page.keyboard.type("Open on Mondays");
      await activate(page, cardButton(page, "Next"), touch);
      await page.keyboard.type("From this week on.");
      await activate(page, cardButton(page, "Done"), touch);
      await expect(titles(part(page)).last()).toHaveText("Open on Mondays");
      await expect(bar(page).getByRole("status").getByText(new RegExp(`changed it to the one that holds ${COUNT + 1}\\.`))).toBeVisible();
    });

    test("hiding one in a new part changes its design with no word about publishing, because it is drawn at once", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      const needs = holding("highlights", { "two-column": { items: { min: COUNT, max: COUNT } }, "three-column": { items: { min: 1, max: COUNT } } });
      await (demo ? openTryDemo(page, browserName, ["highlights", "faq"], needs) : openOwnerDemo(page, browserName, ["highlights", "faq"], { registry: needs }));
      const dlg = await openMore(page, part(page).locator('[data-hl-f="/heading"]'), touch);
      await press(partGroup(dlg).getByRole("button", { name: "Duplicate", exact: true }), touch);
      await expect(titles(copy(page))).toHaveCount(COUNT);
      await item(page, copy(page), 0, "Hide", touch);
      const said = bar(page).getByRole("status").getByText(/so I changed it to/);
      await expect(said).toBeVisible();
      await expect(said).not.toContainText("once you publish");
    });

    test("a person's copy stands beside them, with the keyboard on it", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      const sam = { status: "live", name: "Sam Reed", role: "Baker", order: 1 };
      await (demo ? openSample(page, browserName) : openOwnerDemo(page, browserName, ["team", "steps"], { files: { "src/content/collections/team/example.json": JSON.stringify(sam) } }));
      const team = page.locator('[data-block="team"]').first();
      const name = demo ? String(await team.locator('[data-hl-f="/name"]').first().textContent()) : sam.name;
      await item(page, team, 0, "Duplicate", touch);
      const made = team.locator("[data-hl-newdoc]");
      await expect(made).toContainText(name);
      await expect(made.locator(":focus").first()).toBeAttached();
      await axeClean(page);
    });

    test("a part that shows a collection is copied with what the site has in it, and a review has no copy", async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      await (demo ? openSample(page, browserName) : open(page, browserName, ["testimonials", "steps"]));
      const reviews = page.locator('[data-block="testimonials"]').first();
      const quotes = (within: Locator): Locator => within.locator('[data-hl-doc^="item:testimonials/"]').filter({ visible: true });
      const count = await quotes(reviews).count();
      await press(reviews.getByRole("button", { name: /: options$/ }).first(), touch);
      await expect(page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true })).toBeVisible();
      await expect(page.getByRole("dialog").getByRole("button", { name: "Duplicate", exact: true })).toHaveCount(0);
      await page.keyboard.press("Escape");
      // Typed, it gets the same reason, not a way to take the review out.
      await press(reviews.getByRole("button", { name: /: options$/ }).first(), touch);
      await say(page, "duplicate this", touch);
      await expect(page.getByRole("dialog").getByText("A review is somebody's own words, so it isn't duplicated. Add another review with its own words instead.")).toBeVisible();
      await page.keyboard.press("Escape");
      const dlg = await openMore(page, reviews.locator('[data-hl-f="/heading"]'), touch);
      await press(partGroup(dlg).getByRole("button", { name: "Duplicate", exact: true }), touch);
      await expect(quotes(copy(page))).toHaveCount(count);
      await axeClean(page);
    });
  });
}

test("a person an ask added with a photo is drawn with it, beside people who have none", async ({ page, browserName }) => {
  const sam = { status: "live", name: "Sam Reed", role: "Baker", order: 1 };
  const alt = "Maria taking loaves out of the oven";
  await openOwnerDemo(page, browserName, ["team", "steps"], {
    files: { "src/content/collections/team/example.json": JSON.stringify(sam) },
    domTweak: async (_, rig) => {
      const t = rig.t as unknown as { store: { add(bytes: Uint8Array, name: string): Promise<{ ok: boolean; upload: { id: string } }> }; editor: { itemSave(owner: { email: string }, input: unknown): Promise<{ isError?: boolean; text: string }> } };
      const file = await t.store.add(readFileSync("tests/fixtures/pictures/photo.webp"), "maria.webp");
      const made = await t.editor.itemSave({ email: "owner@example.test" }, { action: "add-doc", kind: "team", values: { name: "Maria Lopez", role: "Baker", photo: { src: `upload:${file.upload.id}`, alt } } });
      expect(made.isError, made.text).toBeFalsy();
    },
  });
  const made = page.locator('[data-block="team"]').first().locator("[data-hl-newdoc]");
  await expect(made).toContainText("Maria Lopez");
  await expect(made.getByRole("img", { name: alt })).toBeVisible();
  await expect(made).not.toHaveAttribute("data-hl-nophoto", /.*/);
});

test("the demo: a copied event ends when the event does now, and a post copied twice has two names", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const events = page.locator('[data-block="event-list"]').first();
  await press(events.locator('[data-hl-doc="item:events/bread-class"] [data-hl-f="/start"]'), touch);
  const card = page.getByRole("dialog");
  await card.getByLabel("Day", { exact: true }).fill("2031-06-05");
  await press(card.getByRole("button", { name: /^(Done|Save)$/ }), touch);
  await expect(events.locator('[data-hl-doc="item:events/bread-class"]')).toContainText("June 5, 2031");
  // Only the day in the draft, as an ask leaves it: the end is worked out from it.
  await page.evaluate(() => {
    const name = Object.keys(sessionStorage).find((key) => key.startsWith("hl-try-draft"))!;
    const draft = JSON.parse(sessionStorage.getItem(name)!) as { edits: Record<string, unknown> };
    for (const key of Object.keys(draft.edits)) if (key.includes("/end")) delete draft.edits[key];
    sessionStorage.setItem(name, JSON.stringify(draft));
  });
  await page.reload();
  await expect(events.locator('[data-hl-doc="item:events/bread-class"]')).toContainText("June 5, 2031");
  await press(events.getByRole("button", { name: "Bread class for beginners: options", exact: true }), touch);
  await press(page.getByRole("dialog").getByRole("button", { name: "Duplicate", exact: true }), touch);
  await expect(events.locator("[data-hl-newdoc]")).toContainText("June 5, 2031, 6:00 PM to 8:00 PM");

  const posts = page.locator('[data-block="latest-posts"]').first();
  for (const copies of [["Holiday orders are open (copy)"], ["Holiday orders are open (copy)", "Holiday orders are open (copy 2)"]]) {
    await press(posts.getByRole("button", { name: "Holiday orders are open: options", exact: true }), touch);
    await press(page.getByRole("dialog").getByRole("button", { name: "Duplicate", exact: true }), touch);
    for (const name of copies) await expect(posts.locator("[data-hl-newdoc]").filter({ hasText: name })).toHaveCount(1);
  }
});
