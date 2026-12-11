// Edit mode's drafts (design E5 and E6): the owner's unpublished edits, kept in KV between taps and devices. A draft is a
// list of edits, never a proposal: each save runs the editor's own build (the same operations, validator and change list as
// the chat tools) and stores nothing but the draft. Review stores an ordinary proposal; publishing goes through the editor.
import { IMAGE_FOCUS, PAGE_PATH_RE, type AnyBlockDefinition } from "../../../src/blocks/schema.ts";
import { MAX_DOC_KEYS, docEditableFields, parseDocKey } from "../../../src/edit-mode/doc-fields.ts";
import { editableFields, valueAt, type EditableField } from "../../../src/edit-mode/fields.ts";
import { GitHubError } from "../github.ts";
import { isObject } from "../json.ts";
import { MAX_OPERATIONS, MAX_PAGES, deepEqual } from "../operations.ts";
import { ownerKey } from "../owner-id.ts";
import type { Snapshot } from "../site-reader.ts";
import { GITHUB_DOWN, type ChangeView, type Owner, type ToolResult } from "../types.ts";

const DRAFT_TTL = 2_592_000;
const POINTER_RE = /^\/blocks\/(0|[1-9][0-9]*)\/content(\/.*)$/;
const UPLOAD_SRC_RE = /^upload:[a-z0-9]{8}$/;
const SUMMARY_MAX = 100;

export interface Edit {
  /** The target: a page path, or a document key (`item:<kind>/<slug>`, `settings:business`). */
  page: string;
  /** On a page, the full pointer on the page file (/blocks/<n>/content<field>); on a document, the document's own pointer (/title). */
  pointer: string;
  value: unknown;
  before: unknown;
  label: string;
}

/** One pointer the last ask touched, with the edit it replaced (null when the draft had none there). */
interface AskItem {
  page: string;
  pointer: string;
  prior: Edit | null;
}

interface Draft {
  edits: Edit[];
  review?: string;
  published?: { change: number; edits: Edit[] };
  /** The last ask box answer's edits, so "Drop last ask" can put the words back. Cleared by a discard or a publish. */
  lastAsk?: { items: AskItem[] };
}

export type EditorField = EditableField & { value: unknown };

/** A document's editable fields (state answer): see src/edit-mode/doc-fields.ts. */
export interface EditorDoc {
  key: string;
  fields: EditorField[];
}

export interface EditStateData {
  /** The page's editable fields; null when there is no live page file there; absent from a status answer, which never reads the site. */
  page?: { path: string; blocks: { index: number; type: string; fields: EditorField[] }[] } | null;
  /** The documents asked for with `docs`, only those that are live and have editable fields; absent from a status answer. */
  docs?: EditorDoc[];
  draft: { edits: Edit[]; count: number; review: string | null; published: { change: number; edits: Edit[] } | null; lastAsk: { count: number } | null };
  /** Set once, when a published change reaches live, stopped or stuck and its edits stop being shown as publishing. */
  publishedDone: { change: number; state: string } | null;
  change: { change: number; state: string; title: string } | null;
  undoable: boolean;
  uploadsOn: boolean;
}

export interface EditSaveData {
  count: number;
}

export interface EditApplyData {
  /** The draft's edits after the ask. */
  count: number;
  /** The fields the ask actually changed. */
  changed: { pointer: string; label: string }[];
}

export interface EditReviewData {
  proposal: string;
  changeList: string;
  summary: string;
}

/** What the editor's build says: fine (and how to store it) or the problems in plain words. */
export type BuildOutcome = { ok: true; store: () => Promise<ToolResult> } | { ok: false; problems: string[] };

export interface DraftDeps {
  kv: KVNamespace;
  registry: readonly AnyBlockDefinition[];
  uploadsOn: boolean;
  readSite: () => Promise<Snapshot>;
  build: (summary: string, operations: unknown, owner: Owner, snapshot: Snapshot) => Promise<BuildOutcome>;
  discardProposal: (id: string) => Promise<unknown>;
  /** The newest change and the change numbered `wanted`, with their states; null when GitHub cannot be reached. */
  changes: (wanted?: number) => Promise<ChangeView[] | null>;
}

