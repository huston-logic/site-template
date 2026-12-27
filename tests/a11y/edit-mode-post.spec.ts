// A whole post (Edit mode build 12, section 7.4), signed in as the owner over the Worker's real route code: one screen for the title, the
// summary, the photo and the body, with headings, bold, lists and links; Tidy it up and Put my notes back; an older post's quote and
// photo kept. Phone (390 wide, touch) and 1280 by 800 by keyboard alone.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { collections } from "../../src/collections/definitions";
import { activate, assets, axeClean, BLOG_BUILT, chooseFile, exampleItems, holdBack, isTouch, openOwnerDemo, ownerSession, pageFiles, press, sheet, subjectAtTop, support, toReview, type RigOptions } from "./edit-sheet-support";

const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const view = (page: Page, name: "Write a post" | "Change this post" = "Write a post"): Locator => sheet(page, name);
const body = (page: Page): Locator => page.getByRole("dialog").getByRole("textbox", { name: "Your post", exact: true });
const tool = (page: Page, name: string): Locator => page.getByRole("dialog").getByRole("toolbar").getByRole("button", { name, exact: true });
const ready = async (page: Page): Promise<void> => expect(bar(page).getByText("No changes yet")).toBeVisible();
const UNSAVED = "Your post isn't saved yet. Open it again to finish it.";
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
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Where should it go?" })).toBeVisible();
  const url = page.getByRole("dialog").getByRole("textbox", { name: "Where should it go? Web address", exact: true });
  await expect(url).toBeFocused();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Back", exact: true }).filter({ visible: true })).toHaveCount(1);
  await axeClean(page);
  // Escape goes back to the words, still selected, and the post stays open.
  await page.keyboard.press("Escape");
  await expect(url).toBeHidden();
  await expect(body(page)).toBeFocused();
  expect(await body(page).evaluate((node) => {
    const root = node.getRootNode() as ShadowRoot & { getSelection?: () => Selection | null };
    return String((root.getSelection ? root.getSelection() : getSelection()) ?? "");
  })).toBe("rye");
  await activate(page, tool(page, "Link"), touch);
  await expect(url).toBeFocused();
  await url.fill("not an address");
  await activate(page, page.getByRole("dialog").getByRole("button", { name: "Use this address" }), touch);
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Type a web address that starts with https:// and is at most 300 characters.");
  await expect(url).toHaveAccessibleDescription(/starts with https/);
  // An address typed without https:// just works.
  await url.fill("example.com/rye");
  await activate(page, page.getByRole("dialog").getByRole("button", { name: "Use this address" }), touch);
  await expect(body(page).locator("a")).toHaveText("rye");
  await axeClean(page);
  // The summary is the post's own first words until one is typed.
  await expect(view(page).getByLabel("Summary")).toHaveValue("We bake rye again. Come by early");
  await expect(view(page).getByText("Filled in from your post. Change it if you like.")).toBeVisible();
  await view(page).getByLabel("Summary").fill("Rye bread is back on the shelf.");
  await expect(view(page).getByText("Filled in from your post. Change it if you like.")).toBeHidden();
  // Title, the post, the photo, then the summary last.
  const order = await Promise.all([view(page).getByLabel("Title"), body(page), view(page).getByRole("button", { name: "Choose a photo" }), view(page).getByLabel("Summary")].map(async (thing) => (await thing.boundingBox())!.y));
  expect([...order].sort((a, b) => a - b)).toEqual(order);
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
  // With no photo it is drawn as the site shows it: the day over the title on a phone, on a panel in the photo's shape on a wide screen.
  await expect(fresh.locator("img, [data-hl-bare]")).toHaveCount(0);
  await expect(fresh.locator("time").filter({ visible: true })).toHaveText([new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })]);
  const [card, name] = [(await fresh.locator("article").boundingBox())!, (await fresh.locator("h3").boundingBox())!];
  if (touch) expect(name.y - card.y).toBeLessThan(70);
  else expect(name.y - card.y).toBeGreaterThan(card.width * 0.6);
  // The "New, not published" tag stands above the day, never over it.
  expect(await fresh.evaluate((node) => parseFloat(getComputedStyle(node, "::before").bottom) - node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(-1);
  await activate(page, bar(page).getByRole("button", { name: "1 change", exact: true }), touch);
  // Its row leads to the post where it stands.
  await activate(page, sheet(page, "Your changes").getByRole("link", { name: /^New post: Rye is back/ }), touch);
  await closed(page);
  await expect(page.locator('[data-hl-newdoc="posts/rye-is-back"][data-hl-found]')).toBeInViewport();
  // It opens again whole, until it is published.
  await activate(page, touch ? fresh : fresh.getByRole("button", { name: /^Rye is back, new/ }), touch);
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
  // The post on the page shows that photo.
  const shown = page.locator('[data-hl-newdoc="posts/rye-is-back"] img');
  await expect(shown).toHaveAttribute("alt", "Two rye loaves on a board");
  await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("Publish says when a post's link does not answer, and where each new link goes", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const looked: string[][] = [];
  const address = "https://links.example.org/rye";
  await openNew(page, browserName, touch);
  await page.route("**/owner/edit/looks", async (route) => {
    const { links } = route.request().postDataJSON() as { links: string[] };
    looked.push(links);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, skipped: 0, words: [], dead: links.map((href) => ({ href, why: "gone" })) }) });
  });
  await page.keyboard.type("Rye is back");
  await intoBody(page, touch);
  await page.keyboard.type("Come by for rye");
  await activate(page, tool(page, "Link"), touch);
  await page.getByRole("dialog").getByLabel("Web address").fill("links.example.org/rye");
  await activate(page, page.getByRole("dialog").getByRole("button", { name: "Use this address" }), touch);
  await activate(page, view(page).getByRole("button", { name: "Save" }), touch);
  await closed(page);
  const before = await toReview(page, touch);
  expect(looked).toEqual([[address]]);
  await expect(before.locator("[data-warn]")).toHaveCount(1);
  await expect(before.locator('[data-warn="link"]')).toContainText(`This link's address doesn't answer: ${new URL(address).host}${new URL(address).pathname}`);
  await expect(before.getByText(`New link: "rye" goes to ${address}`)).toBeVisible();
  await axeClean(page);
  await activate(page, before.getByRole("button", { name: /^Show me/ }), touch);
  await expect(sheet(page, "Change this post").locator(".pbox a")).toHaveText("rye");
});

