import { siteConfig } from "../site.config.ts";
import { buildAutoReply, type AutoReply, type AutoReplyConfig } from "../src/content/auto-reply.ts";
import { DEFAULT_FORM_SETTINGS, type FormSettings } from "../src/forms/schema.ts";
import type { BookingConfig } from "../src/booking/schema.ts";
import type { PaymentsConfig } from "../src/payments/config.ts";
import { DEFAULT_ASK_SETTINGS, DEFAULT_BIG_ASKS, type AskSettings, type BigAsksSettings } from "./editor/edit-mode/ask/contract.ts";
import { DEFAULT_TRY_IT, type TryItAiSettings, type TryItSettings } from "./editor/edit-mode/try-it/contract.ts";
import type { UploadsConfig } from "./uploads/types.ts";

/** Which code appends the contact form's row to the Google Sheet. */
export type SheetWriter = "apps-script" | "service-account";

/** Where each submission is saved (`contact.destination` in site.config.ts). The default is the Sheet. */
export type Destination = "sheet" | "pipeline";

/**
 * The slice of site.config.ts the Worker reads. A structural type (not `typeof siteConfig`, whose values are literal
 * types), so the tests can build a Worker from a fixture instead of the real config.
 */
export interface WorkerSiteConfig extends AutoReplyConfig {
  domain: { url: string; workerName: string; previewHostSuffix: string; productionBranch?: string };
  /** `timeZone` is optional so an older fixture still compiles; missing means UTC. */
  business: { name: string; tagline: string; timeZone?: string };
  /** Optional so an older fixture still compiles; missing means the editor is disabled. */
  editor?: EditorSiteConfig;
  /** Optional so an older fixture still compiles; missing means the defaults. */
  forms?: FormSettings;
  /** Optional so an older fixture still compiles; missing means payments are off. */
  payments?: PaymentsConfig | null;
  /** Optional so an older fixture still compiles; missing means booking is off. */
  booking?: BookingConfig | null;
  /** Optional so an older fixture still compiles; missing means gift certificates cannot be spent at booking checkout. */
  giftCardRedemption?: boolean;
  /** The monthly note's Google readers (owner home spec, C3); optional so an older fixture still compiles. */
  reports?: { ga4PropertyId: string | null; searchConsoleSite: string | null };
  /** Things with a last day come down on their own (worker/timed.ts). Optional so an older fixture still compiles; missing means off. */
  timed?: { rebuild: boolean };
  /** Optional so an older fixture still compiles; missing means the brand comes from brand.json and the editor may change it. */
  fixedBrand?: boolean;
  /** Optional so an older fixture still compiles; missing means the menu is page data and the editor may change it. */
  fixedMenu?: boolean;
  contact: {
    siteEmail: string | null;
    fromName: string;
    replyFromName: string;
    schedulerUrl: string | null;
    /** The colors the automatic reply uses inline (`contact.emailColors`); wiring, not read from brand.json. */
    emailColors: { green: string; ink: string; ink2: string; rust: string; line: string };
    sheetWriter: SheetWriter;
    /** The form, gift card and booking tabs are optional so an older fixture still compiles; missing means "Forms", "Forms preview", "Gift cards", "Gift cards preview", "Bookings" and "Bookings preview". */
    sheetTabs: { production: string; preview: string; forms?: string; formsPreview?: string; giftCards?: string; giftCardsPreview?: string; bookings?: string; bookingsPreview?: string };
    /** PayPal sites only. Optional so an older fixture still compiles; missing means the default names. */
    paypalTabs?: { orders?: string; ordersPreview?: string; uses?: string; usesPreview?: string };
    /** Optional so a config without it means "sheet". */
    destination?: Destination;
    /** The Pipeline app copy's https origin. Only read when destination is "pipeline". */
    pipelineUrl?: string | null;
  };
}

