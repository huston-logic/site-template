// Many photos at once (Edit mode build 12, section 7.3), signed in as the owner over the Worker's real route code: Add photos, each photo
// made ready in the browser, one screen of new photos, one save; a small photo; each limit said when photos are added; a slow-down.
// Phone (390 wide, touch) and 1280 by 800 by keyboard alone.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { THREE, threeByHand } from "./photos-support";
import { activate, axeClean, changeWords, chooseFile, exampleItems, holdBack, isTouch, openOwnerDemo, sheet, subjectAtTop, toReview } from "./edit-sheet-support";

type File = { name: string; mimeType: string; buffer: Buffer };
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const gallery = (page: Page): Locator => page.locator('[data-block="gallery"]');
const add = (page: Page): Locator => page.getByRole("button", { name: /^Add photos to / });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const ready = async (page: Page): Promise<void> => expect(bar(page).getByText("No changes yet")).toBeVisible();
const TOP = subjectAtTop(800, 1200);
const files = (count: number, buffer = TOP): File[] => Array.from({ length: count }, (_, n) => ({ name: `work-${n + 1}.png`, mimeType: "image/png", buffer }));
const boxes = (page: Page): Locator => sheet(page, "Your new photos").getByRole("textbox", { name: /^What does this photo show\?/ });
/** A line on the screen, not the same words in the place a screen reader hears them from. */
const seen = (page: Page, text: string): Locator => sheet(page, "Your new photos").locator("p.snote, p.help, p.photosnow").filter({ hasText: text });
const save = (page: Page): Locator => sheet(page, "Your new photos").getByRole("button", { name: "Save" });
/** The template's gallery holds a few photos of its own; the rig's repo has one, so each is that one. */
const held = (count: number) => (blocks: { type: string; content: Record<string, unknown> }[]) =>
  blocks.map((b) => (b.type === "gallery" ? { ...b, content: { ...b.content, photos: Array.from({ length: count }, (_, n) => ({ image: { src: "/images/team.png", alt: `The shop on an ordinary day, view ${n + 1}` } })) } } : b));
const DRAWN = exampleItems("gallery", "photos");
/** The gallery drawn twice, as sections 1 and 2, the first with three photos only: the copy keeps React's mark on each node, which the editor waits for. */
const twoGalleries = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const one = document.querySelector('[data-block="gallery"][data-hl-b]')!;
    const copy = one.cloneNode(true) as Element;
    const [from, to] = [one, copy].map((root) => [root, ...root.querySelectorAll("*")]);
    from!.forEach((node, i) => Object.keys(node).filter((key) => key.startsWith("__reactFiber")).forEach((key) => Object.assign(to![i]!, { [key]: true })));
    copy.setAttribute("data-hl-b", "1");
    copy.querySelectorAll('[data-hl-f^="/photos/"]').forEach((node) => { if (Number(node.getAttribute("data-hl-f")!.split("/")[2]) > 2) node.closest("li")?.remove(); });
    copy.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
    // Two parts of one page never have one name.
    const named = copy.matches("[aria-labelledby]") ? copy : copy.querySelector("[aria-labelledby]");
    named?.removeAttribute("aria-labelledby");
    named?.setAttribute("aria-label", "More from the shop");
    one.before(copy);
  });

