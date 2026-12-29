import { expect, test, type Page } from "@playwright/test";
import { sampleSite } from "../../src/content/sample-site";
import { activate, answerRoom, axeClean, expectNoWrites, headline, isTouch, openMore, openTryDemo, ringWhole, sheet, watch, webkitHeaders, newestTurn, openSamples } from "./edit-sheet-support";
import { firstOwnerCases } from "./first-owners-cases";
import { openSample } from "./taps/driver";
import { swipe } from "../../scripts/finger.mjs";
import { readScroll } from "../../scripts/tap-surface.mjs";

// The demo's twin of edit-mode-first-owners.spec.ts: the same cases, and nothing leaves the tab.
const seen = new WeakMap<Page, ReturnType<typeof watch>>();
firstOwnerCases({
  open: async (page, browserName, types) => {
    await openTryDemo(page, browserName, types);
    seen.set(page, watch(page));
  },
  asked: async (page, browserName, touch) => {
    if (!seen.has(page)) {
      seen.set(page, watch(page));
      await webkitHeaders(page, browserName);
      await page.goto("/?try-it");
      await page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet").waitFor();
    }
    const ask = await openSamples(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make this headline shorter/ }), touch);
  },
  after: (page) => expectNoWrites(seen.get(page) ?? []),
});

// The sample page is a site of one page: what its first owners met there.
test("the sample's top button is on the list of places, and its number and email say which they are", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const sent = watch(page);
  await activate(page, page.locator('[data-block="hero"] [data-hl-f="/action/label"]'), touch);
  await activate(page, page.getByRole("button", { name: "Where it goes: Contact", exact: true }), touch);
  const where = sheet(page, "Change where it goes");
  await expect(where.getByRole("group", { name: "One of your pages", exact: true }).getByRole("button")).toHaveText(["Home", "Contact"]);
  await expect(where.getByRole("button", { pressed: true })).toHaveText(["Contact"]);
  const call = where.getByRole("button", { name: `Call ${sampleSite.business.phone}`, exact: true });
  await expect(where.getByRole("button", { name: `Email ${sampleSite.business.email}`, exact: true })).toBeVisible();
  await expect(where.getByRole("button", { name: "Call another number", exact: true })).toBeVisible();
  await axeClean(page);
  await activate(page, call, touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator('[data-block="hero"] a:has([data-hl-f="/action/label"])')).toHaveAttribute("href", /^tel:/);
  expectNoWrites(sent);
});

test("a new button on the sample can go to the page its own buttons go to", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const sent = watch(page);
  const more = await openMore(page, page.locator('[data-block="highlights"] [data-hl-f="/heading"]').first(), touch);
  await activate(page, more.getByRole("button", { name: "Add a button", exact: true }), touch);
  const form = sheet(page, "New button");
  await form.getByRole("textbox", { name: "What the button says" }).fill("How to order");
  await activate(page, form.getByRole("button", { name: "Where it goes", exact: true }), touch);
  await activate(page, sheet(page, "Where it goes").getByRole("group", { name: "One of your pages", exact: true }).getByRole("button", { name: "Contact", exact: true }), touch);
  await activate(page, form.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(page.getByRole("button", { name: "New button, not published: How to order" })).toBeVisible();
  expectNoWrites(sent);
});

test("the sample's menu of one page has no dead Move buttons, and offers a new page", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const sent = watch(page);
  const more = await openMore(page, page.locator('[data-block="hero"] [data-hl-f="/title"]'), touch);
  await activate(page, more.getByRole("button", { name: "Switch page", exact: true }), touch);
  await activate(page, sheet(page, "Switch page").getByRole("button", { name: "Your menu", exact: true }), touch);
  const menu = sheet(page, "Your menu");
  await expect(menu.getByText("Home is the only page in your menu.")).toBeVisible();
  await expect(menu.getByRole("button", { name: /^Move / })).toHaveCount(0);
  await expect(menu.getByRole("switch", { name: "In the menu: Yes, Home", exact: true })).toBeVisible();
  await axeClean(page);
  await activate(page, menu.getByRole("button", { name: "New page", exact: true }), touch);
  const made = sheet(page, "New page");
  await expect(made).toBeVisible();
  await activate(page, made.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(menu.getByRole("button", { name: "New page", exact: true })).toBeFocused();
  expectNoWrites(sent);
});

test("the sample's say-back has the keyboard on its heading, read with what will change and what it costs", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  await page.setViewportSize({ width: 390, height: 500 });
  const ask = await openSamples(page, page.locator('[data-block="hero"] [data-hl-f="/title"]'), touch);
  await activate(page, ask.locator('[data-sample="sample-medium"],[data-act="sample-medium"]').first(), touch);
  const heading = newestTurn(page).getByText("Here is what I think you want:", { exact: true });
  await ringWhole(heading);
  await expect(heading).toHaveAccessibleDescription(/\S This uses \d+ of your asks\. Build it\?$/);
  await axeClean(page);
  // As in the owner's editor, the answer has room to be read on the smallest phone.
  await page.setViewportSize({ width: 320, height: 480 });
  await answerRoom(newestTurn(page), heading);
  await ringWhole(heading);
});

// What the simulated owners could not do with a wheel: a finger scrolls the list, and the page behind stays.
test("a long list in a half-height sheet scrolls under a finger, to its end and back, and the page behind stays", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo) || browserName !== "chromium", "real touches are sent through Chrome's own protocol");
  await openSample(page, browserName);
  await activate(page, page.locator('[data-block="hero"] [data-hl-f="/action/label"]'), true);
  await activate(page, page.getByRole("button", { name: "Where it goes: Contact", exact: true }), true);
  const where = sheet(page, "Change where it goes");
  await expect(where).toBeVisible();
  const before = await page.evaluate(readScroll);
  if (!before.list) throw new Error("no sheet is open");
  expect(before.list.height).toBeGreaterThan(before.list.room);
  const { x, y } = before.list;
  const after = async (dy: number) => {
    await swipe(page, x, y, dy);
    const now = await page.evaluate(readScroll);
    expect(now.page).toBe(before.page);
    return now.list ?? { top: -1, height: 0, room: 0 };
  };
  expect(Math.abs((await after(100)).top - 100)).toBeLessThan(25);
  const end = await after(1500);
  expect(end.top).toBeGreaterThanOrEqual(end.height - end.room - 1);
  expect((await after(-1500)).top).toBe(0);
  await expect(where).toBeVisible();
});
