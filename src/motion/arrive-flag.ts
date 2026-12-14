// Whether this build carries the "arrive" motion option (site.config.ts `motion`), as the browser and the blocks see it.
// This file says no; `next.config.ts` swaps in `arrive-flag-on.ts` for a build where `motionFor` (config.ts) turns it on.
// It imports nothing, so no browser file needs `site.config.ts`.
export const ARRIVE = false;