/** The `editor` block of site.config.ts as the Worker reads it. Optional on WorkerSiteConfig: missing means disabled. */
export interface EditorSiteConfig {
  enabled: boolean;
  ownerEmails: string[];
  access: { teamDomain: string | null; aud: string | null };
  github: {
    owner: string | null;
    repo: string | null;
    appId: string | null;
    installationId: string | null;
    botLogin: string | null;
  };
  workersSubdomain: string | null;
  dailyChangeLimit: number;
  ignoredChecks: string[];
  /** What must be green before a build ("Build it for me") is ready; missing means the ruleset's own checks, CodeQL and design-review (ask/big-runner.ts). */
  requiredChecks?: string[];
  /** Where Huston Logic is emailed (a stopped change, a request, a build); missing or null means the site's own address. */
  agencyEmail?: string | null;
  /** Optional so an older fixture still compiles; missing means the spec defaults with `enabled` false. */
  uploads?: UploadsConfig;
  /** Optional so an older fixture still compiles; missing means Edit mode is off. */
  editMode?: {
    enabled: boolean;
    /** Catalog editing: optional so an older fixture still compiles; missing means off. */
    catalog?: { enabled: boolean };
    /** The owner may add a review: optional so an older fixture still compiles; missing means off. */
    reviews?: boolean;
    /** The site's questions to its owner: optional so an older fixture still compiles; missing means on, for the US (the default). */
    nudges?: { enabled: boolean; country: string };
    ai?: Partial<Omit<AskSettings, "bigAsks">> & { bigAsks?: Partial<BigAsksSettings> };
    /** Try-it mode: optional, partial-friendly; needs neither the editor nor Edit mode. */
    tryIt?: Partial<Omit<TryItSettings, "ai">> & { ai?: Partial<TryItAiSettings> };
  };
}

/** Everything the owner's chat tools need, resolved once. */
export interface EditorConfig {
  enabled: boolean;
  /** Trimmed and lower-cased. */
  ownerEmails: string[];
  /** `domain.url` without a trailing slash. */
  siteUrl: string;
  /** The hostname of `siteUrl`: the only host the editor answers on. */
  host: string;
  siteName: string;
  /** The business's IANA time zone (`business.timeZone`): the day a notice's last day is judged in. */
  timeZone: string;
  workerName: string;
  access: { teamDomain: string | null; aud: string | null };
  github: {
    owner: string | null;
    repo: string | null;
    appId: string | null;
    installationId: string | null;
    botLogin: string | null;
  };
  workersSubdomain: string | null;
  dailyChangeLimit: number;
  ignoredChecks: string[];
  /** `editor.requiredChecks`: what a build needs green before it is ready. Missing means the default list (ask/big-runner.ts). */
  requiredChecks?: string[];
  /** `editor.agencyEmail`: where Huston Logic is emailed about a stopped change (stopped-email.ts), a request (request-email.ts) or a build (big-email.ts). Null or missing means the site's own address. */
  agencyEmail?: string | null;
  productionBranch: string;
  uploads: UploadsConfig;
  /** The `fixedBrand` setting: true means the editor refuses every brand change (colors, fonts, logo) and never writes brand.json, palette.css or fonts.ts. */
  fixedBrand: boolean;
  /** The `fixedMenu` setting: true means the editor refuses every menu change (a page's /menu/..., a new page's menu entry). */
  fixedMenu: boolean;
  /** The site has a booking link, and try-it mode is on for its live pages: two places a button can go (build 13). */
  bookingLink?: boolean;
  tryIt?: boolean;
  /** Edit mode (`editor.editMode.enabled`): the /owner/edit routes answer only while this and `enabled` are true. */
  editMode: boolean;
  /** Catalog editing (`editor.editMode.catalog.enabled`): true only while Edit mode is on too. */
  catalog: boolean;
  /** Booking is set up (`booking`): with a booking section on a live page, Quick changes offers its job. */
  booking: boolean;
  /** Payments are set up (`payments`): with a gift card section on a live page, Quick changes offers its job. */
  giftCards: boolean;
  /** The owner may add a review (`editor.editMode.reviews`): true only while Edit mode is on too. */
  reviews: boolean;
  /** The site's questions to its owner (`editor.editMode.nudges`): `enabled` is true only while Edit mode is on too; `country` picks the holidays (src/nudges/holidays.ts). */
  nudges: { enabled: boolean; country: string };
  /** The ask box (`editor.editMode.ai`), resolved: `enabled` is true only while the editor and Edit mode are on too. The Worker also needs ANTHROPIC_API_KEY. */
  ask: AskSettings;
}

