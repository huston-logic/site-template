// Edit mode's drafts (design E5 and E6): the owner's unpublished edits, kept in KV between taps and devices. A draft is a
// list of edits, never a proposal: each save runs the editor's own build (the same operations, validator and change list as
// the chat tools) and stores nothing but the draft. Review stores an ordinary proposal; publishing goes through the editor.
import { IMAGE_FOCUS, PAGE_PATH_RE, type AnyBlockDefinition } from "../../../src/blocks/schema.ts";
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
  page: string;
  /** The full pointer on the page file: /blocks/<n>/content<field>. */
  pointer: string;
  value: unknown;
  before: unknown;
  label: string;
}

interface Draft {
  edits: Edit[];
  review?: string;
  published?: { change: number; edits: Edit[] };
}

export type EditorField = EditableField & { value: unknown };

export interface EditStateData {
  /** The page's editable fields; null when there is no live page file there; absent from a status answer, which never reads the site. */
  page?: { path: string; blocks: { index: number; type: string; fields: EditorField[] }[] } | null;
  draft: { edits: Edit[]; count: number; review: string | null; published: { change: number; edits: Edit[] } | null };
  /** Set once, when a published change reaches live, stopped or stuck and its edits stop being shown as publishing. */
  publishedDone: { change: number; state: string } | null;
  change: { change: number; state: string; title: string } | null;
  undoable: boolean;
  uploadsOn: boolean;
}

export interface EditSaveData {
  count: number;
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
  editState(owner: Owner, path: string | null): Promise<ToolResult<EditStateData | null>>;
  editSave(owner: Owner, input: { page: unknown; pointer: unknown; value: unknown }): Promise<ToolResult<EditSaveData | { problems: string[] } | null>>;
  editRevert(owner: Owner, input: { page: unknown; pointer: unknown }): Promise<ToolResult<EditSaveData | null>>;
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
  return draft;
}

/** The live page file's value at a full pointer, and which block it sits in. */
function livePage(snapshot: Snapshot, path: string): { blocks: unknown[] } | null {
  const page = snapshot.pages.get(path);
  if (!isObject(page) || page.status !== "live" || !Array.isArray(page.blocks)) return null;
  return { blocks: page.blocks };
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
    return typeof value === "string" ? { ok: true, value } : { ok: false, problem: `"${field.label}" takes text.` };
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

const summaryFor = (edits: Edit[]): string => {
  const pages = [...new Set(edits.map((edit) => edit.page))];
  const count = `${edits.length} ${edits.length === 1 ? "change" : "changes"}`;
  const where = pages[0] === "/" ? "the home page" : pages[0];
  const text = pages.length === 1 ? `Edit mode: ${count} on ${where}` : `Edit mode: ${count} on ${pages.length} pages`;
  return text.slice(0, SUMMARY_MAX);
};

const operationsFor = (edits: Edit[]): unknown[] => edits.map((edit) => ({ op: "set", page: edit.page, pointer: edit.pointer, value: edit.value }));

export function createDrafts(deps: DraftDeps): DraftMethods {
  const { kv, registry } = deps;
  const keyFor = async (owner: Owner): Promise<string> => `editdraft:${await ownerKey(owner.email)}`;

  async function load(owner: Owner): Promise<Draft> {
    return parseDraft(await kv.get(await keyFor(owner), "json"));
  }

  async function write(owner: Owner, draft: Draft): Promise<void> {
    const key = await keyFor(owner);
    if (draft.edits.length === 0 && draft.published === undefined && draft.review === undefined) await kv.delete(key);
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
      if (!publishing && !deepEqual(valueAt(snapshot.pages.get(edit.page), edit.pointer), edit.before)) {
        problems.push(`"${edit.label}" on ${edit.page} has changed since you edited it. Use Discard and make that change again.`);
      }
    }
    return problems;
  }

  async function dropReview(draft: Draft): Promise<void> {
    if (draft.review !== undefined) await deps.discardProposal(draft.review);
    delete draft.review;
  }

  return {
    async editState(owner, path) {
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
          ...(path === null ? {} : { page: found ? { path, blocks } : null }),
          draft: { edits: draft.edits, count: draft.edits.length, review: draft.review ?? null, published: draft.published ?? null },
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
      if (typeof page !== "string" || !PAGE_PATH_RE.test(page) || typeof pointer !== "string") return problemsOf(["Say which page and which text to change."]);
      return guarded<EditSaveData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const live = livePage(snapshot, page);
        const match = POINTER_RE.exec(pointer);
        if (!live || !match) return problemsOf(["That part of the page can't be changed here. Ask your AI app instead."]);
        const block = live.blocks[Number(match[1])];
        const field = fieldsOf(registry, block)?.fields.find((entry) => entry.pointer === match[2]);
        if (!field) return problemsOf(["That part of the page can't be changed here. Ask your AI app instead."]);
        const current = valueAt(snapshot.pages.get(page), pointer);
        const shaped = checkShape(field, value, current);
        if (!shaped.ok) return problemsOf([shaped.problem]);

        const draft = await load(owner);
        const existing = draft.edits.find((edit) => edit.page === page && edit.pointer === pointer);
        const held = draft.published?.edits ?? [];
        const stale = staleProblems(snapshot, draft.edits, held);
        if (stale.length > 0) return problemsOf(stale);
        const publishing = held.find((h) => h.page === page && h.pointer === pointer);
        const before = existing ? existing.before : publishing ? publishing.value : current;
        const edits = draft.edits.filter((edit) => edit !== existing);
        if (!deepEqual(shaped.value, before)) {
          const edit: Edit = { page, pointer, value: shaped.value, before, label: field.label };
          if (existing) edits.splice(draft.edits.indexOf(existing), 0, edit);
          else edits.push(edit);
        }
        if (edits.length > MAX_OPERATIONS) {
          return problemsOf([`You have ${MAX_OPERATIONS} unpublished changes, the most one publish can hold. Review and publish these first, then keep going.`]);
        }
        if (new Set(edits.map((edit) => edit.page)).size > MAX_PAGES) {
          return problemsOf([`One publish can change at most ${MAX_PAGES} pages. Publish these first, then change the next page.`]);
        }
        if (edits.length > 0) {
          const outcome = await deps.build(summaryFor(edits), operationsFor(edits), owner, snapshot);
          if (!outcome.ok) return problemsOf(outcome.problems);
        }
        await dropReview(draft);
        draft.edits = edits;
        await write(owner, draft);
        return { text: `${edits.length} unpublished ${edits.length === 1 ? "change" : "changes"}.`, data: { count: edits.length } };
      }, { problems: [GITHUB_DOWN] });
    },

    async editRevert(owner, input) {
      const draft = await load(owner);
      const edits = draft.edits.filter((edit) => !(edit.page === input.page && edit.pointer === input.pointer));
      if (edits.length !== draft.edits.length) {
        await dropReview(draft);
        draft.edits = edits;
        await write(owner, draft);
      }
      return { text: `${edits.length} unpublished ${edits.length === 1 ? "change" : "changes"}.`, data: { count: edits.length } };
    },

    async editDiscard(owner) {
      const draft = await load(owner);
      await dropReview(draft);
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
      delete draft.review;
      await write(owner, draft);
    },
  };
}