function posts(page: Page, path: string): Record<string, unknown>[] {
  const seen: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === path) seen.push(path === "/owner/uploads" ? {} : (JSON.parse(request.postData() ?? "{}") as Record<string, unknown>));
  });
  return seen;
}
async function choose(page: Page, touch: boolean, chosen: File[], from = add(page)): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await activate(page, from, touch);
  const opened = await chooser;
  expect(opened.isMultiple()).toBe(true);
  await opened.setFiles(chosen);
}
const start = async (page: Page, browserName: string, count = DRAWN, ai?: object): Promise<void> => {
  await openOwnerDemo(page, browserName, ["gallery"], { fileBlocks: held(count), ...(ai ? { ai } : {}) });
  await ready(page);
};

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("six photos in three taps: one Add, Describe them for me, Save: one request, one change, and the crop follows the subject", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const layouts = posts(page, "/owner/edit/layout");
  const sent = posts(page, "/owner/uploads");
  const asked = posts(page, "/owner/edit/ask/describe");
  const before: string[] = [];
  page.on("request", (request) => { if (/\/owner\/uploads\/[a-z0-9]+\/preview/.test(request.url())) before.push(request.url()); });
  await start(page, browserName, DRAWN, {});
  await choose(page, touch, files(6));
  const view = sheet(page, "Your new photos");
  await expect(boxes(page)).toHaveCount(6);
  expect(sent).toHaveLength(6);
  await expect(view.getByText(/^This uses 1 of your asks\. \d+ left this month\.$/)).toBeVisible();
  // Off, with its reason, until every photo has words.
  await expect(save(page)).toHaveAttribute("aria-disabled", "true");
  await expect(view.getByText("Each photo needs a few words for people who can't see it.")).toBeVisible();
  await expect(view.locator(".nframe img").first()).toHaveCSS("object-position", "50% 0%");
  await axeClean(page);
  // Nothing on this screen wraps or is cut off.
  for (const name of ["Describe them for me", "Save"]) expect((await view.getByRole("button", { name }).boundingBox())!.height).toBeLessThanOrEqual(56);
  const saveBox = (await save(page).boundingBox())!;
  expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await activate(page, view.getByRole("button", { name: "Describe them for me" }), touch);
  await expect(boxes(page).nth(5)).toHaveValue(/^Fresh loaves cooling on the sixth shelf$/);
  expect(asked).toHaveLength(1);
  await expect(save(page)).not.toHaveAttribute("aria-disabled", "true");
  await boxes(page).nth(0).fill("Rolls on the long table");
  await activate(page, save(page), touch);
  await closed(page);
  expect(asked, "Save asks nothing").toHaveLength(1);
  expect(layouts).toHaveLength(1);
  const items = layouts[0]!.items as { image: { src: string; alt: string; focus?: string } }[];
  expect(items).toHaveLength(6);
  expect(items[0]).toEqual({ image: { src: expect.stringMatching(/^upload:[a-z0-9]{8}$/), alt: "Rolls on the long table", focus: "top" } });
  await expect(gallery(page).locator('[data-hl-item="new"]')).toHaveCount(6);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  expect(before, "the browser shows its own copies").toEqual([]);
  // The new photos are in sight, and the first one has the focus.
  await expect(gallery(page).locator('[data-hl-item="new"]').first()).toBeInViewport();
  await expect(gallery(page).locator('[data-hl-item="new"] :focus')).toHaveCount(1);
  await activate(page, bar(page).getByRole("button", { name: "1 change", exact: true }), touch);
  await expect(sheet(page, "Your changes").getByText(/^Added 6 photos to this part of the page: “.+”$/)).toBeVisible();
  await axeClean(page);
  // Its row leads to the gallery.
  await activate(page, sheet(page, "Your changes").getByRole("link", { name: /^Added 6 photos/ }), touch);
  await closed(page);
  await expect(page.locator("[data-hl-found]")).toHaveCount(1);
  await expect(gallery(page).and(page.locator("[data-hl-found]"))).toBeInViewport();
  await activate(page, bar(page).getByRole("button", { name: "1 change", exact: true }), touch);
  await activate(page, sheet(page, "Your changes").getByRole("button", { name: /^Take back: Added 6 photos/ }), touch);
  await expect(gallery(page).locator('[data-hl-item="new"]')).toHaveCount(0);
});