export interface DraftMethods {
  /** `path` null is the light status answer: the draft and the change states without reading the site. */
  editState(owner: Owner, path: string | null, docs?: readonly string[]): Promise<ToolResult<EditStateData | null>>;
  /** `page` is the target: a page path or a document key. */
  editSave(owner: Owner, input: { page: unknown; pointer: unknown; value: unknown }): Promise<ToolResult<EditSaveData | { problems: string[] } | null>>;
  editRevert(owner: Owner, input: { page: unknown; pointer: unknown }): Promise<ToolResult<EditSaveData | null>>;
  /** The ask box's edits: every item is checked and built together, and all are saved or none; `lastAsk` remembers what they replaced. */
  editApplyAsk(owner: Owner, page: unknown, items: { pointer: string; value: unknown }[]): Promise<ToolResult<EditApplyData | { problems: string[] } | null>>;
  /** Puts back what the last ask replaced (no build needed: it only restores earlier draft edits). */
  editDropAsk(owner: Owner): Promise<ToolResult<EditSaveData | null>>;
  editDiscard(owner: Owner): Promise<ToolResult<null>>;
  editReview(owner: Owner): Promise<ToolResult<EditReviewData | { problems: string[] } | null>>;
  /** Called after a successful publish: when it was the draft's reviewed proposal, its edits move to "publishing". */
  editPublished(owner: Owner, proposalId: string, change: number): Promise<void>;
}

const NO_DRAFT = "There are no unpublished changes to review.";

const fail = <T>(text: string, data: T): ToolResult<T> => ({ text, data, isError: true });
const problemsOf = (problems: string[]): ToolResult<{ problems: string[] }> => fail(problems.join("\n"), { problems });

function parseEdit(value: unknown): Edit | null {
  if (!isObject(value) || typeof value.page !== "string" || typeof value.pointer !== "string" || typeof value.label !== "string") return null;
  if (!("value" in value) || !("before" in value)) return null;
  return { page: value.page, pointer: value.pointer, value: value.value, before: value.before, label: value.label };
}

function parseEdits(value: unknown): Edit[] | null {
  if (!Array.isArray(value)) return null;
  const edits = value.map(parseEdit);
  return edits.every((edit): edit is Edit => edit !== null) ? edits : null;
}

function parseDraft(value: unknown): Draft {
  if (!isObject(value)) return { edits: [] };
  const edits = parseEdits(value.edits) ?? [];
  const draft: Draft = { edits };
  if (typeof value.review === "string") draft.review = value.review;
  if (isObject(value.published) && typeof value.published.change === "number") {
    const held = parseEdits(value.published.edits);
    if (held) draft.published = { change: value.published.change, edits: held };
  }
  if (isObject(value.lastAsk) && Array.isArray(value.lastAsk.items)) {
    const items: AskItem[] = [];
    for (const item of value.lastAsk.items) {
      if (!isObject(item) || typeof item.page !== "string" || typeof item.pointer !== "string") continue;
      const prior = item.prior === null ? null : parseEdit(item.prior);
      if (prior !== null || item.prior === null) items.push({ page: item.page, pointer: item.pointer, prior });
    }
    if (items.length > 0) draft.lastAsk = { items };
  }
  return draft;
}

/** The live page file's value at a full pointer, and which block it sits in. */
function livePage(snapshot: Snapshot, path: string): { blocks: unknown[] } | null {
  const page = snapshot.pages.get(path);
  if (!isObject(page) || page.status !== "live" || !Array.isArray(page.blocks)) return null;
  return { blocks: page.blocks };
}

/** A target is a page path or the key of a document Edit mode changes. */
const isTarget = (value: unknown): value is string => typeof value === "string" && (PAGE_PATH_RE.test(value) || parseDocKey(value) !== null);
const isPageTarget = (target: string): boolean => PAGE_PATH_RE.test(target);

/** The file a target names, as the site holds it now: a page file, an item file or a settings file. */
function rootOf(snapshot: Snapshot, target: string): unknown {
  if (isPageTarget(target)) return snapshot.pages.get(target);
  const doc = parseDocKey(target);
  if (doc === null) return undefined;
  return doc.type === "item" ? snapshot.items.get(`${doc.kind}/${doc.slug}`) : snapshot.settings.get(doc.name);
}

/** The target in the owner's words, for a stale-edit message. */
function whereIs(target: string): string {
  if (isPageTarget(target)) return target;
  const doc = parseDocKey(target);
  if (doc?.type === "item") return `${doc.kind}/${doc.slug}`;
  return "your business details";
}

