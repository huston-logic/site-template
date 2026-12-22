import { expect, test } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import type { AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { editableFields } from "../../src/edit-mode/fields";
import { activate, axeClean, changeWords, chooseFile, headline, HEADLINE_LABEL, isTouch, JPEG, makeRig, openScreen, openSheet, OTHER_PAGE, otherPageUrl, ownerSession, pageFiles, press, routeOwner, sheet, startWords, type OwnerRig, webkitHeaders, blocksHydrated } from "./edit-sheet-support";

// Edit mode in a real browser: the built site, with every /owner/** request answered by the real Worker route code over the
// editor's fakes (a fake sign-in, fake GitHub, KV and uploads). Since build 5 every change starts with a tap (or Enter) on the thing,
// which opens the sheet; the words are then typed in the top card on a touch screen and in place with the keyboard on desktop.

/** The showcase gives a repeated heading its block and variant; the first block to use a heading keeps it. */
function exampleFor(def: AnyBlockDefinition, variantName: string, seen: Set<string>): Record<string, unknown> {
  const content = def.example as Record<string, unknown>;
  if (typeof content.heading !== "string") return content;
  const heading = seen.has(content.heading) ? `${content.heading} (${def.type}, ${variantName})` : content.heading;
  seen.add(content.heading);
  return { ...content, heading };
}

/** What /blocks shows at each position: its own hero, then every registered block in every variant. */
function showcaseContents(): { type: string; content: Record<string, unknown> }[] {
  const seen = new Set<string>();
  const list: { type: string; content: Record<string, unknown> }[] = [{ type: "hero", content: { title: showcase.title, intro: showcase.intro } }];
  for (const def of registry) for (const variant of def.variants) list.push({ type: def.type, content: exampleFor(def, variant.name, seen) });
  return list;
}

test.describe("Edit mode on the home page", () => {
  let rig: OwnerRig;
  test.beforeEach(async ({ page, context, browserName }) => {
    rig = await ownerSession(page, context, browserName);
  });

  test("change a headline, review, publish, go live and undo", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await axeClean(page);

    const node = headline(page);
    await expect(node).toHaveAttribute("tabindex", "0");
    const original = await node.innerText();

    // Tap (or Enter) opens the sheet; Change the words starts the edit: in the top card on a touch screen, in place with the keyboard.
    const box = await startWords(page, node, touch);
    await axeClean(page);
    if (touch) {
      await box.fill("scrap");
      // Cancel puts the words back, ends the edit and leaves focus on the text.
      await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).tap();
    } else {
      // The text being edited is never under the bar.
      const nodeBox = await node.boundingBox();
      const barBox = await bar.boundingBox();
      expect(nodeBox!.y + nodeBox!.height).toBeLessThanOrEqual(barBox!.y);
      await page.keyboard.type("scrap");
      await page.keyboard.press("Escape");
      await expect(node).not.toHaveAttribute("contenteditable", /.*/);
    }
    await expect(node).toHaveText(original);
    await expect(node).toBeFocused();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();

    await changeWords(page, node, touch, "A headline I typed");
    await expect(node).toBeFocused();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(node).toHaveText("A headline I typed");
    await expect(node).toHaveAttribute("data-hl-changed", "draft");

    await page.reload();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(node).toHaveText("A headline I typed");

    const before = bar.getByRole("button", { name: "Show before" });
    await activate(page, before, touch);
    await expect(before).toHaveAttribute("aria-pressed", "true");
    await expect(node).not.toHaveText("A headline I typed");
    await activate(page, before, touch);
    await expect(node).toHaveText("A headline I typed");

    await activate(page, bar.getByRole("button", { name: "Review and publish" }), touch);
    const dialog = page.getByRole("dialog", { name: "Review your changes" });
    await expect(dialog).toContainText("A headline I typed");
    await axeClean(page);
    // The script polls every 15 seconds, from a timer made when it publishes: fake the clock from here on.
    await page.clock.install();
    await activate(page, dialog.getByRole("button", { name: "Publish" }), touch);
    await expect(bar.getByText("Change 1: checking")).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();

    rig.t.github.merge(1);
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("Change 1: going live")).toBeVisible();
    rig.t.assets.commit = rig.t.github.pulls[0].mergeCommitSha;
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("Live! Change 1 is on your site.")).toBeVisible();

    await activate(page, bar.getByRole("button", { name: "Undo last change" }), touch);
    const undo = page.getByRole("dialog", { name: "Review your changes" });
    await expect(undo.getByRole("list", { name: "What will change" })).toContainText(`${HEADLINE_LABEL}: `);
    await activate(page, undo.getByRole("button", { name: "Publish" }), touch);
    await expect(bar.getByText("Change 2: checking")).toBeVisible();
  });

  test("a link to another page loads it whole, so it can be edited there too", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" })).toBeVisible();
    // A tap on a link opens the sheet ("This link"); its Go to this page row leaves for the page, which loads whole.
    const about = page.locator(`a[href="${OTHER_PAGE.path}"]`).last();
    // (Enter on a link follows it as usual; only a tap or click opens the sheet.)
    await about.scrollIntoViewIfNeeded();
    await press(about, touch);
    await expect(sheet(page, "Link")).toBeVisible();
    await activate(page, sheet(page).getByRole("button", { name: "Go to this page" }), touch);
    await expect(page).toHaveURL(otherPageUrl());
    await expect(page.getByRole("region", { name: "Edit mode" })).toBeVisible();
    await expect(headline(page)).toHaveAttribute("tabindex", "0");
  });
});

