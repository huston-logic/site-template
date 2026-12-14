// Whether this build carries the "press" motion option (site.config.ts `motion`), as the browser and the blocks see it.
// This file says no; `next.config.ts` swaps in `press-flag-on.ts` for a build where `motionFor` (config.ts) turns it on.
// It imports nothing, so no browser file needs `site.config.ts`.
export const PRESS = false;