/** The spec's defaults (docs/superpowers/specs/2026-11-25-uploads-and-photos-design.md, "Settings"). */
export const DEFAULT_UPLOADS: UploadsConfig = {
  enabled: false,
  bucket: null,
  maxPhotoBytes: 20_000_000,
  maxPdfBytes: 10_000_000,
  maxTotalBytes: 200_000_000,
  maxPerDay: 50,
  expireDays: 30,
  types: ["jpeg", "png", "webp", "heic", "pdf"],
};
/** Try-it mode (`editor.editMode.tryIt`), resolved: independent of the editor and Edit mode. */
export interface TryItConfig {
  /** On for the production build. The Worker itself only needs `ai`. */
  production: boolean;
  previews: boolean;
  /** `enabled` is true only while try-it itself is on: the demo ask runs on the live site only. The Worker also needs TRY_IT_ANTHROPIC_API_KEY and the TRY_IT_METER binding. */
  ai: TryItAiSettings;
}

export interface WorkerConfig {
  businessName: string;
  /** From, notify To and Reply-To. null until the owner sets it: the Worker then refuses to send (worker/contact.ts). */
  siteEmail: string | null;
  fromName: string;
  replyFromName: string;
  /** The booking link in the automatic reply. null until a scheduler is chosen: the Worker then refuses to send. */
  bookingUrl: string | null;
  workerName: string;
  previewHostSuffix: string;
  sheetWriter: SheetWriter;
  sheetTabs: { production: string; preview: string; forms: string; formsPreview: string; giftCards: string; giftCardsPreview: string; bookings: string; bookingsPreview: string };
  /** PayPal sites only: the Sheet tabs of PayPal orders and gift card uses. */
  paypalTabs: { orders: string; ordersPreview: string; uses: string; usesPreview: string };
  destination: Destination;
  /** null when the destination is "sheet" or the owner has not set it. The Worker then saves nothing to the app. */
  pipelineUrl: string | null;
  autoReply: AutoReply;
  /** `contact.emailColors`: the gift card certificate uses the same colors as the automatic reply. */
  emailColors: { green: string; ink: string; ink2: string; rust: string; line: string };
  forms: FormSettings;
  /** null means payments are off: every payments route answers 404 (design R1). */
  payments: PaymentsConfig | null;
  /** null means booking is off: every booking route answers 404 (booking design R1). */
  booking: BookingConfig | null;
  /** The `giftCardRedemption` setting, and only while payments and booking are both on: false means no certificate is opened, looked up or taken (redemption design G1). */
  giftCardRedemption: boolean;
  /** `business.timeZone`: every booking rule is local to it. */
  timeZone: string;
  editor: EditorConfig;
  /** Optional so an older fixture still compiles; missing means try-it mode is off. */
  tryIt?: TryItConfig;
  /** The `timed` setting (worker/timed.ts). Optional so an older fixture still compiles; missing means off. */
  timed?: { rebuild: boolean };
  /** The monthly note's Google settings, for the owner's Connections page only; null when the site has none. */
  reports?: { ga4PropertyId: string | null; searchConsoleSite: string | null } | null;
}

