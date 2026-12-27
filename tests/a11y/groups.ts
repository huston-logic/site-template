// Which browser specs look at the site's own pages, and which test the editor's code (docs/PROCESS.md rule 21). A site spec runs on the
// real build, so it may ask only what every valid site has: no words, no particular page or section. Every other spec is an editor spec;
// where the site keeps a snapshot of its content (tests/site-snapshot/) those run on the snapshot, so nothing an owner publishes can
// change what they see. Read by playwright.config.ts and scripts/test-a11y.mjs. Import-free.

/** A site adds a spec here only when it scans whatever pages there are. */
export const SITE_SPECS: readonly string[] = ["site.a11y.spec.ts"];

export type SpecGroup = "site" | "editor";
export const groupOf = (file: string): SpecGroup => (SITE_SPECS.includes(file) ? "site" : "editor");
/** Every character that means something in a pattern, the backslash included, so a file name is only ever read as itself. */
const literal = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** For Playwright's testMatch and testIgnore: any of the site specs, whatever the folder's path. */
export const SITE_SPEC_RE = new RegExp(`(^|[\\\\/])(?:${SITE_SPECS.map(literal).join("|")})$`);