function fieldsOf(registry: readonly AnyBlockDefinition[], block: unknown): { type: string; fields: EditableField[] } | null {
  if (!isObject(block) || typeof block.type !== "string") return null;
  const definition = registry.find((entry) => entry.type === block.type);
  return definition ? { type: block.type, fields: editableFields(definition.fields, block.content) } : null;
}

/** A centered focus on a photo that had none reads as no focus, so a save with no real change drops out. */
function normalizeImage(value: Record<string, unknown>, current: unknown): Record<string, unknown> {
  if (value.focus !== "center" || (isObject(current) && current.focus !== undefined)) return value;
  const rest = { ...value };
  delete rest.focus;
  return rest;
}

function checkShape(field: EditableField, value: unknown, current: unknown): { ok: true; value: unknown } | { ok: false; problem: string } {
  if (field.kind === "text") {
    if (typeof value !== "string") return { ok: false, problem: `"${field.label}" takes text.` };
    // An optional line may be emptied (the editor then removes it); a required one keeps some text.
    if (field.required && value.trim() === "") return { ok: false, problem: `"${field.label}" needs some text.` };
    return { ok: true, value: value.trim() === "" ? "" : value };
  }
  if (!isObject(value)) return { ok: false, problem: `"${field.label}" takes a photo with a description.` };
  const keys = Object.keys(value);
  if (keys.some((key) => key !== "src" && key !== "alt" && key !== "focus")) return { ok: false, problem: `"${field.label}" takes only a photo, its description and which part to keep.` };
  const currentSrc = isObject(current) ? current.src : undefined;
  if (typeof value.src !== "string" || (value.src !== currentSrc && !UPLOAD_SRC_RE.test(value.src))) {
    return { ok: false, problem: `"${field.label}" can keep its photo or use one from your uploads.` };
  }
  if (typeof value.alt !== "string") return { ok: false, problem: `"${field.label}" needs a description of the photo.` };
  if (value.focus !== undefined && !IMAGE_FOCUS.includes(value.focus as (typeof IMAGE_FOCUS)[number])) {
    return { ok: false, problem: `Choose which part of the photo to keep from: ${IMAGE_FOCUS.join(", ")}.` };
  }
  return { ok: true, value: normalizeImage(value, current) };
}

type Located = { ok: true; field: EditableField; current: unknown; value: unknown } | { ok: false; problem: string };

const CANNOT = "That part of the page can't be changed here. Ask your AI app instead.";

/** The field a pointer names on a live page or in a live document, its current value, and the value checked for shape (build 1's per-field checks). */
function locate(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, value: unknown): Located {
  if (!isPageTarget(page)) {
    const doc = rootOf(snapshot, page);
    const found = docEditableFields(page, doc).find((entry) => entry.pointer === pointer);
    if (!found) return { ok: false, problem: CANNOT };
    const current = valueAt(doc, pointer);
    const shaped = checkShape(found, value, current);
    return shaped.ok ? { ok: true, field: found, current, value: shaped.value } : { ok: false, problem: shaped.problem };
  }
  const live = livePage(snapshot, page);
  const match = POINTER_RE.exec(pointer);
  if (!live || !match) return { ok: false, problem: CANNOT };
  const field = fieldsOf(registry, live.blocks[Number(match[1])])?.fields.find((entry) => entry.pointer === match[2]);
  if (!field) return { ok: false, problem: CANNOT };
  const current = valueAt(snapshot.pages.get(page), pointer);
  const shaped = checkShape(field, value, current);
  return shaped.ok ? { ok: true, field, current, value: shaped.value } : { ok: false, problem: shaped.problem };
}

/** The edits with one more field set. A value equal to where the field started drops the edit. */
function withEdit(edits: Edit[], held: Edit[], page: string, pointer: string, located: Extract<Located, { ok: true }>): Edit[] {
  const existing = edits.find((edit) => edit.page === page && edit.pointer === pointer);
  const publishing = held.find((h) => h.page === page && h.pointer === pointer);
  const before = existing ? existing.before : publishing ? publishing.value : located.current;
  const next = edits.filter((edit) => edit !== existing);
  if (!deepEqual(located.value, before)) {
    const edit: Edit = { page, pointer, value: located.value, before, label: located.field.label };
    if (existing) next.splice(edits.indexOf(existing), 0, edit);
    else next.push(edit);
  }
  return next;
}

