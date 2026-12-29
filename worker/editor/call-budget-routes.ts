// The routes the call budget drives (call-budget.test.ts), each with the state it realistically meets: a draft in progress, a
// proposal waiting, a change in flight, an upload in the inbox. Not production code.
import { OWED_KEY, OWED_MAX } from "./stopped-watch.ts";
import { TEST_NOW } from "./test-support.ts";
import { JPEG } from "./uploads-test-support.ts";
import { advanceBigRuns, watchChanges } from "./watch.ts";
import { World, type Settled, type WorldOptions } from "./call-budget-support.ts";

export interface Scenario {
  /** The route as the table names it: "POST /owner/edit/draft", or "mcp get_page". */
  name: string;
  world?: WorldOptions;
  /** State the route needs, made before counting starts. May return values `run` uses. */
  prep?: (w: World) => Promise<unknown>;
  run: (w: World, prepared: unknown) => Promise<Settled>;
  /** True when the answer is the one the scenario means to measure (so a route that stopped early cannot pass as cheap). */
  ok: (answer: Settled) => boolean;
}

const mcpOk = (answer: Settled): boolean => answer.status === 200 && !(answer.body as { isError: boolean }).isError;
const jsonOk = (answer: Settled): boolean => answer.status === 200 && (answer.body as { ok?: boolean }).ok === true;
const httpOk = (answer: Settled): boolean => answer.status === 200;

const PAGE = "/page-5";
const TITLE = "/blocks/0/content/title";
const draft = (w: World, page = PAGE, pointer = TITLE, value = "A new headline") => w.owner("POST", "/owner/edit/draft", { page, pointer, value });
const withDraft = async (w: World) => void (await w.quietly(() => draft(w)));
/** Changes on three pages that the check has looked at. */
const checkedDraft = async (w: World): Promise<void> => {
  for (const page of [PAGE, "/page-6", "/page-7"]) {
    const saved = await w.quietly(() => draft(w, page, TITLE, `A LOUD NEW HEADLINE FOR ${page.slice(1).toUpperCase()}`));
    if (!jsonOk(saved)) throw new Error(`prep: the draft was not saved: ${JSON.stringify(saved.body)}`);
  }
  const looked = await w.quietly(() => w.owner("POST", "/owner/edit/looks", { links: ["https://links.example.org/menu"] }));
  if (!jsonOk(looked)) throw new Error("prep: the check did not answer");
};
const id = (answer: Settled, key: string): string => String((answer.body as Record<string, unknown>)[key]);

/** A waiting proposal: the owner's AI app proposed one change to a page. */
const proposeVia = async (w: World): Promise<string> => {
  const made = await w.quietly(() => w.mcp("propose_change", { summary: "New headline for page 5", operations: [{ op: "set", page: PAGE, pointer: TITLE, value: "A proposed headline" }] }));
  if (!mcpOk(made)) throw new Error(`prep: propose failed: ${(made.body as { text: string }).text}`);
  return /Proposal ([a-z0-9]{8}|p\d+)/.exec((made.body as { text: string }).text)?.[1] ?? "";
};

/** A change in flight: published, its pull request open and its checks running. */
const openChange = async (w: World): Promise<number> => {
  const proposal = await proposeVia(w);
  const published = await w.quietly(() => w.mcp("publish_change", { proposal_id: proposal, owner_confirmation: "Yes, publish it." }));
  if (!mcpOk(published)) throw new Error(`prep: publish failed: ${(published.body as { text: string }).text}`);
  return w.github.pulls[w.github.pulls.length - 1]?.number ?? 0;
};

/** The 5-minute timer's look (watch.ts): no request, so the editor is built and asked. */
const watched = async (w: World): Promise<Settled> => {
  w.begin();
  await w.asRuntime(() => w.build().editor.watchChange());
  return { status: 200, body: {} };
};

type Fate = "merged" | "closed" | "stuck";
const become = async (w: World, fate: Fate): Promise<void> => {
  const { number, headSha } = w.github.pulls[w.github.pulls.length - 1];
  if (fate === "closed") w.github.close(number);
  if (fate === "stuck") w.github.setChecks(headSha, [{ name: "a11y", status: "completed", conclusion: "failure" }]);
  if (fate !== "merged") return;
  w.github.merge(number);
  w.assets.commit = w.github.pulls.find((pull) => pull.number === number)?.mergeCommitSha ?? null;
};
/** The draft is reviewed and published from Edit mode; then what becomes of that change, which nobody has read yet. */
const publishDraft = async (w: World, fate: Fate): Promise<void> => {
  const proposal = id(await w.quietly(() => w.owner("POST", "/owner/edit/review", {})), "proposal");
  const published = await w.quietly(() => w.owner("POST", "/owner/edit/publish", { proposal }));
  if (!jsonOk(published)) throw new Error(`prep: publish failed: ${JSON.stringify(published.body).slice(0, 300)}`);
  await become(w, fate);
};
const leftBranches = async (w: World): Promise<void> => {
  const main = (await w.github.headOfMain()).commit;
  for (let n = 0; n < 10; n++) await w.github.setBranch(`change/owner-left000${n}`, main);
};
const brandColor = async (w: World): Promise<void> => {
  const colored = await w.quietly(() => w.owner("POST", "/owner/edit/draft", { page: "settings:brand", pointer: "/colors/brand", value: "#1f6b3a" }));
  if (!jsonOk(colored)) throw new Error(`prep: color failed: ${JSON.stringify(colored.body).slice(0, 300)}`);
};
/** A review, with the email service down: what it would cost to tell Huston Logic from here. */
const reviewNow = (w: World) => w.owner("POST", "/owner/edit/review", {});
const madePreview = (a: Settled): boolean => jsonOk(a) && (a.body as { preview?: unknown }).preview !== undefined;