test("the screen says which photos the new ones join: by that part's heading, or plainly when it has none", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, browserName);
  const heading = (await gallery(page).locator("h2").innerText()).trim();
  await choose(page, touch, files(1));
  const view = sheet(page, "Your new photos");
  await expect(boxes(page)).toHaveCount(1);
  await expect(view.locator(".ssub")).toHaveText(`These join “${heading}”.`);
  await expect(view, "heard with the screen's name").toHaveAccessibleDescription(`These join “${heading}”.`);
  await axeClean(page);

  await openOwnerDemo(page, browserName, ["gallery"], {
    fileBlocks: (blocks) => blocks.map((b) => (b.type === "gallery" ? { ...b, content: { ...b.content, heading: "" } } : b)),
    domTweak: async (p) => gallery(p).locator("h2").evaluate((n) => { n.textContent = ""; n.removeAttribute("data-hl-f"); }),
  });
  await ready(page);
  await choose(page, touch, files(1), page.getByRole("button", { name: /^Add photos/ }));
  await expect(boxes(page)).toHaveCount(1);
  await expect(view.locator(".ssub")).toHaveText("These join your other photos.");
});

test("three photos by hand: Enter goes to the next box, then to Save, and a pasted line break is a space", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const layouts = posts(page, "/owner/edit/layout");
  await start(page, browserName);
  await choose(page, touch, files(3));
  await threeByHand(page, sheet(page, "Your new photos"), touch);
  await closed(page);
  expect((layouts[0]!.items as { image: { alt: string } }[]).map((item) => item.image.alt)).toEqual(THREE);
});

test("without the ask box each photo is described by hand, and an empty one is asked for", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const layouts = posts(page, "/owner/edit/layout");
  await start(page, browserName);
  await choose(page, touch, files(2));
  await expect(boxes(page).first()).toBeFocused();
  await expect(sheet(page, "Your new photos").getByRole("button", { name: "Describe them for me" })).toHaveCount(0);
  await page.keyboard.type("A tray of rolls");
  await expect(save(page)).toHaveAttribute("aria-disabled", "true");
  await boxes(page).nth(1).fill("photo");
  await activate(page, save(page), touch);
  // The site's own rule about a description, on the box it is about.
  await expect(sheet(page).getByRole("alert")).toContainText("Photo 2: Say what the photo shows in a few words");
  await expect(boxes(page).nth(1)).toBeFocused();
  await expect(boxes(page).nth(1)).toHaveAttribute("aria-invalid", "true");
  await expect(boxes(page).nth(1)).toHaveAccessibleDescription(/Say what the photo shows/);
  await boxes(page).nth(1).fill("Two loaves on a board");
  await activate(page, save(page), touch);
  await closed(page);
  expect(layouts).toHaveLength(2);
  await expect(gallery(page).locator('[data-hl-item="new"]')).toHaveCount(2);
});

test("a small photo says so and can be left out", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, browserName);
  await choose(page, touch, [...files(1), { name: "tiny.png", mimeType: "image/png", buffer: subjectAtTop(120, 90) }]);
  const view = sheet(page, "Your new photos");
  await expect(view.getByText("This photo is small and will look blurry here.")).toHaveCount(1);
  await axeClean(page);
  await activate(page, view.getByRole("button", { name: "Leave out photo 2" }), touch);
  await expect(boxes(page)).toHaveCount(1);
  // Heard, and the focus is on the photo that took its place.
  await expect(page.getByText("Photo 2 left out. 1 photo left.").first()).toBeAttached();
  await expect(boxes(page).first()).toBeFocused();
  await expect(view.getByText("This photo is small and will look blurry here.")).toHaveCount(0);
});

test("more photos than the gallery has room for: the first that fit are sent, and one line says so", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const sent = posts(page, "/owner/uploads");
  await start(page, browserName, 8);
  await choose(page, touch, files(12));
  const line = "This gallery holds 12 photos. The first 4 were added.";
  await expect(seen(page, line)).toBeVisible();
  await expect(boxes(page)).toHaveCount(4);
  expect(sent).toHaveLength(4);
  for (let n = 0; n < 4; n += 1) await boxes(page).nth(n).fill(`The long table, view ${n + 1}`);
  await activate(page, save(page), touch);
  await closed(page);
  await expect(bar(page).getByText(line)).toBeVisible();
  await expect(page.getByText("This part holds 12 photos, and it is full.")).toBeVisible();
});

