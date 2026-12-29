// The busy owner's hands: the editor's own rig on a site's real files, one tap at a time, and a publish whenever one is full.
// Every tap is a real draft method and every publish the editor's own review and publish, so what comes out is what an owner's
// publish would commit. Not production code; nothing in the Worker imports it.
import { siteConfig } from "../../../site.config.ts";
import { PAGE_FILE_RE } from "../../../src/blocks/schema.ts";
import { thanks } from "../../../src/content/contact.ts";
import { thanksPageLinks } from "../../../src/lib/thanks-links.ts";
import { DEFAULT_UPLOADS } from "../../config.ts";
import { createFakeImages } from "../../uploads/fake-images.ts";
import { createFakeR2 } from "../../uploads/fake-r2.ts";
import { createUploadStore } from "../../uploads/store.ts";
import type { EditStateData, PlanOutlinePage } from "../edit-mode/drafts.ts";
import { TAP_KEYS, carriedBy, tapKeyOf } from "../edit-mode/tap-keys.ts";
import { FakeGitHub } from "../fake-github.ts";
import { readSite, validateSet } from "../site-reader.ts";
import { notAnOwnersWord } from "../step-names.ts";
import { FakeKv, makeTestEditor, registry, type TestEditor } from "../test-support.ts";
import type { Owner, ToolResult } from "../types.ts";

/** The picture every upload stands for: tests/fixtures/pictures/photo.webp. The rig holds a few stand-in bytes; the real ones go into the copy. */
export const PICTURE = { width: 1600, height: 1067 };
const HOUR = 3_600_000;
/** Publishes this far apart stay inside the ten a day an owner has. */
const BETWEEN = 3 * HOUR;
/** What the editor says when one publish is full: the owner publishes, then goes on. */
const FULL = /^One publish (?:can carry|carries) /;
const UPLOADS_KEPT = 48;

export interface Tap {
  key: string;
  what: string;
}
export interface Refusal extends Tap {
  why: string;
}
export interface Publish {
  change: number;
  taps: Tap[];
  /** The commit on main after it. */
  commit: string;
}
export interface PlayerOptions {
  /** The day the copy will be built and checked on: what has a last day still shows then. */
  today: Date;
  /** What this site's editor may do (site.config.ts); the template plays with everything on. */
  allow: { catalog: boolean; reviews: boolean; fixedBrand: boolean; fixedMenu: boolean; bookingLink: boolean; tryIt: boolean };
  /** The quick stage: of the same thing in the same design of section (the answers of every FAQ), each recipe changes two and leaves the rest. */
  sample?: boolean;
}
export type ChangedFile = { text: string } | { upload: true };

/** A session that cannot go on: an owner's publish the editor itself refused after taking every tap in it. */
export class SessionFault extends Error {}

export class Player {
  readonly owner: Owner = { email: "owner@example.test" };
  readonly refusals: Refusal[] = [];
  readonly publishes: Publish[] = [];
  /** The steps of Undo and Redo named with something that is not an owner's word (a file's name, an address), with what it was. */
  readonly unnamed = new Set<string>();
  /** The kinds of change that were taken back to read their step's name (`readTakeBacks`). */
  readonly takenBack = new Set<string>();
  /** How many times each tap landed. */
  readonly landed = new Map<string, number>();
  readonly allow: PlayerOptions["allow"];
  readonly sample: boolean;
  readonly editor: TestEditor["editor"];
  private readonly t: TestEditor;
  private readonly store: ReturnType<typeof createUploadStore>;
  private readonly start: Record<string, string>;
  private readonly end: Date;
  private readonly uploads: string[] = [];
  private readonly done = new Map<string, number>();
  private pending: Tap[] = [];
  private seeds = 0;
  private photosAsked = 0;
  private file: string | null = null;

