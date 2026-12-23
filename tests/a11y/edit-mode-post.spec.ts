// A whole post (Edit mode build 12, section 7.4), signed in as the owner over the Worker's real route code: one screen for the title, the
// summary, the photo and the body, with headings, bold, lists and links; Tidy it up and Put my notes back; an older post's quote and
// photo kept. Phone (390 wide, touch) and 1280 by 800 by keyboard alone.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { collections } from "../../src/collections/definitions";
import { activate, assets, axeClean, BLOG_BUILT, chooseFile, isTouch, openOwnerDemo, ownerSession, pageFiles, press, sheet, subjectAtTop, support, type RigOptions } from "./edit-sheet-support";

const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const view = (page: Page, name: "Write a post" | "Change this post" = "Write a post"): Locator => sheet(page, name);
const body = (page: Page): Locator => page.getByRole("dialog").getByRole("textbox", { name: "Your post", exact: true });
const tool = (page: Page, name: string): Locator => page.getByRole("dialog").getByRole("toolbar").getByRole("button", { name, exact: true });
const ready = async (page: Page): Promise<void> => expect(bar(page).getByText("No changes yet")).toBeVisible();
function sent(page: Page, path: string): Record<string, unknown>[] {
  const seen: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === path) seen.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>);
  });
  return seen;
}
/** The posts the showcase draws, as files of the rig's repo, whose only photo is not theirs. */
const shownPosts = (): Record<string, string> =>
  Object.fromEntries(
    collections.find((c) => c.kind === "posts")!.example.map((item) => [
      `src/content/collections/posts/${item.slug}.json`,
      JSON.stringify({ ...item.data, status: "live", description: `What ${item.slug} is about.`, image: undefined, body: [{ type: "paragraph", text: "A post the showcase draws." }] }),
    ]),
  );