test("the files one publish carries: how many fit now is said before the chooser opens, then that none do", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // A second gallery on the page, so the first one's new photos leave less room in the publish than in the list.
  await openOwnerDemo(page, browserName, ["gallery", "gallery"], { fileBlocks: (blocks) => held(DRAWN)(blocks).map((b, at) => (at === 1 ? { ...b, content: { ...b.content, photos: (b.content.photos as unknown[]).slice(0, 3) } } : b)), domTweak: twoGalleries });
  await ready(page);
  const fill = async (at: number, count: number): Promise<void> => {
    await expect(boxes(page)).toHaveCount(count);
    for (let n = 0; n < count; n += 1) await boxes(page).nth(n).fill(`The long table, view ${at}-${n + 1}`);
    await activate(page, save(page), touch);
    await closed(page);
  };
  await choose(page, touch, files(6), add(page).nth(1));
  await fill(1, 6);
  // The full one says so in place of its Add; the other has room for nine, and the publish for six.
  await expect(add(page)).toHaveCount(1);
  await activate(page, add(page), touch);
  const room = sheet(page, "Add photos");
  await expect(room.getByText("One publish can carry 12 new photos. You can add 6 now.")).toBeVisible();
  await axeClean(page);
  await choose(page, touch, files(8), room.getByRole("button", { name: "Choose photos" }));
  await expect(seen(page, "One publish can carry 12 new photos. The first 6 were added. Publish, then add the rest.")).toBeVisible();
  await fill(2, 6);
  await expect(bar(page).getByText("One publish can carry 12 new photos. The first 6 were added. Publish, then add the rest.")).toBeVisible();
  await activate(page, add(page), touch);
  await expect(room.getByText("One publish can carry 12 new photos and files. Publish what you have, then add more.")).toBeVisible();
  await expect(room.getByRole("button", { name: "Choose photos" })).toHaveCount(0);
});

const TWICE = "A photo at the top of a page takes two places, because a smaller copy is made for phones.";
for (const [filled, says] of [
  [2, `One publish can carry 12 new photos. ${TWICE} You can add 5 now.`],
  [12, `One publish can carry 12 new photos and files. ${TWICE} Publish what you have, then add more.`],
  [14, `One publish can carry 12 new photos and files. ${TWICE} Your changes hold more than that now. Open Your changes and tap Take back on a few first.`],
] as const) {
  test(`photos that take two places, ${filled} of the 12 filled: the screen says why and what to do`, async ({ page, browserName }, testInfo) => {
    await openOwnerDemo(page, browserName, ["gallery"], {
      fileBlocks: held(DRAWN),
      // No section of the template asks for phone copies, so the state answer is given what the Worker says of one that does.
      domTweak: async (_page, rig) => {
        const handle = rig.handle;
        rig.handle = async (request) => {
          const response = await handle(request);
          if (!new URL(request.url).pathname.endsWith("/owner/edit/state")) return response;
          const state = (await response.json()) as { lists: object[] };
          return Response.json({ ...state, files: { held: filled, max: 12, why: TWICE }, lists: state.lists.map((list) => ({ ...list, filesEach: 2, filesWhy: TWICE })) });
        };
      },
    });
    await ready(page);
    await activate(page, add(page), isTouch(testInfo));
    const room = sheet(page, "Add photos");
    await expect(room.getByText(says, { exact: true })).toBeVisible();
    await expect(room.getByRole("button", { name: "Choose photos" })).toHaveCount(filled < 12 ? 1 : 0);
    await axeClean(page);
  });
}

