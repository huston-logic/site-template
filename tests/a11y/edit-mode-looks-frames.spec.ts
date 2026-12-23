import { expect, test, type Frame, type Page } from "@playwright/test";
import { activate, changeWords, headline, isTouch, openMore, openOwnerDemo, openScreen, ownerSession, sheet, SITE, toReview } from "./edit-sheet-support";

// Edit mode build 12, "Pristine by construction": the two hidden frames a page is measured in run nothing, hold nothing that could ask
// to, and ask only for the site's own style sheets, fonts and images.
//
// These tests record no trace. Playwright's trace puts a script of its own into every frame of the page, these ones too, and the browser
// says "Blocked script execution in 'about:srcdoc'" for each try: the very sentence the first test listens for. An empty sandboxed frame
// on a page without the editor says it as well, so with a trace the test would hear Playwright and not the page.
test.use({ trace: "off" });

const LONG = "Slow bread, honest prices, strong coffee and somewhere warm to sit down on market days";

/** What a document must not hold, counted by kind. */
type Kinds = Record<"scripts" | "handlers" | "addresses" | "preloads" | "embeds" | "animations" | "refreshes" | "outside", number>;
const NOTHING: Kinds = { scripts: 0, handlers: 0, addresses: 0, preloads: 0, embeds: 0, animations: 0, refreshes: 0, outside: 0 };

/** Counts, as each measuring frame goes, what it held that could run script. Set up in the page itself: a Playwright init script would run in the frames. */
async function countInFrames(page: Page): Promise<() => Promise<Kinds[]>> {
  await page.evaluate(() => {
    const seen: Record<string, number>[] = [];
    (window as unknown as { hlKinds: typeof seen }).hlKinds = seen;
    const remove = Element.prototype.remove;
    Element.prototype.remove = function (this: Element) {
      const doc = this instanceof HTMLIFrameElement ? this.contentDocument : null;
      if (doc) {
        const attributes = [...doc.querySelectorAll("*")].flatMap((node) => [...node.attributes]);
        seen.push({
          scripts: doc.querySelectorAll("script,noscript,template").length,
          handlers: attributes.filter((a) => /^on/i.test(a.name)).length,
          addresses: attributes.filter((a) => /^[\s\u0000-\u001f]*j[\s\u0000-\u001f]*a[\s\u0000-\u001f]*v[\s\u0000-\u001f]*a[\s\u0000-\u001f]*s/i.test(a.value) && a.value.includes(":")).length,
          preloads: doc.querySelectorAll("link:not([rel=stylesheet])").length,
          embeds: doc.querySelectorAll("iframe,object,embed,base").length,
          animations: doc.querySelectorAll("set,animate,animateMotion,animateTransform").length,
          refreshes: doc.querySelectorAll("meta[http-equiv]").length,
          outside: [...doc.querySelectorAll("link[href]")].filter((link) => new URL((link as HTMLLinkElement).href).origin !== location.origin).length,
        });
      }
      remove.call(this);
    };
  });
  return () => page.evaluate(() => (window as unknown as { hlKinds: Kinds[] }).hlKinds);
}

test("a page is measured at both widths in frames that run nothing, hold nothing that could, and ask the owner's routes for nothing", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights"], {
    // Every kind of thing that can ask to run script, whether or not the site's pages hold one today.
    domTweak: (at) =>
      at.evaluate(() => {
        const part = document.querySelector('[data-block="highlights"]')!;
        const box = document.createElement("div");
        box.id = "asks-for-script";
        box.innerHTML =
          '<p onclick="void 0" onfocus="void 0">Words</p><img src="/not-there.png" alt="" onerror="void 0"><a href="javascript:void 0">One</a><a href=" java\nscript:void 0">Two</a>' +
          '<svg onload="void 0" width="10" height="10"><a href="#x"><set attributeName="href" to="javascript:void 0"></set><animate attributeName="href" values="javascript:void 0"></animate></a><script>void 0</script></svg>' +
          '<form action="javascript:void 0"></form><template><p onclick="void 0">Later</p></template>';
        part.append(box);
        document.body.setAttribute("onresize", "void 0");
        const head = (tag: string, attributes: Record<string, string>): void => {
          const node = document.createElement(tag);
          for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
          document.head.append(node);
        };
        head("link", { rel: "modulepreload", href: "/not-there.js" });
        head("link", { rel: "preload", as: "script", href: "/not-there.js" });
        head("meta", { "http-equiv": "refresh", content: "9999" });
      }),
  });
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
  await changeWords(page, page.locator('[data-block="hero"] [data-hl-f="/title"]').first(), touch, LONG);
  await expect(page.locator("[contenteditable]")).toHaveCount(0);
  const kinds = await countInFrames(page);
  const inFrames: { url: string; type: string }[] = [];
  const frames: Frame[] = [];
  const said: string[] = [];
  page.on("console", (message) => { if (/script|refused|blocked/i.test(message.text())) said.push(message.text()); });
  page.on("frameattached", (frame) => frames.push(frame));
  page.on("request", (request) => { if (request.frame() !== page.mainFrame()) inFrames.push({ url: request.url(), type: request.resourceType() }); });
  const before = await toReview(page, touch);
  await expect(before.locator('[data-warn="fit"]')).toContainText(/This headline runs to \d+ lines on a phone\./);
  await expect(before.getByText(/Measured at/)).toHaveCount(0);
  expect(frames.length).toBe(2);
  expect(await kinds()).toEqual([NOTHING, NOTHING]);
  expect(inFrames.filter((r) => new URL(r.url).pathname.startsWith("/owner/") || new URL(r.url).origin !== new URL(page.url()).origin)).toEqual([]);
  expect(inFrames.filter((r) => !["stylesheet", "font", "image"].includes(r.type))).toEqual([]);
  expect(said).toEqual([]);
  // They leave nothing behind, and the page itself keeps what it had.
  await expect.poll(() => page.frames().length).toBe(1);
  await expect(page.locator("#asks-for-script [onclick]").first()).toBeAttached();
});

test("a font picked in Style is loaded in the frames without any script of theirs", async ({ page, context, browserName }, testInfo) => {
  test.skip(SITE.fixedBrand, "this site's fonts are set by Huston Logic");
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  await expect(page.locator("[contenteditable]")).toHaveCount(0);
  await openMore(page, headline(page), touch);
  const style = await openScreen(page, sheet(page), "Style", touch);
  await activate(page, style.getByRole("button", { name: /^Headings: / }), touch);
  await sheet(page).locator('.sbody button[aria-pressed="false"]').first().click();
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("2 changes", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  const kinds = await countInFrames(page);
  const said: string[] = [];
  page.on("console", (message) => { if (/script|refused|blocked/i.test(message.text())) said.push(message.text()); });
  await toReview(page, touch);
  expect(await kinds()).toEqual([NOTHING, NOTHING]);
  expect(said).toEqual([]);
});