async function openNew(page: Page, browserName: string, touch: boolean, options: RigOptions = {}): Promise<void> {
  await openOwnerDemo(page, browserName, ["latest-posts"], { ...options, files: { ...(await support()).blogFiles(), ...shownPosts() } });
  await ready(page);
  await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  await expect(view(page).getByLabel("Title")).toBeFocused();
}
/** A tap in the box, or Tab from the button before it. */
async function intoBody(page: Page, touch: boolean): Promise<void> {
  if (touch) await body(page).tap();
  else {
    await tool(page, "Speak your post").focus();
    await page.keyboard.press("Tab");
  }
  await expect(body(page)).toBeFocused();
}

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("a post with a heading, bold words, a list and a link is saved as those parts, as one change", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const layouts = sent(page, "/owner/edit/layout");
  await openNew(page, browserName, touch);
  await axeClean(page);
  // The four buttons stand in one row at 390, and Save is in sight.
  const tops = await Promise.all(["Heading", "Bold", "List", "Link"].map(async (name) => (await tool(page, name).boundingBox())!));
  expect(new Set(tops.map((b) => Math.round(b.y))).size).toBe(1);
  for (const b of tops) expect(b.height).toBeLessThanOrEqual(48);
  const saveBox = (await view(page).getByRole("button", { name: "Save" }).boundingBox())!;
  expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(page.viewportSize()!.height);

  await page.keyboard.type("Rye is back");
  await intoBody(page, touch);
  await page.keyboard.type("What is new");
  await activate(page, tool(page, "Heading"), touch);
  await expect(tool(page, "Heading")).toHaveAttribute("aria-pressed", "true");
  await expect(body(page).locator("h3")).toHaveText("What is new");
  await body(page).focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("We bake rye again. Come by ");
  await activate(page, tool(page, "Bold"), touch);
  await expect(view(page).getByRole("alert")).toHaveText("Select the words you want to make bold.");
  await page.keyboard.type("early");
  // With nothing selected, the word at the caret.
  await activate(page, tool(page, "Bold"), touch);
  await expect(body(page).locator("strong")).toHaveText("early");
  await body(page).focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Seeded rye");
  await activate(page, tool(page, "List"), touch);
  await body(page).focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Plain rye");
  await expect(body(page).locator("ul > li")).toHaveCount(2);
  // The link goes on the word at the caret, to one of the site's pages, then to a web address.
  await activate(page, tool(page, "Link"), touch);
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Where should it go?" })).toBeFocused();
  await axeClean(page);
  const url = page.getByRole("dialog").getByLabel("Web address");
  await url.fill("example.com/rye");
  await activate(page, page.getByRole("dialog").getByRole("button", { name: "Use this address" }), touch);
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Type a web address that starts with https:// and is at most 300 characters.");
  await url.fill("https://example.com/rye");
  await activate(page, page.getByRole("dialog").getByRole("button", { name: "Use this address" }), touch);
  await expect(body(page).locator("a")).toHaveText("rye");
  await axeClean(page);
  // The summary is the post's own first words until one is typed.
  await expect(view(page).getByLabel("Summary")).toHaveValue("We bake rye again. Come by early");
  await view(page).getByLabel("Summary").fill("Rye bread is back on the shelf.");
  await activate(page, view(page).getByRole("button", { name: "Save" }), touch);
  await closed(page);
  expect(layouts).toEqual([
    {
      page: "/edit-demo",
      action: "add-doc",
      kind: "posts",
      values: {
        title: "Rye is back",
        description: "Rye bread is back on the shelf.",
        image: null,
        body: [
          { type: "heading", level: 2, text: "What is new" },
          { type: "paragraph", text: "We bake rye again. Come by **early**" },
          { type: "list", style: "bullet", items: ["Seeded rye", ["Plain ", { text: "rye", href: "https://example.com/rye" }]] },
        ],
      },
    },
  ]);
  const fresh = page.locator('[data-hl-newdoc="posts/rye-is-back"]');
  await expect(fresh).toContainText("Rye is back");
  await activate(page, bar(page).getByRole("button", { name: "1 change", exact: true }), touch);
  await expect(sheet(page, "Your changes").getByText("New post: Rye is back")).toBeVisible();
  await page.keyboard.press("Escape");
  await closed(page);
  // It opens again whole, until it is published.
  await activate(page, touch ? fresh : fresh.getByRole("button", { name: /^Rye is back/ }), touch);
  await expect(view(page, "Change this post").locator(".pbox a")).toHaveText("rye");
  await expect(view(page, "Change this post").locator(".pbox strong")).toHaveText("early");
});