test("a slow-down in the middle of the batch waits and goes on, and is never a lost sign-in", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, browserName);
  let calls = 0;
  await page.route("**/owner/uploads", async (route) => {
    calls += 1;
    if (calls === 2) await route.fulfill({ status: 429, headers: { "content-type": "application/json", "retry-after": "1" }, body: JSON.stringify({ ok: false, wait: 1, message: "Slow down for a minute, then try again." }) });
    else await route.fallback();
  });
  await choose(page, touch, files(3));
  await expect(seen(page, "Adding photo 2 of 3")).toBeVisible();
  await expect(seen(page, "One moment. This goes on by itself.")).toBeVisible();
  await axeClean(page);
  await expect(boxes(page)).toHaveCount(3);
  expect(calls).toBe(4);
  await expect(page.getByText(/sign-in has/)).toHaveCount(0);
});

test("a photo whose upload was stopped twice keeps its number when it is chosen again, so it is never kept twice", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, browserName);
  const numbers: string[] = [];
  // Both tries arrive, and both answers are lost on the way back.
  await page.route("**/owner/uploads", async (route) => {
    numbers.push(String(await route.request().headerValue("x-hl-request")));
    if (numbers.length <= 2) await route.abort();
    else await route.fallback();
  });
  const [one] = files(1);
  await choose(page, touch, [one!]);
  await expect(page.getByText("Couldn't reach the site. Check your connection and try again.").filter({ visible: true }).first()).toBeVisible();
  if (await page.locator("dialog[open]").count()) await page.keyboard.press("Escape");
  await choose(page, touch, [one!]);
  await expect(boxes(page)).toHaveCount(1);
  expect(new Set(numbers).size).toBe(1);
});

