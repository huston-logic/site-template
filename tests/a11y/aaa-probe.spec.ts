import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { exampleCatalog } from "../../src/catalog/example";
import { showcaseItemRoutes } from "../../src/lib/routes";

// PROOF - DO NOT MERGE. Records what a synthesized swipe does on CI's Chromium. Always fails at the end.
const MANY = exampleCatalog.items.findIndex((i) => ((i.data["photos"] as unknown[]) ?? []).length === 4);
type W = { L: unknown[] };
type Box = { x: number; y: number; width: number; height: number };

const synth = (distance: number, speed: number) => async (cdp: CDPSession, box: Box) => {
  await cdp.send("Input.synthesizeScrollGesture", { x: box.x + box.width / 2, y: box.y + box.height / 2, xDistance: -box.width * distance, gestureSourceType: "touch", speed });
};
const manual = (distance: number, steps: number, wait: number, hold: number) => async (cdp: CDPSession, box: Box, page: Page) => {
  const y = box.y + box.height / 2;
  const x0 = box.x + box.width * 0.9;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 - (box.width * distance * i) / steps, y }] });
    await page.waitForTimeout(wait);
  }
  await page.waitForTimeout(hold);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};

const variants: [string, number, (cdp: CDPSession, box: Box, page: Page) => Promise<void>][] = [
  ["synth 0.8 as the test", 0, synth(0.8, 1200)],
  ["synth 0.8 after 2 s", 2000, synth(0.8, 1200)],
  ["synth 0.8 slow", 0, synth(0.8, 300)],
  ["synth 0.6", 0, synth(0.6, 1200)],
  ["synth 0.45", 0, synth(0.45, 1200)],
  ["touch 0.8, 10 steps", 0, manual(0.8, 10, 16, 100)],
  ["touch 0.8, 20 steps after 2 s", 2000, manual(0.8, 20, 16, 100)],
];
for (const [name, wait, swipe] of variants)
  test(`probe ${name}`, async ({ page }, info) => {
    test.skip(info.project.name !== "mobile");
    await page.addInitScript(() => {
      const w = window as unknown as W;
      w.L = [];
      const timer = setInterval(() => {
        const strip = document.querySelector(".hl-strip");
        if (!strip) return;
        clearInterval(timer);
        const log = (kind: string) => w.L.push([kind, Math.round(performance.now()), Math.round(strip.scrollLeft), strip.children.length]);
        for (const event of ["scroll", "scrollend", "touchstart", "touchend", "touchcancel", "pointerdown", "pointercancel", "pointerup", "wheel"]) strip.addEventListener(event, () => log(event), { passive: true });
        new MutationObserver((all) => all.forEach((m) => log(`${m.type}:${m.attributeName ?? m.addedNodes.length}`))).observe(strip, { childList: true, subtree: true, attributes: true });
        log("seen");
      }, 5);
    });
    const cdp = await page.context().newCDPSession(page);
    await page.goto(showcaseItemRoutes[MANY] as string, { waitUntil: "networkidle" });
    const strip = page.locator(".hl-strip");
    const before = await strip.evaluate((e) => ({ slides: e.children.length, now: Math.round(performance.now()), cw: e.clientWidth, sw: e.scrollWidth, behavior: getComputedStyle(e).scrollBehavior, y: scrollY, vw: innerWidth, sbw: innerWidth - document.documentElement.clientWidth, touch: navigator.maxTouchPoints }));
    await page.waitForTimeout(wait);
    const box = (await strip.boundingBox()) as Box;
    const at = await page.evaluate(
      ([x, y]) => {
        const e = document.elementFromPoint(x as number, y as number);
        return e ? `${e.tagName} in strip ${e.closest(".hl-strip") !== null}` : "none";
      },
      [box.x + box.width / 2, box.y + box.height / 2],
    );
    await swipe(cdp, box, page);
    const after = await page.evaluate(() => Math.round(performance.now()));
    await page.waitForTimeout(2000);
    const end = await page.evaluate(() => [Math.round(document.querySelector(".hl-strip")!.scrollLeft), [...document.querySelectorAll("button[aria-pressed]")].findIndex((b) => b.getAttribute("aria-pressed") === "true"), scrollY]);
    console.log("PROBE", name, "| end", JSON.stringify(end), "| box", JSON.stringify(box), "| before", JSON.stringify(before), "| at", at, "| after", after, "|", JSON.stringify(await page.evaluate(() => (window as unknown as W).L)));
    expect(name, "proof only").toBe("");
  });