  constructor(files: Record<string, string>, options: PlayerOptions) {
    this.start = files;
    this.allow = options.allow;
    this.sample = options.sample === true;
    this.end = options.today;
    let counter = 0;
    const held: { t?: TestEditor } = {};
    this.store = createUploadStore({
      bucket: createFakeR2().bucket,
      images: createFakeImages({ info: { format: "image/webp", ...PICTURE }, webpSizes: [600], cardSizes: [400], smallSizes: [300] }).images,
      kv: new FakeKv().asNamespace(),
      config: { ...DEFAULT_UPLOADS, enabled: true, bucket: "example-site-uploads" },
      now: () => (held.t as TestEditor).now.value,
      randomId: () => `busy${String(++counter).padStart(4, "0")}`,
    });
    this.t = held.t = makeTestEditor({
      github: new FakeGitHub(files),
      config: { timeZone: siteConfig.business.timeZone || "UTC", workersSubdomain: "rig", uploads: { ...DEFAULT_UPLOADS, enabled: true }, ...options.allow },
      // A brand's preview asks its own address whether it is up; here nothing answers.
      deps: { thanksLinks: thanksPageLinks(thanks), formSettings: siteConfig.forms, uploads: this.store, cardReader: (id: string) => this.store.card(id), fetch: (async () => new Response("", { status: 404 })) as typeof fetch },
    });
    this.editor = this.t.editor;
    // Two months back: a session's publishes come before the day the copy is checked on.
    this.t.now.value = new Date(options.today.getTime() - 60 * 24 * HOUR);
  }

  /** A recipe begins: what it does twice is counted from here. */
  begin(): void {
    this.done.clear();
  }

  /** Whether to do this to one more thing of this kind: always, but in the quick stage only the first two times. */
  worth(kind: string): boolean {
    const count = (this.done.get(kind) ?? 0) + 1;
    this.done.set(kind, count);
    return !this.sample || count <= 2;
  }

  /** A new number for each place that needs words of its own. */
  seed(): number {
    return this.seeds++;
  }

  /** The day `days` after the day the copy is checked on, YYYY-MM-DD. */
  day(days: number): string {
    return new Date(this.end.getTime() + days * 24 * HOUR).toISOString().slice(0, 10);
  }

