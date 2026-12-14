// Whether this build carries the "hero" motion option (site.config.ts `motion`), as the browser and the blocks see it.
// This file says no; `next.config.ts` swaps in `hero-flag-on.ts` for a build where `motionFor` (config.ts) turns it on.
// It imports nothing, so no browser file needs `site.config.ts`.
export const HERO_ENTRANCE = false;