/** A pointer the owner edited by hand is no longer the last ask's to put back. */
function forgetAsk(draft: Draft, page: unknown, pointer: unknown): void {
  if (!draft.lastAsk) return;
  const items = draft.lastAsk.items.filter((item) => !(item.page === page && item.pointer === pointer));
  if (items.length === 0) delete draft.lastAsk;
  else draft.lastAsk = { items };
}

const summaryFor = (edits: Edit[]): string => {
  const pages = [...new Set(edits.map((edit) => edit.page).filter(isPageTarget))];
  const docs = new Set(edits.map((edit) => edit.page).filter((target) => !isPageTarget(target))).size;
  const count = `${edits.length} ${edits.length === 1 ? "change" : "changes"}`;
  const where = pages[0] === "/" ? "the home page" : pages[0];
  const onPages = pages.length === 1 ? where : `${pages.length} pages`;
  const other = `${docs} other ${docs === 1 ? "detail" : "details"}`;
  const text = pages.length === 0 ? `Edit mode: ${count} on ${other}` : docs === 0 ? `Edit mode: ${count} on ${onPages}` : `Edit mode: ${count} on ${onPages} and ${other}`;
  return text.slice(0, SUMMARY_MAX);
};

/** An emptied optional line is "set to nothing", which removes the key from its file. */
const operationsFor = (edits: Edit[]): unknown[] =>
  edits.map((edit) => {
    const value = edit.value === "" ? null : edit.value;
    if (isPageTarget(edit.page)) return { op: "set", page: edit.page, pointer: edit.pointer, value };
    const doc = parseDocKey(edit.page);
    if (doc?.type === "settings") return { op: "set", settings: doc.name, pointer: edit.pointer, value };
    return { op: "set", item: doc?.type === "item" ? `${doc.kind}/${doc.slug}` : "", pointer: edit.pointer, value };
  });

