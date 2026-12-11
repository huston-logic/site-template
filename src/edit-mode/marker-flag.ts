// Whether this build carries Edit mode's field markers, as the browser sees it. This file says no; `next.config.ts` swaps
// in `marker-flag-on.ts` for a build where `editMarkersFor` (build.ts) is true. It imports nothing, so the client
// components that use the markers never pull `site.config.ts` into a browser file (STATUS item 40).
export const EDIT_MARKERS = false;