export function buildTryItConfig(config: WorkerSiteConfig): TryItConfig {
  const given = config.editor?.editMode?.tryIt;
  const production = given?.enabled === true;
  return {
    production,
    previews: given?.previews === true,
    ai: { ...DEFAULT_TRY_IT.ai, ...(given?.ai ?? {}), enabled: production && given?.ai?.enabled === true },
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function buildEditorConfig(config: WorkerSiteConfig): EditorConfig {
  const editor = config.editor;
  const siteUrl = config.domain.url.replace(/\/+$/, "");
  const editMode = editor?.enabled === true && editor.editMode?.enabled === true;
  return {
    enabled: editor?.enabled ?? false,
    ownerEmails: (editor?.ownerEmails ?? []).map((email) => email.trim().toLowerCase()),
    siteUrl,
    host: hostOf(siteUrl),
    siteName: config.business.name,
    timeZone: config.business.timeZone ?? "UTC",
    workerName: config.domain.workerName,
    access: { teamDomain: editor?.access.teamDomain ?? null, aud: editor?.access.aud ?? null },
    github: {
      owner: editor?.github.owner ?? null,
      repo: editor?.github.repo ?? null,
      appId: editor?.github.appId ?? null,
      installationId: editor?.github.installationId ?? null,
      botLogin: editor?.github.botLogin ?? null,
    },
    workersSubdomain: editor?.workersSubdomain ?? null,
    dailyChangeLimit: editor?.dailyChangeLimit ?? 10,
    ignoredChecks: [...(editor?.ignoredChecks ?? [])],
    ...(editor?.requiredChecks ? { requiredChecks: [...editor.requiredChecks] } : {}),
    agencyEmail: editor?.agencyEmail?.trim() || null,
    productionBranch: config.domain.productionBranch ?? "main",
    uploads: { ...DEFAULT_UPLOADS, ...(editor?.uploads ?? {}), types: [...(editor?.uploads?.types ?? DEFAULT_UPLOADS.types)] },
    fixedBrand: config.fixedBrand === true,
    fixedMenu: config.fixedMenu === true,
    bookingLink: Boolean(config.contact?.schedulerUrl) && config.contact?.schedulerUrl !== "none",
    tryIt: editor?.editMode?.tryIt?.enabled === true,
    editMode,
    catalog: editMode && editor?.editMode?.catalog?.enabled === true,
    booking: Boolean(config.booking),
    giftCards: Boolean(config.payments),
    reviews: editMode && editor?.editMode?.reviews === true,
    nudges: { enabled: editMode && editor?.editMode?.nudges?.enabled !== false, country: editor?.editMode?.nudges?.country ?? "US" },
    ask: { ...DEFAULT_ASK_SETTINGS, ...(editor?.editMode?.ai ?? {}), bigAsks: { ...DEFAULT_BIG_ASKS, ...(editor?.editMode?.ai?.bigAsks ?? {}) }, enabled: editMode && editor?.editMode?.ai?.enabled === true },
  };
}

export function buildWorkerConfig(config: WorkerSiteConfig): WorkerConfig {
  const { contact, domain } = config;
  return {
    businessName: config.business.name,
    siteEmail: contact.siteEmail,
    fromName: contact.fromName,
    replyFromName: contact.replyFromName,
    bookingUrl: contact.schedulerUrl,
    workerName: domain.workerName,
    previewHostSuffix: domain.previewHostSuffix,
    sheetWriter: contact.sheetWriter,
    sheetTabs: {
      production: contact.sheetTabs.production,
      preview: contact.sheetTabs.preview,
      forms: contact.sheetTabs.forms ?? "Forms",
      formsPreview: contact.sheetTabs.formsPreview ?? "Forms preview",
      giftCards: contact.sheetTabs.giftCards ?? "Gift cards",
      giftCardsPreview: contact.sheetTabs.giftCardsPreview ?? "Gift cards preview",
      bookings: contact.sheetTabs.bookings ?? "Bookings",
      bookingsPreview: contact.sheetTabs.bookingsPreview ?? "Bookings preview",
    },
    paypalTabs: {
      orders: contact.paypalTabs?.orders ?? "PayPal orders",
      ordersPreview: contact.paypalTabs?.ordersPreview ?? "PayPal orders preview",
      uses: contact.paypalTabs?.uses ?? "Gift card uses",
      usesPreview: contact.paypalTabs?.usesPreview ?? "Gift card uses preview",
    },
    destination: contact.destination ?? "sheet",
    pipelineUrl: contact.pipelineUrl ?? null,
    autoReply: buildAutoReply(config),
    emailColors: { ...contact.emailColors },
    forms: { ...DEFAULT_FORM_SETTINGS, ...(config.forms ?? {}) },
    payments: config.payments ? { ...config.payments } : null,
    booking: config.booking ? { calendarId: config.booking.calendarId, busyCalendarIds: [...config.booking.busyCalendarIds], previewCalendarId: config.booking.previewCalendarId ?? null } : null,
    giftCardRedemption: config.giftCardRedemption === true && Boolean(config.payments) && Boolean(config.booking),
    timeZone: config.business.timeZone ?? "UTC",
    editor: buildEditorConfig(config),
    tryIt: buildTryItConfig(config),
    timed: { rebuild: config.timed?.rebuild === true },
    reports: config.reports ? { ga4PropertyId: config.reports.ga4PropertyId, searchConsoleSite: config.reports.searchConsoleSite } : null,
  };
}

/** The Worker's settings, from the real site.config.ts. */
export const workerConfig: WorkerConfig = buildWorkerConfig(siteConfig);
