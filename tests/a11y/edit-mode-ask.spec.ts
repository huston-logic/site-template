import { readFileSync, readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";

// The ask box in a real browser (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md, A12): the built site, every
// /owner/** request answered by the real Worker route code over the editor's fakes, with a scripted fake AI. The fake
// answers by keyword: "shorter" changes the headline, "closed" changes two fields, "which" asks a question back (its answer
// changes the headline), "new page" or "add a section" needs Huston Logic, "break" is unusable.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const BASE = "http://localhost:4822";
const RIG_SITE = "https://example.test";

// The Worker's fakes are loaded by a variable path, so the site's type check (which leaves worker/ to its own tsconfig) does not read them.
interface OwnerRig {
  handle(request: Request): Promise<Response>;
}
interface RigOptions {
  ai?: { monthlyCredits?: number; dailyCredits?: number };
}
interface Rigs {
  makeOwnerRig(pages: Record<string, string>, options?: RigOptions): Promise<OwnerRig>;
  accessToken(): Promise<string>;
}
const RIG_PATH = "../../worker/editor/edit-mode-rig";
const rigs = (): Promise<Rigs> => import(RIG_PATH) as Promise<Rigs>;
const accessToken = async (): Promise<string> => (await rigs()).accessToken();

const pageFiles = (): Record<string, string> =>
  Object.fromEntries(
    readdirSync("src/content/pages")
      .filter((name) => name.endsWith(".json") && name !== "blog.json")
      .map((name) => [`src/content/pages/${name}`, readFileSync(`src/content/pages/${name}`, "utf8")]),
  );

async function routeOwner(page: Page, rig: OwnerRig): Promise<void> {
  await page.route("**/owner/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers: Record<string, string> = { ...req.headers() };
    for (const name of ["host", "content-length", "origin", "referer", "sec-fetch-site"]) delete headers[name];
    headers["cf-access-jwt-assertion"] = await accessToken();
    const method = req.method();
    if (method !== "GET" && method !== "HEAD") {
      headers.origin = RIG_SITE;
      headers["sec-fetch-site"] = "same-origin";
    }
    const body = method === "GET" || method === "HEAD" ? undefined : (req.postDataBuffer() ?? undefined);
    const response = await rig.handle(new Request(`${RIG_SITE}${url.pathname}${url.search}`, { method, headers, ...(body ? { body: new Uint8Array(body) } : {}) }));
    const out: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      if (name !== "set-cookie" && name !== "content-length") out[name] = value;
    });
    await route.fulfill({ status: response.status, headers: out, body: Buffer.from(await response.arrayBuffer()) });
  });
}

async function start(page: Page, context: BrowserContext, ai: RigOptions["ai"] = {}): Promise<Locator> {
  const rig = await (await rigs()).makeOwnerRig(pageFiles(), { ai });
  await context.addCookies([{ name: "hl_edit", value: "1", url: BASE }]);
  await routeOwner(page, rig);
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
  return bar;
}