test("Tidy it up fills the title, the summary and the body for two asks, and Put my notes back undoes it", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const asked = sent(page, "/owner/edit/ask/tidy");
  const layouts = sent(page, "/owner/edit/layout");
  await openNew(page, browserName, touch, { ai: { monthlyCredits: 3 } });
  const tidy = view(page).getByRole("button", { name: "Tidy it up" });
  await expect(view(page).getByText("Turns your notes into a post in your site's voice. This uses 2 of your asks. 3 left this month.", { exact: true })).toBeVisible();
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

test("a tidied post left by mistake is there again with the way back to the notes; one that comes back late is kept too", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openNew(page, browserName, touch, { ai: {} });
  await intoBody(page, touch);
  await page.keyboard.type("rye back this week");
  // The second answer is held until the test lets it go: a wait in milliseconds is over before the scan is on a busy machine.
  let answer = (): void => undefined;
  let held = Promise.resolve();
  await page.route("**/owner/edit/ask/tidy", async (route) => { await held; await route.fallback(); });
  await activate(page, view(page).getByRole("button", { name: "Tidy it up" }), touch);
  await expect(body(page).locator("h3")).toHaveText("The short of it");
  const reopen = async (): Promise<void> => {
    await page.keyboard.press("Escape");
    await closed(page);
    await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  };
  await reopen();
  await expect(body(page).locator("h3")).toHaveText("The short of it");
  await activate(page, view(page).getByRole("button", { name: "Put my notes back" }), touch);
  await expect(body(page)).toHaveText("rye back this week");
  // While it runs the boxes are read-only and say so.
  held = new Promise((go) => { answer = go; });
  await activate(page, view(page).getByRole("button", { name: "Tidy it up" }), touch);
  await expect(view(page).getByText("Tidying your notes. This can take a minute. You can type again when it is done.")).toBeVisible();
  await expect(view(page).locator(".pbox")).toHaveAttribute("contenteditable", "false");
  await expect(view(page).getByLabel("Title")).toHaveAttribute("readonly", "");
  await expect(view(page).getByRole("button", { name: "Save" })).toHaveAttribute("aria-disabled", "true");
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(bar(page).getByText(UNSAVED)).toBeVisible();
  // The answer comes in with the screen closed: the line stays.
  const came = page.waitForResponse("**/owner/edit/ask/tidy");
  answer();
  await (await came).finished();
  await page.waitForTimeout(300);
  await expect(bar(page).getByText(UNSAVED)).toBeVisible();
  await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  await expect(body(page).locator("h3")).toHaveText("The short of it");
  await expect(view(page).getByRole("button", { name: "Put my notes back" })).toBeVisible();
  await activate(page, view(page).getByRole("button", { name: "Start over" }), touch);
  await expect(view(page).getByLabel("Title")).toHaveValue("");
  await expect(body(page)).toHaveText("");
  await expect(view(page).getByText("This is what you typed before. It isn't saved yet.")).toHaveCount(0);
});