export function createDrafts(deps: DraftDeps): DraftMethods {
  const { kv, registry } = deps;
  const keyFor = async (owner: Owner): Promise<string> => `editdraft:${await ownerKey(owner.email)}`;

  async function load(owner: Owner): Promise<Draft> {
    return parseDraft(await kv.get(await keyFor(owner), "json"));
  }

  async function write(owner: Owner, draft: Draft): Promise<void> {
    const key = await keyFor(owner);
    if (draft.edits.length === 0 && draft.published === undefined && draft.review === undefined && draft.lastAsk === undefined) await kv.delete(key);
    else await kv.put(key, JSON.stringify(draft), { expirationTtl: DRAFT_TTL });
  }

  async function guarded<T>(work: () => Promise<ToolResult<T>>, onDown: T): Promise<ToolResult<T>> {
    try {
      return await work();
    } catch (caught) {
      if (caught instanceof GitHubError) return fail(GITHUB_DOWN, onDown);
      throw caught;
    }
  }

  /** The problems for any edit whose text moved on the page since it was made (by a chat change, or a change that went live). */
  function staleProblems(snapshot: Snapshot, edits: Edit[], held: Edit[]): string[] {
    const problems: string[] = [];
    for (const edit of edits) {
      // An edit made while a change is publishing starts from that change's text, which the page file only has once it is live.
      const publishing = held.some((h) => h.page === edit.page && h.pointer === edit.pointer && deepEqual(h.value, edit.before));
      // A document must still be one Edit mode changes (a live item, a field it offers): an item archived since is not published.
      if (!isPageTarget(edit.page) && !docEditableFields(edit.page, rootOf(snapshot, edit.page)).some((field) => field.pointer === edit.pointer)) {
        problems.push(`"${edit.label}" on ${whereIs(edit.page)} can't be changed here any more. Use Discard and make your other changes again.`);
        continue;
      }
      if (!publishing && !deepEqual(valueAt(rootOf(snapshot, edit.page), edit.pointer), edit.before)) {
        problems.push(`"${edit.label}" on ${whereIs(edit.page)} has changed since you edited it. Use Discard and make that change again.`);
      }
    }
    return problems;
  }

  /** The draft's caps, then the editor's own build on all of it. The problems in plain words, or null when it is fine. */
  async function problemsWith(owner: Owner, snapshot: Snapshot, edits: Edit[]): Promise<string[] | null> {
    if (edits.length > MAX_OPERATIONS) {
      return [`You have ${MAX_OPERATIONS} unpublished changes, the most one publish can hold. Review and publish these first, then keep going.`];
    }
    if (new Set(edits.map((edit) => edit.page).filter(isPageTarget)).size > MAX_PAGES) {
      return [`One publish can change at most ${MAX_PAGES} pages. Publish these first, then change the next page.`];
    }
    if (edits.length === 0) return null;
    const outcome = await deps.build(summaryFor(edits), operationsFor(edits), owner, snapshot);
    return outcome.ok ? null : outcome.problems;
  }

  async function dropReview(draft: Draft): Promise<void> {
    if (draft.review !== undefined) await deps.discardProposal(draft.review);
    delete draft.review;
  }

  return {
    async editState(owner, path, docKeys = []) {
      return guarded<EditStateData | null>(async () => {
        const draft = await load(owner);
        const [snapshot, listed] = await Promise.all([path === null ? Promise.resolve(null) : deps.readSite(), deps.changes(draft.published?.change)]);
        const changes = listed ?? [];
        const latest = changes[0];
        const blocks: NonNullable<EditStateData["page"]>["blocks"] = [];
        const found = snapshot !== null && typeof path === "string" && PAGE_PATH_RE.test(path) ? livePage(snapshot, path) : null;
        found?.blocks.forEach((block, index) => {
          const fields = fieldsOf(registry, block);
          if (!fields || fields.fields.length === 0) return;
          const content = isObject(block) ? block.content : undefined;
          blocks.push({ index, type: fields.type, fields: fields.fields.map((field) => ({ ...field, value: valueAt(content, field.pointer) })) });
        });
        const docs: EditorDoc[] = [];
        if (snapshot !== null) {
          for (const key of [...new Set(docKeys)].slice(0, MAX_DOC_KEYS)) {
            const doc = rootOf(snapshot, key);
            const fields = docEditableFields(key, doc);
            if (fields.length > 0) docs.push({ key, fields: fields.map((field) => ({ ...field, value: valueAt(doc, field.pointer) })) });
          }
        }
        let publishedDone: EditStateData["publishedDone"] = null;
        if (draft.published && listed !== null) {
          const held = changes.find((entry) => entry.change === draft.published?.change);
          const state = held?.state ?? "unknown";
          if (held === undefined || state === "live" || state === "stopped" || state === "stuck") {
            publishedDone = { change: draft.published.change, state };
            delete draft.published;
            await write(owner, draft);
          }
        }
        const data: EditStateData = {
          ...(path === null ? {} : { page: found ? { path, blocks } : null, docs }),
          draft: { edits: draft.edits, count: draft.edits.length, review: draft.review ?? null, published: draft.published ?? null, lastAsk: draft.lastAsk ? { count: draft.lastAsk.items.length } : null },
          publishedDone,
          change: latest ? { change: latest.change, state: latest.state, title: latest.title } : null,
          undoable: latest !== undefined && latest.state !== "stopped",
          uploadsOn: deps.uploadsOn,
        };
        return { text: "Edit mode state.", data };
      }, null);
    },

    async editSave(owner, input) {
      const { page, pointer, value } = input;
      if (!isTarget(page) || typeof pointer !== "string") return problemsOf(["Say which page and which text to change."]);
      return guarded<EditSaveData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const located = locate(registry, snapshot, page, pointer, value);
        if (!located.ok) return problemsOf([located.problem]);

        const draft = await load(owner);
        const stale = staleProblems(snapshot, draft.edits, draft.published?.edits ?? []);
        if (stale.length > 0) return problemsOf(stale);
        const edits = withEdit(draft.edits, draft.published?.edits ?? [], page, pointer, located);
        const problems = await problemsWith(owner, snapshot, edits);
        if (problems) return problemsOf(problems);
        await dropReview(draft);
        forgetAsk(draft, page, pointer);
        draft.edits = edits;
        await write(owner, draft);
        return { text: `${edits.length} unpublished ${edits.length === 1 ? "change" : "changes"}.`, data: { count: edits.length } };
      }, { problems: [GITHUB_DOWN] });
    },

    async editRevert(owner, input) {
      const draft = await load(owner);
      const edits = draft.edits.filter((edit) => !(edit.page === input.page && edit.pointer === input.pointer));
      const hadAsk = draft.lastAsk !== undefined;
      forgetAsk(draft, input.page, input.pointer);
      if (edits.length !== draft.edits.length || hadAsk !== (draft.lastAsk !== undefined)) {
        await dropReview(draft);
        draft.edits = edits;
        await write(owner, draft);
      }
      return { text: `${edits.length} unpublished ${edits.length === 1 ? "change" : "changes"}.`, data: { count: edits.length } };
    },

    async editApplyAsk(owner, page, items) {
      if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return problemsOf(["Say which page and which text to change."]);
      return guarded<EditApplyData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        const held = draft.published?.edits ?? [];
        const stale = staleProblems(snapshot, draft.edits, held);
        if (stale.length > 0) return problemsOf(stale);
        let edits = draft.edits;
        const touched = new Map<string, { prior: Edit | null; label: string }>();
        for (const item of items) {
          const located = locate(registry, snapshot, page, item.pointer, item.value);
          if (!located.ok) return problemsOf([located.problem]);
          if (!touched.has(item.pointer)) touched.set(item.pointer, { prior: edits.find((edit) => edit.page === page && edit.pointer === item.pointer) ?? null, label: located.field.label });
          edits = withEdit(edits, held, page, item.pointer, located);
        }
        const changed: AskItem[] = [];
        const labels: EditApplyData["changed"] = [];
        for (const [pointer, { prior, label }] of touched) {
          const now = edits.find((edit) => edit.page === page && edit.pointer === pointer);
          if (deepEqual(now?.value, prior?.value)) continue;
          changed.push({ page, pointer, prior });
          labels.push({ pointer, label });
        }
        if (changed.length === 0) return { text: "Nothing needed changing.", data: { count: draft.edits.length, changed: [] } };
        const problems = await problemsWith(owner, snapshot, edits);
        if (problems) return problemsOf(problems);
        await dropReview(draft);
        draft.edits = edits;
        draft.lastAsk = { items: changed };
        await write(owner, draft);
        return { text: `${edits.length} unpublished ${edits.length === 1 ? "change" : "changes"}.`, data: { count: edits.length, changed: labels } };
      }, { problems: [GITHUB_DOWN] });
    },

    async editDropAsk(owner) {
      const draft = await load(owner);
      if (!draft.lastAsk) return fail("There is no ask to take back.", null);
      let edits = draft.edits;
      for (const { page, pointer, prior } of draft.lastAsk.items) {
        const at = edits.findIndex((edit) => edit.page === page && edit.pointer === pointer);
        edits = edits.filter((_, index) => index !== at);
        if (prior !== null) edits.splice(at === -1 ? edits.length : at, 0, prior);
      }
      await dropReview(draft);
      delete draft.lastAsk;
      draft.edits = edits;
      await write(owner, draft);
      return { text: `${edits.length} unpublished ${edits.length === 1 ? "change" : "changes"}.`, data: { count: edits.length } };
    },

    async editDiscard(owner) {
      const draft = await load(owner);
      await dropReview(draft);
      delete draft.lastAsk;
      draft.edits = [];
      await write(owner, draft);
      return { text: "Your unpublished changes were discarded.", data: null };
    },

    async editReview(owner) {
      return guarded<EditReviewData | { problems: string[] } | null>(async () => {
        const draft = await load(owner);
        if (draft.edits.length === 0) return fail(NO_DRAFT, null);
        const snapshot = await deps.readSite();
        const stale = staleProblems(snapshot, draft.edits, draft.published?.edits ?? []);
        if (stale.length > 0) return problemsOf(stale);
        await dropReview(draft);
        await write(owner, draft);
        const summary = summaryFor(draft.edits);
        const outcome = await deps.build(summary, operationsFor(draft.edits), owner, snapshot);
        if (!outcome.ok) return problemsOf(outcome.problems);
        const stored = await outcome.store();
        const data = isObject(stored.data) ? stored.data : {};
        if (stored.isError || typeof data.proposal_id !== "string" || typeof data.change_list !== "string") return fail(stored.text, null);
        draft.review = data.proposal_id;
        await write(owner, draft);
        return { text: stored.text, data: { proposal: data.proposal_id, changeList: data.change_list, summary } };
      }, null);
    },

    async editPublished(owner, proposalId, change) {
      const draft = await load(owner);
      if (draft.review !== proposalId) return;
      draft.published = { change, edits: draft.edits };
      draft.edits = [];
      delete draft.lastAsk;
      delete draft.review;
      await write(owner, draft);
    },
  };
}
