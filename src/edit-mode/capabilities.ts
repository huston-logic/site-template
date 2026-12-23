// What a site can do (design build 12, section 8.1): which of the jobs in jobs.ts make sense on this site, and where each
// one's thing first shows. Worked out from the live page files and a few settings, by the Worker for the state answer and
// the owner page, and by the build for the demo. Imports only its neighbours, so both can load it.
import { JOBS, type Go, type Job, type Need } from "./jobs.ts";
import { listPages } from "./site-view.ts";

/** The optional file that reorders the jobs or leaves some out: `{ "jobs": ["closed-day", ...] }`. */
export const QUICK_CHANGES_PATH = "src/content/quick-changes.json";

export type SiteView = {
  /** Live pages in menu order, each with its sections that show and their place in the page file. */
  pages: { path: string; blocks: { type: string; index: number; content?: unknown; serves?: readonly Need[] }[] }[];
  business: unknown;
  notice: unknown;
  settings: { fixedMenu: boolean; fixedBrand: boolean; uploads: boolean; reviews: boolean; booking: boolean; giftCards: boolean; catalog: boolean; blog: boolean };
};

/** The settings a caller knows; `blog` is read from the pages. */
export type SiteFlags = Omit<SiteView["settings"], "blog">;

export type Where = { page: string; block: number };
/** `asks`: whether a job that only fills in the ask line can be carried out. */
export type Capabilities = { can: Record<Need, boolean>; where: Partial<Record<Need, Where>>; asks: boolean };
/** One job as the screen gets it. `part` is the type of a site's own section that a pointing job looks inside, in place of the library's (the first one, when several serve the job). */
export type QuickJob = { id: string; words: string; go: Go; where?: Where; adds?: string; part?: string };

/** The reviews switch: an owner may add one only while Edit mode is on too (the editor's own rule, worker/config.ts). */
export const reviewsOn = (editMode: unknown): boolean => isRecord(editMode) && editMode.enabled !== false && editMode.reviews === true;

/** The ask cannot change the announcement, booking days or gift card amounts, the things the ask-only jobs are about. */
const ASK_CARRIES: boolean = false;

/** How many jobs the Quick changes screen shows before "More things you can do", and the order of the rest: what can be added, then the others. */
const FIRST_JOBS = 8;
const REST_ORDER: readonly string[] = ["write-post", "add-event", "question-answer", "services", "team-member", "add-video", "add-review", "before-and-after", "social-links", "areas-served", "logo-colors", "search-text", "menu-links", "new-page", "about-story", "hide-and-show"];