test("a file the browser cannot read goes as it is, kept at its middle, with no word about its size", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const layouts = posts(page, "/owner/edit/layout");
  await start(page, browserName);
  await choose(page, touch, [{ name: "IMG_0001.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) }]);
  await expect(boxes(page)).toHaveCount(1);
  await expect(sheet(page).getByText("This photo is small and will look blurry here.")).toHaveCount(0);
  await boxes(page).fill("The shop front in the morning");
  await activate(page, save(page), touch);
  await closed(page);
  expect(layouts[0]!.items).toEqual([{ image: { src: expect.stringMatching(/^upload:/), alt: "The shop front in the morning" } }]);
});

test("Choose a photo on one photo: the crop follows its subject, and a small one is asked about before it is saved", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const drafts = posts(page, "/owner/edit/draft");
  await start(page, browserName);
  const photo = gallery(page).locator('[data-hl-f="/photos/0/image"]');
  await activate(page, photo, touch);
  const pick = async (file: File, from: string): Promise<void> => {
    const chooser = page.waitForEvent("filechooser");
    await activate(page, sheet(page).getByRole("button", { name: from, exact: true }), touch);
    await chooseFile(page, await chooser, file);
  };
  await pick({ name: "tiny.png", mimeType: "image/png", buffer: subjectAtTop(120, 90) }, "Choose a photo");
  await expect(sheet(page).getByRole("alert").filter({ hasText: "This photo is small and will look blurry here." })).toBeVisible();
  expect(drafts).toEqual([]);
  await axeClean(page);
  for (const name of ["Choose another", "Use it anyway"]) expect((await sheet(page).getByRole("button", { name }).boundingBox())!.height).toBeLessThanOrEqual(50);
  await pick(files(1)[0]!, "Choose another");
  await expect(sheet(page).getByText("Does the description still fit?")).toBeVisible();
  await expect(sheet(page).getByText("Saved, not published.", { exact: true })).toBeVisible();
  expect(drafts).toHaveLength(1);
  expect(drafts[0]!.value).toMatchObject({ focus: "top" });
  await pick({ name: "tiny.png", mimeType: "image/png", buffer: subjectAtTop(120, 90) }, "Choose a photo");
  await activate(page, sheet(page).getByRole("button", { name: "Use it anyway" }), touch);
  await expect.poll(() => drafts.length).toBe(2);
});

test("before publishing: a new photo whose old description was skipped gets a line, one the owner read and saved gets none", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, browserName);
  const photo = gallery(page).locator('[data-hl-f="/photos/0/image"]');
  const swap = async (): Promise<void> => {
    await activate(page, photo, touch);
    const chooser = page.waitForEvent("filechooser");
    await activate(page, sheet(page).getByRole("button", { name: "Choose a photo", exact: true }), touch);
    await chooseFile(page, await chooser, files(1)[0]!);
    await expect(sheet(page).getByText("Does the description still fit?")).toBeVisible();
  };
  await swap();
  await activate(page, sheet(page).getByRole("button", { name: "Describe it", exact: true }), touch);
  await activate(page, sheet(page, "Describe it").getByRole("button", { name: "Save", exact: true }), touch);
  await closed(page);
  await expect((await toReview(page, touch)).locator("[data-warn]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await swap();
  await page.keyboard.press("Escape");
  const before = await toReview(page, touch);
  await expect(before.locator('[data-warn="alt"]')).toContainText("New photo, old description. Still right?");
  // Saving it as it is from there answers it too, and a save that comes back late never closes the screen opened since.
  await page.route("**/owner/edit/draft", async (route) => { await new Promise((go) => setTimeout(go, 700)); await route.fallback(); }, { times: 1 });
  await activate(page, before.getByRole("button", { name: /^Change the description/ }), touch);
  await activate(page, sheet(page, "Describe it").getByRole("button", { name: "Save", exact: true }), touch);
  await page.keyboard.press("Escape");
  await closed(page);
  const last = await toReview(page, touch);
  await page.waitForTimeout(900);
  await expect(last).toBeVisible();
  await expect(last.locator("[data-warn]")).toHaveCount(0);
});

test("photos that wait and photos just added leave nothing of the editor in the measuring frames, and no line about example words", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.addInitScript(() => {
    const seen: number[] = [];
    (window as unknown as { hlFur: number[] }).hlFur = seen;
    const remove = Element.prototype.remove;
    Element.prototype.remove = function (this: Element) {
      if (this instanceof HTMLIFrameElement && this.contentDocument) seen.push([...this.contentDocument.querySelectorAll("body *")].filter((n) => n.matches("[data-hl-strip],#hl-edit-host") || /^(Add photos|\d+ photos? waiting.*)$/.test(n.textContent!.trim())).length);
      remove.call(this);
    };
  });
  await start(page, browserName);
  await choose(page, touch, files(2));
  await boxes(page).nth(0).fill("A tray of rolls");
  await boxes(page).nth(1).fill("Two loaves on a board");
  await activate(page, save(page), touch);
  await closed(page);
  await choose(page, touch, files(2));
  await expect(boxes(page)).toHaveCount(2);
  await page.keyboard.press("Escape");
  await closed(page);
  await changeWords(page, gallery(page).locator('[data-hl-f="/heading"]'), touch, "Our week");
  await expect(page.locator("[contenteditable]")).toHaveCount(0);
  const review = await toReview(page, touch);
  await expect(review.locator("[data-warn]")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { hlFur: number[] }).hlFur)).toEqual([0, 0]);
});

