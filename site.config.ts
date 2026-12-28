/**
 * Every per-client value for the site, in one place. This file imports nothing, so the Next.js site, the contact Worker
 * and plain Node scripts (scripts/sync-config.mjs, scripts/check-placeholders.mjs) can all read it.
 *
 * Four files cannot import TypeScript and are generated: wrangler.jsonc, public/_headers, the :root
 * palette in src/app/palette.css and src/lib/fonts.ts. The first two come from this file; the last two come from
 * src/content/brand.json. After editing a value that feeds one of them, run `npm run sync:config` and commit the
 * result; `npm run check:config` fails if they drift.
 *
 * Unknown values are written as [[double-bracket placeholders]]; `npm run build:launch` fails on any left in this file.
 */
export const siteConfig = {
  business: {
    name: "[[Business name]]",
    /** Optional. Empty means the business name is used. */
    legalName: "",
    tagline: "[[Tagline]]",
    /** The positioning line. Feeds the JSON-LD description. */
    oneLiner: "[[One-line description of the business]]",
    copyrightYear: 2026,
    // CLIENT: replace (IANA time zone, such as "America/Chicago"). The site notice's last day (src/content/notice.json) is
    // judged in this zone at build time. The business's other details (phone, email, address, hours, socials) are in
    // src/content/business.json.
    timeZone: "UTC",
  },
  owner: {
    name: "[[Owner name]]",
    givenName: "[[Owner first name]]",
    familyName: "[[Owner last name]]",
    role: "[[Owner role]]",
    regionLine: "[[Region]]",
  },
  domain: {
    // CLIENT: replace. A real URL is required so the build can run; check:placeholders fails while it is example.com.
    url: "https://example.com",
    // CLIENT: replace. The Cloudflare Worker's name (wrangler.jsonc `name`). The contact Worker also uses it to tell the
    // production workers.dev host from branch previews.
    workerName: "[[Worker name]]",
    previewHostSuffix: ".workers.dev",
    // The branch Workers Builds deploys to production. scripts/finish-build.mjs drops the /blocks showcase from builds of this branch.
    productionBranch: "main",
  },
  contact: {
    // CLIENT: replace. From, notify To and Reply-To. null means not set yet: check:placeholders fails, and the contact
    // Worker refuses to send (502) until it is set.
    siteEmail: null as string | null,
    /** Display name on the notification email. */
    fromName: "[[Notification sender name]]",
    /** Display name on the automatic reply. */
    replyFromName: "[[Auto-reply sender name]]",
    // CLIENT: replace. null means not chosen yet: check:placeholders fails, the contact page shows a placeholder, and the
    // contact Worker refuses to send (502) because the automatic reply needs a booking link.
    schedulerUrl: null as string | null,
    /**
     * The address of the contact page: one segment, lowercase words joined by hyphens. Owner-only (the site editor never
     * changes this file). The thanks page is always `<pagePath>/thanks`, the page file is `src/content/pages/<name>.json`,
     * and `bookingFallbackPath` must start with `<pagePath>#`. On a live site, changing it needs a `public/_redirects`
     * line from the old address. After a change run `npm run sync:config`: it writes `src/blocks/contact-path.generated.ts`,
     * the small module code reads the address from (so the browser never loads this whole file).
     */
    pagePath: "/contact",
    bookingFallbackPath: "/contact#book",
    /**
     * Colors the automatic reply email uses inline (an email cannot read the site's CSS). Wiring, not brand: they keep
     * their value when src/content/brand.json changes. CLIENT: match the brand's green, ink, ink2, rust and line.
     */
    emailColors: { green: "#1e4fa3", ink: "#1c1917", ink2: "#44403c", rust: "#9a3412", line: "#d6d3d1" },
    /** Cloudflare Turnstile site key for the contact form. Public by design: it ships in the page. */
    turnstileSiteKey: null as string | null,
    /**
     * Which code saves each submission to the Google Sheet. "apps-script" (the default) posts to a Google Apps Script web
     * app (docs/apps-script/contact-sheet.gs); "service-account" signs in as a Google service account. The choice sets
     * which names wrangler.jsonc lists under secrets.required (see docs/SECRETS.md).
     */
    sheetWriter: "apps-script" as "apps-script" | "service-account",
    /** The tab names in the Sheet: the contact form's two, the two every other form shares, the gift card ledger's two, then the booking ledger's two. Generic names; the Apps Script reads the same names from its Script Properties. */
    sheetTabs: {
      production: "Submissions",
      preview: "Preview",
      forms: "Forms",
      formsPreview: "Forms preview",
      giftCards: "Gift cards",
      giftCardsPreview: "Gift cards preview",
      bookings: "Bookings",
      bookingsPreview: "Bookings preview",
    },
    /** PayPal sites only: the tab of PayPal orders and the tab of gift card uses, each with its preview (docs/PAYMENTS.md, "PayPal"). */
    paypalTabs: { orders: "PayPal orders", ordersPreview: "PayPal orders preview", uses: "Gift card uses", usesPreview: "Gift card uses preview" },
    /**
     * Where each submission is saved. "sheet" (the default) is the Google Sheet above, the fallback. "pipeline" posts it
     * server to server to the client's Pipeline app copy (`pipelineUrl` + "/intake", secret INTAKE_SECRET). The notification
     * email goes to `siteEmail` either way. Which secrets are required follows this setting (`npm run sync:config`).
     * Another tool the client names is not built; its one place in the code is `saveSubmission` in worker/contact.ts.
     */
    destination: "sheet" as "sheet" | "pipeline",
    /** The Pipeline app copy's https origin, such as "https://pipeline.example.com" (no path). Needed when destination is "pipeline". */
    pipelineUrl: null as string | null,
    rateLimit: {
      limit: 5,
      periodSeconds: 60,
    },
    // CLIENT: replace. Two whole numbers written as strings, unique to this site in its Cloudflare account: bindings with
    // the same id share counters, even across Workers. Take the next free pair from docs/HOSTING.md (new sites start at
    // 2001) and add the row there. 1001 and 1002 are the template's own; `npm run check:config` rejects them on a real site.
    rateLimitIds: { production: "1001", preview: "1002" },
  },
  /**
   * The caps for the forms owners add (docs/superpowers/specs/2026-11-25-forms-and-downloads-design.md, "Settings").
   * Owner-only file: a chat change can never raise them. `maxForms` counts live form files; `maxAnswerChars` is the most
   * characters one form's fields may allow in all; `maxBodyBytes` is the Worker's body limit for a form post (the contact
   * form keeps its own 16 KB).
   */
  forms: { maxForms: 10, maxFields: 12, maxAnswerChars: 8000, maxBodyBytes: 32_768 },
  /**
   * The owner's chat tools (docs/superpowers/specs/2026-11-25-owner-chat-tools-design.md). Off by default: while
   * `enabled` is false the Worker answers only /api/* and wrangler.jsonc gets none of the editor bindings. Owner-only
   * file: a chat change can never add an owner.
   */
  editor: {
    enabled: false,
    /** Who may sign in. Lower-cased when compared. Removing someone takes effect at the next deploy. */
    ownerEmails: [] as string[],
    /** Cloudflare Access: the team name only (for <team>.cloudflareaccess.com) and the Access app's AUD tag. Not secrets. */
    access: { teamDomain: null as string | null, aud: null as string | null },
    /** The GitHub App installed on this site's repo only. appId and installationId are digits written as strings. */
    github: {
      owner: null as string | null,
      repo: null as string | null,
      appId: null as string | null,
      installationId: null as string | null,
      botLogin: null as string | null,
    },
    /** The account's workers.dev subdomain, used to compute preview links. */
    workersSubdomain: null as string | null,
    dailyChangeLimit: 10,
    /**
     * A small footer link "Site owner? Sign in" to /owner (docs/superpowers/specs/2026-12-13-edit-mode-build-9-design.md, S1).
     * Off by default. It shows only when `enabled` above is true and the build is the production build, so it is never a dead
     * link; a production build with it off is unchanged.
     */
    signInLink: false as boolean,
    /** Colors of the owner page (/owner), which the Worker draws itself and so cannot read the site's CSS. Wiring, like contact.emailColors. */
    pageColors: {
      white: "#ffffff",
      ink: "#1c1917",
      ink2: "#44403c",
      silver: "#f5f5f4",
      silver2: "#e7e5e4",
      green: "#1e4fa3",
      greenDeep: "#173b7a",
      rust: "#9a3412",
      line: "#d6d3d1",
      tint: "#e8eefa",
    },
    /** A whole number written as a string, unique in the Cloudflare account (docs/HOSTING.md). 1003 is the template's own. */
    rateLimitId: "1003",
    /**
     * Edit mode (docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md): the signed-in owner taps text or a photo on
     * their own site and publishes with one button, through the same checks as a chat change. On by default, but it takes
     * effect only while `enabled` above is true (a site with the editor off builds exactly as before). Set it to false to keep a
     * site with the editor on but without Edit mode. Photos by tapping need `uploads` below. With it off, a production build
     * carries nothing for it.
     */
    editMode: {
      enabled: true as boolean,
      /**
       * Catalog editing (docs/superpowers/specs/2026-12-20-catalog-editing-design.md): the owner taps a piece, changes its words,
       * photos and filters, hides it or marks it unavailable, and adds a new piece as a draft. Off by default; it needs Edit mode
       * above and a site with a catalog. With it off, no catalog target or route exists and every page is unchanged.
       */
      catalog: { enabled: false as boolean },
      /**
       * Reviews (docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md, 7.7): the owner may add a customer's review
       * (a testimonial) after ticking a box that says the words are real and may be used. Off by default: a new review is then
       * a request to Huston Logic. It needs Edit mode above. The ask box, suggestions and plans never add or
       * rewrite a review, on or off. The owner's own AI app (the editor's MCP tools) acts for the owner and is not covered here.
       */
      reviews: false as boolean,
      /**
       * The site asks (docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md, 8.2): a question with a one-tap answer on the
       * owner home and in Edit mode, such as "Thursday is Thanksgiving. Are you closed?". Made by rules, never AI; no email is sent.
       * On by default and, like Edit mode itself, it does nothing while the editor is off. `country` picks the list of holidays
       * (src/nudges/holidays.ts).
       */
      nudges: { enabled: true as boolean, country: "US" as string },
      /**
       * The ask box (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md): the owner types what they want and an AI
       * called by the Worker turns it into edits of the same fields. Off by default; it needs Edit mode and the Worker secret
       * ANTHROPIC_API_KEY. `model` is "claude-haiku-5-5" or "claude-sonnet-5-5"; credits are asks (1 to 1,000), daily at most monthly.
       */
      ai: {
        enabled: false as boolean,
        model: "claude-haiku-5-5" as "claude-haiku-5-5" | "claude-sonnet-5-5",
        /** Writes a medium ask's plan after the owner says Build (build 9). */
        planModel: "claude-sonnet-5-5" as "claude-haiku-5-5" | "claude-sonnet-5-5",
        monthlyCredits: 100,
        dailyCredits: 30,
        /**
         * Build it for me (docs/EDITING.md, that part): a section that does not exist yet, built as a preview the owner accepts or
         * drops. On by default: `perMonth` is how many a month, 0 to 10. The owner sees the offer only once the ask box is on, the
         * GitHub settings and `workersSubdomain` above are set, and the site's repository has proved its own setup
         * (docs/proposals/big-ask-files/README.md has the steps); until then nothing about it shows. 0 turns it off for good.
         * `selfServe` stays false until Huston Logic has reviewed the first ten builds.
         */
        bigAsks: { perMonth: 2, selfServe: false },
      },
      /**
       * Try-it mode (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md): a visitor with no account opens any
       * page with `?try-it` and tries the editor; nothing is saved and nothing can publish. It needs neither the editor nor
       * Edit mode above. `enabled` is the live site, `previews` the branch previews. The demo ask box (`ai`) runs on the
       * live site only, needs the Worker secret TRY_IT_ANTHROPIC_API_KEY, and is capped per day for the site (1 to 1,000)
       * and per visitor (1 to 20).
       */
      tryIt: {
        enabled: false as boolean,
        previews: false as boolean,
        ai: {
          enabled: false as boolean,
          model: "claude-haiku-5-5" as "claude-haiku-5-5" | "claude-sonnet-5-5",
          dailyAsks: 50,
          visitorAsks: 5,
        },
      },
    },
    /** KV namespace ids (32 hex characters): OAuth tokens, and drafts with change times. */
    kv: { oauth: null as string | null, editor: null as string | null },
    /** Pull request checks that never count when judging whether a change is stuck. */
    ignoredChecks: ["change-report", "change-scope", "Workers Builds"] as string[],
    /**
     * Where Huston Logic is emailed: a published change was stopped before it went live, or the owner pressed Send to a person
     * (docs/EDITING.md, "How a change goes live" and "Send to a person"). Null sends both to the site's own address (`contact.siteEmail`), which on a client's site is the client's inbox:
     * `npm run check:config` warns while the editor is on and this is null. After a change run `npm run sync:config`.
     */
    agencyEmail: null as string | null,
    /**
     * The owner's upload inbox (photos and PDFs). Settings and their reasons: docs/superpowers/specs/2026-11-25-uploads-and-photos-design.md
     * ("Settings"). Needs a private R2 bucket and the Images binding, so it stays off until that setup is done.
     */
    uploads: {
      enabled: false,
      bucket: null as string | null,
      maxPhotoBytes: 20_000_000,
      maxPdfBytes: 10_000_000,
      maxTotalBytes: 200_000_000,
      maxPerDay: 50,
      expireDays: 30,
      types: ["jpeg", "png", "webp", "heic", "pdf"] as ("jpeg" | "png" | "webp" | "heic" | "pdf")[],
    },
  },
  /**
   * Taking payments (docs/PAYMENTS.md; design: docs/superpowers/specs/2026-11-27-payments-and-gift-cards-design.md, R1 and R2).
   * null means nothing ships: no payments route answers, no Stripe secret is listed, the gift card thank-you page is not
   * built and a live gift-card block fails the content check. "paypal" (docs/superpowers/specs/2026-11-30-paypal-provider-design.md) also
   * needs contact.destination "sheet" and contact.sheetWriter "apps-script". Owner-only file: no chat tool can turn payments on. Two-decimal
   * currencies only (src/payments/config.ts keeps the same list). After a change run `npm run sync:config`.
   */
  payments: null as null | { provider: "stripe" | "paypal"; currency: "usd" | "cad" | "gbp" | "eur" | "aud" | "nzd" },
  /**
   * Booking (docs/BOOKING.md; design: docs/superpowers/specs/2026-11-27-booking-design.md, R1 and R2). null means nothing
   * ships: no booking route answers, wrangler.jsonc has no lock binding or cron, the booking thank-you page is not built and
   * a live booking block fails the content check. Otherwise the Google Calendar bookings are written to, shared with the
   * site's service account ("Make changes to events"), and any extra calendars read for busy time only ("See only
   * free/busy"). `previewCalendarId` is a test calendar for branch previews (null: previews show times but cannot book).
   * Owner-only file: no chat tool can connect a calendar. After a change run `npm run sync:config`.
   */
  booking: null as null | { calendarId: string; busyCalendarIds: string[]; previewCalendarId: string | null },
  /**
   * Gift certificates spent at booking checkout (docs/PAYMENTS.md; design: docs/superpowers/specs/2026-11-30-gift-certificate-redemption-design.md,
   * G1). false means nothing ships: no code field on the booking step, the lookup route answers 404, a sale opens no
   * account and Bookings rows keep their 18 cells. true needs `payments` and `booking` (`npm run check:config`). Owner-only
   * file: no chat tool can turn it on. It changes nothing in wrangler.jsonc.
   */
  giftCardRedemption: false as boolean,
  /**
   * Things that end on a date come off the live site on their own (docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md, 6.4):
   * the announcement, days off and different hours, events. false (the default): they come down at the next publish. true: a 15-minute
   * timer asks Cloudflare for a new build when one has ended. It needs the business's own `timeZone` above and the optional Worker secret
   * REBUILD_HOOK_URL (docs/SECRETS.md); without the secret nothing changes. Owner-only file. After a change run `npm run sync:config`.
   */
  timed: { rebuild: false as boolean },
  /**
   * A site whose brand does not fit src/content/brand.json (its colors are not the template's 13 roles, its font is not
   * curated, its logo is a drawn mark; docs/TEMPLATE.md, "A fixed brand"). false (the default) means the palette
   * (src/app/palette.css) and the fonts (src/lib/fonts.ts) are generated from brand.json. true means they are the site's own
   * hand-written code: `npm run sync:config` stops writing and comparing them (it still requires both, and every --hl-* color
   * in the palette), the site editor refuses every brand change (colors, fonts, logo) and the change scope makes brand.json,
   * palette.css and fonts.ts owner files. Owner-only file: no chat tool can turn it on.
   */
  fixedBrand: false as boolean,
  /**
   * A site whose menu is code, not page data (it lists its pages in src/content/nav.ts, or draws its own header, instead
   * of reading each page file's `menu` entry; docs/TEMPLATE.md, "G. A fixed menu"). false (the default) means each page's
   * `menu` entry in its JSON file is the menu and the site editor may change a page's menu name and put a new page in it.
   * true means the site editor refuses every menu change (a page's `/menu/...`, a new page's menu entry) with one plain
   * message and the Edit mode sheet offers none. Owner-only file: no chat tool can turn it on.
   */
  fixedMenu: false as boolean,
  /**
   * The optional motion layer (AGENTS.md "Motion rules"; docs/TEMPLATE.md, "H. Motion options"). All three are off, and a build
   * with one off is byte-for-byte the page it was without it (no attributes, classes or script). `heroEntrance`: the first
   * block's eyebrow, heading, intro and action rise in on load, a short stagger. `arrive`: parts inside blocks (headings,
   * list items) fade or rise in the first time they show. `press`: cards lift on hover and focus, buttons press on tap.
   * Reduced motion and no JavaScript show everything at rest. Owner-only file: no chat tool can change it.
   */
  motion: { heroEntrance: false, arrive: false, press: false } as { heroEntrance: boolean; arrive: boolean; press: boolean },
  /** Published price text. Empty means none is published (not a launch blocker). */
  prices: { website: "" },
  /** Extra origins appended to the CSP in public/_headers. */
  csp: {
    extraScriptSrc: [] as string[],
    extraConnectSrc: [] as string[],
    extraFrameSrc: [] as string[],
  },
  analytics: { cloudflareWebAnalytics: true },
  /**
   * Ad and analytics tags (docs/TRACKING.md; design: docs/superpowers/specs/2026-11-27-ad-tracking-design.md). All null
   * means no tag loads and the CSP is unchanged. Tags load only on the production build, on the site's own host, after
   * the page has loaded, and never when the browser sends Global Privacy Control. Owner-only file: no chat tool can set
   * or change an ID. After a change run `npm run sync:config` (it adds only the CSP origins the set IDs need).
   */
  tracking: {
    /** GA4 measurement ID, like "G-ABC123DEF4". */
    ga4MeasurementId: null as string | null,
    /** Google Ads: the account's tag ID ("AW-" and digits) and the conversion labels for a lead and a purchase. */
    googleAds: { id: null as string | null, leadLabel: null as string | null, purchaseLabel: null as string | null },
    /** Meta Pixel ID (15 to 17 digits). */
    metaPixelId: null as string | null,
  },
  /**
   * Where the monthly note reads its totals (docs/TRACKING.md, "Reports for the monthly note"). Owner-only; both null means the
   * note leaves those sections out. `ga4PropertyId` is the GA4 property's number (digits only, not the "G-" measurement ID);
   * `searchConsoleSite` is "sc-domain:example.com" or an https address ending in "/". The service account must be added as a
   * viewer of each. No secret lives here.
   */
  reports: {
    ga4PropertyId: null as string | null,
    searchConsoleSite: null as string | null,
  },
} as const;