/** A change that has merged and whose deploy is not confirmed yet (the worst case for a status read). */
const mergedChange = async (w: World): Promise<number> => {
  const number = await openChange(w);
  w.github.merge(number);
  w.assets.commit = w.github.pulls.find((pull) => pull.number === number)?.mergeCommitSha ?? null;
  return number;
};

/** A change that touches 20 files (pages, items and forms), merged and not yet confirmed live. */
const bigChangeMerged = async (w: World): Promise<number> => {
  // About the most one proposal may hold: 5 pages, 5 items and 5 forms, with 5 settings files.
  const operations = [
    ...Array.from({ length: 5 }, (_, i) => ({ op: "set", page: `/page-${i + 1}`, pointer: TITLE, value: `Headline ${i + 1}` })),
    ...Array.from({ length: 5 }, (_, i) => ({ op: "set", item: `team/item-${i + 1}`, pointer: "/name", value: `Team member ${i + 1}` })),
    ...[["business", "/name", "Example Co Ltd"], ["notice", "/text", "Closed Monday"], ["voice", "/tone", "Warm and plain"], ["catalog", "/itemWord/singular", "piece"], ["pricing", "/note", "Prices are estimates."]].map(([settings, pointer, value]) => ({ op: "set", settings, pointer, value })),
    ...Array.from({ length: 5 }, (_, i) => ({ op: "set", form: `form-${i + 1}`, pointer: "/name", value: `Enquiry form ${i + 1}` })),
  ];
  const made = await w.quietly(() => w.mcp("propose_change", { summary: "New words on twenty files", operations }));
  if (!mcpOk(made)) throw new Error(`prep: propose failed: ${(made.body as { text: string }).text.slice(0, 300)}`);
  const proposal = /Proposal ([a-z0-9]{8}|p\d+)/.exec((made.body as { text: string }).text)?.[1] ?? "";
  const published = await w.quietly(() => w.mcp("publish_change", { proposal_id: proposal, owner_confirmation: "Yes, publish it." }));
  if (!mcpOk(published)) throw new Error(`prep: publish failed: ${(published.body as { text: string }).text.slice(0, 300)}`);
  const number = w.github.pulls[w.github.pulls.length - 1]?.number ?? 0;
  w.github.merge(number);
  w.assets.commit = w.github.pulls.find((pull) => pull.number === number)?.mergeCommitSha ?? null;
  return number;
};

/** A waiting proposal that places three uploaded photos in a gallery. */
const proposeWithPhotos = async (w: World): Promise<string> => {
  const ids: string[] = [];
  for (const name of ["first.jpg", "second.jpg", "third.jpg"]) {
    const form = new FormData();
    form.append("file", new File([JPEG], name, { type: "image/jpeg" }));
    await w.quietly(() => w.owner("POST", "/owner/uploads", form, { accept: "application/json" }));
  }
  const listed = await w.quietly(() => w.mcp("list_uploads"));
  for (const m of (listed.body as { text: string }).text.matchAll(/^([a-z0-9]{8}): /gm)) ids.push(m[1]);
  if (ids.length !== 3) throw new Error(`prep: expected 3 uploads, found ${ids.length}`);
  const operations = [{ op: "insert_block", page: PAGE, at: 2, block: { type: "gallery", content: { heading: "Around the shop", photos: ids.map((id, i) => ({ image: { src: `upload:${id}`, alt: `Photo ${i + 1}: customers browsing the shelves` } })) } } }];
  const made = await w.quietly(() => w.mcp("propose_change", { summary: "A gallery on page 5", operations }));
  if (!mcpOk(made)) throw new Error(`prep: propose failed: ${(made.body as { text: string }).text.slice(0, 300)}`);
  return /Proposal ([a-z0-9]{8}|p\d+)/.exec((made.body as { text: string }).text)?.[1] ?? "";
};

/** An upload in the owner's inbox. */
const uploaded = async (w: World): Promise<string> => {
  const form = new FormData();
  form.append("file", new File([JPEG], "shop-front.jpg", { type: "image/jpeg" }));
  const made = await w.quietly(() => w.owner("POST", "/owner/uploads", form, { accept: "application/json" }));
  if (made.status !== 200) throw new Error(`prep: upload failed (${made.status}) ${JSON.stringify(made.body).slice(0, 200)}`);
  const listed = await w.quietly(() => w.mcp("list_uploads"));
  return /^([a-z0-9]{8}): /m.exec((listed.body as { text: string }).text)?.[1] ?? "";
};

/** Tomorrow by the test clock (TEST_NOW), for a closure. */
const tomorrow = (): string => new Date(Date.parse(TEST_NOW) + 86_400_000).toISOString().slice(0, 10);
/** Six photos in the owner's inbox. */
const sixPhotos = async (w: World): Promise<string[]> => {
  for (let i = 0; i < 6; i++) await uploaded(w);
  const listed = await w.quietly(() => w.mcp("list_uploads"));
  return [...(listed.body as { text: string }).text.matchAll(/^([a-z0-9]{8}): /gm)].map((m) => m[1]);
};

/** Twelve new photos and a brand color in a draft, and ten branches earlier previews left behind: its review makes the preview. */
const fullDraftWithBrand = async (w: World): Promise<void> => {
  await fullDraft(w);
  await brandColor(w);
  await leftBranches(w);
};