async function axeClean(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

/** Opens a control the way the project does: by keyboard on desktop, by tap on the phone. */
async function activate(page: Page, target: Locator, mobile: boolean): Promise<void> {
  if (mobile) await target.tap();
  else {
    await target.focus();
    await page.keyboard.press("Enter");
  }
}

const headline = (page: Page): Locator => page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
const askButton = (bar: Locator): Locator => bar.getByRole("button", { name: "Ask", exact: true });
const dialogOf = (page: Page): Locator => page.getByRole("dialog", { name: "Ask for a change" });

/** Opens the dialog, types the words and presses Send. */
async function ask(page: Page, bar: Locator, words: string, mobile: boolean, label = "What would you like to change?"): Promise<Locator> {
  const dialog = dialogOf(page);
  if (!(await dialog.isVisible())) {
    await activate(page, askButton(bar), mobile);
    await expect(dialog).toBeVisible();
  }
  await dialog.getByLabel(label).fill(words);
  await activate(page, dialog.getByRole("button", { name: "Send", exact: true }), mobile);
  return dialog;
}

test("the bar with the Ask button and the open dialog are accessible, and the keyboard alone can open, close and return", async ({ page, context }) => {
  const bar = await start(page, context);
  await expect(askButton(bar)).toHaveAttribute("aria-haspopup", "dialog");
  await expect(bar.getByText(/asks left this month/)).toBeVisible();
  await axeClean(page);

  await askButton(bar).focus();
  await page.keyboard.press("Enter");
  const dialog = dialogOf(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Which part")).toHaveValue("");
  await expect(dialog.getByLabel("What would you like to change?")).toBeFocused();
  await expect(dialog.getByText("You can type or use your phone's microphone key.")).toBeVisible();
  await expect(dialog.getByRole("status")).toBeAttached();
  await axeClean(page);

  await page.keyboard.type("make the headline shorter");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(askButton(bar)).toBeFocused();

  // Reopening starts clean, and Send and Close are reachable by keyboard.
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("What would you like to change?")).toHaveValue("");
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Send", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(askButton(bar)).toBeFocused();
});

test("the bar and the dialog fit a 390 wide phone", async ({ page, context }) => {
  const bar = await start(page, context);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(askButton(bar)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const barBox = (await bar.boundingBox())!;
  expect(barBox.x).toBeGreaterThanOrEqual(0);
  expect(barBox.x + barBox.width).toBeLessThanOrEqual(390);
  const tap = (await askButton(bar).boundingBox())!;
  expect(tap.height).toBeGreaterThanOrEqual(44);

  await askButton(bar).click();
  const dialog = dialogOf(page);
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  for (const control of [dialog.getByLabel("Which part"), dialog.getByRole("button", { name: "Send", exact: true }), dialog.getByRole("button", { name: "Close", exact: true })]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await axeClean(page);
});

test("a change comes back as a draft on the page, and Drop last ask puts the original back", async ({ page, context, isMobile }) => {
  const bar = await start(page, context);
  const original = await headline(page).innerText();
  const dialog = await ask(page, bar, "make the headline shorter", isMobile);
  await expect(dialog).toBeHidden();
  await expect(headline(page)).toHaveText("A shorter headline");
  await expect(headline(page)).toHaveAttribute("data-hl-changed", "draft");
  await expect(bar.getByText("1 unpublished change")).toBeVisible();
  await expect(askButton(bar)).toBeFocused();
  await expect(bar.getByText("Done: 1 change, not yet published.")).toBeAttached();
  await expect(bar.getByText(/\d+ asks? left this month/)).toBeVisible();
  await axeClean(page);

  await activate(page, bar.getByRole("button", { name: "Drop last ask" }), isMobile);
  await expect(headline(page)).toHaveText(original);
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Drop last ask" })).toBeHidden();
  await expect(askButton(bar)).toBeFocused();
  await axeClean(page);
});

test("an ask that changes two fields says so", async ({ page, context, isMobile }) => {
  const bar = await start(page, context);
  await ask(page, bar, "we are closed Christmas", isMobile);
  await expect(headline(page)).toHaveText("Closed December 24 and 25");
  await expect(page.getByText("We reopen on the 26th.")).toBeVisible();
  await expect(bar.getByText("2 unpublished changes")).toBeVisible();
  await expect(bar.getByText("Done: 2 changes, not yet published.")).toBeAttached();
});

test("a question back keeps the dialog open and the answer finishes the job", async ({ page, context, isMobile }) => {
  const bar = await start(page, context);
  const dialog = await ask(page, bar, "which days should it say?", isMobile);
  await expect(dialog.getByRole("status")).toContainText("Which days are you closed?");
  await expect(dialog.getByLabel("Your answer")).toBeFocused();
  await expect(dialog.getByLabel("Your answer")).toHaveValue("");
  await expect(dialog.getByLabel("Your answer")).toHaveAccessibleDescription(/Which days are you closed\?/);
  await axeClean(page);

  await dialog.getByLabel("Your answer").fill("Christmas Eve and Christmas Day");
  await activate(page, dialog.getByRole("button", { name: "Send", exact: true }), isMobile);
  await expect(dialog).toBeHidden();
  await expect(headline(page)).toHaveText("Closed on the days you named");
  await expect(bar.getByText("1 unpublished change")).toBeVisible();
});

test("something Edit mode cannot do can be sent to Huston Logic", async ({ page, context, isMobile }) => {
  const bar = await start(page, context);
  const dialog = await ask(page, bar, "add a section about our team", isMobile);
  const status = dialog.getByRole("status");
  await expect(status).toContainText("That needs something Edit mode can't do yet.");
  await expect(status).toContainText("Adding a section is not something Edit mode can do yet.");
  const sendUs = dialog.getByRole("button", { name: "Send to Huston Logic" });
  await expect(sendUs).toBeVisible();
  // Focus lands on the button that acts on the reason, which describes it, and the button sits before Send and Close.
  await expect(sendUs).toBeFocused();
  await expect(sendUs).toHaveAccessibleDescription(/not something Edit mode can do yet/);
  const order = await sendUs.evaluate((node) => {
    const send = [...(node.getRootNode() as ShadowRoot).querySelectorAll("button")].find((b) => b.textContent === "Send");
    return send ? node.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING : 0;
  });
  expect(order).toBeTruthy();
  await axeClean(page);

  await activate(page, sendUs, isMobile);
  await expect(sendUs).toBeHidden();
  await expect(status).not.toBeEmpty();
  await expect(status).not.toContainText("can't do yet");
  await axeClean(page);
});

test("an answer that cannot be used keeps the words so they can be changed", async ({ page, context, isMobile }) => {
  const bar = await start(page, context);
  const dialog = await ask(page, bar, "break this please", isMobile);
  await expect(dialog.getByRole("status")).not.toBeEmpty();
  await expect(dialog.getByLabel("What would you like to change?")).toHaveValue("break this please");
  await expect(dialog.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
  await axeClean(page);
});

test("out of credits shows the message and turns Send off", async ({ page, context, isMobile }) => {
  const bar = await start(page, context, { monthlyCredits: 1 });
  await ask(page, bar, "make the headline shorter", isMobile);
  await expect(headline(page)).toHaveText("A shorter headline");
  await expect(bar.getByText("0 asks left this month")).toBeVisible();

  const dialog = await ask(page, bar, "make the headline shorter again", isMobile);
  await expect(dialog.getByRole("status")).not.toBeEmpty();
  await expect(dialog.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Send", exact: true })).toHaveAccessibleDescription(/used up/);
  await expect(dialog.getByLabel("What would you like to change?")).toHaveValue("make the headline shorter again");
  await axeClean(page);
});