test("an empty post says what is missing; pasted words come in plain; what was typed is there again after a close", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openNew(page, browserName, touch);
  const save = view(page).getByRole("button", { name: "Save" });
  await activate(page, save, touch);
  await expect(view(page).getByRole("alert")).toHaveText('Fill in "Title".');
  await expect(view(page).getByLabel("Title")).toBeFocused();
  await page.keyboard.type("Holiday hours");
  await activate(page, save, touch);
  await expect(view(page).getByRole("alert")).toHaveText("A post needs some words.");
  await expect(body(page)).toBeFocused();
  await page.evaluate(() => {
    const box = document.getElementById("hl-edit-host")!.shadowRoot!.querySelector<HTMLElement>(".pbox")!;
    const data = new DataTransfer();
    data.setData("text/plain", "Closed on Friday.\n\nOpen again on Saturday.");
    data.setData("text/html", "<h1 style='color:red'>Closed on Friday.</h1><script>1</script>");
    box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(body(page).locator("p")).toHaveText(["Closed on Friday.", "Open again on Saturday."]);
  await expect(body(page).locator("h1,script,[style]")).toHaveCount(0);
  await expect(view(page).getByLabel("Summary")).toHaveValue("Closed on Friday. Open again on Saturday.");
  await activate(page, view(page).getByRole("button", { name: "Close" }), touch);
  await closed(page);
  await ready(page);
  await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  await expect(view(page).getByText("This is what you typed before. It isn't saved yet.")).toBeVisible();
  await expect(view(page).getByLabel("Title")).toHaveValue("Holiday hours");
  await expect(body(page).locator("p")).toHaveCount(2);
  await activate(page, view(page).getByRole("button", { name: "Save" }), touch);
  await closed(page);
  await expect(page.locator('[data-hl-newdoc="posts/holiday-hours"]')).toBeVisible();
});

test("a post's photo: chosen, described and saved with it; a small one is asked about", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const layouts = sent(page, "/owner/edit/layout");
  await openNew(page, browserName, touch);
  await page.keyboard.type("Rye is back");
  await intoBody(page, touch);
  await page.keyboard.type("Every day this week.");
  const pick = async (from: string, buffer: Buffer): Promise<void> => {
    const chooser = page.waitForEvent("filechooser");
    await activate(page, view(page).getByRole("button", { name: from, exact: true }), touch);
    await chooseFile(page, await chooser, { name: "rye.png", mimeType: "image/png", buffer });
  };
  await pick("Choose a photo", subjectAtTop(200, 150));
  await expect(view(page).getByText("This photo is small and will look blurry here.")).toBeVisible();
  await axeClean(page);
  await pick("Choose another", subjectAtTop(900, 1200));
  const says = view(page).getByLabel("What does this photo show?");
  await expect(says).toBeFocused();
  await activate(page, view(page).getByRole("button", { name: "Save" }), touch);
  await expect(view(page).getByRole("alert")).toHaveText("Describe the photo so people who can't see it know what it shows.");
  await says.fill("Two rye loaves on a board");
  await axeClean(page);
  await activate(page, view(page).getByRole("button", { name: "Save" }), touch);
  await closed(page);
  expect((layouts[0]!.values as { image: unknown }).image).toEqual({ src: expect.stringMatching(/^upload:/), alt: "Two rye loaves on a board", focus: "top" });
});

test("Tidy it up fills the title, the summary and the body for two asks, and Put my notes back undoes it", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const asked = sent(page, "/owner/edit/ask/tidy");
  const layouts = sent(page, "/owner/edit/layout");
  await openNew(page, browserName, touch, { ai: { monthlyCredits: 3 } });
  const tidy = view(page).getByRole("button", { name: "Tidy it up" });
  await expect(view(page).getByText("uses 2 asks: turns your notes into a post in your site's voice", { exact: true })).toBeVisible();
  await activate(page, tidy, touch);
  await expect(view(page).getByRole("alert")).toHaveText("Type your notes first, then tidy them up.");
  await expect(body(page)).toBeFocused();
  await page.keyboard.type("rye back this week");
  await page.keyboard.press("Enter");
  await page.keyboard.type("come early");
  await activate(page, tidy, touch);
  await expect(view(page).getByLabel("Title")).toHaveValue("My notes, tidied");
  await expect(view(page).getByLabel("Summary")).toHaveValue("What my notes say, in a sentence.");
  await expect(body(page).locator("h3")).toHaveText("The short of it");
  await expect(view(page).getByRole("status").filter({ hasText: "Here is your post. Read it through before you save it." })).toBeVisible();
  await axeClean(page);
  await activate(page, view(page).getByRole("button", { name: "Put my notes back" }), touch);
  await expect(view(page).getByLabel("Title")).toHaveValue("");
  await expect(body(page).locator("p")).toHaveText(["rye back this week", "come early"]);
  // One ask is left of three: the second tidy is refused before any is taken.
  await activate(page, tidy, touch);
  await expect(view(page).getByRole("alert")).toHaveText("This uses 2 asks and you have 1 left this month. Nothing was spent.");
  expect(asked).toHaveLength(2);
  expect(asked[0]).toEqual({ title: "", notes: "rye back this week\ncome early" });
  expect(layouts).toEqual([]);
});

