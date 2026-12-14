// The steps a link can name as `?try-it=<step>` (import-free: the content check, the demo's script and the tests share this list).
/**
 * `headline` opens the page's headline on its Text screen, `style` opens the Style screen and `sample` plays the demo's first
 * sample ask (it scrolls to its target and shows the change). Any other value is ignored by the demo, so `?try-it=anything` is the
 * plain demo; the content check refuses it in a link. A step the page cannot show does nothing.
 */
export const TRY_IT_STEPS = ["headline", "style", "sample"] as const;
export type TryItStep = (typeof TRY_IT_STEPS)[number];