test.describe("Edit mode on a photo", () => {
  test("change a photo with its description and crop", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const contents = showcaseContents();
    const hero = contents[0];
    const photo = contents.find((entry) => entry.type === "photo-text")!;
    const cta = contents.find((entry) => entry.type === "closing-cta")!;
    const demo = {
      path: "/edit-demo",
      title: "Edit demo",
      description: "A page made to try Edit mode.",
      status: "live",
      blocks: [hero, photo, cta],
    };
    const src = (photo.content.image as { src: string }).src;
    const rig = await makeRig({ ...pageFiles(), "src/content/pages/edit-demo.json": JSON.stringify(demo, null, 2) + "\n", [`public${src}`]: "image-bytes" });
    await webkitHeaders(page, browserName);
    await routeOwner(page, rig);

    await page.goto("/blocks");
    await page.waitForLoadState("networkidle");
    await page.waitForFunction(blocksHydrated);
    await page.evaluate(() => {
      const heroWrap = document.querySelector('[data-block="hero"][data-hl-b]')!;
      const root = heroWrap.parentElement!;
      const wraps = [heroWrap, document.querySelector('[data-block="photo-text"][data-hl-b]')!, document.querySelector('[data-block="closing-cta"][data-hl-b]')!];
      root.replaceChildren(...wraps);
      wraps.forEach((wrap, i) => wrap.setAttribute("data-hl-b", String(i)));
      root.setAttribute("data-hl-page", "/edit-demo");
    });
    await page.addScriptTag({ url: "/owner/edit/editor.js" });

    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    // The photo is tapped like any other thing; the old "Change photo" button is gone.
    const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
    await expect(holder).toHaveAttribute("tabindex", "0");
    await expect(page.locator("button[aria-label^='Change photo']")).toHaveCount(0);
    await openSheet(page, holder, touch, "Photo");
    // The sheet is one dialog whose name follows its screen, so it is found by role alone from here on.
    const dlg = sheet(page);
    await axeClean(page);
    await openScreen(page, dlg, "Image", touch);

    const chooser = page.waitForEvent("filechooser");
    await press(dlg.getByRole("button", { name: "Take or choose a photo" }), touch);
    await chooseFile(page, await chooser, { name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
    await expect(dlg.getByText("Photo added.")).toBeVisible();
    await axeClean(page);

    // The description is required.
    const description = dlg.getByLabel("Describe the photo");
    await description.fill("");
    await press(dlg.getByRole("button", { name: "Save" }), touch);
    await expect(dlg.getByRole("alert").filter({ hasText: "Describe the photo" })).toBeVisible();
    await description.fill("The team on the shop steps");
    await press(dlg.getByRole("button", { name: "Save" }), touch);
    await expect(dlg).toBeHidden();

    const img = page.locator('[data-block="photo-text"] [data-hl-f="/image"] img');
    await expect(img).toHaveAttribute("src", /\/owner\/uploads\/up\d{6}\/preview$/);
    await expect(img).toHaveAttribute("alt", "The team on the shop steps");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();

    // The crop is its own row: Choose what shows.
    await openSheet(page, holder, touch, "Photo");
    await openScreen(page, dlg, "Image", touch);
    await press(dlg.getByRole("button", { name: "Choose what shows" }), touch);
    await axeClean(page);
    await dlg.getByLabel("Top").check();
    await press(dlg.getByRole("button", { name: "Save" }), touch);
    await expect(dlg).toBeHidden();
    await expect(img).toHaveCSS("object-position", /50% 0%|center top|top/);

    await activate(page, bar.getByRole("button", { name: "Review and publish" }), touch);
    const review = page.getByRole("dialog", { name: "Review your changes" });
    // The owner reads the rows only: the chat's change list, with a definition's labels in it, is not there.
    await expect(review.getByRole("list", { name: "What will change" })).toContainText("Photo: new photo");
    await expect(review.locator("pre")).toHaveCount(0);
  });
});

test("every field a block lists is marked on the showcase, and nothing else is", async ({ page }) => {
  await page.goto("/blocks");
  const found = await page.evaluate(() => {
    const out: Record<string, string[]> = {};
    document.querySelectorAll("[data-hl-b]").forEach((wrap) => {
      const pointers: string[] = [];
      wrap.querySelectorAll("[data-hl-f]").forEach((node) => {
        // A field inside a document (a team member's photo) belongs to that document, not to the block (design E15).
        if (node.closest("[data-hl-b]") === wrap && node.closest("[data-hl-doc]") === null) pointers.push(node.getAttribute("data-hl-f") ?? "");
      });
      out[wrap.getAttribute("data-hl-b") ?? ""] = pointers;
    });
    return out;
  });
  const problems: string[] = [];
  const contents = showcaseContents();
  contents.forEach((entry, index) => {
    const def = registry.find((d) => d.type === entry.type)!;
    const expected = editableFields(def.fields, entry.content).map((f) => f.pointer);
    const marked = found[String(index)] ?? [];
    const missing = expected.filter((p) => !marked.includes(p) && !((entry.type === "post-index" || entry.type === "event-list") && p === "/emptyText") && !(entry.type === "contact-form" && p === "/buttonLabel"));
    const extra = marked.filter((p) => !expected.includes(p));
    if (missing.length > 0 || extra.length > 0) problems.push(`block ${index} (${entry.type}): ${missing.length ? `not marked: ${missing.join(", ")}` : ""}${extra.length ? ` marked but not listed: ${extra.join(", ")}` : ""}`);
  });
  expect(Object.keys(found).length).toBe(contents.length);
  expect(problems).toEqual([]);
});