/** A reviewed Edit mode draft with 12 new photos: ten added to a gallery and two put in the place of its own. */
const fullDraft = async (w: World): Promise<string> => {
  const gallery = { type: "gallery", content: { heading: "Around the shop", photos: [1, 2].map((n) => ({ image: { src: "/images/team.png", alt: `Customers browsing the shelves, view ${n}` } })) } };
  w.github.commitToMain({ "src/content/pages/page-5.json": JSON.stringify({ ...JSON.parse(w.github.filesOn("main")["src/content/pages/page-5.json"]), blocks: [{ type: "hero", content: { title: "Page 5 headline" } }, gallery] }) });
  for (let i = 0; i < 12; i++) await uploaded(w);
  const listed = await w.quietly(() => w.mcp("list_uploads"));
  const ids = [...(listed.body as { text: string }).text.matchAll(/^([a-z0-9]{8}): /gm)].map((m) => m[1]);
  if (ids.length !== 12) throw new Error(`prep: expected 12 uploads, found ${ids.length}`);
  const image = (i: number) => ({ src: `upload:${ids[i]}`, alt: `The shop front in the morning, view ${i + 1}` });
  const added = await w.quietly(() => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-item", block: 1, list: "/photos", items: ids.slice(0, 10).map((_, i) => ({ image: image(i) })) }));
  if (!jsonOk(added)) throw new Error(`prep: add failed: ${JSON.stringify(added.body).slice(0, 300)}`);
  for (const at of [0, 1]) await w.quietly(() => draft(w, PAGE, `/blocks/1/content/photos/${at}/image`, image(10 + at) as unknown as string));
  const reviewed = await w.quietly(() => w.owner("POST", "/owner/edit/review", {}));
  if (!jsonOk(reviewed)) throw new Error(`prep: review failed: ${JSON.stringify(reviewed.body).slice(0, 300)}`);
  return id(reviewed, "proposal");
};

/** A reviewed draft full of photos that bring a phone copy: six slides, twelve files. */
const fullOfPhoneCopies = async (w: World): Promise<string> => {
  const slides = { type: "test-slides", content: { slides: [{ image: { src: "/images/team.png", alt: "The whole team outside the shop" } }] } };
  w.github.commitToMain({ "src/content/pages/page-5.json": JSON.stringify({ ...JSON.parse(w.github.filesOn("main")["src/content/pages/page-5.json"]), blocks: [{ type: "hero", content: { title: "Page 5 headline" } }, slides] }) });
  const items = (await sixPhotos(w)).map((upload, i) => ({ image: { src: `upload:${upload}`, alt: `The shop front in the morning, view ${i + 1}` } }));
  const added = await w.quietly(() => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-item", block: 1, list: "/slides", items }));
  if (!jsonOk(added) || (added.body as { added?: number }).added !== 6) throw new Error(`prep: add failed: ${JSON.stringify(added.body).slice(0, 300)}`);
  const reviewed = await w.quietly(() => w.owner("POST", "/owner/edit/review", {}));
  if (!jsonOk(reviewed)) throw new Error(`prep: review failed: ${JSON.stringify(reviewed.body).slice(0, 300)}`);
  return id(reviewed, "proposal");
};

const NEW_YEAR = "holiday:new-years-day:2026";

/** Words the scripted AI answers with a one-line change. */
const askWords = (w: World, words: string, page = PAGE) => w.owner("POST", "/owner/edit/ask", { page, block: null, ask: words });

/** The id a say-back came with, which Do it sends back. */
const heldOf = (said: unknown): string | undefined => (said as { body?: { held?: string } } | undefined)?.body?.held;

const BIG_WORDS = "add a pricing calculator with my own design";
/** GitHub's setup for builds is there and proved, and one is asked for. */
const bigAsk = (w: World) => (w.github.proveBuilds(), w.quietly(() => askWords(w, BIG_WORDS)));
const early = (w: World) => askWords(w, "We're closing early this Saturday, and add a button");
/** The site has opening hours, so the ask can offer times. */
const withHours = async (w: World) => void (await w.quietly(() => w.owner("POST", "/owner/edit/draft", { page: "settings:business", pointer: "/hours", value: Object.fromEntries(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => [day, { opens: "09:00", closes: "17:00" }])) })));
const CHECKS = ["check", "a11y", "lighthouse", "dependency-review", "CodeQL", "design-review", "big-ask-scope"];
const started = async (w: World): Promise<number> => {
  await bigAsk(w);
  await w.quietly(() => w.owner("POST", "/owner/edit/ask/big/start", {}));
  return w.github.issues.at(-1)?.number ?? 0;
};
/** The workflow has pushed the branch and said so: the next look checks the fence and opens the pull request. */
const bigBuilt = async (w: World): Promise<string> => {
  const issue = await started(w);
  const sha = w.github.pushBuild(`build/ask-${issue}`, {
    "src/site-blocks/price-cards/definition.ts": "export const priceCards = {};\n",
    "src/site-blocks/price-cards/PriceCardsBlock.tsx": "export function PriceCardsBlock() { return null; }\n",
  });
  await w.github.addLabels(issue, ["big-ask-built"]);
  return sha;
};
/** Its pull request is open and every check is green: the next look sees the preview and sends both emails. */
const bigGreen = async (w: World): Promise<void> => {
  const sha = await bigBuilt(w);
  await w.quietly(() => w.owner("GET", "/owner/edit/ask/big/status"));
  w.github.setChecks(sha, CHECKS.map((name) => ({ name, status: "completed", conclusion: "success" })));
  w.previewCommit = sha;
};
const bigReady = async (w: World): Promise<void> => {
  await bigGreen(w);
  await w.quietly(() => w.owner("GET", "/owner/edit/ask/big/status"));
};
/** The 5-minute timer as the Worker runs it (watch.ts): a change in flight and a build due to become ready, in one tick. */
const ticked = async (w: World): Promise<Settled> => {
  w.begin();
  const env = { ...w.env, OAUTH_KV: w.env.EDITOR_KV };
  await w.asRuntime(async () => {
    await watchChanges(env, w.config, { fetch: w.fetch, now: () => w.now.value });
    await advanceBigRuns(env, w.config, { fetch: w.fetch, now: () => w.now.value });
  });
  return { status: 200, body: JSON.parse(w.kv.store.get(`bigbuild:${w.github.issues.at(-1)?.number}`)?.value ?? "{}") as unknown };
};
const stateIs = (state: string) => (answer: Settled): boolean => jsonOk(answer) && (answer.body as { state?: string }).state === state;

export const scenarios: Scenario[] = [
  // ------------------------------------------------------------------------------------------------- the owner's AI app (MCP)
  { name: "mcp get_site", run: (w) => w.mcp("get_site"), ok: mcpOk },
  { name: "mcp get_page", run: (w) => w.mcp("get_page", { path: PAGE }), ok: mcpOk },
  { name: "mcp get_block_catalog", run: (w) => w.mcp("get_block_catalog"), ok: mcpOk },
  { name: "mcp get_editing_guide", run: (w) => w.mcp("get_editing_guide"), ok: mcpOk },
  { name: "mcp list_collections", run: (w) => w.mcp("list_collections"), ok: mcpOk },
  { name: "mcp get_collection", run: (w) => w.mcp("get_collection", { collection: "testimonials" }), ok: mcpOk },
  { name: "mcp get_item", run: (w) => w.mcp("get_item", { collection: "testimonials", slug: "item-3" }), ok: mcpOk },
  { name: "mcp list_forms", run: (w) => w.mcp("list_forms"), ok: mcpOk },
  { name: "mcp get_form", run: (w) => w.mcp("get_form", { form: "form-3" }), ok: mcpOk },
  { name: "mcp get_settings", run: (w) => w.mcp("get_settings", { name: "business" }), ok: mcpOk },
  { name: "mcp propose_change", run: (w) => w.mcp("propose_change", { summary: "New headline for page 5", operations: [{ op: "set", page: PAGE, pointer: TITLE, value: "A proposed headline" }] }), ok: mcpOk },
  { name: "mcp preview_change", prep: proposeVia, run: (w, proposal) => w.mcp("preview_change", { proposal_id: proposal }), ok: mcpOk },
  { name: "mcp publish_change", prep: proposeVia, run: (w, proposal) => w.mcp("publish_change", { proposal_id: proposal, owner_confirmation: "Yes, publish it." }), ok: mcpOk },
  { name: "mcp get_change_status (open change)", prep: openChange, run: (w, number) => w.mcp("get_change_status", { change: number }), ok: mcpOk },
  { name: "mcp get_change_status (merged change)", prep: mergedChange, run: (w, number) => w.mcp("get_change_status", { change: number }), ok: mcpOk },
  { name: "mcp list_recent_changes", prep: mergedChange, run: (w) => w.mcp("list_recent_changes"), ok: mcpOk },
  { name: "mcp undo_change (merged change)", prep: mergedChange, run: (w, number) => w.mcp("undo_change", { change: number }), ok: mcpOk },
  { name: "mcp undo_change (change not live yet)", prep: openChange, run: (w, number) => w.mcp("undo_change", { change: number }), ok: mcpOk },
  { name: "mcp undo_change (merged change touching 20 files)", prep: bigChangeMerged, run: (w, number) => w.mcp("undo_change", { change: number }), ok: mcpOk },
  { name: "mcp publish_change (3 uploaded photos)", prep: proposeWithPhotos, run: (w, proposal) => w.mcp("publish_change", { proposal_id: proposal, owner_confirmation: "Yes, publish it." }), ok: mcpOk },
  { name: "mcp request_feature", run: (w) => w.mcp("request_feature", { request: "A map of the shop.", lane_reason: "A map is not a section." }), ok: mcpOk },
  { name: "timer: watch (nothing in flight)", run: watched, ok: httpOk },
  { name: "timer: watch (a change in flight)", prep: openChange, run: watched, ok: httpOk },
  {
    // The email service is down: every send is tried twice, for the change just stopped and for as many owed ones as one look takes.
    name: "timer: watch (a change just stopped, a full list of owed emails, and no email goes out)",
    world: { mail: 500 },
    prep: async (w) => {
      await openChange(w);
      await become(w, "stuck");
      const owed = Array.from({ length: OWED_MAX }, (_, i) => ({ change: 900 + i, title: "Edit mode: 1 change", reasons: ["closed by someone"], url: "https://github.com/fake/fake/pull/900" }));
      await w.quietly(() => w.kv.put(OWED_KEY, JSON.stringify(owed)));
    },
    run: watched,
    ok: httpOk,
  },
  { name: "mcp list_uploads", prep: uploaded, run: (w) => w.mcp("list_uploads"), ok: mcpOk },
  { name: "mcp view_upload", prep: uploaded, run: (w, upload) => w.mcp("view_upload", { upload_id: upload }), ok: mcpOk },
  { name: "mcp remove_upload", prep: uploaded, run: (w, upload) => w.mcp("remove_upload", { upload_id: upload }), ok: mcpOk },
  // Without `giftCardRedemption` these answer in a plain sentence and call nothing; with it they call Stripe (not GitHub).
  { name: "mcp get_gift_certificate (redemption off)", run: (w) => w.mcp("get_gift_certificate", { code: "HLGC-AAAA-AAAA-AAAA" }), ok: (a) => a.status === 200 },
  { name: "mcp use_gift_certificate (redemption off)", run: (w) => w.mcp("use_gift_certificate", { code: "HLGC-AAAA-AAAA-AAAA", amount: "all", balance_seen: "10.00", note: "phone booking", owner_confirmation: "Yes" }), ok: (a) => a.status === 200 },

  // ------------------------------------------------------------------------------------------------- the owner page
  { name: "GET /owner", prep: async (w) => void (await openChange(w)), run: (w) => w.owner("GET", "/owner"), ok: (a) => a.status === 200 && String(a.body).includes("A quick question") },
  { name: "GET /owner/publish", prep: proposeVia, run: (w, proposal) => w.owner("GET", `/owner/publish?proposal=${String(proposal)}`), ok: httpOk },
  // The test clock is New Year's Day, so the site asks whether it is closed (build 12, PR 7).
  { name: "POST /owner/nudge", prep: withDraft, run: (w) => w.owner("POST", "/owner/nudge", new URLSearchParams({ nudge: NEW_YEAR, answer: "closed" })), ok: (a) => a.status === 303 },
  { name: "POST /owner/publish", prep: proposeVia, run: (w, proposal) => w.owner("POST", "/owner/publish", new URLSearchParams({ proposal: String(proposal) })), ok: httpOk },
  { name: "POST /owner/discard", prep: proposeVia, run: (w, proposal) => w.owner("POST", "/owner/discard", new URLSearchParams({ proposal: String(proposal) })), ok: httpOk },
  { name: "POST /owner/undo", prep: mergedChange, run: (w, number) => w.owner("POST", "/owner/undo", new URLSearchParams({ change: String(number) })), ok: (a) => a.status === 303 },
  {
    name: "POST /owner/uploads",
    run: (w) => {
      const form = new FormData();
      form.append("file", new File([JPEG], "shop-front.jpg", { type: "image/jpeg" }));
      return w.owner("POST", "/owner/uploads", form);
    },
    ok: httpOk,
  },
  { name: "POST /owner/uploads/rename", prep: uploaded, run: (w, upload) => w.owner("POST", "/owner/uploads/rename", new URLSearchParams({ id: String(upload), name: "front of shop" })), ok: httpOk },
  { name: "GET /owner/uploads/remove", prep: uploaded, run: (w, upload) => w.owner("GET", `/owner/uploads/remove?upload=${String(upload)}`), ok: httpOk },
  { name: "POST /owner/uploads/remove", prep: uploaded, run: (w, upload) => w.owner("POST", "/owner/uploads/remove", new URLSearchParams({ upload: String(upload) })), ok: httpOk },
  { name: "GET /owner/connections", run: (w) => w.owner("GET", "/owner/connections"), ok: httpOk },
  { name: "GET /owner/guide", run: (w) => w.owner("GET", "/owner/guide"), ok: (a) => a.status === 200 },
  { name: "GET /owner/notes", run: (w) => w.owner("GET", "/owner/notes"), ok: (a) => a.status === 200 },
  { name: "GET /owner/connect", run: (w) => w.owner("GET", "/owner/connect"), ok: (a) => a.status === 400 },

  // ------------------------------------------------------------------------------------------------- Edit mode
  { name: "GET /owner/edit", run: (w) => w.owner("GET", "/owner/edit"), ok: (a) => a.status === 303 },
  // A job in the address is checked against the site before it is handed on.
  { name: "GET /owner/edit?job=", run: (w) => w.owner("GET", "/owner/edit?job=new-page"), ok: (a) => a.status === 303 },
  { name: "GET /owner/edit/editor.js", run: (w) => w.owner("GET", "/owner/edit/editor.js"), ok: httpOk },
  { name: "GET /owner/edit/status", prep: withDraft, run: (w) => w.owner("GET", "/owner/edit/status"), ok: jsonOk },
  { name: "GET /owner/edit/sections", run: (w) => w.owner("GET", "/owner/edit/sections"), ok: (a) => a.status === 200 || a.status === 404 },
  { name: "GET /owner/edit/state", prep: withDraft, run: (w) => w.owner("GET", `/owner/edit/state?path=${PAGE}`), ok: jsonOk },
  { name: "GET /owner/edit/state (a change in flight)", prep: async (w) => void (await openChange(w)), run: (w) => w.owner("GET", `/owner/edit/state?path=${PAGE}`), ok: jsonOk },
  { name: "POST /owner/edit/draft", prep: withDraft, run: (w) => draft(w, "/page-6", TITLE, "Another headline"), ok: jsonOk },
  { name: "POST /owner/edit/closure", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/closure", { entry: { from: tomorrow(), to: tomorrow(), closed: true }, announce: { text: "Closed tomorrow." } }), ok: jsonOk },
  { name: "GET /owner/edit/nudges", prep: withDraft, run: (w) => w.owner("GET", "/owner/edit/nudges"), ok: (a) => jsonOk(a) && (a.body as { nudges: unknown[] }).nudges.length > 0 },
  { name: "POST /owner/edit/nudge", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/nudge", { id: NEW_YEAR, answer: "closed" }), ok: (a) => jsonOk(a) && "closure" in (a.body as object) },
  { name: "POST /owner/edit/draft (the announcement)", prep: withDraft, run: (w) => draft(w, "settings:notice", "/text", "Closed on Monday."), ok: jsonOk },
  { name: "POST /owner/edit/draft (the announcement and its last day)", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/draft", { page: "settings:notice", pointer: "/text", value: "Closed on Monday.", endsOn: tomorrow() }), ok: jsonOk },
  { name: "POST /owner/edit/draft (a post's body)", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/draft", { page: "item:posts/item-1", pointer: "/body", value: [{ type: "paragraph", text: "New words for the whole post." }] }), ok: jsonOk },
  { name: "POST /owner/edit/draft (the whole post screen)", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/draft", { page: "item:posts/item-1", pointer: "/body", value: [{ type: "paragraph", text: "New words for the whole post." }], post: { title: "A new title for the post", description: "What the post is about now." } }), ok: jsonOk },
  { name: "POST /owner/edit/same", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/same", { value: "A new headline", page: PAGE, pointer: TITLE }), ok: jsonOk },
  { name: "POST /owner/edit/revert", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/revert", { page: PAGE, pointer: TITLE }), ok: jsonOk },
  { name: "POST /owner/edit/history", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/history", { action: "undo" }), ok: jsonOk },
  { name: "POST /owner/edit/discard", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/discard", {}), ok: jsonOk },
  { name: "POST /owner/edit/layout", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "remove", block: "2" }), ok: jsonOk },
  { name: "POST /owner/edit/layout (a new button to a spot on a page)", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-item", block: 1, list: "/buttons", content: { action: { label: "Read about it", spot: { page: "/page-6", block: 1 } } } }), ok: jsonOk },
  {
    name: "POST /owner/edit/draft (a button's spot on a page)",
    prep: async (w) => {
      const added = await w.quietly(() => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-item", block: 1, list: "/buttons", content: { action: { label: "Read about it", href: "/about" } } }));
      if (!jsonOk(added)) throw new Error(`prep: the button was not added: ${JSON.stringify(added.body).slice(0, 300)}`);
    },
    run: (w) => w.owner("POST", "/owner/edit/draft", { page: PAGE, pointer: "/blocks/1/content/buttons/@1/action/href", value: null, spot: { page: "/page-6", block: 1 } }),
    ok: jsonOk,
  },
  { name: "POST /owner/edit/draft (a page into the menu)", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/draft", { page: PAGE, pointer: "/menu", value: { label: "Page five" } }), ok: jsonOk },
  { name: "POST /owner/edit/draft (a page moved in the menu)", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/draft", { page: "/page-2", pointer: "/menu/order", value: "earlier" }), ok: jsonOk },
  {
    name: "POST /owner/edit/layout (put back something taken out before)",
    prep: async (w) => {
      const member = JSON.parse(w.github.filesOn("main")["src/content/collections/team/item-1.json"]) as Record<string, unknown>;
      w.github.commitToMain({ "src/content/collections/team/item-1.json": JSON.stringify({ ...member, status: "archived" }) });
    },
    run: (w) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "restore-doc", item: "team/item-1" }),
    ok: jsonOk,
  },
  { name: "POST /owner/edit/layout (a whole new list item)", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-item", block: 1, list: "/paragraphs", content: { text: "A third paragraph, typed whole." } }), ok: jsonOk },
  {
    name: "POST /owner/edit/layout (a new list item with an uploaded photo)",
    prep: async (w) => {
      const gallery = { type: "gallery", content: { heading: "Around the shop", photos: [1, 2].map((n) => ({ image: { src: "/images/team.png", alt: `Customers browsing the shelves, view ${n}` } })) } };
      w.github.commitToMain({ "src/content/pages/page-5.json": JSON.stringify({ ...JSON.parse(w.github.filesOn("main")["src/content/pages/page-5.json"]), blocks: [{ type: "hero", content: { title: "Page 5 headline" } }, gallery] }) });
      return uploaded(w);
    },
    run: (w, upload) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-item", block: 1, list: "/photos", content: { image: { src: `upload:${String(upload)}`, alt: "The shop front in the morning" } } }),
    ok: jsonOk,
  },
  {
    name: "POST /owner/edit/layout (ten new list items with uploaded photos)",
    prep: async (w) => {
      const gallery = { type: "gallery", content: { heading: "Around the shop", photos: [1, 2].map((n) => ({ image: { src: "/images/team.png", alt: `Customers browsing the shelves, view ${n}` } })) } };
      w.github.commitToMain({ "src/content/pages/page-5.json": JSON.stringify({ ...JSON.parse(w.github.filesOn("main")["src/content/pages/page-5.json"]), blocks: [{ type: "hero", content: { title: "Page 5 headline" } }, gallery] }) });
      const ids: string[] = [];
      for (let n = 1; n <= 10; n += 1) {
        const form = new FormData();
        form.append("file", new File([JPEG], `loaf-${n}.jpg`, { type: "image/jpeg" }));
        await w.quietly(() => w.owner("POST", "/owner/uploads", form, { accept: "application/json" }));
      }
      const listed = await w.quietly(() => w.mcp("list_uploads"));
      for (const found of (listed.body as { text: string }).text.matchAll(/^([a-z0-9]{8}): /gm)) ids.push(found[1]);
      if (ids.length !== 10) throw new Error(`prep: expected 10 uploads, found ${ids.length}`);
      return ids;
    },
    run: (w, ids) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-item", block: 1, list: "/photos", items: (ids as string[]).map((id, i) => ({ image: { src: `upload:${id}`, alt: `The shop front in the morning, view ${i + 1}` } })) }),
    ok: jsonOk,
  },
  { name: "POST /owner/edit/layout (a new event)", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-doc", kind: "events", values: { name: "Bread fair", day: "2026-06-05" } }), ok: jsonOk },
  { name: "POST /owner/edit/layout (a new review)", world: { reviews: true }, prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-doc", kind: "testimonials", values: { quote: "The best rye in town.", name: "Jo Park" }, consent: true }), ok: jsonOk },
  {
    name: "POST /owner/edit/layout (change an added item)",
    prep: (w) => w.quietly(() => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "add-doc", kind: "events", values: { name: "Bread fair", day: "2026-06-05" } })),
    run: (w) => w.owner("POST", "/owner/edit/layout", { page: PAGE, action: "change-doc", key: "events/bread-fair", values: { name: "Bread fair", day: "2026-06-06", time: "09:30" } }),
    ok: jsonOk,
  },
  { name: "POST /owner/edit/draft (an event's day)", prep: withDraft, run: (w) => draft(w, "item:events/item-3", "/start", "2099-03-26"), ok: jsonOk },
  { name: "POST /owner/edit/page", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/page", { name: "Holiday hours", title: "Holiday hours at the shop", description: "When the shop is open over the holidays, and when it is not, in one place.", menu: false }), ok: jsonOk },
  {
    name: "POST /owner/edit/page/drop",
    prep: async (w) => void (await w.quietly(() => w.owner("POST", "/owner/edit/page", { name: "Holiday hours", title: "Holiday hours at the shop", description: "When the shop is open over the holidays, and when it is not, in one place.", menu: false }))),
    run: (w) => w.owner("POST", "/owner/edit/page/drop", { path: "/holiday-hours" }),
    ok: jsonOk,
  },
  // Ten links, each refusing HEAD, and a draft in capitals (the business file is read for its name): the most this route ever calls.
  { name: "POST /owner/edit/looks", prep: async (w) => void (await w.quietly(() => draft(w, PAGE, TITLE, "A LOUD NEW HEADLINE"))), run: (w) => w.owner("POST", "/owner/edit/looks", { links: Array.from({ length: 12 }, (_, i) => `https://links.example.org/${i}`) }), ok: jsonOk },
  // The way to a publish with the check in front of it: words and links looked at, then the review, then the publish, each its own request.
  { name: "POST /owner/edit/review (after the check)", prep: checkedDraft, run: (w) => w.owner("POST", "/owner/edit/review", {}), ok: jsonOk },
  {
    name: "POST /owner/edit/publish (after the check)",
    prep: async (w) => {
      await checkedDraft(w);
      return id(await w.quietly(() => w.owner("POST", "/owner/edit/review", {})), "proposal");
    },
    run: (w, proposal) => w.owner("POST", "/owner/edit/publish", { proposal }),
    ok: jsonOk,
  },
  { name: "POST /owner/edit/request", run: (w) => w.owner("POST", "/owner/edit/request", { words: "Please add a map of the shop.", page: PAGE, what: "the headline" }), ok: jsonOk },
  // The same words again: no issue, no email, only the sent answer (build 13).
  { name: "POST /owner/edit/request (a repeat)", prep: (w) => w.quietly(() => w.owner("POST", "/owner/edit/request", { words: "Please add a map of the shop.", page: PAGE })), run: (w) => w.owner("POST", "/owner/edit/request", { words: "Please add a map of the shop.", page: PAGE }), ok: jsonOk },
  { name: "POST /owner/edit/review", prep: withDraft, run: (w) => w.owner("POST", "/owner/edit/review", {}), ok: jsonOk },
  {
    name: "POST /owner/edit/publish",
    prep: async (w) => {
      await withDraft(w);
      return id(await w.quietly(() => w.owner("POST", "/owner/edit/review", {})), "proposal");
    },
    run: (w, proposal) => w.owner("POST", "/owner/edit/publish", { proposal }),
    ok: jsonOk,
  },
  {
    name: "POST /owner/edit/undo",
    prep: async (w) => {
      await withDraft(w);
      const proposal = id(await w.quietly(() => w.owner("POST", "/owner/edit/review", {})), "proposal");
      await w.quietly(() => w.owner("POST", "/owner/edit/publish", { proposal }));
      const number = w.github.pulls[w.github.pulls.length - 1]?.number ?? 0;
      w.github.merge(number);
      w.assets.commit = w.github.pulls.find((pull) => pull.number === number)?.mergeCommitSha ?? null;
    },
    run: (w) => w.owner("POST", "/owner/edit/undo", {}),
    ok: jsonOk,
  },

  // A published change the draft still waits on is read by the review, and settled when it is closed.
  ...(["merged", "closed", "stuck"] as const).map((fate): Scenario => ({
    name: `POST /owner/edit/review (the last change ${fate}, unread, and a new edit)`,
    world: { mail: 500 },
    prep: async (w) => {
      await withDraft(w);
      await publishDraft(w, fate);
      await w.quietly(() => draft(w, "/page-6"));
    },
    run: reviewNow,
    ok: jsonOk,
  })),
  {
    name: "POST /owner/edit/review (a closed change put back: a brand change, 12 new photos and 10 leftover branches)",
    world: { mail: 500 },
    prep: async (w) => {
      await fullDraftWithBrand(w);
      await publishDraft(w, "closed");
      await leftBranches(w);
    },
    run: reviewNow,
    ok: madePreview,
  },
  {
    name: "POST /owner/edit/review (a closed change put back: a brand change and 10 leftover branches)",
    world: { mail: 500 },
    prep: async (w) => {
      await brandColor(w);
      await publishDraft(w, "closed");
      await leftBranches(w);
    },
    run: reviewNow,
    ok: madePreview,
  },
  {
    name: "POST /owner/edit/publish (12 new photos put back from a closed change)",
    world: { mail: 500 },
    prep: async (w) => {
      await fullDraft(w);
      await publishDraft(w, "closed");
      return id(await w.quietly(() => w.owner("POST", "/owner/edit/review", {})), "proposal");
    },
    run: (w, proposal) => w.owner("POST", "/owner/edit/publish", { proposal }),
    ok: jsonOk,
  },
  { name: "POST /owner/edit/undo (merged change touching 20 files)", prep: bigChangeMerged, run: (w) => w.owner("POST", "/owner/edit/undo", {}), ok: jsonOk },
  { name: "POST /owner/edit/publish (3 uploaded photos)", prep: proposeWithPhotos, run: (w, proposal) => w.owner("POST", "/owner/edit/publish", { proposal }), ok: jsonOk },
  { name: "POST /owner/edit/review (a brand change, 12 new photos and 10 leftover branches)", prep: fullDraftWithBrand, run: (w) => w.owner("POST", "/owner/edit/review", {}), ok: (a) => jsonOk(a) && (a.body as { preview?: unknown }).preview !== undefined },
  { name: "POST /owner/edit/publish (6 new photos with a phone copy each, the most a draft holds)", world: { phoneSections: true }, prep: fullOfPhoneCopies, run: (w, proposal) => w.owner("POST", "/owner/edit/publish", { proposal }), ok: jsonOk },
  { name: "POST /owner/edit/review (a brand change, 6 new photos with a phone copy each and 10 leftover branches)", world: { phoneSections: true }, prep: async (w) => (await fullOfPhoneCopies(w), await brandColor(w), await leftBranches(w)), run: reviewNow, ok: madePreview },
  { name: "POST /owner/edit/publish (12 new photos, the most a draft holds)", prep: fullDraft, run: (w, proposal) => w.owner("POST", "/owner/edit/publish", { proposal }), ok: jsonOk },

  // ------------------------------------------------------------------------------------------------- the ask box (the scripted AI)
  { name: "POST /owner/edit/ask", run: (w) => askWords(w, "Please change the headline."), ok: jsonOk },
  { name: "POST /owner/edit/ask (a closure)", run: (w) => askWords(w, "we're closed the week of the 4th"), ok: jsonOk },
  // Eight steps of every kind in one reply, the most one ask does; then the named sentence of build 13, said back and then done.
  { name: "POST /owner/edit/ask (eight steps, said back)", run: (w) => askWords(w, "Please do eight things here, our Instagram is instagram.com/example too."), ok: (a) => jsonOk(a) && (a.body as { lines?: string[] }).lines?.length === 8 },
  { name: "POST /owner/edit/ask/do (eight steps)", prep: (w) => w.quietly(() => askWords(w, "Please do eight things here, our Instagram is instagram.com/example too.")), run: (w, said) => w.owner("POST", "/owner/edit/ask/do", { held: heldOf(said) }), ok: (a) => jsonOk(a) && (a.body as { outcome?: string }).outcome === "done" },
  { name: "POST /owner/edit/ask (held, one time left open)", prep: withHours, run: early, ok: (a) => jsonOk(a) && (a.body as { outcome?: string }).outcome === "say-back" },
  { name: "POST /owner/edit/ask/do", prep: async (w) => (await withHours(w), w.quietly(() => early(w))), run: (w, said) => w.owner("POST", "/owner/edit/ask/do", { held: heldOf(said), answer: "14:00" }), ok: (a) => jsonOk(a) && (a.body as { outcome?: string }).outcome === "done" },
  { name: "POST /owner/edit/ask/build", prep: (w) => w.quietly(() => askWords(w, "Make over the home page for me.", "/")), run: (w) => w.owner("POST", "/owner/edit/ask/build", {}), ok: jsonOk },
  { name: "POST /owner/edit/ask/suggest", run: (w) => w.owner("POST", "/owner/edit/ask/suggest", { page: PAGE, pointer: "/blocks/1/content/heading", style: "shorter" }), ok: jsonOk },
  { name: "POST /owner/edit/ask/describe (6 photos)", prep: sixPhotos, run: (w, uploads) => w.owner("POST", "/owner/edit/ask/describe", { uploads }), ok: (a) => jsonOk(a) && (a.body as { descriptions?: unknown[] }).descriptions?.length === 6 },
  { name: "POST /owner/edit/ask/tidy", run: (w) => w.owner("POST", "/owner/edit/ask/tidy", { title: "Holiday hours", notes: "Open late in December.\nClosed on the 25th." }), ok: jsonOk },
  { name: "POST /owner/edit/ask/drop", prep: (w) => w.quietly(() => askWords(w, "Please change the headline.")), run: (w) => w.owner("POST", "/owner/edit/ask/drop", {}), ok: jsonOk },
  // An ask the sections cannot do is held for "Send to a person".
  { name: "POST /owner/edit/ask/send", prep: (w) => w.quietly(() => askWords(w, "I want payments on my site")), run: (w) => w.owner("POST", "/owner/edit/ask/send", {}), ok: jsonOk },
  { name: "POST /owner/edit/ask/cancel", prep: (w) => w.quietly(() => askWords(w, "Make over the home page for me.", "/")), run: (w) => w.owner("POST", "/owner/edit/ask/cancel", {}), ok: jsonOk },
  // Build it for me, on the real runner: each step where it asks the most.
  { name: "POST /owner/edit/ask (a big ask: is GitHub set up for builds)", prep: async (w) => void w.github.proveBuilds(), run: (w) => askWords(w, BIG_WORDS), ok: (a) => jsonOk(a) && "bigBuild" in (a.body as object) },
  { name: "POST /owner/edit/ask/big/start", prep: bigAsk, run: (w) => w.owner("POST", "/owner/edit/ask/big/start", {}), ok: stateIs("queued") },
  { name: "GET /owner/edit/ask/big/status (opens the pull request)", prep: bigBuilt, run: (w) => w.owner("GET", "/owner/edit/ask/big/status"), ok: stateIs("checks") },
  { name: "GET /owner/edit/ask/big/status (becomes ready)", prep: bigGreen, run: (w) => w.owner("GET", "/owner/edit/ask/big/status"), ok: stateIs("ready") },
  { name: "POST /owner/edit/ask/big/accept", world: { selfServe: true }, prep: bigReady, run: (w) => w.owner("POST", "/owner/edit/ask/big/accept", { head: w.previewCommit }), ok: (a) => jsonOk(a) && /goes live in a few minutes/.test((a.body as { message: string }).message) },
  { name: "POST /owner/edit/ask/big/drop", prep: bigReady, run: (w) => w.owner("POST", "/owner/edit/ask/big/drop", {}), ok: jsonOk },
  { name: "the 5-minute timer (a change in flight and a build that becomes ready)", prep: async (w) => (await bigGreen(w), await openChange(w)), run: ticked, ok: (a) => (a.body as { phase?: string }).phase === "ready" },

  // ------------------------------------------------------------------------------------------------- catalog editing
  { name: "GET /owner/edit/catalog", world: { catalog: true }, run: (w) => w.owner("GET", "/owner/edit/catalog"), ok: (a) => a.status === 200 || a.status === 400 },
  { name: "POST /owner/edit/catalog/status", world: { catalog: true }, run: (w) => w.owner("POST", "/owner/edit/catalog/status", { slug: "nothing", status: "archived" }), ok: (a) => a.status === 200 || a.status === 400 },
];