for (const order of ["before", "after", "refused after"] as const) {
  test(`a post left unsaved is said alone above the bar: the tidied post and a saved change come back ${order} the screen is closed`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    let free = (): void => undefined;
    const held = new Promise<void>((go) => { free = go; });
    // Everything that wants the place above the bar: a change just saved, the first hint over Publish, and the site's question.
    await openOwnerDemo(page, browserName, ["gallery", "latest-posts"], {
      ai: {},
      files: { ...(await support()).blogFiles(), ...shownPosts() },
      fileBlocks: (blocks) => blocks.map((b) => (b.type === "gallery" ? { ...b, content: { ...b.content, photos: Array.from({ length: exampleItems("gallery", "photos") }, (_, n) => ({ image: { src: "/images/team.png", alt: `The shop on an ordinary day, view ${n + 1}` } })) } } : b)),
      nudges: { country: "ZZ" },
      now: "2026-03-10T18:00:00.000Z",
      domTweak: async (at, rig) => {
        await at.evaluate(() => fetch("/owner/edit/nudges"));
        rig.t.now.value = new Date("2026-06-12T18:00:00.000Z");
      },
    });
    const question = page.getByRole("region", { name: "A quick question" });
    await expect(question).toBeVisible();
    await page.route("**/owner/edit/ask/tidy", async (route) => {
      await held;
      if (order === "refused after") await route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ ok: false, message: "Nothing came back." }) });
      else await route.fallback();
    });
    await page.route("**/owner/edit/draft", async (route) => { await held; await route.fallback(); });
    const back = Promise.all(["ask/tidy", "draft"].map(async (name) => (await page.waitForResponse(`**/owner/edit/${name}`)).finished()));
    // A photo's new description, on its way when its screen is closed and the post's opened.
    await activate(page, page.locator('[data-block="gallery"] [data-hl-f="/photos/0/image"]'), touch);
    await activate(page, sheet(page).getByRole("button", { name: "Describe it", exact: true }), touch);
    await sheet(page, "Describe it").getByLabel("Describe the photo").fill("The counter on a busy morning");
    await activate(page, sheet(page, "Describe it").getByRole("button", { name: "Save", exact: true }), touch);
    await page.keyboard.press("Escape");
    await closed(page);
    await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
    await intoBody(page, touch);
    await page.keyboard.type("rye back this week");
    await activate(page, view(page).getByRole("button", { name: "Tidy it up" }), touch);
    await expect(view(page).getByText(/^Tidying your notes\./)).toBeVisible();
    const line = bar(page).getByText(UNSAVED);
    const alone = async (): Promise<void> => {
      await expect(line).toBeVisible();
      await expect(bar(page).getByText("Saved, not published.", { exact: true })).toBeHidden();
      await expect(page.locator("#hl-publish-hint")).toHaveCount(0);
      await expect(question).toBeHidden();
    };
    if (order === "before") {
      free();
      await back;
      await expect(body(page).locator("h3")).toHaveText("The short of it");
    }
    await page.keyboard.press("Escape");
    await closed(page);
    await alone();
    if (order !== "before") {
      free();
      await back;
    }
    await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
    // Long enough for the question's own look after a save, and for anything that waits a moment.
    await page.waitForTimeout(1500);
    await alone();
    if (order === "refused after") await expect(bar(page).getByText(`Nothing came back. ${UNSAVED}`)).toBeVisible();
    // Opened again, the line is gone; saved, nothing says it is not.
    await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
    await expect(line).toHaveCount(0);
    await view(page).getByLabel("Title").fill("Rye is back");
    await activate(page, view(page).getByRole("button", { name: "Save" }), touch);
    await closed(page);
    await expect(page.locator('[data-hl-newdoc="posts/rye-is-back"]')).toBeAttached();
    await expect(line).toHaveCount(0);
  });
}

