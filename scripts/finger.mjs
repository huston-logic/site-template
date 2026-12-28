// A finger on a phone's screen, for the first-time-owner rig (scripts/owner-sim.mjs) and the browser tests. A mouse's wheel is
// no stand-in: it scrolls the page behind a sheet, where a finger does not.

/** How far a finger moves before the screen takes it for a scroll, and how near an edge it can start. */
const SLOP = 15;
const EDGE = 8;

/**
 * The swipes that scroll by `dy` for a finger that starts at `y`: each from and to a point of the screen, one after another. Null with no room to swipe.
 * @param {number} y
 * @param {number} dy
 * @param {number} height the screen's
 * @returns {{ from: number, to: number }[] | null}
 */
export function swipesFor(y, dy, height) {
  const room = (dy > 0 ? y - EDGE : height - EDGE - y) - SLOP;
  if (dy === 0) return [];
  if (room < SLOP) return null;
  const swipes = [];
  for (let left = Math.abs(dy); left > 0; left -= room) swipes.push({ from: y, to: y - Math.sign(dy) * (Math.min(left, room) + SLOP) });
  return swipes;
}

/**
 * Scrolls as a finger does, with real touches: what the finger is on moves, and the page behind an open sheet stays. Chrome only.
 * @param {import("@playwright/test").Page} page
 * @param {number} x
 * @param {number} y
 * @param {number} dy how far what it is on should scroll, down when positive
 */
export async function swipe(page, x, y, dy) {
  const swipes = swipesFor(y, dy, page.viewportSize()?.height ?? 0);
  if (swipes === null) throw new Error("There is no room to swipe from there.");
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === null ? [] : [{ x, y: at }] });
  try {
    for (const { from, to } of swipes) {
      const steps = Math.max(4, Math.ceil(Math.abs(to - from) / 20));
      await touch("touchStart", from);
      for (let i = 1; i <= steps; i += 1) {
        await touch("touchMove", from + ((to - from) * i) / steps);
        await page.waitForTimeout(16);
      }
      // The finger rests before it lifts, so nothing goes on rolling.
      await page.waitForTimeout(100);
      await touch("touchEnd", null);
      await page.waitForTimeout(50);
    }
  } finally {
    await cdp.detach();
  }
}