test.describe("a post on its own page", () => {
  test.skip(!BLOG_BUILT, "this site builds no post pages");
  const POST = "item:posts/example";
  const words = (page: Page): Locator => page.locator(`[data-hl-doc="${POST}"] [data-hl-f="/body"]`);
  test.beforeEach(async ({ page, context, browserName }) => {
    await ownerSession(page, context, browserName, { ...pageFiles(), ...(await support()).blogFiles() }, { ai: {}, assets });
    await page.goto("/blog/example");
    await ready(page);
  });

  test("a tap on the words opens the whole post; the quote and the photo it had are kept, moved and taken out", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const drafts = sent(page, "/owner/edit/draft");
    const open = page.getByRole("button", { name: "Change this post", exact: true });
    await axeClean(page);
    if (touch) await words(page).locator("p").first().tap();
    else await activate(page, open, false);
    const dlg = view(page, "Change this post");
    await expect(dlg).toBeVisible();
    await axeClean(page);
    const quote = dlg.getByRole("button", { name: "Move up: a quote" });
    await expect(quote).toBeVisible();
    const before = await dlg.locator(".pbody").evaluate((node) => [...node.children].map((n) => n.className));
    expect(before.filter((name) => name === "prow").length).toBeGreaterThan(0);
    // A word of the first paragraph; everything else stays.
    await body(page).locator("p").first().evaluate((node) => { node.textContent = "New words for the first paragraph."; node.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true })); });
    await activate(page, dlg.getByRole("button", { name: "Save" }), touch);
    await closed(page);
    await expect(words(page)).toContainText("New words for the first paragraph.");
    await expect(words(page).locator("figure")).toHaveCount(before.filter((name) => name === "prow").length);
    expect(drafts).toHaveLength(1);
    const kinds = (drafts[0]!.value as { type: string }[]).map((part) => part.type);
    expect(kinds).toContain("quote");
    if (!touch) await expect(open).toBeFocused();
    await activate(page, bar(page).getByRole("button", { name: "1 change", exact: true }), touch);
    const list = sheet(page, "Your changes");
    await expect(list.getByText("Post body changed")).toBeVisible();
    await expect(list.getByText('Now: "New words for the first paragraph."')).toBeVisible();
    await expect(list.getByText(/preview/)).toHaveCount(0);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await closed(page);
    // Moved up past the part before it, then taken out: two more saves, each one change of the same post.
    await activate(page, open, touch);
    await activate(page, view(page, "Change this post").getByRole("button", { name: "Move up: a quote" }), touch);
    await activate(page, view(page, "Change this post").getByRole("button", { name: "Save" }), touch);
    await closed(page);
    const moved = (drafts[1]!.value as { type: string }[]).map((part) => part.type);
    expect(moved.indexOf("quote")).toBe(kinds.indexOf("quote") - 1);
    await activate(page, open, touch);
    await activate(page, view(page, "Change this post").getByRole("button", { name: "Remove: a quote" }), touch);
    await activate(page, view(page, "Change this post").getByRole("button", { name: "Save" }), touch);
    await closed(page);
    expect((drafts[2]!.value as { type: string }[]).some((part) => part.type === "quote")).toBe(false);
    await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
    await expect(words(page).locator("figure").first()).toBeVisible();
  });

  test("the title and the words of a post change in one save and one Undo", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const was = await words(page).innerText();
    await activate(page, page.getByRole("button", { name: "Change this post", exact: true }), touch);
    const dlg = view(page, "Change this post");
    await dlg.getByLabel("Title").fill("A better title");
    await dlg.getByLabel("Summary").fill("What it is about now.");
    await intoBody(page, touch);
    await page.keyboard.press("ControlOrMeta+Home");
    await page.keyboard.type("Now ");
    await activate(page, dlg.getByRole("button", { name: "Save" }), touch);
    await closed(page);
    await expect(page.locator(`[data-hl-doc="${POST}"] h1`)).toHaveText("A better title");
    await expect(bar(page).getByText("3 changes", { exact: true })).toBeVisible();
    await activate(page, bar(page).getByRole("button", { name: /^Undo/ }), touch);
    await ready(page);
    expect(await words(page).innerText()).toBe(was);
  });
});