test("a save refused after the screen was closed is said in the bar and the post is kept; a late success closes only its own screen", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openNew(page, browserName, touch);
  // The title of a post the page already shows.
  const taken = String((collections.find((c) => c.kind === "posts")!.example[1]!.data as { title: string }).title);
  await page.keyboard.type(taken);
  await intoBody(page, touch);
  await page.keyboard.type("Rye every day.");
  const refusal = await holdBack(page, "**/owner/edit/layout");
  const save = view(page).getByRole("button", { name: "Save" });
  await activate(page, save, touch);
  await page.keyboard.press("Escape");
  await closed(page);
  refusal.letGo();
  await expect(bar(page).getByText("Another page already has this title. Give this post its own.")).toBeVisible();
  await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  await expect(view(page).getByLabel("Title")).toHaveValue(taken);
  await view(page).getByLabel("Title").fill("Rye is back");
  const success = await holdBack(page, "**/owner/edit/layout");
  await activate(page, save, touch);
  await page.keyboard.press("Escape");
  await activate(page, bar(page).getByRole("button", { name: "Quick changes" }), touch);
  await expect(sheet(page, "What do you want to do?")).toBeVisible();
  success.letGo();
  await expect(page.locator('[data-hl-newdoc="posts/rye-is-back"]')).toBeAttached();
  await expect(sheet(page, "What do you want to do?")).toBeVisible();
  await page.keyboard.press("Escape");
  await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  await expect(view(page).getByLabel("Title")).toHaveValue("");
});

test("Save waits for a photo that is still going in and says why; one that arrives after the screen closed is kept", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openNew(page, browserName, touch);
  await page.keyboard.type("Rye is back");
  const upload = await holdBack(page, "**/owner/uploads");
  const chooser = page.waitForEvent("filechooser");
  await activate(page, view(page).getByRole("button", { name: "Choose a photo" }), touch);
  await chooseFile(page, await chooser, { name: "rye.png", mimeType: "image/png", buffer: subjectAtTop(900, 1200) });
  await expect(view(page).getByText("Your photo is still going in.")).toBeVisible();
  await expect(view(page).getByRole("button", { name: "Save" })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await closed(page);
  const came = page.waitForResponse("**/owner/uploads");
  upload.letGo();
  await came;
  await expect(bar(page).getByText("Your post isn't saved yet. Open it again to finish it.")).toBeVisible();
  await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  await expect(view(page).getByLabel("What does this photo show?")).toBeVisible();
  await expect(view(page).getByRole("button", { name: "Save" })).not.toHaveAttribute("aria-disabled", "true");
});