/** The sections that answer a need. */
const SECTIONS: Partial<Record<Need, readonly string[]>> = {
  gallery: ["gallery"],
  reviews: ["testimonials"],
  services: ["highlights", "price-list"],
  team: ["team"],
  offer: ["offer"],
  faq: ["faq"],
  blog: ["latest-posts", "post-index"],
  events: ["event-list"],
  priceList: ["price-list"],
  video: ["video", "video-grid", "video-list"],
  hiring: ["hiring"],
  beforeAfter: ["before-after"],
  catalog: ["catalog"],
  booking: ["booking"],
  giftCards: ["gift-card"],
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const words = (value: unknown): value is string => typeof value === "string" && value !== "";

/** Whether an object anywhere in a section's content passes. */
const holds = (value: unknown, test: (object: Record<string, unknown>) => boolean): boolean => {
  if (Array.isArray(value)) return value.some((entry) => holds(entry, test));
  return isRecord(value) && (test(value) || Object.values(value).some((entry) => holds(entry, test)));
};

/** The things a section's content can hold: a photo, a price, a button, and a button or link to a downloadable file. */
const THINGS: Partial<Record<Need, (object: Record<string, unknown>) => boolean>> = {
  photo: (o) => words(o.src) && typeof o.alt === "string",
  price: (o) => words(o.price),
  button: (o) => words(o.label) && words(o.href),
  pdf: (o) => [o.href, o.url].some((link) => typeof link === "string" && link.startsWith("/files/")),
};

/** Whether a section answers a need: a library section by its type, a site's own by what its definition says it serves. */
const answers = (block: SiteView["pages"][number]["blocks"][number], need: Need): boolean => SECTIONS[need]?.includes(block.type) === true || block.serves?.includes(need) === true;

/** The view of a site from its page files (anything that is not a live page is skipped) and the settings. `sections` is the block registry, for what a site's own sections serve. */
export function siteViewOf(site: { pages: Iterable<unknown>; business: unknown; notice: unknown; settings: SiteFlags; sections?: readonly { type: string; serves?: readonly Need[] }[] }): SiteView {
  const serves = new Map((site.sections ?? []).flatMap((section) => (section.serves === undefined ? [] : [[section.type, section.serves] as const])));
  const files = new Map<string, Record<string, unknown>>();
  for (const page of site.pages) if (isRecord(page) && typeof page.path === "string") files.set(page.path, page);
  const pages = listPages(files.values()).map(({ path }) => {
    const blocks = files.get(path)?.blocks;
    const shown = (Array.isArray(blocks) ? blocks : []).flatMap((block, index) =>
      isRecord(block) && typeof block.type === "string" && block.hidden !== true ? [{ type: block.type, index, content: block.content, ...(serves.has(block.type) ? { serves: serves.get(block.type) } : {}) }] : [],
    );
    return { path, blocks: shown };
  });
  const has = (need: Need): boolean => pages.some((page) => page.blocks.some((block) => answers(block, need)));
  const settings = site.settings;
  return {
    pages,
    business: site.business,
    notice: site.notice,
    // A feature that is set up but has no section on a live page has nothing the owner can see or change here.
    settings: { ...settings, booking: settings.booking && has("booking"), giftCards: settings.giftCards && has("giftCards"), catalog: settings.catalog && has("catalog"), blog: has("blog") },
  };
}

export function capabilities(view: SiteView): Capabilities {
  const where: Capabilities["where"] = {};
  const first = (need: Need, matches: (block: SiteView["pages"][number]["blocks"][number]) => boolean): boolean => {
    for (const page of view.pages) {
      const block = page.blocks.find(matches);
      if (block) {
        where[need] = { page: page.path, block: block.index };
        return true;
      }
    }
    return false;
  };
  const section = (need: Need): boolean => first(need, (block) => answers(block, need));
  const thing = (need: Need): boolean => first(need, (block) => holds(block.content, THINGS[need] ?? (() => false)));
  const feature = (need: "booking" | "giftCards" | "catalog" | "blog"): boolean => view.settings[need] && (section(need), true);
  const can: Record<Need, boolean> = {
    // The business facts and the announcement exist on every site.
    hours: true,
    contact: true,
    social: true,
    pages: true,
    announcement: true,
    menu: !view.settings.fixedMenu,
    brand: !view.settings.fixedBrand,
    uploads: view.settings.uploads,
    photo: thing("photo"),
    price: thing("price"),
    button: thing("button"),
    pdf: thing("pdf"),
    gallery: section("gallery"),
    services: section("services"),
    team: section("team"),
    faq: section("faq"),
    events: section("events"),
    // A video list can take one more video; a single video's section cannot, so it is the second choice.
    video: first("video", (block) => block.type === "video-list" || block.serves?.includes("video") === true) || section("video"),
    priceList: section("priceList"),
    offer: section("offer"),
    hiring: section("hiring"),
    beforeAfter: section("beforeAfter"),
    reviews: view.settings.reviews && section("reviews"),
    booking: feature("booking"),
    giftCards: feature("giftCards"),
    catalog: feature("catalog"),
    blog: feature("blog"),
  };
  return { can, where, asks: ASK_CARRIES };
}

/** The jobs this site can do, in the file's order, or in the order list's (which also leaves out the jobs it does not name). */
export function jobsFor(jobs: readonly Job[], caps: Capabilities, order?: readonly string[]): Job[] {
  const listed = order ? [...new Set(order)].flatMap((id) => jobs.filter((job) => job.id === id)) : [...jobs];
  return listed.filter((job) => job.needs.every((need) => caps.can[need]) && (caps.asks || !("ask" in job.go)));
}

/** The jobs as the screen gets them: each with where its thing first shows, when there is one. */
export function quickJobs(view: SiteView, order?: readonly string[]): QuickJob[] {
  const caps = capabilities(view);
  const listed = jobsFor(JOBS, caps, order);
  // Without a site's own order: the first eight as the jobs file has them, then the ones owners came looking for.
  const rank = (job: Job): number => (REST_ORDER.indexOf(job.id) + 1 || REST_ORDER.length + 1);
  const shown = order ? listed : [...listed.slice(0, FIRST_JOBS), ...listed.slice(FIRST_JOBS).sort((a, b) => rank(a) - rank(b))];
  return shown.map((job) => {
    const need = job.needs.find((name) => caps.where[name] !== undefined);
    const at = need === undefined ? undefined : caps.where[need];
    // A site's own section that serves the job, by its type; the library's own the screen knows already.
    const type = at && view.pages.find((page) => page.path === at.page)?.blocks.find((block) => block.index === at.block)?.type;
    const part = need !== undefined && type !== undefined && SECTIONS[need] !== undefined && !SECTIONS[need].includes(type) ? type : undefined;
    return { id: job.id, words: job.words, go: job.go, ...(job.adds === undefined ? {} : { adds: job.adds }), ...(at ? { where: at } : {}), ...(part === undefined ? {} : { part }) };
  });
}

/** How many jobs the owner page offers before "More". */
export const CARD_JOBS = 4;
export const quickCardJobs = <T>(jobs: readonly T[]): T[] => jobs.slice(0, CARD_JOBS);

/** The order list from the order file, or undefined (the jobs file's own order) when there is none or it is not one. */
export function quickOrder(file: unknown): string[] | undefined {
  const jobs = isRecord(file) ? file.jobs : undefined;
  return Array.isArray(jobs) && jobs.every((id) => typeof id === "string") ? (jobs as string[]) : undefined;
}

/** What is wrong with an order file, in plain words. */
export function quickOrderProblems(file: unknown): string[] {
  const order = quickOrder(file);
  if (!order || !isRecord(file) || Object.keys(file).length !== 1) return [`${QUICK_CHANGES_PATH} holds one list of job ids and nothing else: { "jobs": ["closed-day"] }.`];
  return order.flatMap((id, index) => {
    if (!JOBS.some((job) => job.id === id)) return [`${QUICK_CHANGES_PATH}: there is no job "${id}". The ids are in src/edit-mode/jobs.ts.`];
    return order.indexOf(id) < index ? [`${QUICK_CHANGES_PATH}: it names "${id}" twice.`] : [];
  });
}

export const JOB_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const realDate = (value: string): boolean => {
  if (!JOB_DATE_RE.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
};

/** Ids that are not jobs: the whole list, the change list, the review before publishing, the closure screen (which may start on a date) and one item of a list. */
export const OTHER_TARGETS: readonly string[] = ["list", "changes", "publish", "closure", "item"];

/**
 * The URL fragment that takes a job to the editor's page (`#hl-job=<id>`, with `&date=` for the closure screen and `&item=` for "item", one item of a list), or "" when
 * the job is unknown or this site cannot do it. A fragment never reaches a server.
 */
export function jobFragment(job: string | null, date: string | null, doable: readonly string[], item: string | null = null): string {
  if (job === "item") return item !== null && /^[a-z]+\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item) ? `#hl-job=item&item=${item}` : "";
  if (job === null || !(OTHER_TARGETS.includes(job) || doable.includes(job))) return "";
  return `#hl-job=${job}${job === "closure" && date !== null && realDate(date) ? `&date=${date}` : ""}`;
}