test("leaving loses nothing: photos on their way, their words and a caption are there when Add photos is pressed again", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const layouts = posts(page, "/owner/edit/layout");
  await start(page, browserName);
  // The second photo is held until the screen has been closed.
  let calls = 0;
  let let2 = (): void => undefined;
  const held2 = new Promise<void>((go) => { let2 = go; });
  await page.route("**/owner/uploads", async (route) => {
    calls += 1;
    if (calls === 2) await held2;
    await route.fallback();
  });
  await choose(page, touch, files(3));
  await expect(seen(page, "Adding photo 2 of 3")).toBeVisible();
  await expect.poll(() => calls).toBe(2);
  await page.keyboard.press("Escape");
  await closed(page);
  let2();
  await page.waitForTimeout(400);
  expect(calls, "the rest wait until the screen is open again").toBe(2);
  await activate(page, add(page), touch);
  await expect(boxes(page)).toHaveCount(3);
  expect(calls).toBe(3);
  const view = sheet(page, "Your new photos");
  await expect(seen(page, "You have 3 photos waiting. Finish them or leave them out.")).toBeVisible();
  await boxes(page).nth(0).fill("A tray of rolls");
  await activate(page, view.getByRole("button", { name: /^Add a caption/ }).first(), touch);
  await expect(view.getByRole("textbox", { name: /^Caption \(optional\)/ })).toBeFocused();
  await page.keyboard.type("Sunday rolls.");
  await axeClean(page);
  await page.keyboard.press("Escape");
  await closed(page);
  await activate(page, add(page), touch);
  await expect(boxes(page).nth(0)).toHaveValue("A tray of rolls");
  await expect(view.getByRole("textbox", { name: /^Caption/ })).toHaveValue("Sunday rolls.");
  await boxes(page).nth(1).fill("Two loaves on a board");
  await boxes(page).nth(2).fill("The shop front in the morning");
  // A refusal that comes back after the screen is closed is said in the bar, and the photos still wait.
  let refuse = (): void => undefined;
  const closedNow = new Promise<void>((go) => { refuse = go; });
  await page.route("**/owner/edit/layout", async (route) => {
    await closedNow;
    await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ ok: false, message: "No.", problems: ["That could not be added just now."] }) });
  }, { times: 1 });
  await activate(page, save(page), touch);
  await page.keyboard.press("Escape");
  await closed(page);
  refuse();
  await expect(bar(page).getByText("That could not be added just now.")).toBeVisible();
  await activate(page, add(page), touch);
  await activate(page, save(page), touch);
  await closed(page);
  expect((layouts.at(-1)!.items as unknown[])[0]).toMatchObject({ image: { alt: "A tray of rolls" }, caption: "Sunday rolls." });
  await expect(gallery(page).locator('[data-hl-item="new"]')).toHaveCount(3);
  // Saved: the next press starts afresh.
  const chooser = page.waitForEvent("filechooser");
  await activate(page, add(page), touch);
  await chooser;
});

test("waiting photos can be dropped; a closed screen spends no further ask, and what one ask gave is kept", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const asked = posts(page, "/owner/edit/ask/describe");
  await start(page, browserName, 4, {});
  await choose(page, touch, files(8));
  await expect(boxes(page)).toHaveCount(8);
  await expect(sheet(page).getByText(/^This uses 2 of your asks\./)).toBeVisible();
  const answer = await holdBack(page, "**/owner/edit/ask/describe");
  await activate(page, sheet(page).getByRole("button", { name: "Describe them for me" }), touch);
  await page.keyboard.press("Escape");
  await closed(page);
  answer.letGo();
  await page.waitForTimeout(1500);
  expect(asked).toHaveLength(1);
  await activate(page, add(page), touch);
  await expect(boxes(page).nth(5)).toHaveValue(/sixth shelf$/);
  await expect(boxes(page).nth(6)).toHaveValue("");
  await expect(sheet(page).getByText(/^This uses 1 of your asks\./)).toBeVisible();
  await activate(page, sheet(page).getByRole("button", { name: "Leave them all out" }), touch);
  await closed(page);
  const chooser = page.waitForEvent("filechooser");
  await activate(page, add(page), touch);
  await chooser;
});

test("what cannot be added is heard as the screen opens", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, browserName);
  await choose(page, touch, [...files(1), { name: "drawing.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>") }]);
  await expect(boxes(page)).toHaveCount(1);
  await expect(page.locator("[aria-live]").filter({ hasText: /^1 photo could not be added\. / }).first()).toBeAttached();
});