test("dictated words go in where the caret was and never move the focus; the link screen stops the microphone", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.addInitScript(() => {
    class Fake {
      onresult: ((ev: object) => void) | null = null;
      onend: (() => void) | null = null;
      start(): void { Object.assign(window, { fakeMic: this }); }
      stop(): void { this.onend?.(); }
      abort(): void { Object.assign(window, { fakeMic: null }); }
    }
    Object.assign(window, { SpeechRecognition: Fake });
  });
  const say = (words: string): Promise<boolean> => page.evaluate((text) => {
    const mic = (window as unknown as { fakeMic: { onresult(ev: object): void } | null }).fakeMic;
    mic?.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });
    return mic !== null;
  }, words);
  await openNew(page, browserName, touch);
  const mic = tool(page, "Speak your post");
  await expect(tool(page, "Bold")).toHaveAttribute("aria-pressed", "false");
  await activate(page, mic, touch);
  await expect(mic).toHaveAttribute("aria-pressed", "true");
  await view(page).getByLabel("Title").focus();
  expect(await say("Rye is back.")).toBe(true);
  await say("Come early.");
  await expect(view(page).getByLabel("Title")).toBeFocused();
  await expect(body(page)).toHaveText(/^Rye is back\. Come early\.\s*$/);
  await activate(page, tool(page, "Link"), touch);
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Where should it go?" })).toBeVisible();
  expect(await say("lost words")).toBe(false);
  await expect(page.getByRole("dialog").getByLabel("Web address")).toHaveValue("");
});

test("the bars that stay never cover what has the focus, at 320 wide", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a phone's width");
  await page.setViewportSize({ width: 320, height: 640 });
  await openNew(page, browserName, true, { ai: {} });
  for (let n = 0; n < 14; n += 1) {
    await page.keyboard.press("Tab");
    const covered = await page.evaluate(() => {
      const root = document.getElementById("hl-edit-host")!.shadowRoot!;
      const at = root.activeElement as HTMLElement | null;
      if (!at || at.closest(".stick,.ptools,.shead")) return "";
      const r = at.getBoundingClientRect();
      const hidden = [...root.querySelectorAll<HTMLElement>(".stick,.ptools")].some((bar) => { const b = bar.getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && b.height > 0; });
      return hidden ? at.outerHTML.slice(0, 80) : "";
    });
    expect(covered).toBe("");
  }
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

test("two quotes in a post are told apart by the names of their buttons", async ({ page, context, browserName }, testInfo) => {
  test.skip(!BLOG_BUILT, "this site builds no post pages");
  const touch = isTouch(testInfo);
  const files = (await support()).blogFiles();
  const file = "src/content/collections/posts/example.json";
  const post = JSON.parse(files[file]!) as { body: { type: string }[] };
  const quote = post.body.find((part) => part.type === "quote")!;
  await ownerSession(page, context, browserName, { ...pageFiles(), ...files, [file]: `${JSON.stringify({ ...post, body: [...post.body, { ...quote, text: "Second words from a guest." }] }, null, 2)}\n` }, { assets });
  await page.goto("/blog/example");
  await ready(page);
  await activate(page, page.getByRole("button", { name: "Change this post", exact: true }), false);
  const dlg = view(page, "Change this post");
  for (const act of ["Move up", "Move down", "Remove"]) for (const n of [1, 2]) await expect(dlg.getByRole("button", { name: `${act}: quote ${n} of 2`, exact: true })).toHaveCount(1);
  await axeClean(page);
  // One of them gone, the other is just a quote again.
  await activate(page, dlg.getByRole("button", { name: "Remove: quote 1 of 2" }), touch);
  await expect(dlg.getByRole("button", { name: "Remove: a quote", exact: true })).toHaveCount(1);
});