  /** One of the owner's uploads, a new one each time until there are plenty: "upload:<id>". */
  async photo(): Promise<string> {
    this.photosAsked += 1;
    if (this.uploads.length < UPLOADS_KEPT) {
      const added = await this.store.add(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, this.uploads.length]), `Shop picture ${this.uploads.length + 1}.jpg`);
      if (added.ok) {
        this.uploads.push(`upload:${added.upload.id}`);
        return `upload:${added.upload.id}`;
      }
    }
    if (this.uploads.length === 0) throw new SessionFault("The upload inbox took no picture.");
    return this.uploads[this.photosAsked % this.uploads.length];
  }

  /** A page's fields, sections and lists as the sheet offers them, without the rest of the state answer (the brand's swatches are slow to judge). */
  async outline(path: string): Promise<PlanOutlinePage> {
    const { data, text } = await this.editor.planOutline(this.owner);
    const found = data?.pages.find((page) => page.path === path);
    if (!found) throw new SessionFault(`Edit mode did not offer ${path}: ${text}`);
    return found;
  }

  /** Everything the editor's sheet has to offer on a page. */
  async state(path: string, docs: readonly string[] = []): Promise<EditStateData> {
    const result = await this.editor.editState(this.owner, path, docs);
    if (result.isError || result.data === null) throw new SessionFault(`Edit mode did not open on ${path}: ${result.text}`);
    return result.data;
  }

  /** The live pages, home first, then by path. */
  pages(): string[] {
    const paths = Object.entries(this.files()).flatMap(([path, text]) => {
      const page: unknown = PAGE_FILE_RE.test(path) ? JSON.parse(text) : null;
      return typeof page === "object" && page !== null && "status" in page && page.status === "live" && "path" in page ? [String(page.path)] : [];
    });
    return paths.sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a < b ? -1 : 1));
  }

  /** The slugs of a kind's live items on the site now. */
  items(kind: string): string[] {
    const dir = `src/content/collections/${kind}/`;
    return Object.entries(this.files())
      .filter(([path, text]) => path.startsWith(dir) && path.endsWith(".json") && (JSON.parse(text) as { status?: unknown }).status === "live")
      .map(([path]) => path.slice(dir.length, -".json".length))
      .sort();
  }

  /** A file of the site as it is now, parsed. */
  json(path: string): Record<string, unknown> {
    const parsed: unknown = JSON.parse(this.files()[path] ?? "{}");
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  }

  /**
   * One tap. A full publish is published and the tap made again; any other refusal goes in the report and the owner goes on, as an
   * owner does. Null when it was refused.
   */
  async tap<D>(key: string, what: string, run: () => Promise<ToolResult<D>>): Promise<D | null> {
    if (!TAP_KEYS.includes(key)) throw new Error(`"${key}" is not on the list of taps in worker/editor/edit-mode/tap-keys.ts.`);
    let result = await run();
    if (result.isError && FULL.test(result.text) && this.pending.length > 0) {
      await this.publish();
      result = await run();
    }
    if (result.isError) {
      this.refusals.push({ key, what, why: result.text });
      return null;
    }
    this.landed.set(key, (this.landed.get(key) ?? 0) + 1);
    this.pending.push({ key, what });
    await this.readStep(key);
    return result.data;
  }

  private async readStep(key: string): Promise<void> {
    const { undo, redo } = await this.editor.historyLabels(this.owner);
    for (const label of [undo, redo]) {
      const odd = label === null ? null : notAnOwnersWord(label);
      if (odd !== null) this.unnamed.add(`${key}: "${label}" says "${odd}"`);
    }
  }

  /** The quick stage: one change of each kind in Your changes is taken back and that undone, only to read what the step is called. */
  private async readTakeBacks(): Promise<void> {
    // Read with a page: without one the answer has no rows.
    const { draft } = await this.state("/");
    for (const { back, text, where } of draft.changes ?? []) {
      if (back === null || !["revert", "layout", "page/drop"].includes(back.route)) continue;
      const kind = `${back.route} ${String(back.body.action ?? "")} ${String(back.body.page ?? "").replace(/^(item:[^/]+|\/).*/, "$1")} ${String(back.body.pointer ?? "").replace(/\/(?:@\w+|\d+)/g, "/n")}`;
      if (this.takenBack.has(kind)) continue;
      this.takenBack.add(kind);
      for (const words of [text, where]) if (/^[a-z]+\/[a-z0-9-]+$/.test(words)) this.unnamed.add(`Your changes: "${words}"`);
      const body = back.body as { page: string; pointer: string } & Record<string, unknown>;
      const taken = back.route === "revert" ? await this.editor.editRevert(this.owner, body) : back.route === "page/drop" ? await this.editor.pageDrop(this.owner, String(body.path)) : String(body.action).endsWith("-doc") ? await this.editor.itemSave(this.owner, body as never) : await this.editor.layoutSave(this.owner, body as never);
      if (taken.isError) continue;
      await this.readStep(`take back (${kind})`);
      const undone = await this.editor.editHistory(this.owner, "undo");
      if (undone.isError) throw new SessionFault(`Taking back "${text}" could not be undone: ${undone.text}`);
    }
  }

  /** Counts the taps one request carried besides its own name. */
  carried(keys: readonly string[]): void {
    for (const key of keys) this.landed.set(key, (this.landed.get(key) ?? 0) + 1);
  }

  /** The draft route's plain save: one field of a page or a document. */
  async set(page: string, pointer: string, value: unknown, more: { kind?: string; end?: string | null; consent?: boolean; endsOn?: string; spot?: { page: string; block: number } } = {}): Promise<boolean> {
    const { kind, ...extra } = more;
    const before = this.refusals.length;
    await this.tap(tapKeyOf(page, pointer, kind), `${page} ${pointer}`, () => this.editor.editSave(this.owner, { page, pointer, value, ...extra }));
    const landed = this.refusals.length === before;
    if (landed) this.carried(carriedBy(pointer, value, extra.spot !== undefined));
    return landed;
  }

  /** One of the owner's PDFs, the same one each time: "upload:<id>". */
  async pdf(): Promise<string> {
    if (this.file === null) {
      const added = await this.store.add(new TextEncoder().encode("%PDF-1.4\n<< /Type /Page >>\n%%EOF\n"), "Price list.pdf");
      if (!added.ok) throw new SessionFault("The upload inbox took no PDF.");
      this.file = `upload:${added.upload.id}`;
    }
    return this.file;
  }

  /**
   * What an owner asks their AI app to do in the chat and no tap does: the editor's own propose, then the same publish. It never mixes with
   * taps in one publish. A refusal goes in the report like a tap's.
   */
  async chat(summary: string, operations: readonly unknown[]): Promise<boolean> {
    await this.publish();
    const proposed = await this.editor.propose({ summary, operations }, this.owner);
    const id = typeof proposed.data === "object" && proposed.data !== null && "proposal_id" in proposed.data ? String(proposed.data.proposal_id) : null;
    if (proposed.isError || id === null) {
      this.refusals.push({ key: "chat", what: summary, why: proposed.text });
      return false;
    }
    await this.goLive(id, [{ key: "chat", what: summary }]);
    return true;
  }

  /** Publishes first when what comes next, as one piece, may not fit beside what is waiting. A move is two operations, so each tap counts as two. */
  async room(taps: number): Promise<void> {
    if (this.pending.length > 0 && (this.pending.length + taps) * 2 > 40) await this.publish();
  }

  private fault(step: string, text: string, taps: readonly Tap[]): SessionFault {
    const last = taps[taps.length - 1];
    return new SessionFault(`The editor took every tap and then refused the ${step}: ${text}\nThe last tap was "${last.key}" on ${last.what}, ${taps.length} taps after change ${this.publishes.length}.`);
  }

  /** Review, publish, the checks pass, the change is live, and the owner comes back a few hours later. */
  async publish(): Promise<void> {
    if (this.pending.length === 0) return;
    const taps = this.pending;
    const counted = await this.editor.editState(this.owner, null);
    if (counted.data?.draft.count === 0) {
      // Taps that cancel each other out leave nothing to publish.
      this.pending = [];
      return;
    }
    if (this.sample) await this.readTakeBacks();
    const reviewed = await this.editor.editReview(this.owner);
    if (reviewed.isError || reviewed.data === null || !("proposal" in reviewed.data)) throw this.fault("review", reviewed.text, taps);
    const { proposal, brand } = reviewed.data;
    if (brand) await this.editor.preview(proposal);
    await this.goLive(proposal, taps);
  }

  /** The editor's own publish of a proposal; then its checks pass, it is live, and some hours go by. */
  private async goLive(proposal: string, taps: Tap[]): Promise<void> {
    const published = await this.editor.publish(proposal, "Published by the busy owner.", this.owner);
    const change = typeof published.data === "object" && published.data !== null && "change" in published.data ? Number(published.data.change) : null;
    if (published.isError || change === null) throw this.fault("publish", published.text, taps);
    await this.editor.editPublished(this.owner, proposal, change);
    this.t.github.merge(change);
    const { commit } = await this.t.github.headOfMain();
    this.t.assets.commit = commit;
    this.publishes.push({ change, taps, commit });
    this.pending = [];
    this.t.now.value = new Date(Math.min(this.t.now.value.getTime() + BETWEEN, this.end.getTime()));
    // Reading the state is what tells the draft that its change is live.
    await this.editor.editState(this.owner, null);
  }

  /** The site's files as they are now (what is on main). */
  files(): Record<string, string> {
    return this.t.github.filesOn("main");
  }

  /** What the first `count` publishes changed: every file that differs from the start, by path. */
  changedFiles(count = this.publishes.length): Map<string, ChangedFile> {
    const now = count === 0 ? this.start : this.t.github.filesOn(this.publishes[count - 1].commit);
    const out = new Map<string, ChangedFile>();
    for (const [path, text] of Object.entries(now)) {
      if (this.start[path] !== text) out.set(path, text.startsWith("bytes:base64:") ? { upload: true } : { text });
    }
    return out;
  }

  /** The whole site as it ends up, judged by the validator the build runs. */
  async problems(): Promise<string[]> {
    const snapshot = await readSite(this.t.github);
    return validateSet(snapshot, snapshot.pages, registry, thanksPageLinks(thanks), undefined, undefined, siteConfig.forms, undefined, undefined, this.allow.fixedBrand);
  }
}
