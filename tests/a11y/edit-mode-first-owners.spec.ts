import { expect, test, type Page } from "@playwright/test";
import { activate, assets, axeClean, expectNoWrites, headline, HEADLINE_LABEL, isTouch, openAsk, openMore, openOwnerDemo, ownerSession, pageFiles, sheet, SITE, watch, askBox, editorHost } from "./edit-sheet-support";
import { firstOwnerCases } from "./first-owners-cases";

// What first-time owners tripped over, signed in over the Worker's real route code with the rig's scripted fake AI. A tap never asks the AI.
const seen = new WeakMap<Page, ReturnType<typeof watch>>();
firstOwnerCases({
  open: async (page, browserName, types) => {
    await openOwnerDemo(page, browserName, types);
    seen.set(page, watch(page));
  },
  asked: async (page, browserName, touch) => {
    if (!seen.has(page)) {
      seen.set(page, []);
      await ownerSession(page, page.context(), browserName, undefined, { ai: {}, assets });
      await page.goto("/");
      await page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet").waitFor();
    }
    await openAsk(page, headline(page), touch, HEADLINE_LABEL);
    await askBox(page).fill("make the headline shorter");
    await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  },
  after: (page) => expectNoWrites((seen.get(page) ?? []).filter((request) => request.url().includes("/owner/edit/ask"))),
});

test("the site's own number and email are said in their rows, and another one has its box", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const business = { name: "Example Bakery", phone: "555-0142", email: "hello@example.com", address: [], hours: null, social: [], listings: [], staffedLocation: false };
  await openOwnerDemo(page, browserName, ["steps"], { files: { "src/content/business.json": `${JSON.stringify(business, null, 2)}\n` } });
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
  const words = page.locator('[data-block="steps"]').first().locator('[data-hl-f="/buttons/0/action/label"]');
  const open = async () => {
    await activate(page, words, touch);
    await activate(page, page.getByRole("button", { name: /^Where it goes: / }), touch);
    return sheet(page, "Change where it goes");
  };
  let where = await open();
  await expect(where.getByRole("button", { name: "Email hello@example.com", exact: true })).toBeVisible();
  await activate(page, where.getByRole("button", { name: "Call another number", exact: true }), touch);
  const other = sheet(page, "Call another number");
  const box = other.getByRole("textbox", { name: "Phone number" });
  await box.fill("12");
  await activate(page, other.getByRole("button", { name: "Use this number", exact: true }), touch);
  await expect(box).toBeFocused();
  await expect(box).toHaveAccessibleDescription("That doesn't look like a phone number. Use numbers, like 555 0142.");
  await axeClean(page);
  await activate(page, other.getByRole("button", { name: "Back", exact: true }), touch);
  await activate(page, where.getByRole("button", { name: "Call 555-0142", exact: true }), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  where = await open();
  await expect(where.getByRole("button", { pressed: true })).toHaveText(["Call 555-0142"]);
});

test("a menu of one page says so in place of two dead Move buttons, and a name too long for it is asked for under its box", async ({ page, browserName }, testInfo) => {
  test.skip(SITE.fixedMenu, "this site's menu is code");
  const touch = isTouch(testInfo);
  const files = Object.fromEntries(Object.entries(pageFiles()).filter(([path]) => path.startsWith("src/content/pages/")).map(([path, text]) => {
    const file = JSON.parse(text) as { path: string; menu?: unknown };
    if (file.path === "/") file.menu = { label: "Home", order: 10, places: ["header"] };
    else delete file.menu;
    return [path, `${JSON.stringify(file, null, 2)}\n`];
  }));
  const long = { path: "/long", title: "Everything we bake through the winter", description: "A page whose name is longer than the menu can hold, so a shorter one is asked for.", status: "live", blocks: [{ type: "hero", content: { title: "Everything we bake through the winter" } }] };
  await openOwnerDemo(page, browserName, ["faq"], { files: { ...files, "src/content/pages/long.json": `${JSON.stringify(long, null, 2)}\n` } });
  const more = await openMore(page, page.locator('[data-block="faq"] [data-hl-f="/heading"]').first(), touch);
  await activate(page, more.getByRole("button", { name: "Switch page", exact: true }), touch);
  await activate(page, sheet(page, "Switch page").getByRole("button", { name: "Your menu", exact: true }), touch);
  const menu = sheet(page, "Your menu");
  await expect(menu.getByText("Home is the only page in your menu.")).toBeVisible();
  await expect(menu.getByRole("button", { name: /^Move / })).toHaveCount(0);
  await expect(menu.getByRole("button", { name: "New page", exact: true })).toHaveCount(1);
  await axeClean(page);
  await activate(page, menu.getByRole("switch", { name: /^In the menu: No, Everything we bake/ }), touch);
  const name = sheet(page, "Name in the menu");
  const box = name.getByRole("textbox").first();
  await box.fill("");
  await activate(page, name.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute("aria-invalid", "true");
  await expect(box).toHaveAccessibleDescription("Type a short name for the menu.");
  await box.fill("Winter");
  await expect(box).not.toHaveAttribute("aria-invalid", "true");
  await activate(page, name.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(menu.getByRole("switch", { name: "In the menu: Yes, Winter", exact: true })).toBeFocused();
  // Two pages in the menu: they can be moved again, and nothing says there is one.
  await expect(menu.getByRole("button", { name: "Move earlier: Winter", exact: true })).toBeVisible();
  await expect(menu.getByText(/is the only page in your menu/)).toHaveCount(0);
});
