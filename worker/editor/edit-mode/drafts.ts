// Edit mode's drafts (design E5 and E6): the owner's unpublished edits, kept in KV between taps and devices. A draft is a
// list of edits, never a proposal: each save runs the editor's own build (the same operations, validator and change list as
// the chat tools) and stores nothing but the draft. Review stores an ordinary proposal; publishing goes through the editor.
import { CANT, NO_REVIEW_COPY, bentLine, designLine, designThatHolds, fewLine, itemsFullLine, publishLine, type LimitName } from "../../../src/edit-mode/limits.ts";
import { ACTION_STYLES, IMAGE_FOCUS, PAGE_PATH_RE, designsBeside, looksOf, unheld, type AnyBlockDefinition, type BodyPart, fileForPath } from "../../../src/blocks/schema.ts";
import { askStepLabel, stepSentence } from "../../../src/edit-mode/step-words.ts";
import { CONTACT_PATH } from "../../../src/blocks/schema.ts";
import { MENU_LABEL_MAX, seoKey, vagueLinkProblem, validateFields } from "../../../src/blocks/validate.ts";
import { aiFacts, aiVoice } from "../../../src/edit-mode/ai-context.ts";
import { blocksShowHours, businessState, drawsHours, googleProfile, type BusinessState } from "../../../src/edit-mode/business-state.ts";
import { quickJobs, quickOrder, siteViewOf, type QuickJob } from "../../../src/edit-mode/capabilities.ts";
import { BUSINESS_KEY, NOTICE_KEY, PRICING_KEY, VOICE_KEY } from "../../../src/edit-mode/doc-keys.ts";
import { isAnnouncementDay, isAnnouncementWords, onItsOwn, partLine, partsOf, takenBack } from "../../../src/edit-mode/day-off.ts";
import { MAX_DOC_KEYS, PRICING_LABELS, PRICING_PIECE_RE, PRICING_POINTERS, docEditableFields, docFieldsAndBody, parseDocKey, pieceWholeField, type EditableBody } from "../../../src/edit-mode/doc-fields.ts";
import { makeCtx } from "../change-list.ts";
import { newPostLinks, ownerBodyChanges } from "../change-list-documents.ts";
import { bodyProblems, sameBody } from "../../../src/edit-mode/post-body.ts";
import { collectionFor } from "../../../src/collections/definitions.ts";
import { SERVICE_AREA_MAX, checkAddress, checkHours, checkSocial } from "../../../src/settings/business-facts.ts";
import { tidyAddress, tidySocial } from "../../../src/settings/tidy-address.ts";
import { movedEnd, whenWords } from "../../../src/blocks/event-time.ts";
import { blockFields, valueAt, type EditableDate, type EditableDocField, type EditableField, type EditableText } from "../../../src/edit-mode/fields.ts";
import { ALL_MARKS, markProblems, plainText, tokenize, visibleLength } from "../../../src/lib/marks.ts";
import { buttonGoes, byItsWords, AREAS, EMPTY_LINE, OWN_BUTTON_FULL, UNFIT, aThing, changeName, endsNote, endsRow, isEnding, itemWords, neededButton, partHeading, partOfPage, placeName, thisThing, tooLong, type OwnerNames } from "../../../src/edit-mode/owner-words.ts";
import { closureName, closureNotice, currentSpecialHours, isDay, shortDate, specialHoursChanges, specialHoursProblems, withSpecialHours, type SpecialHours } from "../../../src/settings/special-hours.ts";
import { pathFromName, pickable } from "../../../src/edit-mode/sections.ts";
import { holdsOf, type Holds } from "./ask/instead.ts";
import { exampleSentences, sectionNeeds, sectionTakes, type Need, type Resolved, type Take } from "./ask/new-words.ts";
import { uploadUsage } from "./upload-usage.ts";
import { ADD_MORE, filesFull, itemsThatFit, NEW_FILES_PER_PUBLISH, newFiles, overFiles, TAKE_BACK_FIRST, twiceWhy } from "./files-cap.ts";
import { CONSENT_WHY, END_TOO_SOON, ITEM_LINK, ITEM_WORD, PICK_DAY, TESTIMONIAL_WHY, addFormFor, changedItem, copyItem, formValuesOf, isDayAndTime, linkProblem, newItemFor, type AddField, type NewItem } from "../../../src/edit-mode/item-forms.ts";
import { countItemChanges, isAdded, isStatusChange, itemOperations, parseItemKey, parseItems, type Items } from "./items.ts";
import { amountStep, catalogSettingsOf, checkAvailable, checkFilters, checkOptions, checkPhotos, checkPrice, checkPricingPart, groupIdsOf, newPieceFor, pricingOf, visitorPrice } from "./catalog-pieces.ts";
import { BASE_PIECES_MAX, planPriceChange, type AskCatalog, type PriceChange, type PricePiece } from "./price-change.ts";
import { plainProblems, type PlainNames } from "../../../src/catalog/plain-problems.ts";
import type { PriceItem } from "../../../src/catalog/schema.ts";
import { priceImpact, type Impact, type ImpactItem } from "../price-impact.ts";
import { SLUG_RE } from "../../../src/collections/schema.ts";
import { MAX_ITEM_OPTIONS, type CatalogSettings, type PricingTable } from "../../../src/catalog/schema.ts";
import { DEFAULT_PHOTO_BYTES, FONT_VARS, approvedSwatches, fontOptions, judgeSwatch, listPages, logoRulesState, otherSwatches, withColor, type FontOptions, type LogoRulesState, type PageEntry, type Swatch } from "../../../src/edit-mode/site-view.ts";
import { LOGO_ALT_MAX, LOGO_WORDS, logoProblem } from "../../../src/edit-mode/logo-rules.ts";
import { BRAND_FIXED_MESSAGE } from "../../../src/settings/brand-fixed.ts";
import { sectionIsOut } from "../../../src/blocks/sequence.ts";
import { MENU, MENU_LABEL, MENU_ORDER, MENU_WORDS, headerIsOver, isMenuPointer, isSpotEdit, menuInOrder, menuOf, moveOrder, newMenuEntry, type MenuEntry } from "./places.ts";
import { anchorsOn, newAnchor, spotsOf, withSpot, type PageLike, type Spot } from "../../../src/edit-mode/spots.ts";
import { MENU_FIXED_MESSAGE } from "../../../src/settings/menu-fixed.ts";
import { exampleWarnings, nameOnlyWarning, type AddedLine } from "../../../src/pristine/example.ts";
import { tidyWords, wordsWarnings, type WordsWarning } from "../../../src/pristine/words.ts";
import { CURATED_FONTS, type FontRole } from "../../../src/brand/fonts.ts";
import { colorUses } from "../../../src/brand/color-uses.ts";
import { LOOK_PAIRINGS, looksFor, lookNow, type LookView } from "../../../src/edit-mode/looks.ts";
import type { Palette } from "../../../src/brand/contrast-pairs.ts";
import { log } from "../../env.ts";
import { GitHubError } from "../github.ts";
import { LOOK_AGAIN, STOPPED_TOLD, STOPPED_UNTOLD, TAKEN_BACK, TAKEN_BACK_NEUTRAL, TAKEN_BACK_OWN, WAITING_LINE } from "../words.ts";
import { isObject } from "../json.ts";
import { MAX_ITEMS, MAX_OPERATIONS, MAX_PAGES, deepEqual, itemsNamed } from "../operations.ts";
import { RULE_WORDS, linkRefusal, ruleRefusal, type RuleSite } from "./own-rules.ts";
import type { SeoEntry } from "../../../src/blocks/validate.ts";
import { EVERY_PAGE_NOTE, shownAt, showsWhere, type ShownAt, type ShowsWhere } from "../../../src/edit-mode/shows-where.ts";
import { mustKeep } from "../../../src/edit-mode/sections.ts";
import { ownerKey } from "../owner-id.ts";
import { RETRY_MS, TICK_MS, moments } from "../../../src/timed/moments.ts";
import { NUDGE_SITE_KEY, withPhotoDay, type NudgeSite } from "./nudges.ts";
import type { Snapshot } from "../site-reader.ts";
import { GITHUB_DOWN, type ChangeView, type Owner, type ToolResult } from "../types.ts";
import { madeBefore, type About, type AskMarks, type AskSave, type LandedAsk, type LandedStep } from "./ask/about.ts";
import { factsOf, parseSent, SENT_MAX, type SentFacts, type SentRequest } from "./again.ts";
import { byItsPlace, called, entryCalled, itemNamed, partNames, whichOf } from "../../../src/edit-mode/thing-names.ts";
import { emptyHistory, gaveWay, lowerFirst, nextLabels, parseHistory, parseStamps, parseTop, quote, topOf, trimmedHistory, upperFirst, wasWords, HISTORY_CAP, type ChangeRow, type History, type HistoryLabels, type HistoryStep, type HistoryTop } from "./history.ts";
import {
  applyLayoutAction,
  countChanges,
  editIsLive,
  foldedContent,
  foldSection,
  setPointer,
  entryViews,
  isNatural,
  isNewEntry,
  keyOf,
  KEY_RE,
  movedFrom,
  naturalEntries,
  newId,
  newBlockPointer,
  pagesOf,
  has,
  own,
  parseBases,
  parseLayouts,
  parseNewPages,
  standsFor,
  structuralOperations,
  type Bases,
  type EntryView,
  type LayoutAction,
  type LayoutContext,
  type LayoutEntry,
  type Layouts,
  type NewEntry,
  type NewPages,
} from "./layout.ts";
import {
  addedFields,
  addedGroups,
  applyListAction,
  countListChanges,
  firstWords,
  itemSays,
  foldedItem,
  hasAdded,
  isAddedItemPointer,
  itemPointer,
  LIST_POINTER_RE,
  listDraftFor,
  listEditIsLive,
  listKey,
  parseListKey,
  listOperations,
  listSpecs,
  listViews,
  listAfter,
  wholeItems,
  specNow,
  parseLists,
  shownItems,
  type ListAction,
  type ListDraft,
  type ShownItem,
  type SectionRef,
  type ListSpec,
  type ListView,
  type Lists,
  BUTTON_LIST,
  BATCH_MAX,
  designNow,
  isButtonRow,
  listsNow,
  liveListOf,
  showing,
  movedCount,
} from "./lists.ts";

const DRAFT_TTL = 2_592_000;
/** How many of the newest asks the draft remembers: a reply can be lost while other screens go on asking. */
const ASKED_MAX = 6;
const POINTER_RE = /^\/blocks\/(0|[1-9][0-9]*)\/content(\/.*)$/;
const NAME_MAX = 60;
const PUBLISHING = "Wait until your last publish is live, then change the sections.";
/** The made-up example a kind ships with (src/content/collections/<kind>/example.json): never something the owner took out. */
const isShippedExample = (key: string): boolean => key.endsWith("/example");
const NEW_BUTTON_LINK_RE = /^\/blocks\/\d+\/content\/buttons\/@[1-9][0-9]*\/action\/href$/;
const SPOT_ON_ITS_WAY = "Wait until your last publish is live, then send the link to that spot.";
/** Why adding, moving and removing wait: a change is going live, or it was stopped before it got there. */
const publishingWhy = (draft: Draft): string => (draft.published?.stuck === true ? WAITING_LINE : PUBLISHING);
const UPLOAD_SRC_RE = /^upload:[a-z0-9]{8}$/;
/** Every upload named anywhere in a piece of JSON. */
const UPLOAD_SRCS_RE = /upload:[a-z0-9]{8}/g;
const SUMMARY_MAX = 100;

export interface Edit {
  /** The target: a page path, or a document key (`item:<kind>/<slug>`, `settings:business`). */
  page: string;
  /** On a page, the full pointer on the page file (/blocks/<n>/content<field>); on a document, the document's own pointer (/title). */
  pointer: string;
  value: unknown;
  before: unknown;
  /** What the owner reads for the thing that changed ("Headline", "Question 2, answer"). */
  label: string;
  /** Only on the announcement's last day, when it was set by the save that set the words (a closure's day, or a passed day cleared): taking the words back takes it back too. `own` is the last day the owner had set alone before that, which then returns. */
  withWords?: { own: { value: unknown } | null };
  /** Only on the announcement's words, when a closure put them over an announcement with a link: that link is about the old words, so it goes with them, and taking the words back brings it back. */
  dropsLink?: true;
  /** Only on the announcement's words and last day, when they were saved with a day off: they are parts of that change (src/edit-mode/day-off.ts). */
  withHours?: true;
}

/** One pointer the last ask touched, with the edit it replaced (null when the draft had none there). */
interface AskItem {
  page: string;
  pointer: string;
  prior: Edit | null;
}

/** What a structural ask replaced: the page's layout (and its base) as it was before, null when the page had none. */
interface AskLayout {
  page: string;
  entries: LayoutEntry[] | null;
  base: string[] | null;
}

/** The look being tried (build 8, L3): the brand color and font edits it replaced, and the look before it (one level only). */
interface LookRecord {
  id: string;
  name: string;
  before: Edit[];
  prior: LookRecord | null;
}

interface Draft {
  edits: Edit[];
  /** Per page, its blocks in draft order (design S3). */
  layouts: Layouts;
  /** Per page with a layout, the block types the live page had when the layout started. */
  base: Bases;
  /** Pages the owner is making, by path (design S4); their sections are in `layouts`. */
  pages: NewPages;
  /** Items added to and taken out of lists inside sections that are on a live page (build 6, PR 2). */
  lists: Lists;
  /** Collection items the owner added or took out (build 9, T1). */
  items: Items;
  review?: string;
  published?: { change: number; edits: Edit[]; /** It was stopped before it went live (build 13, 4.4). */ stuck?: true };
  /** The last ask box answer's edits (and layout), so "Take back the AI's last change" can put things back. Cleared by a discard or a publish. */
  lastAsk?: { items: AskItem[]; layout?: AskLayout; /** A plan (build 9): one history step, named by its time; Take back the AI's last change undoes that step. */ plan?: { step: string; count: number } };
  /** The look being tried, when the owner tried one and has not changed a brand color or font by hand since. */
  look?: LookRecord;
  /** Undo and Redo (build 9, F1): the words and stamp of the newest step each way. The steps themselves are under their own key (`edithist:`), so a state read never parses them. Cleared by a discard or a publish. */
  top?: HistoryTop;
  /** When each row of the change list was last made, by row id (build 9, F2), so the list shows the newest first. */
  stamps?: Record<string, number>;
  /** The last requests that changed this draft, so one sent again is answered and not made twice (again.ts). No step of Undo holds it, and a discard or a publish leaves it. */
  sent?: SentRequest[];
  /** The newest asks whose change this draft took, oldest first, each saved in the same write as its change. Undo and publishing leave them; a discard clears them. */
  asked?: LandedAsk[];
  /** The newest step the history dropped for room, or let go with all the others: its change still stands. No step of Undo holds it. */
  trimmed?: string;
  /** When it was last published, as the stamps of the steps are written. */
  publishedAt?: string;
}

/** One thing worth a line about the draft's words: where it is, what the owner calls it, the words, and the warning. */
export type DraftWord = { page: string; pointer: string; word: string; text: string } & (WordsWarning | { id: "example" | "name-only"; line: string });

/** Words the draft holds; `fixable` says whether the draft route can take new ones at this place. */
type Worded = { page: string; pointer: string; word: string; text: string; fixable: boolean };

/** Where a button of a new section goes and its look, for its words' field. */
function buttonParts(content: unknown, pointer: string): { href?: string; style?: string } {
  const action = pointer.endsWith("/label") ? valueAt(content, pointer.slice(0, -"/label".length)) : undefined;
  if (!isObject(action)) return {};
  return { ...(typeof action.href === "string" ? { href: action.href } : {}), ...(typeof action.style === "string" ? { style: action.style } : {}) };
}

/** Pointers whose text is an address or a choice, never words to read. */
const NOT_WORDS_RE = /\/(href|style|variant|url|serviceArea|anchor|menu)$|^\/menu\/order$/;

/** Every piece of text the draft would put on the site: the words changed, and what new sections and items hold. */
function draftWords(registry: readonly AnyBlockDefinition[], draft: Draft): Worded[] {
  const found: Worded[] = [];
  const add = (page: string, pointer: string, word: string, text: unknown, fixable = true): void => {
    if (typeof text === "string" && text !== "" && !NOT_WORDS_RE.test(pointer)) found.push({ page, pointer, word, text, fixable });
  };
  for (const edit of draft.edits) {
    // The brand, the voice and the prices hold nothing a visitor reads as words; a new section's edits are read with the section.
    if (edit.page === BRAND_TARGET || edit.page === VOICE_KEY || edit.page === PRICING_KEY || newBlockPointer(edit.pointer) !== null || !isLive(edit, draft)) continue;
    // The whole address is one edit of several lines.
    if (Array.isArray(edit.value)) {
      if (edit.pointer === "/address") for (const line of edit.value) add(edit.page, edit.pointer, edit.label, line, false);
    } else add(edit.page, edit.pointer, edit.label, edit.value);
  }
  for (const [page, entries] of Object.entries(draft.layouts)) {
    for (const entry of entries) {
      if (!isNewEntry(entry) || entry.removed === true) continue;
      const content = foldedContent(entry, page, draft.edits);
      for (const field of fieldsOf(registry, { type: entry.type, content })?.fields ?? []) {
        if (field.kind === "text") add(page, `/blocks/@${entry.id}/content${field.pointer}`, field.word ?? "Words", valueAt(content, field.pointer));
      }
    }
  }
  for (const [key, entry] of Object.entries(draft.items)) {
    if (!isAdded(entry)) continue;
    const page = `item:${key}`;
    for (const field of docEditableFields(page, entry.added)) {
      // Only a new catalog piece takes changes before it is published.
      if (field.kind === "text") add(page, field.pointer, field.word ?? "Words", valueAt(entry.added, field.pointer), isCatalogKey(page));
    }
  }
  return found;
}

/** The words of a design's example that still stand in a section, an item or a page the draft adds: one row for each added part. */
function draftExamples(registry: readonly AnyBlockDefinition[], draft: Draft): DraftWord[] {
  const found: DraftWord[] = [];
  const exampleOf = (definition: AnyBlockDefinition) =>
    blockFields(definition.type, definition.fields, definition.example).map((field) => ({ pointer: field.pointer, value: valueAt(definition.example, field.pointer) }));
  const lines = (fields: readonly (EditableField & OwnerNames)[], prefix: string, valueOf: (pointer: string) => unknown): AddedLine[] =>
    fields.flatMap((field) => {
      const text = field.kind === "text" ? valueOf(field.pointer) : undefined;
      return typeof text === "string" ? [{ pointer: `${prefix}${field.pointer}`, word: field.word, text }] : [];
    });
  for (const [page, entries] of Object.entries(draft.layouts)) {
    for (const entry of entries) {
      const definition = isNewEntry(entry) && entry.removed !== true ? registry.find((item) => item.type === entry.type) : undefined;
      if (!definition || !isNewEntry(entry)) continue;
      const content = foldedContent(entry, page, draft.edits);
      const at = `/blocks/@${entry.id}/content`;
      const words = lines(blockFields(entry.type, definition.fields, content), "", (pointer) => valueAt(content, pointer));
      found.push(...exampleWarnings(words, exampleOf(definition)).map((warning) => ({ page, ...warning, pointer: `${at}${warning.pointer}` })));
    }
  }
  for (const [page, lists] of Object.entries(draft.lists)) {
    const gone = new Set((own(draft.layouts, page) ?? []).flatMap((entry) => (entry.removed === true && "from" in entry ? [entry.from] : [])));
    for (const [key, list] of Object.entries(lists)) {
      const named = parseListKey(key);
      if (named === null || gone.has(named.block)) continue;
      for (const item of list.added) {
        const content = foldedItem(item, page, named.block, named.pointer, draft.edits);
        // The draft does not hold the section's type: an example's sentence names its design by itself.
        for (const definition of registry) {
          const spec = listSpecs(definition).find((entry) => entry.pointer === named.pointer);
          if (!spec) continue;
          const prefix = `${named.pointer}/@${item.id}`;
          const words = lines(addedFields(spec, item.id, 1, content), "", (pointer) => valueAt(content, pointer.slice(prefix.length)));
          const warned = exampleWarnings(words, exampleOf(definition));
          if (warned.length === 0) continue;
          found.push(...warned.map((warning) => ({ page, ...warning, pointer: `/blocks/${named.block}/content${warning.pointer}` })));
          break;
        }
      }
    }
  }
  return found;
}

/** The pages the draft makes that hold only their name. A page on the site is never judged. */
function emptyPages(registry: readonly AnyBlockDefinition[], draft: Draft): DraftWord[] {
  return Object.entries(draft.pages).flatMap(([page, info]) => {
    const parts = (own(draft.layouts, page) ?? []).filter(isNewEntry).filter((entry) => entry.removed !== true);
    const held = parts.map((entry) => {
      const content = foldedContent(entry, page, draft.edits);
      return (fieldsOf(registry, { type: entry.type, content })?.fields ?? []).filter((field) => ![undefined, null, ""].includes(valueAt(content, field.pointer) as string | null | undefined)).length;
    });
    const warning = nameOnlyWarning(held);
    return warning === null ? [] : [{ page, pointer: parts[0] ? `/blocks/@${parts[0].id}/content/title` : "/title", word: "Page", text: info.name, ...warning }];
  });
}

/** `label` is the definition's own name, for the AI; `word` (and `row` inside a list) is what the owner reads. */
export type EditorField = EditableField & Partial<OwnerNames> & { value: unknown; /** A button of a section the owner added: where it goes and its look, which the drawn example does not know. */ href?: string; style?: string };

/** A document's editable fields (state answer): see src/edit-mode/doc-fields.ts. */
export interface EditorDoc {
  key: string;
  fields: (EditableDocField & { value: unknown })[];
  /** A video's or an episode's address (build 9, T2): the screen that changes it checks the address on the embed allowlist. */
  link?: { pointer: string; label: string; kind: "video" | "audio"; value: string; max: number };
  /** A post's body (build 12): the whole list of parts as the site has it, changed whole at `/body` on the screen of its own. */
  body?: EditableBody & { value: unknown };
  /** A catalog piece with the draft applied (catalog editing): the fields that are not words, for the Piece screen. */
  piece?: { status: "live" | "draft" | "archived"; available: boolean; photos: unknown[]; filters: Record<string, unknown>; price: unknown; shown: string; options: string[]; priced: string[] };
}

/** A section that shows a collection (build 9, T1): what the New screen offers there. */
export interface CollectionView {
  /** The page-file index of the section, or "@id" for a section the owner added. */
  block: number | string;
  kind: string;
  /** The owner's word for one item ("team member"). */
  word: string;
  canAdd: boolean;
  /** Why an item can't be added here, in plain words. */
  why?: string;
  /** The items of this kind the draft takes out ("<kind>/<slug>"), so the page can offer Take back and not their words. */
  out: string[];
  /** The short form (empty when nothing can be added). */
  fields: AddField[];
  /** Items taken out in an earlier publish, which can be put back. */
  takenOut: { key: string; name: string }[];
}

/** An item the owner added in this draft and has not published, with the answers that fill its form again. */
export interface AddedItemView {
  /** "<kind>/<slug>": what `change-doc` and `remove-doc` name it by. */
  key: string;
  kind: string;
  /** The owner's word for one item ("team member"). */
  word: string;
  name: string;
  values: Record<string, string>;
  /** A post's whole body and photo (build 12): the post screen opens with them, and the short answers above hold only its first words. */
  post?: { body: unknown; image: unknown };
  /** The photo an ask brought to a new person. */
  photo?: unknown;
}

/** A page's sections as the owner sees them (design S8). */
export interface LayoutView {
  page: string;
  isNew: boolean;
  entries: EntryView[];
}

/** What the Style screen shows (build 6, D3). `palette` is every color token after the draft's edits, as the operation would leave it. */
export interface BrandState {
  fixed: boolean;
  colors: { brand: string; accent: string };
  palette: Record<string, string>;
  fonts: Record<FontRole, string>;
  fontOptions: FontOptions;
  /** The CSS variable each font role sets, so the editor can show a picked font at once. */
  fontVars: Record<FontRole, string>;
  /** The logo after the draft; the size is there when the upload's record gives it. */
  logo: { src: string; alt: string; width?: number; height?: number } | null;
  logoRules: LogoRulesState;
  /** The published color first, then the brand file's approved colors, each judged against the draft's palette. */
  approved: { brand: Swatch[]; accent: Swatch[] };
  /** The fixed swatches that are not approved, judged the same way. */
  swatches: { brand: Swatch[]; accent: Swatch[] };
  /** The looks the owner can try (judged against the published palette, which the operations start from); null on a fixed brand. */
  looks: { now: LookView; offers: LookView[] } | null;
  /** The look being tried, if any. */
  look: { id: string; name: string } | null;
}

/** What a button can go to besides a page (build 13). */
export interface LinkTargets {
  spots: Spot[];
  files: { href: string; name: string }[];
  booking: boolean;
  /** The demo's address where try-it mode is on. */
  demo: string | false;
}

/** A page on the Menu screen: whether it is in the menu, and whether it can move earlier or later there. */
export interface MenuPage {
  path: string;
  name: string;
  inMenu: boolean;
  earlier: boolean;
  later: boolean;
}

/** The places a draft fills of those one publish has for new photos and files; `why` says why a photo in it takes two, when one does. */
export type FilesHeld = { held: number; max: number; why?: string };

export interface EditStateData {
  linkTo?: LinkTargets;
  /** The sections of this page that take no buttons of their own, each with why. */
  noButtons?: { block: SectionRef; reason: string }[];
  /** Null where the menu is fixed. */
  menuPages?: MenuPage[] | null;
  /** The page's editable fields; null when there is no live page file there; absent from a status answer, which never reads the site. A new block's index is "@<id>". For a draft new page, the page's own new blocks. */
  page?: { path: string; blocks: { index: number | string; type: string; fields: EditorField[] }[] } | null;
  /** The page's sections in draft order; null when it has no live page file and is not a draft new page. Absent from a status answer. */
  layout?: LayoutView | null;
  /** Set when the path asked is a draft new page. */
  newPage?: { path: string; name: string; title: string; description: string; menu: boolean } | null;
  /** Every draft new page. */
  newPages: { path: string; name: string }[];
  /** Every live page file (name: its menu label, else its title), menu order first, then by path. Absent from a status answer. */
  pages?: { path: string; name: string }[];
  /** Each page the menu links to, with its published name there; empty when the site's menu is code. Absent from a status answer. */
  menu?: { path: string; label: string }[];
  /** A live page's search title, search description and menu name (draft values applied); null for a draft new page or a path with no page. Absent from a status answer. */
  meta?: { fields: EditorField[] } | null;
  /** The lists of objects in the live page's sections (questions, steps, photos) with the draft's items added and taken out; absent from a status answer, empty without a live page. */
  lists?: ListView[];
  /** The collections the live page's sections show, with what the New screen offers in each (build 9, T1). */
  collections?: CollectionView[];
  /** The collection items added in this draft (not catalog pieces, which have a screen of their own). Absent from a status answer. */
  items?: AddedItemView[];
  /** The owner's upload inbox, newest first; null while uploads are off or cannot be read. Absent from a status answer. */
  uploads?: StateUpload[] | null;
  /** The new uploaded files the draft would add to the site, and the most one publish carries. */
  files: FilesHeld;
  /** The brand with the draft's brand edits applied. Absent from a status answer; null when the site's brand file cannot be read. */
  brand?: BrandState | null;
  /** The documents asked for with `docs`, only those that are live and have editable fields, and always the announcement (`settings:notice`, empty or not) on a page that can be edited; absent from a status answer. */
  docs?: EditorDoc[];
  /** The business facts and the voice with the draft applied (build 8, V2 and V3). Absent from a status answer. */
  business?: BusinessState;
  /** Quick changes (build 12, 8.1): the jobs this site can do, in the order to show them. Absent from a status answer. */
  jobs?: QuickJob[];
  /** Whether a live page shows the opening hours, with the draft applied (build 12, 6.2): where none does, a closure is always announced too. Absent from a status answer. */
  showsHours?: boolean;
  /** Where the owner updates the same hours on Google (build 12, 6.5). Absent from a status answer. */
  google?: string;
  /** `auto`: a thing with a last day comes off the site on its own (`timed.rebuild` is on and the deploy hook is set); else at the next publish. */
  timed: { auto: boolean };
  /** The date it is for the business (YYYY-MM-DD in its time zone), so a day picked or typed in the editor means the same day here. */
  today: string;
  draft: { edits: Edit[]; count: number; review: string | null; published: { change: number; edits: Edit[]; stuck?: true } | null; lastAsk: { count: number } | null; changes?: ChangeRow[] };
  /** What Undo and Redo would do now, in plain words (build 9, F1); null when there is nothing to undo or redo. */
  history: HistoryLabels;
  /**
   * Set once, when a published change is done with: live, or closed before it got there. `restored` says its changes are back in
   * the draft, and `line` is then what the owner reads. A stopped change that could still go live is not done with.
   */
  publishedDone: { change: number; state: string; line?: string; restored?: true } | null;
  /**
   * The newest change. While it is stopped, `line` is what the owner reads and `waiting` why sections cannot change. Once someone else
   * closed it, `line` says so, and `restored` that its changes are in this owner's draft again (a second window learns it here).
   */
  change: { change: number; state: string; title: string; line?: string; waiting?: string; restored?: true } | null;
  undoable: boolean;
  uploadsOn: boolean;
  /** The site's menu is fixed (`fixedMenu`): the new page form leaves out "Show it in the menu". */
  fixedMenu: boolean;
  /** What this site lets the owner do beyond the rest: `reviews`, adding a customer's review. */
  can: { reviews: boolean };
}

/** One upload as the Files screen needs it. */
export interface StateUpload {
  id: string;
  name: string;
  kind: "photo" | "pdf";
  onSite?: boolean;
  /** The names of the pages that show it, live or in the draft; empty when it is not used yet (state answer only). */
  usedOn?: string[];
  /** A photo's description (its alt text) where it is used (state answer only). */
  description?: string;
  /** A photo's size in pixels, when its record has one (the logo rules judge it). */
  width?: number;
  height?: number;
}

/** The uploads with where each is used (live pages and the draft) and its description, for the Files screen. */
function withUsage(uploads: StateUpload[] | null, snapshot: Snapshot, draft: Draft): StateUpload[] | null {
  if (uploads === null) return null;
  const entries = listPages(snapshot.pages.values());
  const live = entries.map((entry) => {
    const sections = own(draft.layouts, entry.path) ?? [];
    const skip = sections.filter((section) => !isNewEntry(section) && section.removed === true).map((section) => (section as { from: number }).from);
    const extra: unknown[] = sections.filter((section): section is NewEntry => isNewEntry(section) && section.removed !== true).map((section) => section.content);
    for (const [key, list] of Object.entries(own(draft.lists, entry.path) ?? {})) {
      const named = parseListKey(key);
      if (named && !skip.includes(Number(named.block))) extra.push(...list.added.map((item) => item.content));
    }
    return { path: entry.path, name: entry.name, json: snapshot.pages.get(entry.path), skip, extra };
  });
  const docs = [...snapshot.items].flatMap(([key, json]) => (isObject(json) && json.status === "live" ? [{ path: `item:${key}`, name: [json.name, json.title].find((word): word is string => typeof word === "string" && word !== "") ?? key.split("/").pop() ?? key, json }] : []));
  const newPages = Object.entries(draft.pages).map(([path, page]) => ({
    path,
    name: page.name,
    extra: (own(draft.layouts, path) ?? []).filter((section): section is NewEntry => isNewEntry(section) && section.removed !== true).map((section) => section.content),
  }));
  const found = uploadUsage(uploads, live, heldAndDraft(draft).filter((edit) => isLive(edit, draft)), newPages, docs);
  return uploads.map((upload) => {
    const use = found.get(upload.id);
    return { ...upload, usedOn: use?.usedOn ?? [], ...(use?.description ? { description: use.description } : {}) };
  });
}

export interface HistoryData {
  count: number;
  /** The step that was undone or redone, in plain words. */
  label: string;
  history: HistoryLabels;
}

export interface EditSaveData {
  count: number;
  /** The words as they were kept, where the save changed them: a link in them now holds the address of the section it goes to. */
  value?: string;
  /** The section's design was changed so this could be done: the sentence that says so. */
  bent?: string;
}

/** One closure or day with different hours (build 12, 6.3). `entry` is a SpecialHours, still unchecked. */
export interface ClosureInput {
  entry: unknown;
  /** Present: also say so at the top of the site, in these words, or in the standard ones when `text` is missing or empty, until `endsOn` or the closure's last day. `false`: the announcement is left as it is, even where no page shows the hours. */
  announce?: { text?: unknown; endsOn?: string } | false | null;
  /** The days of the entry this one takes the place of, when the owner changes one's dates. */
  replaces?: unknown;
  /** The announcement already says so in the owner's words: it is left as it is, and gets the closure's last day when it has none. */
  until?: unknown;
}

export interface ClosureSaveData {
  count: number;
  /** "closed Thursday, November 26": what was saved, for "Done: ...". */
  closure: string;
  /** The announcement was set too: the owner asked, or no page of the site shows its hours. */
  announced: boolean;
  /** The announcement's words when `announced`, else null. */
  text: string | null;
  showsHours: boolean;
  /** What is different in the draft now; empty when all of it was already so. */
  changed: { page: string; pointer: string; label: string }[];
}

export interface LayoutSaveData {
  count: number;
  layout: LayoutView;
  /** An added section's key ("@id"). */
  id?: string;
  /** The list an item action changed, as the state answer's `lists` shows it. */
  list?: ListView;
  /** A moved or added section's place among the sections that are not removed (1-based), and how many there are. */
  position?: number;
  total?: number;
  /** `add-item` with `items`: how many were added, how many did not fit, and the most the list holds. */
  added?: number;
  left?: number;
  max?: number;
  /** With `left` above 0: which limit stopped the batch, the list's room or the publish's files ("list" when both did at once). */
  why?: "list" | "files";
  /** `add-item` with `items`: the draft's new files after it. */
  files?: FilesHeld;
  /** `remove-item` with `batch`: how many were taken back. */
  removed?: number;
  /** The section's design was changed so its list could take this: the sentence that says so. */
  bent?: string;
  /** It could not go where it was asked: where it went, and why. */
  said?: string;
}

export interface LayoutInput {
  page: unknown;
  action: unknown;
  after?: unknown;
  type?: unknown;
  variant?: unknown;
  block?: unknown;
  direction?: unknown;
  to?: unknown;
  /** Item actions: the list's pointer inside the block's content ("/items") and the item's original index, or "@<id>" for an added one. */
  list?: unknown;
  index?: unknown;
  /** `add-item`: the whole new item as the owner filled it in; left out, the item starts as a copy of the last one. */
  content?: unknown;
  /** `add` from an ask: the new section's own words (ask/new-words.ts), in place of its design's example. The layout route never passes it. */
  words?: unknown;
  /** `add` from an ask, as `words` is: the section the new one takes the place of. */
  insteadOf?: unknown;
  /** `add-item`: several whole new items in one step, in place of `content`. */
  items?: unknown;
  /** `remove-item`: the batch to take back (the change list's own row sends it), in place of `index`. */
  batch?: unknown;
}

export interface ItemInput {
  action: unknown;
  kind?: unknown;
  values?: unknown;
  item?: unknown;
  /** `change-doc`: the added item to change, "<kind>/<slug>". */
  key?: unknown;
  /** The owner ticked that a review's words are a real customer's: for `add-doc`, and for `change-doc` when its words or name change. */
  consent?: unknown;
}

export interface ItemSaveData {
  count: number;
  /** "<kind>/<slug>" of the item the action was about. */
  item: string;
  /** What the owner calls it (a team member), for the sheet's words. */
  word: string;
}

/** One piece in the catalog list, with the draft applied. `cover.src` may be `upload:<id>` for a photo not yet published. */
export interface CatalogPiece {
  slug: string;
  name: string;
  status: "live" | "draft" | "archived";
  available: boolean;
  cover: { src: string; alt: string } | null;
  /** The words a visitor sees as the price, under the draft; empty when the piece or the pricing table is not readable. */
  price: string;
  /** The option groups the piece uses, and the ones it has its own amounts or exact prices for. */
  options: string[];
  priced: string[];
}

export interface CatalogListData {
  itemWord: { singular: string; plural: string };
  filters: CatalogSettings["filters"];
  pieces: CatalogPiece[];
  /** The pricing table with the draft applied, or null when the file is missing or fails its own check. */
  pricing: PricingTable | null;
  /** 1 for whole units, 0.01 where the site's own price check accepts cents. */
  step: 1 | 0.01;
}

export interface CatalogNewInput {
  name: unknown;
  description: unknown;
  photo: unknown;
  price: unknown;
  filters?: unknown;
  options?: unknown;
}

export interface CatalogNewData {
  count: number;
  slug: string;
}

export interface CatalogStatusData {
  count: number;
  slug: string;
  status: "live" | "archived" | "draft";
}

/** What the Prices screen sends: up to MAX_PRICE_EDITS whole-part edits, and the piece in view (so the answer can say what a visitor sees). */
export interface CatalogEditsInput {
  edits: unknown;
  slug?: unknown;
  /** The history step's words; set only by the Worker's own price asks (the routes never pass it). */
  label?: string;
}

/** What a price change would do: the problems in plain words (none when it can be saved), the pieces it moves, and the visitor price of the piece in view. */
export interface CatalogCheckData {
  problems: string[];
  /** Set on a refused save, so the route can tell a refused change (422) from a request it could not read (400). */
  refused?: true;
  impact: Impact;
  /** The change moves the price of CATALOG_WARN_PIECES or more pieces: the sheet warns, never refuses. */
  warn: boolean;
  shown?: string;
  /** 1 for whole units, 0.01 where the site's own price check accepts cents (the cents probe). */
  step: 1 | 0.01;
  itemWord: { singular: string; plural: string };
}

export interface CatalogSaveData extends CatalogCheckData {
  count: number;
  label: string;
}

/** What a bulk price ask (the ask box's `price_change`) says back or does (spec B2, B3). */
export type PriceChangeData =
  | { state: "invalid"; problem: string }
  | { state: "refused"; problems: string[] }
  /** A base price change over more pieces than one publish holds (Q1): said back and offered to Huston Logic, never built here. */
  | { state: "over"; line: string; touched: number; itemWord: { singular: string; plural: string } }
  | { state: "ok"; line: string; label: string; touched: number; pieces: { slug: string; name: string }[]; impact: Impact; warn: boolean; itemWord: { singular: string; plural: string }; catalogPath: string | null; count?: number };

/** The ids the AI may use in `price_change`; null while catalog editing is off or the site has no usable catalog. */
export type AskCatalogData = AskCatalog | null;

/** The most edits one check or save may hold, and how many moved prices make the sheet warn. */
export const MAX_PRICE_EDITS = 20;
export const CATALOG_WARN_PIECES = 10;

export interface PageInput {
  name: unknown;
  title: unknown;
  description: unknown;
  menu: unknown;
  /** An ask's words for the page's top section (its headline, the line above and the one under it). The page route never passes it. */
  words?: { name: string; text: string }[];
  /** An ask's photo for the top section: placed where that section has a photo, else the answer says `photoLeft`. */
  photo?: { src: string; alt: string };
}

/** One page of the plan call's outline (build 9, A3): where its words, sections and lists are, as a tap on it would find them. */
export interface PlanOutlinePage {
  path: string;
  name: string;
  isNew: boolean;
  blocks: { index: number | string; type: string; fields: EditorField[] }[];
  layout: LayoutView | null;
  lists: ListView[];
  /** The page's search title and description (a new page's own are set when it is made). */
  meta: EditorField[];
  buttons: OutlineButton[];
  /** Whether a section takes one more button of its row, by the section's key; a section the owner added takes none until it is published. */
  rows: Record<string, { room: number; why?: string }>;
  /** The collection each section shows, by the section's key, and how many of its items when the section says so. */
  shows: Record<string, { kind: string; count?: number }>;
  /** The designs of each section that has more than one, by the section's key: each by its name, as a person sees it. */
  designs: Record<string, Record<string, string>>;
  /** What a phone shows of each, where that is something else (`onPhone` in its definition). */
  phones: Record<string, Record<string, string>>;
  /** What each section that is on the page holds, by the section's key: an ask that makes one into another kind says what would be lost. */
  holds: Record<string, Holds>;
  /** The kinds of section the page file holds, in order: a held ask is applied only while they are still these. */
  types: string[];
}

/** A button of a section as the draft has it: its own, or one of its row. */
export interface OutlineButton {
  /** The section's key. */
  section: string;
  /** The action's own pointer on the page file: /blocks/<n>/content/action, or /blocks/<n>/content/buttons/<i>/action. */
  pointer: string;
  label: string;
  max: number;
  href: string;
  style: string;
  /** A button of the row: its list and item, as `remove-item` takes them. */
  row?: { block: SectionRef; list: string; ref: number | string };
  /** A section's own button that may be left out. */
  optional: boolean;
}

/** A collection item as the asks may name it: every one that is on the site, was taken out, or is new in the draft. A review comes with no words. */
export interface OutlineDoc {
  /** "<kind>/<slug>". */
  key: string;
  kind: string;
  word: string;
  name: string;
  state: "live" | "out" | "new";
  /** What may be changed in a live one, with the draft applied; `address` is a video's or an episode's, `part` one text of a post's body. */
  fields: (Pick<EditorField, "pointer" | "label"> & { kind: "text" | "image" | "date" | "datetime" | "address" | "part"; name: string; max: number; format?: readonly string[]; value: unknown })[];
  /** A new one's answers, by the names its form gives them. */
  values?: Record<string, string>;
  /** A live post's whole body, for a change to one of its parts. */
  body?: unknown[];
  date: string;
  order: number;
}

/** The site's own settings as the asks may change them, with the draft applied. */
export interface OutlineSite {
  linkTo: LinkTargets;
  /** Null where the menu is fixed. */
  menu: MenuPage[] | null;
  /** Null where the brand is fixed or cannot be read. */
  brand: { /** `fonts`: the ones a look brings, by name. */ looks: { id: string; name: string; fonts: string }[]; /** `buttons`: what the filled buttons are drawn in, whichever color sets it. */ colors: { brand: string; accent: string; buttons: string }; fonts: Record<FontRole, string>; options: FontOptions } | null;
  notice: { text: string; endsOn: string | null };
  business: Record<string, unknown>;
  showsHours: boolean;
  today: string;
}

/** One place that holds the same words (build 10, E1): the page path or document key, the pointer there, the field's name and where it is in the owner's words. */
export interface SamePlace {
  page: string;
  pointer: string;
  label: string;
  where: string;
}

/** The most places "everywhere" changes at once (the editor's own caps, MAX_OPERATIONS, are the second limit). */
export const SAME_MAX = 40;
const SAME_WORDS_MAX = 200;

/** The caps of one publish, as they are said where a change is refused for one. */
export const FULL_CHANGES = publishLine(`${MAX_OPERATIONS} changes`);
export const FULL_PAGES = publishLine(`changes on ${MAX_PAGES} pages, counting new ones`);
export const FULL_ITEMS = publishLine(`changes to ${MAX_ITEMS} items, such as posts, events and people`);
const itemsFull = (next: string): string => itemsFullLine(MAX_ITEMS, next);

export interface PlanOutline {
  /** How many more changes one publish has room for, with what is unpublished counted. */
  room: number;
  pages: PlanOutlinePage[];
  draftEdits: Edit[];
  /** The owner's files with where each is used; null while uploads are off. */
  uploads: StateUpload[] | null;
  docs: OutlineDoc[];
  site: OutlineSite;
}

/** The draft methods a plan's steps go through: the ones every tap uses. */
export type PlanOps = Pick<DraftMethods, "editSave" | "layoutSave" | "pageSave" | "pageDrop" | "itemSave" | "saveClosure" | "editSavePost" | "planOutline"> & {
  /** Puts back the newest change, an ask's or the owner's own, while it is still the newest step (`step` is its stamp). */
  takeBack(step: string): Promise<{ isError?: boolean; text: string; data: unknown; /** What that change was about, for the message that takes it back. */ about?: About[] }>;
  /** Several saves that are one change: when the last answer is a refusal, the draft is as it was before the first. */
  whole<T extends { isError?: boolean } | null>(run: () => Promise<T>): Promise<T>;
};

/** One section the owner may pick, one design of it: what the ask box is offered. `takes` are the lines a new one may be given. */
export interface SectionChoice {
  takes: Take[];
  /** The Worker's own, never sent: what a new one cannot do without, and its example's sentences, which are never an owner's. */
  needs: Need[];
  examples: string[];
  type: string;
  variant: string;
  /** The design as a person sees it, where the section has more than one. */
  looks?: string;
  title: string;
  description: string;
}

export interface EditApplyData {
  /** The draft's edits after the ask. */
  count: number;
  /** The fields the ask actually changed. */
  changed: { pointer: string; label: string }[];
  /** The page they are on, by the name the owner knows it by; absent when nothing changed. */
  where?: string;
}

export interface EditReviewData {
  proposal: string;
  changeList: string;
  summary: string;
  /** The change touches the brand, which the editor publishes only once a preview has been made (build 6, D3). */
  brand: boolean;
  /** The same rows as the change list in the sheet (build 9, F2). */
  changes: ChangeRow[];
}

/** What the editor's build says: fine (and how to store it) or the problems in plain words. */
/** `rules` marks problems that come from the site's own checks, worded for the people who build it: the owner reads one plain line instead. */
export type BuildOutcome = { ok: true; store: () => Promise<ToolResult> } | { ok: false; problems: string[]; rules?: true };

/** The three KV calls drafts use (a real namespace has more). */
export type DraftKv = Pick<KVNamespace, "get" | "put" | "delete">;

export interface DraftDeps {
  kv: DraftKv;
  /** `src/content/business.json` as published, or null when it cannot be read: one file, for the name the capitals fix keeps. */
  readBusiness: () => Promise<unknown>;
  registry: readonly AnyBlockDefinition[];
  uploadsOn: boolean;
  /** The site's brand is set by Huston Logic (`fixedBrand`): the Style screen says so, and the build refuses every brand edit. */
  fixedBrand: boolean;
  /** The site's menu is code (`fixedMenu`): a page's menu name and a new page's menu entry are refused, and the sheet offers neither. */
  fixedMenu: boolean;
  /** The site has a booking link, and try-it mode is on for its live pages (build 13): two places a button can go. */
  bookingLink?: boolean;
  tryIt?: boolean;
  readSite: () => Promise<Snapshot>;
  /** Only the pages and settings (a partial snapshot): enough to say which jobs Quick changes offers. Defaults to `readSite`. */
  readPagesAndSettings?: () => Promise<Snapshot>;
  build: (summary: string, operations: unknown, owner: Owner, snapshot: Snapshot) => Promise<BuildOutcome>;
  discardProposal: (id: string) => Promise<unknown>;
  /** The newest change and the change numbered `wanted`, with their states; null when GitHub cannot be reached. */
  changes: (wanted?: number) => Promise<ChangeView[] | null>;
  /** That one change's state, in two calls at most; null when it cannot be told. */
  change: (number: number) => Promise<ChangeView | null>;
  /** Whether this request saw that change merged: what was kept for it is not needed any more. Missing means no. */
  landed?: (change: number) => boolean;
  /** The owner's upload inbox for the state answer; null while uploads are off. */
  uploadList: () => Promise<StateUpload[] | null>;
  /** The most a photo upload may weigh, for the logo screen's own check (defaults to the template's). */
  photoBytes?: number;
  /** Today (YYYY-MM-DD) in the site's business time zone; a new item's date. Defaults to today in UTC. */
  today?: () => string;
  /** `timed.rebuild` is on and the deploy hook is set (worker/timed.ts): things with a last day come down on their own. */
  timedAuto?: boolean;
  /** The site's questions are on (`editor.editMode.nudges`): a photo saved in a gallery is remembered for them. */
  nudges?: boolean;
  /** The clock and time zone behind `today`. Defaults to the real time and UTC. */
  now?: () => Date;
  timeZone?: string;
  /** The moments the live build was still waiting for when it was made (/_timed.json); null when that is not known. */
  builtMoments?: () => Promise<number[] | null>;
  /** Catalog editing is on (`editor.editMode.catalog`): catalog pieces are draft targets and the catalog routes answer. */
  catalog?: boolean;
  /** Which features are set up, for the jobs Quick changes offers; missing means none of them. */
  features?: { booking: boolean; giftCards: boolean };
  /** The owner may add a review (`editor.editMode.reviews`). Off, a new review is a request to Huston Logic. */
  reviews?: boolean;
}

export interface DraftMethods {
  /** Quick changes outside the state answer (the owner page, `/owner/edit?job=`): `list` in the order to show, `doable` every id this site can do. */
  quickJobs(): Promise<ToolResult<{ list: QuickJob[]; doable: string[] } | null>>;
  /** `path` null is the light status answer: the draft and the change states without reading the site. */
  editState(owner: Owner, path: string | null, docs?: readonly string[]): Promise<ToolResult<EditStateData | null>>;
  /** `page` is the target: a page path or a document key. */
  /**
   * `end` goes with an event's `/start`: the day and time it ends, or null for no end. `endsOn` goes with the announcement's words, its
   * last day. Either is saved in the same step. `consent` is the owner's tick for a review's words or name.
   */
  editSave(owner: Owner, input: { page: unknown; pointer: unknown; value: unknown; end?: unknown; endsOn?: unknown; consent?: unknown; spot?: unknown; /** Beside the link of a button not published yet: its words, saved with the link as one change. */ label?: unknown }): Promise<ToolResult<EditSaveData | { problems: string[] } | null>>;
  editRevert(owner: Owner, input: { page: unknown; pointer: unknown }): Promise<ToolResult<EditSaveData | null>>;
  /** The ask box's edits: every item is checked and built together, and all are saved or none; `lastAsk` remembers what they replaced. */
  editApplyAsk(owner: Owner, page: unknown, items: { pointer: string; value: unknown }[]): Promise<ToolResult<EditApplyData | { problems: string[] } | null>>;
  /** A day off or different hours, and the announcement when asked or when no page shows the hours: one step of history (build 12, 6.3). `fromAsk` makes it the last ask, so it can be dropped. */
  saveClosure(owner: Owner, input: ClosureInput, options?: { fromAsk?: boolean }): Promise<ToolResult<ClosureSaveData | { problems: string[] } | null>>;
  /** What Undo and Redo would do now, in plain words: one read of the draft, no site read (build 9, F1). */
  historyLabels(owner: Owner): Promise<HistoryLabels>;
  /** Undo or Redo the newest step of the draft's history (build 9, F1). `expect` is the stamp (`undoAt` or `redoAt`) of the step the owner saw; another step on top is refused. */
  editHistory(owner: Owner, action: unknown, expect?: unknown): Promise<ToolResult<HistoryData | { problems: string[] } | null>>;
  /** What the site's questions look at (src/nudges/rules.ts): the live site with the owner's draft applied, from one read of the site. */
  nudgeSite(owner: Owner): Promise<ToolResult<NudgeSite | null>>;
  /** What the AI is told about the business and its voice: the site's settings with the owner's draft applied, each null when there is nothing to say. */
  aiContext(owner: Owner): Promise<{ voice: Record<string, string> | null; facts: Record<string, unknown> | null }>;
  /** Puts back what the last ask replaced (no build needed: it only restores earlier draft edits). */
  editDropAsk(owner: Owner): Promise<ToolResult<EditSaveData | null>>;
  /** Adds, moves, removes or takes back a section (design S8). `fromAsk` makes it the last ask, so it can be dropped. Nothing is stored unless the whole draft builds. */
  layoutSave(owner: Owner, input: LayoutInput, options?: { fromAsk?: boolean }): Promise<ToolResult<LayoutSaveData | { problems: string[] } | null>>;
  /** Starts a new page with a hero whose headline is its name. */
  pageSave(owner: Owner, input: PageInput): Promise<ToolResult<{ count: number; path: string; first: string; photoLeft?: true } | { problems: string[] } | null>>;
  /** Adds a collection item (`add-doc`: `kind` and `values` from the kind's short form), gives one added in this draft new answers (`change-doc`: `key` and `values`), takes a live one out (`remove-doc`) or takes it back (`restore-doc`): `item` is "<kind>/<slug>". */
  itemSave(owner: Owner, input: ItemInput): Promise<ToolResult<ItemSaveData | { problems: string[] } | null>>;
  /** Drops a draft new page with its sections and edits. */
  pageDrop(owner: Owner, path: unknown): Promise<ToolResult<EditSaveData | { problems: string[] } | null>>;
  /** The catalog's pieces as the draft leaves them, with the filters and the item word (catalog editing; refused while it is off). */
  catalogState(owner: Owner): Promise<ToolResult<CatalogListData | { problems: string[] } | null>>;
  /** Starts a new piece as an unpublished draft from the short form (one step of history). */
  catalogNew(owner: Owner, input: CatalogNewInput): Promise<ToolResult<CatalogNewData | { problems: string[] } | null>>;
  /** Hides a piece (`archived`) or shows it (`live`); nothing is deleted (one step of history). */
  catalogStatus(owner: Owner, input: { slug: unknown; status: unknown }): Promise<ToolResult<CatalogStatusData | { problems: string[] } | null>>;
  /** What a price change would do, without saving it: the draft with the edits on a copy, the site's own checks, the pieces it moves (catalog editing, R2). A refused change is `problems`, not an error. */
  catalogCheck(owner: Owner, input: CatalogEditsInput): Promise<ToolResult<CatalogCheckData | { problems: string[] }>>;
  /** The ids a bulk price ask may name (null when catalog editing is off), for the AI's context. */
  catalogAskContext(owner: Owner): Promise<ToolResult<AskCatalogData>>;
  /** A bulk price change (spec B1 to B3): checked (`commit` false, nothing saved) or saved as one step of history. An unknown id or a change that moves nothing is `invalid`; the site's own checks refusing it is `refused`. */
  catalogPriceChange(owner: Owner, change: PriceChange, commit: boolean): Promise<ToolResult<PriceChangeData>>;
  /** The same check, then every edit as one step of history. A refused change is an error carrying `problems`, `refused` and the impact. */
  catalogSave(owner: Owner, input: CatalogEditsInput): Promise<ToolResult<CatalogSaveData | CatalogCheckData | { problems: string[] }>>;
  /** Every live and new page with its fields, sections and lists, and the owner's files, from one read of the site (the plan call's outline). */
  planOutline(owner: Owner): Promise<ToolResult<PlanOutline | null>>;
  /**
   * Runs a plan's steps through `ops` (the same methods a tap uses, over one read of the site) and makes them one step of history and one
   * "last ask". `run` says how many steps landed; with none, the draft and its history are left as they were and `step` is null, else it is
   * the new step's stamp. `mark` makes what the draft keeps of the ask, saved in the same write as its change.
   */
  planApply<V>(owner: Owner, run: (ops: PlanOps) => Promise<{ landed: number; value: V }>, mark?: AskSave<V>): Promise<ToolResult<{ value: V; count: number; label?: string; step: string | null } | null>>;
  /** What the draft knows of the asks that changed it: the newest one's own mark, the steps Undo can still take, and when it was last published. */
  askMarks(owner: Owner): Promise<AskMarks>;
  /** The same run on a copy: what each step would do, with nothing stored and nothing of the draft's review touched. */
  planTry<V>(owner: Owner, run: (ops: PlanOps) => Promise<V>): Promise<ToolResult<V | null>>;
  /**
   * Where else on the site the words `value` stand exactly (after trimming): the live pages' text fields as the draft has them, and the
   * business details. `page` and `pointer` name the place being changed, which is left out (build 10, E1). At most SAME_MAX places are
   * listed; `total` counts them all.
   */
  /** What is worth a line about the draft's words, capitals last. It reads the business file only when a fix needs the name. */
  editWords(owner: Owner): Promise<DraftWord[]>;
  editSame(owner: Owner, input: { value: unknown; page: unknown; pointer: unknown }): Promise<ToolResult<{ places: SamePlace[]; total: number } | { problems: string[] } | null>>;
  /** Saves what the post screen holds (build 12, 7.4): a live post's title, summary, photo and body, all or none, as one step of history. What is left out stays as it is. */
  editSavePost(owner: Owner, input: { page: unknown; title?: unknown; description?: unknown; image?: unknown; body: unknown }): Promise<ToolResult<EditSaveData | { problems: string[] } | null>>;
  /**
   * Saves one value in every place of `targets` as one step of history, all or none (build 10, E1). Each target must hold exactly the words
   * `was` now; `was` only names the step ("everywhere: <was> to <value>").
   */
  editSaveGroup(owner: Owner, input: { targets: unknown; value: unknown; was: unknown }): Promise<ToolResult<EditSaveData | { problems: string[] } | null>>;
  /** The sections the owner may pick, each design of each (the ask box's list). */
  editSections(): Promise<ToolResult<SectionChoice[] | null>>;
  editDiscard(owner: Owner): Promise<ToolResult<null>>;
  /**
   * Runs one request that changes the draft under its id, with every key it writes put once at the end. `run` gets the methods to use and
   * gives back the answer when it landed, else null. A request the draft has already saved is not run: its short facts come back instead
   * (null means it ran).
   */
  editOnce(owner: Owner, id: string, run: (methods: DraftMethods) => Promise<Record<string, unknown> | null>): Promise<SentFacts | null>;
  /** The longer parts of a repeated request's answer, from the draft as it is now. */
  editAgain(owner: Owner, parts: { page?: unknown; list?: { block: unknown; pointer: unknown; files: boolean }; saved?: unknown; closure?: true }): Promise<Record<string, unknown>>;
  editReview(owner: Owner): Promise<ToolResult<EditReviewData | { problems: string[] } | null>>;
  /** Called after a successful publish: when it was the draft's reviewed proposal, its edits move to "publishing". */
  editPublished(owner: Owner, proposalId: string, change: number): Promise<void>;
  /** The published change the owner's draft still waits on, when `proposalId` is that draft's own review: a publish must not pass it by if it was closed. */
  editAwaits(owner: Owner, proposalId: string): Promise<number | null>;
  /** The published change whose edits this owner still has: kept until it is live, or back in the draft. Null when there is none. */
  editHeld(owner: Owner): Promise<number | null>;
}

const NO_DRAFT = "There are no unpublished changes to review.";

const fail = <T>(text: string, data: T): ToolResult<T> => ({ text, data, isError: true });
/** The build's sentence for a link whose section is gone (src/blocks/validate.ts), with the page file, item or settings that hold the link in front. */
const DEAD_ANCHOR = /^(.+?)(?:, block |: ").* but that page has no section with that anchor\.$/;

/**
 * What the owner reads when all that is wrong is links to a part that would not be there, whatever the change was (the part taken out, a
 * link put back): which pages hold them, by the names the owner knows. `pages` is those names by page file. A link that is on no page of
 * theirs (the thanks page's, a post's) is for Huston Logic. Null for any other reason.
 */
function deadLinks(problems: readonly string[], pages: ReadonlyMap<string, string>): string | null {
  const holders = problems.map((problem) => DEAD_ANCHOR.exec(problem)?.[1]);
  if (holders.length === 0 || holders.includes(undefined)) return null;
  const names = [...new Set(holders.map((file) => pages.get(file ?? "")))];
  const many = holders.length > 1;
  if (names.includes(undefined)) return `This would leave ${many ? "links" : "a link"} on your site leading nowhere. Send to a person.`;
  const said = names.map((name) => `\u201c${name}\u201d`);
  const where = said.length === 1 ? `the page ${said[0]}` : `the pages ${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}`;
  return `This would leave ${many ? "links" : "a link"} on ${where} leading nowhere. Change ${many ? "those links" : "that link"} first.`;
}

/** A refusal by the site's own checks as the one line an owner can act on; any other refusal already speaks to the owner. The log holds no words of theirs. */
function ownerProblems(outcome: { problems: string[]; rules?: true }, snapshot: Snapshot, newPages: Draft["pages"]): string[] {
  if (outcome.rules !== true) return outcome.problems;
  log("editor_draft_refused", { count: outcome.problems.length });
  const names = new Map(listPages(snapshot.pages.values()).map((page) => [snapshot.fileOf.get(page.path) ?? fileForPath(page.path), page.name]));
  for (const [path, page] of Object.entries(newPages)) names.set(fileForPath(path), page.name);
  if (outcome.problems.some((problem) => problem.startsWith("A post is live, so "))) return [CANT.blog];
  return [deadLinks(outcome.problems, names) ?? UNFIT];
}
/** A publish that is full is a limit wherever it is met, and its words say so. */
const limitIn = (problems: readonly string[]): LimitName | undefined => (problems.length === 1 && /^One publish (?:carries|can carry) /.test(problems[0]) ? "publish" : undefined);
const problemsOf = (problems: string[], limit: LimitName | undefined = limitIn(problems)): ToolResult<{ problems: string[]; limit?: LimitName }> => fail(problems.join("\n"), { problems, ...(limit === undefined ? {} : { limit }) });

function parseEdit(value: unknown): Edit | null {
  if (!isObject(value) || typeof value.page !== "string" || typeof value.pointer !== "string" || typeof value.label !== "string") return null;
  if (!("value" in value) || !("before" in value)) return null;
  const mark = isObject(value.withWords) ? value.withWords : null;
  const withWords = mark === null ? {} : { withWords: { own: isObject(mark.own) && "value" in mark.own ? { value: mark.own.value } : null } };
  return { page: value.page, pointer: value.pointer, value: value.value, before: value.before, label: value.label, ...withWords, ...(value.dropsLink === true ? { dropsLink: true as const } : {}), ...(value.withHours === true ? { withHours: true as const } : {}) };
}

function parseEdits(value: unknown): Edit[] | null {
  if (!Array.isArray(value)) return null;
  const edits = value.map(parseEdit);
  return edits.every((edit): edit is Edit => edit !== null) ? edits : null;
}

const emptyDraft = (): Draft => ({ edits: [], layouts: {}, base: {}, pages: {}, lists: {}, items: {} });

/** The mark is written by the ask box and read back as it is; one cut short is no mark. */
function parseAsked(value: unknown): LandedAsk | null {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.said !== "string" || !Array.isArray(value.did) || typeof value.step !== "string" || typeof value.count !== "number") return null;
  const did = value.did.filter((step): step is LandedStep => isObject(step) && typeof step.line === "string" && Array.isArray(step.about));
  return { id: value.id, said: value.said, did, step: value.step, count: value.count };
}

function parseAskLayout(value: Record<string, unknown>): AskLayout | null {
  if (typeof value.page !== "string" || !PAGE_PATH_RE.test(value.page)) return null;
  const entries = value.entries === null ? null : parseLayouts({ [value.page]: value.entries })[value.page];
  if (entries === undefined) return null;
  const base = value.base === null ? null : parseBases({ [value.page]: value.base })[value.page];
  if (base === undefined) return null;
  return { page: value.page, entries, base };
}

/**
 * How long after a change's edits were put back an older copy of the draft can still be read (Workers KV shows a write everywhere
 * within about a minute). In that time the mark on what was kept stops a second restore; after it, a draft that still names the
 * change is one a slower save wrote back over the restored one, and the edits are put back again.
 */
const RESTORE_SETTLES_MS = 120_000;

function parseLook(value: unknown, depth: number): LookRecord | null {
  if (!isObject(value) || typeof value.id !== "string" || typeof value.name !== "string") return null;
  const before = parseEdits(value.before);
  if (before === null) return null;
  return { id: value.id, name: value.name, before, prior: depth > 0 ? parseLook(value.prior, depth - 1) : null };
}

function parseDraft(value: unknown): Draft {
  if (!isObject(value)) return emptyDraft();
  const edits = parseEdits(value.edits) ?? [];
  const draft: Draft = { edits, layouts: parseLayouts(value.layouts), base: parseBases(value.base), pages: parseNewPages(value.pages), lists: parseLists(value.lists), items: parseItems(value.items) };
  if (typeof value.review === "string") draft.review = value.review;
  const look = parseLook(value.look, 1);
  if (look !== null) draft.look = look;
  const top = parseTop(value.top);
  if (top) draft.top = top;
  const stamps = parseStamps(value.stamps);
  if (Object.keys(stamps).length > 0) draft.stamps = stamps;
  const asked = (Array.isArray(value.asked) ? value.asked : []).map(parseAsked).filter((made) => made !== null);
  if (asked.length > 0) draft.asked = asked;
  if (typeof value.trimmed === "string") draft.trimmed = value.trimmed;
  if (typeof value.publishedAt === "string") draft.publishedAt = value.publishedAt;
  const sent = parseSent(value.sent);
  if (sent.length > 0) draft.sent = sent;
  if (isObject(value.published) && typeof value.published.change === "number") {
    const held = parseEdits(value.published.edits);
    if (held) draft.published = { change: value.published.change, edits: held, ...(value.published.stuck === true ? { stuck: true as const } : {}) };
  }
  if (isObject(value.lastAsk) && Array.isArray(value.lastAsk.items)) {
    const items: AskItem[] = [];
    for (const item of value.lastAsk.items) {
      if (!isObject(item) || typeof item.page !== "string" || typeof item.pointer !== "string") continue;
      const prior = item.prior === null ? null : parseEdit(item.prior);
      if (prior !== null || item.prior === null) items.push({ page: item.page, pointer: item.pointer, prior });
    }
    const layout = isObject(value.lastAsk.layout) ? parseAskLayout(value.lastAsk.layout) : null;
    const plan = isObject(value.lastAsk.plan) && typeof value.lastAsk.plan.step === "string" && typeof value.lastAsk.plan.count === "number" ? { step: value.lastAsk.plan.step, count: value.lastAsk.plan.count } : null;
    if (items.length > 0 || layout || plan) draft.lastAsk = { items, ...(layout ? { layout } : {}), ...(plan ? { plan } : {}) };
  }
  return draft;
}

/** The live page file's value at a full pointer, and which block it sits in. */
function livePage(snapshot: Snapshot, path: string): { blocks: unknown[] } | null {
  const page = snapshot.pages.get(path);
  if (!isObject(page) || page.status !== "live" || !Array.isArray(page.blocks)) return null;
  return { blocks: page.blocks };
}

/** The brand settings as an edit target (build 6, D7). Not a document in `docEditableFields`, which the ask box and try-it mode use. */
export const BRAND_TARGET = "settings:brand";

/** A target is a page path, the key of a document Edit mode changes, or the brand settings. */
const isTarget = (value: unknown): value is string => typeof value === "string" && (PAGE_PATH_RE.test(value) || value === BRAND_TARGET || parseDocKey(value) !== null);
const isPageTarget = (target: string): boolean => PAGE_PATH_RE.test(target);

/** Exported for the list of taps (tap-keys.ts), as BRAND_FIELDS, FACT_FIELDS and the two action lists below are. */
export const META_FIELDS: readonly EditableText[] = [
  { pointer: "/title", kind: "text", label: "Title on Google", help: "The blue line people tap.", max: 60, min: 1, required: true, why: "Search results show about 60 characters of a title, so a longer one gets cut off." },
  {
    pointer: "/description",
    kind: "text",
    label: "The line under the title",
    help: "One or two sentences that say what the page is about.",
    max: 160,
    min: 50,
    required: true,
    why: "Search results show about 160 characters of a description, so a longer one gets cut off. Under 50 doesn't tell searchers enough about the page.",
  },
  { pointer: "/menu/label", kind: "text", label: "Name in the menu", max: MENU_LABEL_MAX, min: 1, required: true },
];
const HREF_MAX = 300;
const DEMO_HREF = "/?try-it";
const BUTTON_TEXT = ": button text";

/** A live page's own search text and menu name; the menu name only when the page has a menu entry. */
const MENU_POINTER = "/menu/label";
const metaFieldsOf = (page: unknown): EditableText[] =>
  META_FIELDS.filter((field) => field.pointer !== "/menu/label" || (isObject(page) && isObject(page.menu) && typeof page.menu.label === "string"));

type BrandField = { pointer: string; label: string; live: string } & ({ kind: "color"; role: "brand" | "accent" } | { kind: "font"; role: FontRole } | { kind: "logo" });
export const BRAND_FIELDS: readonly BrandField[] = [
  { pointer: "/colors/brand", label: "Brand color", live: "/colors/green", kind: "color", role: "brand" },
  { pointer: "/colors/accent", label: "Accent color", live: "/colors/rust", kind: "color", role: "accent" },
  { pointer: "/fonts/display", label: "Heading font", live: "/fonts/display", kind: "font", role: "display" },
  { pointer: "/fonts/body", label: "Body font", live: "/fonts/body", kind: "font", role: "body" },
  { pointer: "/fonts/accent", label: "Accent font", live: "/fonts/accent", kind: "font", role: "accent" },
  { pointer: "/logo", label: "Logo", live: "/logo", kind: "logo" },
];
const brandField = (pointer: string): BrandField | undefined => BRAND_FIELDS.find((field) => field.pointer === pointer);
/** The five brand pointers a look sets, and the ones whose hand edit ends it. */
const LOOK_POINTERS = ["/colors/brand", "/colors/accent", "/fonts/display", "/fonts/body", "/fonts/accent"] as const;
const isLookPointer = (pointer: string): boolean => pointer.startsWith("/colors/") || pointer.startsWith("/fonts/");
const NOT_OFFERED = "That look isn't offered any more. Pick another.";
const LOOK_IS_ON = "That look is already on your site.";

/** What a look id says each of the five pointers becomes: `<pairing>:<brand>:<accent>`. Null when the id is not one this build makes. */
function lookValues(id: string): Record<(typeof LOOK_POINTERS)[number], string> | null {
  const [pairingId, brand, accent] = id.split(":");
  const pairing = LOOK_PAIRINGS.find((item) => item.id === pairingId);
  if (!pairing || !HEX_RE.test(brand ?? "") || !HEX_RE.test(accent ?? "")) return null;
  return { "/colors/brand": brand, "/colors/accent": accent, "/fonts/display": pairing.display, "/fonts/body": pairing.body, "/fonts/accent": pairing.accent };
}

/** The brand color and font edits a look covers: the ones whose value is the look's own. */
function coveredBy(look: LookRecord | undefined, edits: Edit[]): Edit[] {
  const values = look ? lookValues(look.id) : null;
  if (!values) return [];
  return edits.filter((edit) => edit.page === BRAND_TARGET && (LOOK_POINTERS as readonly string[]).includes(edit.pointer) && values[edit.pointer as (typeof LOOK_POINTERS)[number]] === edit.value);
}
const HEX_RE = /^#[0-9a-f]{6}$/;

/** The file a target names, as the site holds it now: a page file, an item file or a settings file. */
function rootOf(snapshot: Snapshot, target: string): unknown {
  if (isPageTarget(target)) return snapshot.pages.get(target);
  if (target === BRAND_TARGET) return snapshot.settings.get("brand");
  const doc = parseDocKey(target);
  if (doc === null) return undefined;
  return doc.type === "item" ? snapshot.items.get(`${doc.kind}/${doc.slug}`) : snapshot.settings.get(doc.name);
}

/** The value an edit's pointer names in the file as it is now; the brand's color pointers name the palette's own tokens. */
function liveValue(snapshot: Snapshot, target: string, pointer: string): unknown {
  const root = rootOf(snapshot, target);
  if (target !== BRAND_TARGET) return valueAt(root, pointer) ?? missingValue(target, pointer);
  const field = brandField(pointer);
  return field ? valueAt(root, field.live) : undefined;
}

const SPECIAL_POINTER = "/specialHours";
/** What a closure may change: the days, and the announcement with its last day. */
const CLOSURE_PLACES = [[BUSINESS_KEY, SPECIAL_POINTER], [NOTICE_KEY, "/text"], [NOTICE_KEY, "/endsOn"]] as const;

/** The business facts that are not plain text fields: the owner changes each whole (build 8, V2). */
export const FACT_FIELDS = [
  { pointer: "/hours", label: "Opening hours" },
  { pointer: SPECIAL_POINTER, label: "Days off and different hours" },
  { pointer: "/social", label: "Social links" },
  { pointer: "/serviceArea", label: AREAS },
  { pointer: "/address", label: "Address" },
  { pointer: "/hoursNote", label: "Hours note" },
] as const;
const factField = (pointer: string) => FACT_FIELDS.find((field) => field.pointer === pointer);
const ADDRESS_LINE_RE = /^\/address\/(0|[1-9][0-9]*)$/;
const LINE_BREAK = /[\r\n]/;
const PAST_DAY = "Pick today or a later day.";
const WORDS_FIRST = "Write the announcement first, then pick its last day.";

/** Where a missing value reads as nothing: no hours, no links, no service area, an empty voice field. */
function missingValue(target: string, pointer: string): unknown {
  if (isCatalogKey(target)) return pointer === "/filters" ? {} : pointer === "/available" ? null : pointer === "/options" ? [] : undefined;
  if (target === PRICING_KEY) return pointer === "/amounts" ? {} : PRICING_PIECE_RE.test(pointer) ? null : undefined;
  if (target === VOICE_KEY) return "";
  if (target === NOTICE_KEY) return pointer === "/endsOn" ? null : "";
  if (target !== BUSINESS_KEY) return undefined;
  return pointer === "/hours" ? null : pointer === "/social" || pointer === SPECIAL_POINTER ? [] : pointer === "/serviceArea" || pointer === "/hoursNote" ? "" : undefined;
}

/** A document with the draft's edits on it applied (what a state answer and the AI are told). */
function withDraftEdits(root: unknown, target: string, edits: Edit[]): unknown {
  const out: Record<string, unknown> = isObject(root) ? structuredClone(root) : {};
  for (const edit of edits) {
    if (edit.page !== target) continue;
    const tokens = edit.pointer.slice(1).split("/").map((token) => token.replace(/~1/g, "/").replace(/~0/g, "~"));
    let node: unknown = out;
    tokens.slice(0, -1).forEach((token, depth) => {
      // A table with no "amounts" or "exact" yet gets one when a piece's own entry is set (as the operation does).
      if (target === PRICING_KEY && depth === 0 && isObject(node) && (token === "amounts" || token === "exact") && !isObject(node[token])) node[token] = {};
      node = Array.isArray(node) ? node[Number(token)] : isObject(node) ? node[token] : undefined;
    });
    const last = tokens[tokens.length - 1];
    if (target === PRICING_KEY && edit.value === null && PRICING_PIECE_RE.test(edit.pointer) && isObject(node)) delete node[last];
    else if (Array.isArray(node)) node[Number(last)] = edit.value;
    else if (isObject(node)) node[last] = edit.value;
  }
  return out;
}

/** What a change in flight holds, then the draft on top: the values a document will have once the change is live. */
function heldAndDraft(draft: Draft): Edit[] {
  return [...(draft.published?.edits ?? []), ...draft.edits];
}

function fieldsOf(registry: readonly AnyBlockDefinition[], block: unknown): { type: string; fields: (EditableField & OwnerNames)[] } | null {
  if (!isObject(block) || typeof block.type !== "string") return null;
  const definition = registry.find((entry) => entry.type === block.type);
  return definition ? { type: block.type, fields: blockFields(block.type, definition.fields, block.content) } : null;
}

/** A centered focus on a photo that had none reads as no focus, so a save with no real change drops out. */
function normalizeImage(value: Record<string, unknown>, current: unknown): Record<string, unknown> {
  if (value.focus !== "center" || (isObject(current) && current.focus !== undefined)) return value;
  const rest = { ...value };
  delete rest.focus;
  return rest;
}

/** Words are tidied before they are judged and stored; words left exactly as they were stay as they were, however untidy. */
const tidied = (value: string, current: unknown, lines = false): string => (value === current ? value : tidyWords(value, lines));

/** A day, or a day and a time where the field takes one; null takes an optional one out. */
function checkDate(field: EditableDate, value: unknown): { ok: true; value: unknown } | { ok: false; problem: string } {
  if (value === null && !field.required) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, problem: PICK_DAY };
  if (isDay(value)) return field.kind === "date" || field.dayAlone === true ? { ok: true, value } : { ok: false, problem: "Pick a time too." };
  return field.kind === "datetime" && isDayAndTime(value) ? { ok: true, value } : { ok: false, problem: PICK_DAY };
}

/** A link written in words whose words say nothing about where it goes, as the content check judges it. */
const vagueLinks = (text: string): string[] =>
  tokenize(text, ALL_MARKS).flatMap(function links(token): string[] {
    if (token.kind === "list") return token.items.flatMap((item) => item.flatMap(links));
    if (token.kind !== "link") return [];
    const problem = vagueLinkProblem(token.children.map((child) => ("value" in child ? child.value : "")).join(""), "The link");
    return problem === null ? [] : [problem];
  });

/** `judge` is true where the content check holds the field to its marks (a page's section, or a document field that offers a row). */
function checkShape(field: EditableField, value: unknown, current: unknown, judge = false): { ok: true; value: unknown } | { ok: false; problem: string } {
  if (field.kind === "date" || field.kind === "datetime") return checkDate(field, value);
  const thing = thisThing(field.word ?? field.label);
  if (field.kind === "text") {
    if (typeof value !== "string") return { ok: false, problem: `${thing} only take${thing.startsWith("These") ? "" : "s"} words.` };
    // A long text keeps its new lines and lists; every other line is one line.
    const words = field.pointer.endsWith("/href") ? value : tidied(value, current, field.format?.includes("newline") === true);
    if (judge && words !== current) {
      const problems = [...markProblems(words, field.format ?? [], () => null), ...vagueLinks(words)];
      if (problems.length > 0) return { ok: false, problem: problems.join(" ") };
    }
    // An optional line may be emptied (the editor then removes it); a required one keeps some text.
    if (field.required && words.trim() === "") return { ok: false, problem: EMPTY_LINE };
    return { ok: true, value: words.trim() === "" ? "" : words };
  }
  if (!isObject(value)) return { ok: false, problem: `${thing} takes a picture with a description.` };
  const keys = Object.keys(value);
  if (keys.some((key) => key !== "src" && key !== "alt" && key !== "focus")) return { ok: false, problem: `${thing} takes only a picture, its description and which part to keep.` };
  const currentSrc = isObject(current) ? current.src : undefined;
  if (typeof value.src !== "string" || (value.src !== currentSrc && !UPLOAD_SRC_RE.test(value.src))) {
    return { ok: false, problem: `${thing} can stay as it is, or be one from your uploads.` };
  }
  if (typeof value.alt !== "string") return { ok: false, problem: `${thing} needs a description.` };
  if (value.focus !== undefined && !IMAGE_FOCUS.includes(value.focus as (typeof IMAGE_FOCUS)[number])) {
    return { ok: false, problem: `Choose which part of the photo to keep from: ${IMAGE_FOCUS.join(", ")}.` };
  }
  return { ok: true, value: normalizeImage(value, current) };
}

type Located = { ok: true; field: EditableField; current: unknown; value: unknown } | { ok: false; problem: string; limit?: LimitName };

const CANNOT = CANT.part;

/** A field in an item the owner added to a list: its words start from the copy the item was made from, and are checked like any other field. */
function addedItemField(
  registry: readonly AnyBlockDefinition[],
  live: { blocks: unknown[] } | null,
  page: string,
  item: NonNullable<ReturnType<typeof itemPointer>>,
  fieldItem: ReturnType<typeof itemPointer>,
  lists: Lists,
): { field: EditableField; current: unknown } | null {
  const draft = listDraftFor(lists, page, item.block, item.list);
  const at = draft?.added.findIndex((entry) => entry.id === item.added) ?? -1;
  const block = live?.blocks[item.block];
  if (!draft || at === -1 || !isObject(block) || !isObject(block.content) || !fieldItem || fieldItem.added !== item.added) return null;
  const definition = registry.find((entry) => entry.type === block.type);
  const spec = definition ? listSpecs(definition).find((entry) => entry.pointer === item.list) : undefined;
  const liveList = spec && definition ? liveListOf(definition, spec, block.content) : undefined;
  if (!spec || !liveList) return null;
  const added = draft.added[at];
  const place = liveList.length - draft.removed.length + at + 1;
  const field = addedFields(spec, added.id, place, added.content).find((entry) => entry.pointer === `${item.list}/@${added.id}${fieldItem.rest}`);
  return field ? { field, current: valueAt(added.content, item.rest) } : null;
}

/** A block field on a page and where its current value is: `fieldPointer` names the field in the block's definition, `pointer` the value (the same, except for a button's link). */
function pageField(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, layouts: Layouts, lists: Lists, fieldPointer = pointer): { field: EditableField; current: unknown } | null {
  const named = newBlockPointer(pointer);
  if (named) {
    // A section the owner added: its words start from the example it was made from, and are checked like any other field.
    const entry = own(layouts, page)?.find((item) => isNewEntry(item) && item.id === named.id && item.removed !== true);
    const fieldNamed = newBlockPointer(fieldPointer);
    if (!entry || !isNewEntry(entry) || !fieldNamed) return null;
    const field = fieldsOf(registry, { type: entry.type, content: entry.content })?.fields.find((item) => item.pointer === fieldNamed.field);
    return field ? { field, current: valueAt(entry.content, named.field) } : null;
  }
  const live = livePage(snapshot, page);
  const item = itemPointer(pointer);
  if (item?.added !== undefined) return addedItemField(registry, live, page, item, itemPointer(fieldPointer), lists);
  const match = POINTER_RE.exec(pointer);
  const fieldMatch = POINTER_RE.exec(fieldPointer);
  if (!live || !match || !fieldMatch) return null;
  const field = fieldsOf(registry, live.blocks[Number(match[1])])?.fields.find((entry) => entry.pointer === fieldMatch[2]);
  return field ? { field, current: valueAt(snapshot.pages.get(page), pointer) } : null;
}

/** A text edit's value checked against the limits the field names (the build's validator judges the rest). */
function checkedText(field: EditableText, value: unknown, current: unknown): Located {
  const shaped = checkShape(field, value, current);
  if (!shaped.ok) return { ok: false, problem: shaped.problem };
  const text = typeof shaped.value === "string" ? shaped.value.trim() : "";
  const long = field.word === undefined ? null : tooLong(field.word, text.length, field.max);
  if (long !== null) return { ok: false, problem: long };
  if (text.length < field.min || text.length > field.max) {
    const range = field.min > 1 ? `${field.min} to ${field.max}` : `up to ${field.max}`;
    return { ok: false, problem: `"${field.label}" takes ${range} characters; this has ${text.length}.${field.why ? ` ${field.why}` : ""}` };
  }
  return { ok: true, field, current, value: text };
}

/** A block's or a document's own field: its shape, and for words their length, in the owner's words, before the build runs. The words are kept as typed. */
function checkedField(field: EditableField, value: unknown, current: unknown, judge = false): Located {
  const shaped = checkShape(field, value, current, judge);
  if (!shaped.ok) return { ok: false, problem: shaped.problem };
  if (field.kind === "text" && typeof shaped.value === "string") {
    // The limit counts the words a visitor reads, as the content check does.
    const long = tooLong(field.word ?? field.label, visibleLength(shaped.value, field.format ?? []), field.max);
    if (long !== null) return { ok: false, problem: long };
  }
  // An optional day that is not there yet has no value to go back to; null is what a stored draft can hold.
  return { ok: true, field, current: current === undefined && (field.kind === "date" || field.kind === "datetime") ? null : current, value: shaped.value };
}

/** A live page's own search title and description and menu name (design D7). */
function locateMeta(snapshot: Snapshot, page: string, pointer: string, value: unknown): Located | null {
  if (!META_FIELDS.some((field) => field.pointer === pointer)) return null;
  const live = livePage(snapshot, page);
  const field = metaFieldsOf(snapshot.pages.get(page)).find((item) => item.pointer === pointer);
  if (!live || !field) return { ok: false, problem: CANNOT };
  return checkedText(field, value, valueAt(snapshot.pages.get(page), pointer));
}

/** A button's link: the pointer is the action's `/href`, and its `/label` must be a button label the owner can already change. `label.current` is the link's own value. */
function locateHref(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, value: unknown, layouts: Layouts, lists: Lists): Located {
  const label = pageField(registry, snapshot, page, pointer, layouts, lists, `${pointer.slice(0, -"/href".length)}/label`);
  if (!label || label.field.kind !== "text" || !label.field.label.endsWith(BUTTON_TEXT)) return { ok: false, problem: CANNOT };
  const field: EditableText = { pointer, kind: "text", label: "Where a button goes", max: HREF_MAX, min: 1, required: true };
  return checkedText(field, typeof value === "string" ? tidyAddress(value) : value, label.current);
}

const OWN_BUTTON_RE = /^\/blocks\/(0|[1-9][0-9]*|@[a-z0-9]{6})\/content\/([A-Za-z][A-Za-z0-9_-]*)$/;
/** Whether an edit takes a section's own button out: what is changed inside that button goes with it. */
const takesButtonOut = (page: string, pointer: string, value: unknown): boolean => value === null && isPageTarget(page) && OWN_BUTTON_RE.test(pointer);

/** A section's own button taken out, where its design may do without one. A row's button is a list item, and goes as one. Null for anything else. */
function locateOwnButton(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, layouts: Layouts, edits: readonly Edit[]): Located | null {
  const match = OWN_BUTTON_RE.exec(pointer);
  const block = match ? sectionAt(snapshot, page, match[1], layouts, edits) : undefined;
  const field = match && isObject(block) ? registry.find((entry) => entry.type === block.type)?.fields[match[2]] : undefined;
  if (field?.kind !== "action") return null;
  if (field.required !== false) return { ok: false, problem: neededButton(true) };
  const current = valueAt(block?.content, `/${match?.[2]}`);
  return isObject(current) ? { ok: true, field: { pointer, kind: "text", label: field.label, word: "Button", max: 0, min: 0, required: false }, current, value: null } : { ok: false, problem: CANNOT };
}

/** A button's look (build 10, T4): the action's `/style`, one of the site's `ACTION_STYLES`, set with the existing `set`. "" takes the key out, so the block's own look shows again. Null when the pointer is not an action's. */
function locateStyle(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, value: unknown, layouts: Layouts, lists: Lists): Located | null {
  const label = pageField(registry, snapshot, page, pointer, layouts, lists, `${pointer.slice(0, -"/style".length)}/label`);
  if (!label || label.field.kind !== "text" || !label.field.label.endsWith(BUTTON_TEXT)) return null;
  const field: EditableText = { pointer, kind: "text", label: `${changeName(label.field)} look`, max: 12, min: 0, required: false };
  if (typeof value !== "string" || (value !== "" && !ACTION_STYLES.some((style) => style === value))) return { ok: false, problem: "That isn't one of this site's button looks." };
  return { ok: true, field, current: typeof label.current === "string" ? label.current : "", value };
}

/** The logo edit: no logo (the business name as text), one of the owner's uploads with a description (the upload is judged by `logoUploadProblem`), or the live logo's own file with a new description (its stored size is kept). */
function locateLogo(snapshot: Snapshot, field: BrandField, value: unknown): Located {
  const shaped: EditableText = { pointer: field.pointer, kind: "text", label: field.label, max: 400, min: 0, required: false };
  const current = liveValue(snapshot, BRAND_TARGET, field.pointer);
  if (value === null) return { ok: true, field: shaped, current, value: null };
  if (!isObject(value) || Object.keys(value).some((key) => key !== "src" && key !== "alt")) return { ok: false, problem: "The logo takes a file from your uploads and a description." };
  const live = isObject(current) && typeof current.src === "string" && typeof current.width === "number" && typeof current.height === "number" ? current : null;
  const keepsLive = live !== null && value.src === live.src;
  if (typeof value.src !== "string" || (!keepsLive && !UPLOAD_SRC_RE.test(value.src))) return { ok: false, problem: LOGO_WORDS.missing };
  const alt = typeof value.alt === "string" ? value.alt.trim() : "";
  if (alt === "") return { ok: false, problem: LOGO_WORDS.noAlt };
  if (alt.length > LOGO_ALT_MAX) return { ok: false, problem: LOGO_WORDS.altTooLong };
  if (keepsLive) return { ok: true, field: shaped, current, value: { src: live.src, alt, width: live.width, height: live.height } };
  return { ok: true, field: shaped, current, value: { src: value.src, alt } };
}

/** The sentence for an upload that cannot be the logo, or null when it can: judged on the upload's own record, so no route skips it. */
function logoUploadProblem(uploads: StateUpload[] | null, src: string): string | null {
  const record = uploads?.find((upload) => `upload:${upload.id}` === src);
  if (!record) return LOGO_WORDS.missing;
  if (record.kind !== "photo") return LOGO_WORDS.notPhoto;
  // A photo with no readable size is left to the build (finishLogo), which says so in its own words.
  return record.width !== undefined && record.height !== undefined ? logoProblem(record.width, record.height) : null;
}

/** The brand settings (design D7): a color is held as written (#rrggbb, lower case); the build's operation judges it and the font list. */
function locateBrand(snapshot: Snapshot, pointer: string, value: unknown): Located {
  const field = brandField(pointer);
  if (!field) return { ok: false, problem: CANNOT };
  if (field.kind === "logo") return locateLogo(snapshot, field, value);
  if (typeof value !== "string" || value.trim() === "") return { ok: false, problem: field.kind === "color" ? `"${field.label}" takes a color written as #rrggbb, like #1e4fa3.` : `"${field.label}" takes one of the fonts on the list.` };
  const text = field.kind === "color" ? value.trim().toLowerCase() : value.trim();
  const shaped: EditableText = { pointer, kind: "text", label: field.label, max: 40, min: 1, required: true };
  return { ok: true, field: shaped, current: liveValue(snapshot, BRAND_TARGET, pointer), value: text };
}

/** Plain words only: no tags, no line breaks, no [[placeholder]] (the voice settings' rules, judged again by the build). */
function plainProblem(label: string, text: string): string | null {
  if (/[<>]/.test(text)) return `"${label}" can't have < or > in it. Use plain words only.`;
  if (LINE_BREAK.test(text)) return `"${label}" must be one line.`;
  if (text.includes("[[")) return `"${label}" can't have a [[placeholder]] in it. Write the real words, or leave it empty.`;
  return null;
}

/** One of the voice fields: text within its cap, plain words only. A field the file leaves out starts empty. */
function locateVoice(snapshot: Snapshot, pointer: string, value: unknown): Located {
  const doc = rootOf(snapshot, VOICE_KEY);
  const found = docEditableFields(VOICE_KEY, doc).find((entry) => entry.pointer === pointer);
  if (!found || found.kind !== "text") return { ok: false, problem: CANNOT };
  const raw = valueAt(doc, pointer);
  // The voice's fields are no things on a page: they go by the names the Business screen gives them.
  const shaped: EditableText = { ...found, word: undefined };
  const checked = checkedText(shaped, value, typeof raw === "string" ? raw : "");
  if (!checked.ok) return checked;
  const problem = typeof checked.value === "string" ? plainProblem(found.label, checked.value) : null;
  return problem ? { ok: false, problem } : checked;
}

/** The announcement after these edits: emptying its words takes it down, its last day with it. */
function noticeWith(snapshot: Snapshot, edits: readonly Edit[]): { text: string; endsOn: string | null } {
  const file = rootOf(snapshot, NOTICE_KEY);
  const now = { text: isObject(file) && typeof file.text === "string" ? file.text.trim() : "", endsOn: isObject(file) && typeof file.endsOn === "string" ? file.endsOn : null };
  for (const edit of edits) {
    if (edit.page !== NOTICE_KEY) continue;
    if (edit.pointer === "/endsOn") now.endsOn = typeof edit.value === "string" ? edit.value : null;
    else now.text = typeof edit.value === "string" ? edit.value : "";
    if (now.text === "") now.endsOn = null;
  }
  return now;
}

/** The announcement (build 12, 6.1): its words (empty takes it down) and its last day, today or later, or null for none. */
function locateNotice(snapshot: Snapshot, pointer: string, value: unknown, today: string): Located {
  const doc = rootOf(snapshot, NOTICE_KEY);
  const field = docEditableFields(NOTICE_KEY, doc).find((entry) => entry.pointer === pointer);
  if (!field) return { ok: false, problem: CANNOT };
  const current = valueAt(doc, pointer) ?? missingValue(NOTICE_KEY, pointer);
  if (field.kind === "text") {
    const checked = checkedText(field, value ?? "", current);
    if (!checked.ok) return checked;
    const problem = plainProblem(field.label, String(checked.value));
    return problem ? { ok: false, problem } : checked;
  }
  if (value !== null && !isDay(value)) return { ok: false, problem: "Pick a real day." };
  if (value !== null && value < today) return { ok: false, problem: PAST_DAY };
  return { ok: true, field: { pointer, kind: "text", label: field.label, max: 10, min: 0, required: false }, current, value };
}


/** `next` with its last-day edit marked as made by the save that set the words; `edits` is the draft before that save. */
function markLastDay(edits: readonly Edit[], next: Edit[]): Edit[] {
  const was = edits.find(isAnnouncementDay);
  const own = was === undefined ? null : was.withWords ? was.withWords.own : { value: was.value };
  return next.map((edit) => (isAnnouncementDay(edit) ? { ...edit, withWords: { own } } : edit));
}

const hasLink = (snapshot: Snapshot): boolean => {
  const file = rootOf(snapshot, NOTICE_KEY);
  return isObject(file) && file.link !== undefined;
};
const withoutLink = (edits: Edit[]): Edit[] => edits.map((edit) => (isAnnouncementWords(edit) ? { ...edit, dropsLink: true } : edit));

/** An edit to the announcement, already located, with what follows from it: taking it down drops a new last day, and new words drop a last day that has passed (or they would never show). */
function withNoticeEdit(snapshot: Snapshot, held: Edit[], edits: Edit[], pointer: string, located: Extract<Located, { ok: true }>, today: string): Edit[] {
  let next = withEdit(edits, held, NOTICE_KEY, pointer, located);
  if (pointer !== "/text") return next;
  // A link that went with its words (a closure over them, or taken down) stays off under the next ones.
  if (edits.some((edit) => isAnnouncementWords(edit) && (edit.dropsLink || (edit.value === "" && hasLink(snapshot))))) next = withoutLink(next);
  if (located.value === "") return next.filter((edit) => !(edit.page === NOTICE_KEY && edit.pointer === "/endsOn"));
  const { endsOn } = noticeWith(snapshot, [...held, ...next]);
  if (endsOn === null || endsOn >= today) return next;
  const cleared = locateNotice(snapshot, "/endsOn", null, today);
  return cleared.ok ? markLastDay(edits, withEdit(next, held, NOTICE_KEY, "/endsOn", cleared)) : next;
}

/** The business facts that are more than one line of text: opening hours, special hours, social links, the service area and the whole address. */
function locateFact(snapshot: Snapshot, pointer: string, value: unknown, today: string): Located {
  const fact = factField(pointer);
  if (!fact) return { ok: false, problem: CANNOT };
  const doc = rootOf(snapshot, BUSINESS_KEY);
  const current = valueAt(doc, pointer) ?? missingValue(BUSINESS_KEY, pointer);
  const shaped: EditableText = { pointer, kind: "text", label: fact.label, max: SERVICE_AREA_MAX, min: 0, required: false };
  const refuse = (problem: string | null): Located | null => (problem === null ? null : { ok: false, problem });
  if (pointer === "/hours") return refuse(checkHours(value)) ?? { ok: true, field: shaped, current, value };
  if (pointer === SPECIAL_POINTER) {
    const problems = specialHoursProblems(value, today);
    if (problems.length > 0) return { ok: false, problem: problems.join(" ") };
    // Ended entries go at this save, but dropping them alone is no change of the owner's.
    const next = currentSpecialHours(value, today);
    return { ok: true, field: shaped, current, value: deepEqual(next, currentSpecialHours(current, today)) ? current : next };
  }
  if (pointer === "/social") {
    const links = tidySocial(value);
    return refuse(checkSocial(links)) ?? { ok: true, field: shaped, current, value: links };
  }
  if (pointer === "/address") {
    const typed = Array.isArray(value) ? value.map((line: unknown, index) => (typeof line === "string" ? tidied(line, Array.isArray(current) ? current[index] : undefined) : line)) : value;
    const bad = refuse(checkAddress(typed));
    if (bad) return bad;
    const lines = (typed as string[]).map((line) => line.trim()).filter((line) => line !== "");
    return { ok: true, field: shaped, current, value: lines };
  }
  const located = checkedText(shaped, value, current);
  if (!located.ok) return located;
  const problem = typeof located.value === "string" && LINE_BREAK.test(located.value) ? `"${fact.label}" must be one line.` : null;
  return problem ? { ok: false, problem } : located;
}

const STYLE_RE = /\/style$/;
const VARIANT_RE = /^\/blocks\/(0|[1-9][0-9]*|@[a-z0-9]{6})\/variant$/;

/** A section of a page by its key: one of the page file's as it is there, or one the owner added with their words in it. */
function sectionAt(snapshot: Snapshot, page: string, key: string | undefined, layouts: Layouts, edits: readonly Edit[]): Record<string, unknown> | undefined {
  if (key === undefined) return undefined;
  if (key.startsWith("@")) {
    const entry = foldSection(own(layouts, page), page, key, edits)?.entry;
    return entry ? { ...entry } : undefined;
  }
  const block = livePage(snapshot, page)?.blocks[Number(key)];
  return isObject(block) ? block : undefined;
}

/** What a change to a section the owner added does to the section itself, not to its words: its design, whether it shows, whether one of its items does, or its own button out. */
const NEW_PART_RE = /^\/blocks\/(@[a-z0-9]{6})\/(variant|hidden|content\/[A-Za-z][A-Za-z0-9_-]*(?:\/(?:0|[1-9][0-9]*)\/hidden)?)$/;
/** A line of its words has a pointer of the same shape as its own button, which only null takes out. */
const changesNewPart = (pointer: string, value: unknown): boolean => NEW_PART_RE.test(pointer) && (value === null || !OWN_BUTTON_RE.test(pointer));

/** The design a section shows: the one its file names, else the first its block lists (so choosing the first is no change). */
function variantNow(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, layouts: Layouts = {}): string | undefined {
  const block = sectionAt(snapshot, page, VARIANT_RE.exec(pointer)?.[1], layouts, []);
  if (!isObject(block)) return undefined;
  return typeof block.variant === "string" ? block.variant : registry.find((entry) => entry.type === block.type)?.variants[0]?.name;
}

/** A section as it is now, for what its design has to hold: its design and its content with the draft's lists in it. */
function sectionNow(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, block: SectionRef, draft: { layouts: Layouts; lists: Lists; edits: readonly Edit[] }): { definition: AnyBlockDefinition; design: unknown; content: Record<string, unknown> } | null {
  const found = sectionAt(snapshot, page, String(block), draft.layouts, draft.edits);
  const definition = found ? registry.find((entry) => entry.type === found.type) : undefined;
  if (!found || !definition) return null;
  if (typeof block === "string") return { definition, design: found.variant, content: isObject(found.content) ? found.content : {} };
  return { definition, design: designNow(found, page, block, draft.edits), content: listsNow(definition, found.content, page, block, draft.lists, draft.edits) };
}

/** Why a section can't have this design with what it holds now, or null when it can. */
function designRefusal(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, block: SectionRef, design: unknown, draft: { layouts: Layouts; lists: Lists; edits: readonly Edit[] }): string | null {
  const part = sectionNow(registry, snapshot, page, block, draft);
  const wrong = part ? unheld(part.definition, design, part.content)[0] : undefined;
  const spec = part && wrong ? listSpecs(part.definition).find((entry) => entry.name === wrong.list) : undefined;
  if (!wrong) return null;
  return designLine(wrong, wrong.all > wrong.max ? wrong.all : wrong.shown, spec ? { one: spec.itemWord.toLowerCase(), many: itemWords(spec.itemWord) } : { one: "item", many: "items" });
}

/** A section's design (build 9, T2): one of the variants its block definition lists, set with the existing `set` on the block's /variant. */
function locateVariant(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, value: unknown, layouts: Layouts): Located {
  const block = sectionAt(snapshot, page, VARIANT_RE.exec(pointer)?.[1], layouts, []);
  const definition = isObject(block) ? registry.find((entry) => entry.type === block.type) : undefined;
  if (!definition || !isObject(block)) return { ok: false, problem: CANNOT };
  if (typeof value !== "string" || !definition.variants.some((entry) => entry.name === value)) return { ok: false, problem: "That isn't one of this section's designs." };
  const current = variantNow(registry, snapshot, page, pointer, layouts);
  return { ok: true, field: { pointer, kind: "text", label: "Design", max: 40, min: 1, required: true }, current, value };
}

/** A video's or an episode's address, the one field of an item that is a link rather than words (build 9, T2). */
const itemIsLive = (doc: unknown): boolean => isObject(doc) && doc.status === "live";

function isLinkEdit(page: string, pointer: string): boolean {
  const doc = parseDocKey(page);
  return pointer === "/url" && doc?.type === "item" && ITEM_LINK[doc.kind] !== undefined;
}

/** The key of a catalog piece (catalog editing's draft target). */
function isCatalogKey(target: string): boolean {
  const doc = parseDocKey(target);
  return doc?.type === "item" && doc.kind === "catalog";
}

const ANY_FILE = { imageExists: () => true, fileExists: () => true };

/** The collection's rules for a post's body, apart from what only the whole site can say (a page a link names, a photo's file): the build checks those. */
const bodyIsSound = (value: unknown): value is BodyPart[] => {
  const field = collectionFor("posts")?.fields.body;
  return field !== undefined && validateFields({ body: field }, { body: value }, "", { repo: ANY_FILE, pages: null }).length === 0;
};

/** A post's body, changed whole (build 12). The same words written another way (a lone text in a list) are no change. */
/** Every address a body links to. */
const hrefsIn = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap(hrefsIn) : isObject(value) ? [...(typeof value.href === "string" ? [value.href] : []), ...hrefsIn(value.text), ...hrefsIn(value.items)] : []);

function locateBody(field: EditableBody, value: unknown, current: unknown): Located {
  const problems = bodyProblems(value);
  if (problems.length > 0) return { ok: false, problem: problems.join(" ") };
  const shaped: EditableText = { pointer: field.pointer, kind: "text", label: field.label, max: field.maxChars, min: 1, required: true };
  const unchanged = bodyIsSound(value) && bodyIsSound(current) && sameBody(value, current);
  return { ok: true, field: shaped, current, value: unchanged ? current : value };
}

const PIECE_NOT_YET = "There is no piece at that address.";

/** A catalog piece's photos, filter values or availability, changed whole (catalog editing, P1 and P2). */
function locatePiece(snapshot: Snapshot, page: string, pointer: string, value: unknown, edits: readonly Edit[] = []): Located {
  const whole = pieceWholeField(pointer);
  const doc = rootOf(snapshot, page);
  if (!whole || !isObject(doc)) return { ok: false, problem: whole ? PIECE_NOT_YET : CANNOT };
  const shaped: EditableText = { pointer, kind: "text", label: whole.label, max: 1, min: 0, required: false };
  const current = valueAt(doc, pointer) ?? missingValue(page, pointer);
  if (pointer === "/photos") {
    const known = new Set<string>([...snapshot.images, ...(Array.isArray(current) ? current.flatMap((photo) => (isObject(photo) && typeof photo.src === "string" ? [photo.src] : [])) : [])]);
    const checked = checkPhotos(value, known, current);
    return checked.ok ? { ok: true, field: shaped, current, value: checked.value } : { ok: false, problem: checked.problem };
  }
  if (pointer === "/filters") {
    const checked = checkFilters(value, catalogSettingsOf(snapshot.settings.get("catalog")));
    return checked.ok ? { ok: true, field: shaped, current, value: checked.value } : { ok: false, problem: checked.problem };
  }
  if (pointer === "/options") {
    const checked = checkOptions(value, groupIdsOf(withDraftEdits(snapshot.settings.get("pricing"), PRICING_KEY, [...edits])));
    return checked.ok ? { ok: true, field: shaped, current, value: checked.value } : { ok: false, problem: checked.problem };
  }
  if (pointer === "/price") {
    const checked = checkPrice(value);
    return checked.ok ? { ok: true, field: shaped, current, value: checked.value } : { ok: false, problem: checked.problem };
  }
  const checked = checkAvailable(value);
  return checked.ok ? { ok: true, field: shaped, current, value: checked.value } : { ok: false, problem: checked.problem };
}

/** The site with the pieces the draft adds counted as files, so a price can be set for a piece that is not published yet. */
function withAddedPieces(snapshot: Snapshot, items: Items): Snapshot {
  const added = Object.entries(items).flatMap(([key, entry]) => (key.startsWith("catalog/") && isAdded(entry) ? [[key, entry.added] as const] : []));
  return added.length === 0 ? snapshot : { ...snapshot, items: new Map([...snapshot.items, ...added]) };
}

/** One whole part of the pricing table (catalog editing, D4): only the parts the Prices screen changes, never a key the site adds itself (a tax rate). */
function locatePricing(snapshot: Snapshot, pointer: string, value: unknown): Located {
  const part = PRICING_POINTERS.find((entry) => entry === pointer);
  const own = PRICING_PIECE_RE.exec(pointer);
  const doc = rootOf(snapshot, PRICING_KEY);
  if ((part === undefined && !own) || !isObject(doc)) return { ok: false, problem: part === undefined && !own ? CANNOT : "This site has no prices to change." };
  let label: string;
  if (own) {
    if (!snapshot.items.has(`catalog/${own[2]}`)) return { ok: false, problem: PIECE_NOT_YET };
    if (value !== null && !(isObject(value) && Object.values(value).every(isObject))) return { ok: false, problem: "A piece's prices are listed by option group and choice." };
    label = own[1] === "exact" ? "Exact prices" : "Amounts";
  } else {
    const checked = checkPricingPart(pointer, value);
    if (!checked.ok) return { ok: false, problem: checked.problem };
    label = PRICING_LABELS[part as (typeof PRICING_POINTERS)[number]];
  }
  const shaped: EditableText = { pointer, kind: "text", label, max: 1, min: 0, required: false };
  return { ok: true, field: shaped, current: valueAt(doc, pointer) ?? missingValue(PRICING_KEY, pointer), value };
}

/** The live page that holds the catalog block, or null. */
function catalogPathIn(snapshot: Snapshot): string | null {
  for (const [path, page] of snapshot.pages) {
    if (isObject(page) && page.status === "live" && Array.isArray(page.blocks) && page.blocks.some((block) => isObject(block) && block.type === "catalog")) return path;
  }
  return null;
}

const HIDDEN_RE = /^\/blocks\/(0|[1-9][0-9]*|@[a-z0-9]{6})\/hidden$/;
const ITEM_HIDDEN_RE = /^\/blocks\/(0|[1-9][0-9]*|@[a-z0-9]{6})\/content(\/[A-Za-z][A-Za-z0-9_-]*)\/(0|[1-9][0-9]*)\/hidden$/;
const isHiddenPointer = (pointer: string): boolean => HIDDEN_RE.test(pointer) || ITEM_HIDDEN_RE.test(pointer);

/** Whether the page file hides the section or entry a hidden pointer names: true, or null for shown. */
function hiddenNow(snapshot: Snapshot, page: string, pointer: string): true | null {
  return valueAt(snapshot.pages.get(page), pointer) === true ? true : null;
}

/** Hide or show a section or one entry of a list (build 10, L3): the existing `set` on `hidden`, true to hide, null to show again. Held to the same rules as taking it out. */
function locateHidden(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, value: unknown, layouts: Layouts, lists: Lists, edits: readonly Edit[], contactPath: string, catalogPath: string | null): Located {
  if (value !== true && value !== null && value !== false) return { ok: false, problem: "A section or an item is either hidden or shown." };
  const wanted = value === true ? true : null;
  const section = HIDDEN_RE.exec(pointer);
  const itemMatch = ITEM_HIDDEN_RE.exec(pointer);
  const key = (section ?? itemMatch)?.[1] ?? "";
  const isNew = key.startsWith("@");
  const index = Number(key);
  const block = sectionAt(snapshot, page, key, layouts, edits);
  const definition = block ? registry.find((entry) => entry.type === block.type) : undefined;
  if (!block || !definition) return { ok: false, problem: CANNOT };
  const entries = own(layouts, page);
  if (entries?.some((entry) => keyOf(entry) === key && entry.removed === true)) return { ok: false, problem: "Take this section back first." };
  const current = isNew ? (valueAt({ blocks: { [key]: block } }, pointer) === true ? true : null) : hiddenNow(snapshot, page, pointer);
  if (section) {
    if (wanted === true) {
      const kept = entries?.filter((entry) => entry.removed !== true);
      const place = kept ? kept.findIndex((entry) => keyOf(entry) === key) : index;
      const keep = mustKeep({ page, type: definition.type, index: place === -1 ? index : place, contactPath, catalogPath });
      if (keep !== null) return { ok: false, problem: keep };
    }
    return { ok: true, field: { pointer, kind: "text", label: partOfPage(partHeading(block.content)), max: 1, min: 0, required: false }, current, value: wanted };
  }
  const list = itemMatch?.[2] ?? "";
  const at = Number(itemMatch?.[3]);
  const designed = listSpecs(definition).find((entry) => entry.pointer === list);
  const spec = designed && specNow(definition, designed, block.content, page, isNew ? key : index, edits, isNew ? block.variant : designNow(block, page, index, edits));
  const liveList = isObject(block.content) && spec ? block.content[spec.name] : undefined;
  if (!spec || !Array.isArray(liveList) || at >= liveList.length) return { ok: false, problem: CANNOT };
  const draft = isNew ? undefined : listDraftFor(lists, page, index, list);
  if (draft?.removed.includes(at)) return { ok: false, problem: "Take this item back first." };
  if (wanted === true) {
    const shown = isNew ? wholeItems(liveList) : shownItems(liveList, draft, page, index, list, edits.filter((edit) => edit.pointer !== pointer));
    const visible = shown.filter((item) => !(isObject(item.content) && item.content.hidden === true)).length;
    if (visible <= spec.field.min) {
      return { ok: false, problem: fewLine(spec.field.min, { one: spec.itemWord.toLowerCase(), many: itemWords(spec.itemWord) }, "hidden"), limit: "few" };
    }
  }
  return { ok: true, field: { pointer, kind: "text", label: `${spec.itemWord} ${at + 1}`, max: 1, min: 0, required: false }, current, value: wanted };
}

/** Where an event's end goes when only its start is changed: it moves along, so the owner picks one day. Null when it has no end, or an end of its own in the draft. */
function endMovedWith(page: string, start: unknown, doc: unknown, edits: readonly Edit[]): string | null {
  if (parseDocKey(page)?.type !== "item" || !isObject(doc) || typeof start !== "string" || typeof doc.start !== "string" || typeof doc.end !== "string") return null;
  return edits.some((edit) => edit.page === page && edit.pointer === "/end") ? null : movedEnd(doc.start, start, doc.end);
}

/** A live item with the draft's edits: an event whose start was changed has the end that moves along with it, as the publish makes it. */
function itemNow(key: string, live: unknown, edits: readonly Edit[]): unknown {
  const now = withDraftEdits(live, key, [...edits]);
  if (!isObject(now) || !isObject(live) || now.start === live.start) return now;
  const end = endMovedWith(key, now.start, live, edits);
  return end === null ? now : { ...now, end };
}

/** Whether an event, with the draft's edits and this one, would end before it starts. */
function endsTooSoon(page: string, pointer: string, value: unknown, doc: unknown, edits: readonly Edit[]): boolean {
  if (pointer !== "/start" && pointer !== "/end") return false;
  const event = withDraftEdits(doc, page, [...edits]);
  const moved = pointer === "/start" ? endMovedWith(page, value, doc, edits) : null;
  const { start, end } = { ...(isObject(event) ? event : {}), ...(moved === null ? {} : { end: moved }), [pointer.slice(1)]: value } as { start?: unknown; end?: unknown };
  return typeof start === "string" && typeof end === "string" && end < start;
}

/** What `locate` is asked: a target, a pointer in it and a new value, beside the draft so far. */
type Asked = { registry: readonly AnyBlockDefinition[]; snapshot: Snapshot; page: string; pointer: string; value: unknown; layouts: Layouts; lists: Lists; edits: readonly Edit[]; today: string };
type PointerFamily = { takes: (asked: Asked) => boolean; find: (asked: Asked) => Located | null };

const isPieceTarget = (page: string): boolean => {
  const named = parseDocKey(page);
  return named?.type === "item" && named.kind === "catalog";
};

/** A video's or an episode's address. */
function locateItemLink({ snapshot, page, pointer, value }: Asked): Located {
  const doc = rootOf(snapshot, page);
  const named = parseDocKey(page);
  if (named?.type !== "item" || !isObject(doc) || doc.status !== "live") return { ok: false, problem: CANNOT };
  const problem = linkProblem(named.kind, value);
  if (problem) return { ok: false, problem };
  const field: EditableText = { pointer, kind: "text", label: ITEM_LINK[named.kind]?.label ?? "Address", max: ITEM_LINK[named.kind]?.max ?? 300, min: 1, required: true };
  return { ok: true, field, current: valueAt(doc, pointer), value: String(value).trim() };
}

/** A document's own field, one of `docEditableFields`. */
function locateDocField({ snapshot, page, pointer, value, edits }: Asked): Located {
  const doc = rootOf(snapshot, page);
  if (isPieceTarget(page) && !isObject(doc)) return { ok: false, problem: PIECE_NOT_YET };
  const found = docEditableFields(page, doc).find((entry) => entry.pointer === pointer);
  if (!found || found.kind === "date") return { ok: false, problem: CANNOT };
  const current = valueAt(doc, pointer);
  if (found.kind === "body") return locateBody(found, value, current);
  // A piece's name and description are judged against their limits here, in the owner's words, and kept without the spaces around them.
  if (isPieceTarget(page) && found.kind === "text") return checkedText(found, value, current);
  const checked = checkedField(found, value, current, found.kind === "text" && found.format !== undefined);
  return checked.ok && endsTooSoon(page, pointer, checked.value, doc, edits) ? { ok: false, problem: END_TOO_SOON } : checked;
}

/**
 * Every kind of pointer the draft takes, and the only way in: `locate` asks each in turn, and the first that takes the pointer and finds
 * something answers. A new kind of tap is a new entry here, and tap-keys.ts does not compile until it names that entry's taps, so none can
 * ship without a line in src/edit-mode/abilities.ts.
 */
export const POINTER_FAMILIES = {
  brand: { takes: ({ page }) => page === BRAND_TARGET, find: ({ snapshot, pointer, value }) => locateBrand(snapshot, pointer, value) },
  voice: { takes: ({ page }) => page === VOICE_KEY, find: ({ snapshot, pointer, value }) => locateVoice(snapshot, pointer, value) },
  businessFact: { takes: ({ page, pointer }) => page === BUSINESS_KEY && factField(pointer) !== undefined, find: ({ snapshot, pointer, value, today }) => locateFact(snapshot, pointer, value, today) },
  notice: { takes: ({ page }) => page === NOTICE_KEY, find: ({ snapshot, pointer, value, today }) => locateNotice(snapshot, pointer, value, today) },
  pricing: { takes: ({ page }) => page === PRICING_KEY, find: ({ snapshot, pointer, value }) => locatePricing(snapshot, pointer, value) },
  pieceWhole: { takes: ({ page, pointer }) => isPieceTarget(page) && Boolean(pieceWholeField(pointer)), find: ({ snapshot, page, pointer, value, edits }) => locatePiece(snapshot, page, pointer, value, edits) },
  itemLink: { takes: ({ page, pointer }) => !isPageTarget(page) && isLinkEdit(page, pointer), find: locateItemLink },
  docField: { takes: ({ page }) => !isPageTarget(page), find: locateDocField },
  pageMeta: { takes: () => true, find: ({ snapshot, page, pointer, value }) => locateMeta(snapshot, page, pointer, value) },
  sectionDesign: { takes: ({ pointer }) => VARIANT_RE.test(pointer), find: ({ registry, snapshot, page, pointer, value, layouts }) => locateVariant(registry, snapshot, page, pointer, value, layouts) },
  ownButton: { takes: ({ pointer, value }) => OWN_BUTTON_RE.test(pointer) && value === null, find: ({ registry, snapshot, page, pointer, layouts, edits }) => locateOwnButton(registry, snapshot, page, pointer, layouts, edits) },
  buttonLook: { takes: ({ pointer }) => pointer.endsWith("/style"), find: ({ registry, snapshot, page, pointer, value, layouts, lists }) => locateStyle(registry, snapshot, page, pointer, value, layouts, lists) },
  hidden: { takes: ({ pointer }) => isHiddenPointer(pointer), find: ({ registry, snapshot, page, pointer, value, layouts, lists, edits }) => locateHidden(registry, snapshot, page, pointer, value, layouts, lists, edits, CONTACT_PATH, catalogPathIn(snapshot)) },
  buttonLink: { takes: ({ pointer }) => pointer.endsWith("/href"), find: ({ registry, snapshot, page, pointer, value, layouts, lists }) => locateHref(registry, snapshot, page, pointer, value, layouts, lists) },
  sectionField: {
    takes: () => true,
    find: ({ registry, snapshot, page, pointer, value, layouts, lists }) => {
      const where = pageField(registry, snapshot, page, pointer, layouts, lists);
      return where && checkedField(where.field, value, where.current, true);
    },
  },
} satisfies Record<string, PointerFamily>;

/** The field a pointer names on a live page or in a live document, its current value, and the value checked for shape (build 1's per-field checks). */
function locate(registry: readonly AnyBlockDefinition[], snapshot: Snapshot, page: string, pointer: string, value: unknown, layouts: Layouts = {}, lists: Lists = {}, edits: readonly Edit[] = [], today = new Date().toISOString().slice(0, 10)): Located {
  const asked: Asked = { registry, snapshot, page, pointer, value, layouts, lists, edits, today };
  for (const family of Object.values<PointerFamily>(POINTER_FAMILIES)) {
    const located = family.takes(asked) ? family.find(asked) : null;
    if (located) return located;
  }
  return { ok: false, problem: CANNOT };
}

/** The edits with one more field set. A value equal to where the field started drops the edit. */
/** What a part of the pricing table (a whole key, or a piece's own entry under it) holds once the change in flight lands: `current`, the live value, with the held edits on it. */
function heldPricingValue(held: readonly Edit[], pointer: string, current: unknown): unknown {
  const covering = held.filter((edit) => edit.page === PRICING_KEY && (edit.pointer === pointer || edit.pointer.startsWith(`${pointer}/`) || pointer.startsWith(`${edit.pointer}/`)));
  if (covering.length === 0) return current;
  const own = PRICING_PIECE_RE.exec(pointer);
  const seed: Record<string, unknown> = own ? { [own[1]]: current === null || current === undefined ? {} : { [own[2]]: current } } : { [pointer.slice(1)]: current };
  const applied = valueAt(withDraftEdits(seed, PRICING_KEY, [...covering]), pointer);
  return applied === undefined ? (own ? null : current) : applied;
}

function withEdit(edits: Edit[], held: Edit[], page: string, pointer: string, located: Extract<Located, { ok: true }>): Edit[] {
  let base = located.current;
  if (page === PRICING_KEY) {
    base = heldPricingValue(held, pointer, located.current);
    // A whole "amounts" or "exact" edit takes in the pieces' own edits already made, merged here so none is lost; a piece's edit made after a whole one goes into it.
    const whole = /^\/(amounts|exact)$/.exec(pointer);
    if (whole) {
      const absorbed = edits.filter((edit) => edit.page === page && edit.pointer.startsWith(`${pointer}/`));
      if (absorbed.length > 0 && isObject(located.value)) {
        const merged: Record<string, unknown> = { ...located.value };
        for (const piece of absorbed) {
          const slug = piece.pointer.slice(pointer.length + 1);
          // The incoming value wins where it already changed this piece; where it still holds what the piece started from, the piece's own change stands.
          if (!deepEqual(merged[slug] ?? null, piece.before)) continue;
          if (piece.value === null) delete merged[slug];
          else merged[slug] = piece.value;
        }
        located = { ...located, value: merged };
      }
      edits = edits.filter((edit) => !absorbed.includes(edit));
    }
    const own = PRICING_PIECE_RE.exec(pointer);
    const parent = own ? edits.find((edit) => edit.page === page && edit.pointer === `/${own[1]}`) : undefined;
    if (own && parent && isObject(parent.value)) {
      const value: Record<string, unknown> = { ...parent.value };
      if (located.value === null) delete value[own[2]];
      else value[own[2]] = located.value;
      const rest = edits.filter((edit) => edit !== parent);
      if (deepEqual(value, parent.before)) return rest;
      rest.splice(edits.indexOf(parent), 0, { ...parent, value });
      return rest;
    }
  }
  const existing = edits.find((edit) => edit.page === page && edit.pointer === pointer);
  const publishing = page !== PRICING_KEY ? held.find((h) => h.page === page && h.pointer === pointer) : undefined;
  const before = existing ? existing.before : publishing ? publishing.value : base;
  const next = edits.filter((edit) => edit !== existing);
  if (!deepEqual(located.value, before)) {
    const edit: Edit = { page, pointer, value: located.value, before, label: changeName(located.field) };
    if (existing) next.splice(edits.indexOf(existing), 0, edit);
    else next.push(edit);
  }
  return next;
}

/** A pointer the owner edited by hand is no longer the last ask's to put back. */
function forgetAsk(draft: Draft, page: unknown, pointer: unknown): void {
  if (!draft.lastAsk) return;
  const items = draft.lastAsk.items.filter((item) => !(item.page === page && item.pointer === pointer));
  const layout = draft.lastAsk.layout;
  const plan = draft.lastAsk.plan;
  if (items.length === 0 && !layout && !plan) delete draft.lastAsk;
  else draft.lastAsk = { items, ...(layout ? { layout } : {}), ...(plan ? { plan } : {}) };
}

/** What the draft holds that becomes operations. `lists` may be left out where a draft has none. */
type Content = Pick<Draft, "edits" | "layouts" | "pages"> & { lists?: Lists; items?: Items; look?: LookRecord | undefined };

const listsOf = (content: Content): Lists => content.lists ?? {};
/** An edit is published when its section is on the page and, in a list, its item is. */
const isLive = (edit: Edit, content: Content): boolean => editIsLive(edit, content.layouts) && listEditIsLive(edit, listsOf(content));
/** The owner's count: live edits, sections, pages, and each item added or taken out of a list. */
const changesIn = (content: Content): number => {
  const covered = coveredBy(content.look, content.edits).length;
  // A section's new address is part of the link that goes to it, and the menu's new order is one change however many pages it moves.
  const counted = content.edits.filter((edit) => !isSpotEdit(edit) && edit.pointer !== MENU_ORDER);
  const reordered = content.edits.some((edit) => edit.pointer === MENU_ORDER) ? 1 : 0;
  // The edits a look covers count as one change.
  // What was saved together in one step is one change.
  const parts = partsOf(content.edits);
  return reordered + countChanges(counted.filter((edit) => listEditIsLive(edit, listsOf(content)) && !parts.has(edit)), content.layouts, content.pages) + countListChanges(listsOf(content), content.layouts, (page) => has(content.pages, page)) + countItemChanges(content.items ?? {}) - Math.max(0, covered - 1);
};

const summaryFor = (content: Content): string => {
  const live = content.edits.filter((edit) => isLive(edit, content));
  const pages = [...new Set([...live.map((edit) => edit.page).filter(isPageTarget), ...Object.keys(content.layouts), ...Object.keys(content.pages), ...Object.keys(listsOf(content))])];
  const docs = new Set([...live.map((edit) => edit.page).filter((target) => !isPageTarget(target)), ...Object.keys(content.items ?? {}).map((key) => `item:${key}`)]).size;
  const total = changesIn(content);
  const count = `${total} ${total === 1 ? "change" : "changes"}`;
  const where = pages[0] === "/" ? "the home page" : pages[0];
  const onPages = pages.length === 1 ? where : `${pages.length} pages`;
  const other = `${docs} other ${docs === 1 ? "detail" : "details"}`;
  const text = pages.length === 0 ? `Edit mode: ${count} on ${other}` : docs === 0 ? `Edit mode: ${count} on ${onPages}` : `Edit mode: ${count} on ${onPages} and ${other}`;
  return text.slice(0, SUMMARY_MAX);
};

/** One edit's operations: one `set`, or for an announcement taken down the three that leave it empty (a link with no words is refused by the notice's own rules). */
function setOperations(edit: Edit): unknown[] {
  if (edit.page !== NOTICE_KEY || edit.pointer !== "/text") return [setOperation(edit)];
  const set = (pointer: string, value: unknown) => ({ op: "set", settings: "notice", pointer, value });
  if (edit.value === "") return [set("/text", ""), set("/link", null), set("/endsOn", null)];
  return [set("/text", edit.value), ...(edit.dropsLink ? [set("/link", null)] : [])];
}

/** An emptied optional line is "set to nothing", which removes the key from its file. */
function setOperation(edit: Edit): unknown {
  if (edit.page === BRAND_TARGET) {
    const field = brandField(edit.pointer);
    if (field?.kind === "font") return { op: "set_font", role: field.role, font: edit.value };
    if (field?.kind === "logo") return { op: "set", settings: "brand", pointer: "/logo", value: edit.value };
    return { op: "set_brand_color", role: field?.kind === "color" ? field.role : "brand", value: edit.value };
  }
  const value = edit.value === "" || ((edit.pointer === "/options" || edit.pointer === SPECIAL_POINTER) && Array.isArray(edit.value) && edit.value.length === 0) ? null : edit.value;
  if (isPageTarget(edit.page)) return { op: "set", page: edit.page, pointer: edit.pointer, value };
  const doc = parseDocKey(edit.page);
  if (doc?.type === "settings") return { op: "set", settings: doc.name, pointer: edit.pointer, value };
  return { op: "set", item: doc?.type === "item" ? `${doc.kind}/${doc.slug}` : "", pointer: edit.pointer, value };
}

/**
 * The draft as operations, in the fixed order of design S5: the sets on existing sections (original indexes) and documents, then each
 * page's removes, moves and inserts, then each new page. Words typed in a removed section, and in a new section (folded into its
 * block instead), make no `set`.
 */
export function operationsFor(content: Content, firstMenuOrder = 10, liveDoc: (target: string) => unknown = () => undefined): unknown[] {
  const sets = content.edits.filter((edit) => newBlockPointer(edit.pointer) === null && !isAddedItemPointer(edit.pointer) && isLive(edit, content)).flatMap((edit) => {
    const end = edit.pointer === "/start" ? endMovedWith(edit.page, edit.value, liveDoc(edit.page), content.edits) : null;
    return end === null ? setOperations(edit) : [...setOperations(edit), setOperation({ ...edit, pointer: "/end", value: end })];
  });
  // Items in a list are addressed by their original place, so they go right after the sets and before any section is removed or moved.
  const items = listOperations(listsOf(content), content.layouts, (page) => has(content.pages, page), content.edits);
  return [...sets, ...items, ...itemOperations(content.items ?? {}), ...structuralOperations(content.layouts, content.pages, content.edits, firstMenuOrder)];
}

/** The next free place in the menu, after the pages that have one. */
function firstMenuOrder(snapshot: Snapshot): number {
  let top = 0;
  for (const page of snapshot.pages.values()) {
    const order = isObject(page) && isObject(page.menu) ? page.menu.order : undefined;
    if (typeof order === "number" && order > top) top = order;
  }
  return top + 10;
}

/** Edits in a section that no layout has any more (taken out by dropping an ask or a page) go with it. */
function pruneEdits(draft: Draft): void {
  const ids = new Set<string>();
  for (const entries of Object.values(draft.layouts)) for (const entry of entries) if (isNewEntry(entry)) ids.add(`${entry.id}`);
  draft.edits = draft.edits.filter((edit) => {
    const named = newBlockPointer(edit.pointer);
    if (named !== null) return has(draft.layouts, edit.page) && ids.has(named.id);
    const item = itemPointer(edit.pointer);
    return item?.added === undefined || hasAdded(draft.lists, edit.page, item.block, item.list, item.added);
  });
}

const ADD_WHY = "Say which page, and what to do with its sections.";

/** The sections of the page asked, as a layout action; or the plain reason it can't be read. */
function parseLayoutInput(input: LayoutInput): { page: string; action: LayoutAction } | string {
  const { page } = input;
  if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return ADD_WHY;
  const key = (value: unknown): value is string => typeof value === "string" && KEY_RE.test(value);
  switch (input.action) {
    case "add": {
      const after = input.after ?? null;
      if (typeof input.type !== "string" || (after !== null && !key(after))) return ADD_WHY;
      if (input.variant !== undefined && input.variant !== null && typeof input.variant !== "string") return ADD_WHY;
      return { page, action: { action: "add", after, type: input.type, ...(typeof input.variant === "string" ? { variant: input.variant } : {}), ...(Array.isArray(input.words) ? { words: input.words as Resolved[], ...(key(input.insteadOf) ? { insteadOf: input.insteadOf } : {}) } : {}) } };
    }
    case "move":
      if (!key(input.block)) return ADD_WHY;
      if (input.direction === "up" || input.direction === "down") return { page, action: { action: "move", block: input.block, direction: input.direction } };
      if (typeof input.to === "number" && Number.isInteger(input.to)) return { page, action: { action: "move", block: input.block, to: input.to } };
      return ADD_WHY;
    case "duplicate":
    case "remove":
    case "restore":
      return key(input.block) ? { page, action: { action: input.action, block: input.block } } : ADD_WHY;
    default:
      return ADD_WHY;
  }
}

export const LIST_ACTIONS: ReadonlySet<string> = new Set(["add-item", "duplicate-item", "remove-item", "restore-item", "move-item", "reset-order"]);
/** The other actions of the layout route: a section's, then a collection item's. `satisfies` fails the type check when a section gets an action that is not here. */
export const SECTION_ACTIONS: readonly string[] = Object.keys({ add: true, move: true, duplicate: true, remove: true, restore: true } satisfies Record<LayoutAction["action"], true>);
export const ITEM_ACTIONS = ["add-doc", "duplicate-doc", "change-doc", "remove-doc", "restore-doc"] as const;
const LIST_WHY = "Say which page, which section and which list.";

/** One item action as a list action; or the plain reason it can't be read. */
/** A section the owner added, by its key. */
const NEW_KEY_RE = /^@[a-z0-9]{6}$/;

function parseListInput(input: LayoutInput): { page: string; action: ListAction } | string {
  const { page, block, list, index } = input;
  if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return LIST_WHY;
  const isSection = (value: unknown): value is SectionRef => (typeof value === "number" ? Number.isInteger(value) && value >= 0 : typeof value === "string" && NEW_KEY_RE.test(value));
  if (!isSection(block) || typeof list !== "string" || !LIST_POINTER_RE.test(list)) return LIST_WHY;
  if (input.action === "add-item") {
    if (input.content !== undefined && input.items !== undefined) return "Send one new item or a list of them, not both.";
    return { page, action: { action: "add-item", block, list, ...(input.content !== undefined ? { content: input.content } : {}), ...(input.items !== undefined ? { items: input.items } : {}) } };
  }
  if (input.action === "reset-order") return { page, action: { action: "reset-order", block, list } };
  if (input.action === "move-item") {
    const ok = (typeof index === "number" && Number.isInteger(index) && index >= 0) || (typeof index === "string" && /^@[1-9][0-9]*$/.test(index));
    if (!ok || (input.direction !== "up" && input.direction !== "down")) return "Say which item to move, and up or down.";
    return { page, action: { action: "move-item", block, list, index: index as number | string, direction: input.direction } };
  }
  if (input.action === "duplicate-item") {
    const ok = (typeof index === "number" && Number.isInteger(index) && index >= 0) || (typeof index === "string" && /^@[1-9][0-9]*$/.test(index));
    return ok ? { page, action: { action: "duplicate-item", block, list, index: index as number | string } } : "Say which item to duplicate.";
  }
  if (input.action === "remove-item") {
    const { batch } = input;
    if (batch !== undefined) return index === undefined && typeof batch === "number" && Number.isInteger(batch) && batch >= 1 ? { page, action: { action: "remove-batch", block, list, batch } } : "Say which item to take out.";
    if (typeof index === "number" && Number.isInteger(index) && index >= 0) return { page, action: { action: "remove-item", block, list, index } };
    if (typeof index === "string" && /^@[1-9][0-9]*$/.test(index)) return { page, action: { action: "remove-item", block, list, index } };
    return "Say which item to take out.";
  }
  if (typeof index === "number" && Number.isInteger(index) && index >= 0) return { page, action: { action: "restore-item", block, list, index } };
  return "Say which item to take back.";
}

/** What a collection item is called: its name or its title. */
const nameOfItem = (json: unknown): string | undefined => (isObject(json) ? [json.name, json.title].find((word): word is string => typeof word === "string" && word !== "") : undefined);

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;


// ---- Undo and Redo, and the change list (build 9, F1 and F2) ----

const SNAP_KEYS = ["edits", "layouts", "base", "pages", "lists", "items", "lastAsk", "look", "stamps"] as const;

/** The draft as it is now, as plain JSON, without its history, review or publishing state. */
function snapOf(draft: Draft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of SNAP_KEYS) if (draft[key] !== undefined) out[key] = draft[key];
  return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
}

/** What the draft holds that Undo puts back; the stamps are only for ordering the list. */
const contentKey = (draft: Draft): string => JSON.stringify([draft.edits, draft.layouts, draft.base, draft.pages, draft.lists, draft.items, draft.lastAsk ?? null, draft.look ?? null]);

function restoreSnap(draft: Draft, snap: Draft): void {
  draft.edits = snap.edits;
  draft.layouts = snap.layouts;
  draft.base = snap.base;
  draft.pages = snap.pages;
  draft.lists = snap.lists;
  draft.items = snap.items;
  if (snap.lastAsk) draft.lastAsk = snap.lastAsk;
  else delete draft.lastAsk;
  if (snap.look) draft.look = snap.look;
  else delete draft.look;
  if (snap.stamps) draft.stamps = snap.stamps;
  else delete draft.stamps;
}

/** The steps are let go while what they changed stands. */
function forgetSteps(draft: Draft): void {
  draft.trimmed = draft.top?.undo?.at ?? draft.trimmed;
  if (draft.trimmed === undefined) delete draft.trimmed;
  delete draft.top;
}

const isLastDay = (edit: Edit): boolean => edit.page === NOTICE_KEY && edit.pointer === "/endsOn";
/**
 * A last day written while the announcement was being taken down was compared with no day at all, though the site still has the
 * old one (the change never landed). True when the newer draft has a last day the kept one does not, so the site's own is read.
 */
const dayToReread = (draft: Draft, kept: Draft): boolean => draft.edits.some(isLastDay) && !kept.edits.some(isLastDay);

/**
 * Puts what a change held back into the draft (it was closed before it got there), under anything the owner did since: a newer
 * edit of the same thing wins. A newer one was compared with the change's own words, which never went live, so it now starts
 * from where the older one did; one that says what the site already says is dropped. `liveDay` is the site's own last day of the
 * announcement, given when a newer edit of it needs it (`dayToReread`).
 */
function putBack(draft: Draft, kept: Draft, liveDay?: unknown): void {
  const at = (edit: Edit): string => `${edit.page}\n${edit.pointer}`;
  const newer = new Map(draft.edits.map((edit) => [at(edit), edit]));
  const back: Edit[] = [];
  for (const old of kept.edits) {
    const now = newer.get(at(old));
    if (!now) {
      back.push(old);
      continue;
    }
    newer.delete(at(old));
    if (!deepEqual(now.value, old.before)) back.push({ ...now, before: old.before });
  }
  const added = [...newer.values()].map((edit) => (liveDay !== undefined && isLastDay(edit) ? { ...edit, before: liveDay } : edit));
  draft.edits = [...back, ...added.filter((edit) => !isLastDay(edit) || !deepEqual(edit.value, edit.before))];
  draft.layouts = { ...kept.layouts, ...draft.layouts };
  draft.base = { ...kept.base, ...draft.base };
  draft.pages = { ...kept.pages, ...draft.pages };
  draft.lists = { ...kept.lists, ...draft.lists };
  draft.items = { ...kept.items, ...draft.items };
  if (!draft.look && kept.look) draft.look = kept.look;
  if (!draft.lastAsk && kept.lastAsk) draft.lastAsk = kept.lastAsk;
  if (kept.stamps || draft.stamps) draft.stamps = { ...kept.stamps, ...draft.stamps };
  forgetSteps(draft);
}

/** A page's or document's name in the owner's words: a page by its menu name or title, an item by the words on it (`namesFor`, when the site was read); never an address or a file name. */
function whereWords(target: string, names: ReadonlyMap<string, string>): string {
  if (isPageTarget(target)) return names.get(target) ?? (target === "/" ? "Home" : upperFirst((target.split("/").pop() ?? "").replace(/-/g, " ")));
  if (target === BRAND_TARGET) return "Your brand";
  const doc = parseDocKey(target);
  if (doc?.type === "item") return names.get(target) ?? upperFirst(itemNamed(doc.kind, itemWordFor(doc.kind, null), undefined));
  return doc?.name === "voice" ? "Your voice" : doc?.name === "pricing" ? "Your prices" : doc?.name === "notice" ? "The top of every page" : "Your business facts";
}

/** The names of pages (their menu names) and items ("Your post “Fresh bread”"): the live ones when the site was read, and those the draft makes. */
function namesFor(snapshot: Snapshot | null, draft: Draft): Map<string, string> {
  const names = new Map<string, string>();
  if (snapshot) for (const entry of listPages(snapshot.pages.values())) names.set(entry.path, entry.name);
  for (const [path, info] of Object.entries(draft.pages)) names.set(path, info.name);
  const item = (key: string, json: unknown): void => {
    const kind = key.split("/")[0];
    names.set(`item:${key}`, upperFirst(itemNamed(kind, itemWordFor(kind, snapshot), nameOfItem(json))));
  };
  if (snapshot) for (const [key, json] of snapshot.items) item(key, json);
  for (const [key, entry] of Object.entries(draft.items)) if (isAdded(entry)) item(key, entry.added);
  return names;
}

/** Whether a value of an edit is a day, written the way a date is stored. */
const isDateEdit = (edit: Edit, value: unknown): value is string => typeof value === "string" && /(?:\bdate|^ends)$/i.test(edit.label) && (isDay(value) || isDayAndTime(value));

/** Whether an edit sends a button on a page somewhere else. */
const isButtonPlace = (edit: Edit): boolean => isPageTarget(edit.page) && /^\/blocks\/.+\/href$/.test(edit.pointer);

/** The words of one edit's value, for the change list: what it was changed to. `today` leaves this year out of a day. */
function editText(kept: Edit, today: string, item = ""): string {
  const edit = { ...kept, label: byItsWords(kept.label, item) };
  const value = edit.value;
  if (isPageTarget(edit.page) && HIDDEN_RE.test(edit.pointer)) return value === true ? `Hid ${edit.label}` : `Showed again ${edit.label}`;
  if (edit.pointer === MENU) return isObject(value) ? `Put in the menu: ${quote(String(value.label))}` : "Taken out of the menu";
  if (edit.page === NOTICE_KEY) {
    if (edit.pointer === "/endsOn") return typeof value === "string" ? `Announcement: shows until ${shortDate(value, today)}` : "Announcement: no last day";
    return value === "" ? "Announcement taken down" : `Announcement: ${quote(value)}`;
  }
  if (edit.page === BUSINESS_KEY && edit.pointer === SPECIAL_POINTER) return specialHoursChanges(edit.before, value, today).join("; ") || `${edit.label}: changed`;
  if (isEnding(edit.label) && (value === null || typeof value === "string")) return endsRow(edit.label, value, today);
  if (isDateEdit(edit, value)) return `${edit.label}: ${whenWords(value, today)}`;
  if (isPageTarget(edit.page) && isHiddenPointer(edit.pointer)) return value === true ? `Hidden: ${edit.label}` : `Shown again: ${edit.label}`;
  if (typeof value === "string") return value.trim() === "" ? `${edit.label}: removed` : `${edit.label}: ${quote(value)}`;
  if (value === null) return `${edit.label}: removed`;
  if (edit.pointer === "/body" && Array.isArray(value)) return `${edit.label} changed`;
  if (isObject(value) && typeof value.src === "string") {
    const was = isObject(edit.before) ? edit.before : {};
    if (value.src !== was.src) return `${edit.label}: new photo${typeof value.alt === "string" && value.alt.trim() !== "" ? ` (${quote(value.alt)})` : ""}`;
    return value.alt !== was.alt ? `${edit.label} description: ${quote(String(value.alt))}` : `${edit.label}: shows another part`;
  }
  return `${edit.label}: changed`;
}

/** The place the section would be put back to: after the last section that started before it, among the sections still on the page (1-based). */
function backPlace(entries: readonly LayoutEntry[], entry: LayoutEntry): number {
  const kept = entries.filter((item) => item.removed !== true && item !== entry);
  let place = 1;
  kept.forEach((item, index) => {
    if (!isNewEntry(item) && !isNewEntry(entry) && item.from < entry.from) place = index + 2;
  });
  return place;
}

/** The owner's word for one item of a kind: the fixed words, or for a catalog piece the catalog's own item word. */
function itemWordFor(kind: string, snapshot: Snapshot | null): string {
  if (kind !== "catalog") return ITEM_WORD[kind] ?? "item";
  return catalogSettingsOf(snapshot?.settings.get("catalog"))?.itemWord.singular ?? "piece";
}

const CATALOG_OFF = "Catalog editing isn't turned on for this site.";
const NO_CATALOG = "This site has no catalog yet.";

/** The items one publish would change: those added, hidden or taken out, and those whose fields changed. */
function itemsTouched(draft: Draft): Set<string> {
  const touched = new Set<string>(Object.keys(draft.items));
  for (const edit of draft.edits) {
    const doc = parseDocKey(edit.page);
    if (doc?.type === "item") touched.add(`${doc.kind}/${doc.slug}`);
  }
  return touched;
}

/** A catalog piece's status once the draft's item entries are applied. */
function pieceStatus(draft: Draft, key: string, json: unknown): "live" | "draft" | "archived" {
  const entry = draft.items[key];
  if (entry && isAdded(entry)) return entry.added.status === "live" ? "live" : "draft";
  if (entry && isStatusChange(entry)) return entry.status;
  const status = isObject(json) ? json.status : undefined;
  return status === "live" || status === "archived" ? status : "draft";
}

/** A piece as the Piece screen needs it: its status, availability, photos, filters and base price with the draft applied, and the words a visitor sees as its price. */
function pieceOf(snapshot: Snapshot, draft: Draft, key: string, doc: Record<string, unknown>): NonNullable<EditorDoc["piece"]> {
  const slug = key.slice("item:catalog/".length);
  const applied = withDraftEdits(doc, key, heldAndDraft(draft));
  const record = isObject(applied) ? applied : {};
  return {
    status: pieceStatus(draft, `catalog/${slug}`, doc),
    available: record.available !== false,
    photos: Array.isArray(record.photos) ? record.photos : [],
    filters: isObject(record.filters) ? record.filters : {},
    price: record.price ?? null,
    shown: visitorPrice(record, pricingOf(withDraftEdits(snapshot.settings.get("pricing"), PRICING_KEY, heldAndDraft(draft))), slug),
    options: optionsOf(record),
    priced: pricedGroups(withDraftEdits(snapshot.settings.get("pricing"), PRICING_KEY, heldAndDraft(draft)), slug),
  };
}

const optionsOf = (record: Record<string, unknown>): string[] => (Array.isArray(record.options) ? record.options.filter((entry): entry is string => typeof entry === "string") : []);

/** The option groups a piece has its own amounts or exact prices for: the sheet shows an empty row for a group with neither. */
function pricedGroups(table: unknown, slug: string): string[] {
  if (!isObject(table)) return [];
  const found = new Set<string>();
  for (const key of ["amounts", "exact"] as const) {
    const mine = isObject(table[key]) ? table[key][slug] : undefined;
    if (isObject(mine)) for (const [group, choices] of Object.entries(mine)) if (isObject(choices) && Object.keys(choices).length > 0) found.add(group);
  }
  return groupIdsOf(table).filter((id) => found.has(id));
}

/** The option groups at least half of the live pieces use, in the table's order; none when no piece is live. */
function usualOptions(snapshot: Snapshot, draft: Draft, groups: readonly string[]): string[] {
  const live: Record<string, unknown>[] = [];
  for (const [key, json] of snapshot.items) {
    if (!key.startsWith("catalog/") || !isObject(json) || pieceStatus(draft, key, json) !== "live") continue;
    const applied = withDraftEdits(json, `item:${key}`, heldAndDraft(draft));
    if (isObject(applied)) live.push(applied);
  }
  for (const [key, entry] of Object.entries(draft.items)) if (key.startsWith("catalog/") && isAdded(entry) && entry.added.status === "live") live.push(entry.added);
  if (live.length === 0) return [];
  return groups.filter((id) => live.filter((record) => optionsOf(record).includes(id)).length * 2 >= live.length).slice(0, MAX_ITEM_OPTIONS);
}

/** Every catalog piece with the draft applied: live ones first (by order, then name), then drafts and hidden ones, the newest first. */
function catalogPieces(snapshot: Snapshot, draft: Draft): CatalogPiece[] {
  const rawPricing = withDraftEdits(snapshot.settings.get("pricing"), PRICING_KEY, heldAndDraft(draft));
  const pricing = pricingOf(rawPricing);
  const edits = heldAndDraft(draft);
  const rows: { piece: CatalogPiece; order: number; added: number }[] = [];
  const push = (slug: string, json: Record<string, unknown>, added: number): void => {
    const first = Array.isArray(json.photos) ? json.photos[0] : undefined;
    const cover = isObject(first) && typeof first.src === "string" ? { src: first.src, alt: typeof first.alt === "string" ? first.alt : "" } : null;
    rows.push({ piece: { slug, name: typeof json.name === "string" ? json.name : slug, status: pieceStatus(draft, `catalog/${slug}`, json), available: json.available !== false, cover, price: visitorPrice(json, pricing, slug), options: optionsOf(json), priced: pricedGroups(rawPricing, slug) }, order: typeof json.order === "number" ? json.order : 0, added });
  };
  for (const [key, json] of snapshot.items) {
    if (!key.startsWith("catalog/") || !isObject(json)) continue;
    const applied = withDraftEdits(json, `item:${key}`, edits);
    if (isObject(applied)) push(key.slice("catalog/".length), { ...applied, status: json.status }, -1);
  }
  Object.entries(draft.items).forEach(([key, entry], at) => {
    if (key.startsWith("catalog/") && isAdded(entry)) push(key.slice("catalog/".length), entry.added, at);
  });
  const byName = (a: { piece: CatalogPiece }, b: { piece: CatalogPiece }): number => a.piece.name.localeCompare(b.piece.name);
  const live = rows.filter((row) => row.piece.status === "live").sort((a, b) => a.order - b.order || byName(a, b));
  const rest = rows.filter((row) => row.piece.status !== "live").sort((a, b) => b.added - a.added || b.order - a.order || byName(a, b));
  return [...live, ...rest].map((row) => row.piece);
}

/** Each row of the change list by id, with a signature that changes when the row's change does (no site needed). */
function rowSigs(draft: Draft): Map<string, string> {
  const out = new Map<string, string>();
  const covered = coveredBy(draft.look, draft.edits);
  for (const edit of draft.edits) {
    if (!isLive(edit, draft) || covered.includes(edit)) continue;
    out.set(`e:${edit.page}|${edit.pointer}`, JSON.stringify(edit.value));
  }
  if (draft.look && covered.length > 0) out.set("look", draft.look.id);
  for (const [path, info] of Object.entries(draft.pages)) out.set(`p:${path}`, info.name);
  for (const [page, entries] of Object.entries(draft.layouts)) {
    if (has(draft.pages, page)) continue;
    const moved = movedFrom(entries);
    const kept = entries.filter((entry) => entry.removed !== true);
    for (const entry of entries) {
      const key = `s:${page}|${keyOf(entry)}`;
      if (isNewEntry(entry)) {
        if (entry.removed !== true) out.set(key, "added");
      } else if (standsFor(entries, entry)) continue;
      else if (entry.removed === true) out.set(key, "removed");
      else if (moved.has(entry.from)) out.set(key, `moved${kept.indexOf(entry)}`);
    }
  }
  for (const [key, entry] of Object.entries(draft.items)) out.set(`i:${key}`, isAdded(entry) ? `added:${entry.status ?? "live"}:${JSON.stringify(entry.added)}` : isStatusChange(entry) ? `status:${entry.status}` : "out");
  for (const [page, byKey] of Object.entries(draft.lists)) {
    if (has(draft.pages, page)) continue;
    for (const [key, list] of Object.entries(byKey)) {
      for (const index of list.removed) out.set(`l:${page}|${key}|r${index}`, "removed");
      for (const group of addedGroups(list.added)) out.set(`l:${page}|${key}|${group.batch === undefined ? `a${group.items[0].id}` : `b${group.batch}`}`, "added");
      if (list.order !== undefined) out.set(`l:${page}|${key}|o`, JSON.stringify(list.order));
    }
  }
  return out;
}

/**
 * KV writes held in memory until `flush`, so a call that changes the draft puts each key once (Workers KV allows one write a second per
 * key). They go in the order they were last asked for, which is what a request stopped between two of them leaves behind.
 */
class BufferedKv {
  private readonly pending = new Map<string, { value: string | null; ttl?: number }>();
  private readonly real: DraftKv;
  constructor(real: DraftKv) {
    this.real = real;
  }
  async get(key: string): Promise<unknown> {
    const held = this.pending.get(key);
    if (held) return held.value === null ? null : (JSON.parse(held.value) as unknown);
    return this.real.get(key, "json");
  }
  async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    this.pending.delete(key);
    this.pending.set(key, { value, ttl: options?.expirationTtl });
  }
  /** Another value for a write already held, in its place in the order. */
  amend(key: string, value: string, ttl: number): void {
    this.pending.set(key, { value, ttl });
  }
  async delete(key: string): Promise<void> {
    this.pending.delete(key);
    this.pending.set(key, { value: null });
  }
  held(): ReadonlyMap<string, { value: string | null; ttl?: number }> {
    return new Map(this.pending);
  }
  putBack(held: ReadonlyMap<string, { value: string | null; ttl?: number }>): void {
    this.pending.clear();
    for (const [key, value] of held) this.pending.set(key, value);
  }
  async flush(): Promise<void> {
    for (const [key, held] of this.pending) {
      if (held.value === null) await this.real.delete(key);
      else await this.real.put(key, held.value, held.ttl === undefined ? undefined : { expirationTtl: held.ttl });
    }
    this.pending.clear();
  }
}

type InnerMethods = Omit<DraftMethods, "editOnce" | "editAgain" | "editSavePost" | "editHistory" | "historyLabels" | "nudgeSite" | "planOutline" | "planApply" | "planTry" | "askMarks" | "editSame" | "editSaveGroup" | "editWords">;

interface Built {
  methods: DraftMethods;
  inner: InnerMethods;
  load: (owner: Owner) => Promise<Draft>;
  write: (owner: Owner, draft: Draft) => Promise<void>;
  loadHistory: (owner: Owner, draft: Draft) => Promise<History>;
  saveHistory: (owner: Owner, history: History | null) => Promise<void>;
}

export function createDrafts(deps: DraftDeps): DraftMethods {
  return build(deps).methods;
}

function build(deps: DraftDeps): Built {
  const { kv, registry } = deps;
  /** A target Edit mode changes: a catalog piece only while catalog editing is on. */
  const todayNow = (): string => deps.today?.() ?? new Date().toISOString().slice(0, 10);
  const targetOk = (value: unknown): value is string => isTarget(value) && (deps.catalog === true || !(isCatalogKey(value) || value === PRICING_KEY));
  const keyFor = async (owner: Owner): Promise<string> => `editdraft:${await ownerKey(owner.email)}`;
  const historyKeyFor = async (owner: Owner): Promise<string> => `edithist:${await ownerKey(owner.email)}`;
  /** The whole draft as it was when a change was published, until that change is live (build 13, 4.4). */
  const pendingKeyFor = async (owner: Owner): Promise<string> => `editpending:${await ownerKey(owner.email)}`;

  /**
   * The steps behind `draft`. A change writes its step first and the draft after it, so a step newer than the draft's own newest is one
   * whose change was stopped before it was saved: it is left out.
   */
  async function loadHistory(owner: Owner, draft: Draft): Promise<History> {
    const history = parseHistory(await kv.get(await historyKeyFor(owner), "json")) ?? emptyHistory();
    const newest = draft.top?.undo?.at;
    if (newest === undefined) return { ...history, undo: [] };
    const at = history.undo.findLastIndex((step) => step.at === newest);
    return at === -1 ? history : { ...history, undo: history.undo.slice(0, at + 1) };
  }

  /** Stores the steps under their own key (the oldest drop while it is over 1 MB); null or an empty history removes the key. */
  async function saveHistory(owner: Owner, history: History | null): Promise<void> {
    const key = await historyKeyFor(owner);
    if (history === null || (history.undo.length === 0 && history.redo.length === 0)) await kv.delete(key);
    else await kv.put(key, JSON.stringify(trimmedHistory(history)), { expirationTtl: DRAFT_TTL });
  }

  async function load(owner: Owner): Promise<Draft> {
    return parseDraft(await kv.get(await keyFor(owner), "json"));
  }

  /** A section's new address goes once no link in the draft goes there any more. */
  function dropUnusedSpots(draft: Draft): void {
    if (!draft.edits.some(isSpotEdit)) return;
    const rest = JSON.stringify([draft.edits.filter((edit) => !isSpotEdit(edit)), draft.lists, draft.layouts, draft.pages, draft.items]);
    draft.edits = draft.edits.filter((edit) => !isSpotEdit(edit) || [JSON.stringify(`${edit.page}#${String(edit.value)}`), `](${edit.page}#${String(edit.value)})`].some((link) => rest.includes(link)));
  }

  async function write(owner: Owner, draft: Draft): Promise<void> {
    dropUnusedSpots(draft);
    const key = await keyFor(owner);
    const empty = draft.edits.length === 0 && Object.keys(draft.layouts).length === 0 && Object.keys(draft.pages).length === 0 && Object.keys(draft.lists).length === 0 && Object.keys(draft.items).length === 0 && draft.look === undefined;
    if (empty && draft.published === undefined && draft.review === undefined && draft.lastAsk === undefined && draft.top === undefined && draft.sent === undefined && draft.asked === undefined && draft.trimmed === undefined && draft.publishedAt === undefined) await kv.delete(key);
    else await kv.put(key, JSON.stringify(draft), { expirationTtl: DRAFT_TTL });
  }

  /**
   * What the published change the draft holds has come to. Live: what was kept is dropped. Closed before it got there: it all
   * comes back into the draft. Stopped: it stays held, so the page keeps showing it, and sections wait. Writes each key once.
   *
   * `seen` was loaded before GitHub was asked, so it is never written: the stored draft is loaded again after every slow read, and
   * is changed only if it still waits on the same change. The answer goes on with the draft handed back. What was kept stays under
   * its key with a `restored` time (the next publish replaces it); `waits` says that mark stopped a second restore.
   */
  async function settle(owner: Owner, seen: Draft, listed: ChangeView[]): Promise<{ draft: Draft; done: EditStateData["publishedDone"]; waits?: true }> {
    if (!seen.published) return { draft: seen, done: null };
    const { change } = seen.published;
    const held = listed.find((entry) => entry.change === change);
    const open = held !== undefined && held.state !== "live" && held.state !== "stopped";
    const stuck = held?.state === "stuck";
    // "unknown" says nothing either way.
    if (open && (held.state === "unknown" || (seen.published.stuck === true) === stuck)) return { draft: seen, done: null };
    const closed = held?.state === "stopped";
    const stored = closed ? await kv.get(await pendingKeyFor(owner), "json") : null;
    // A change published before `editpending` was written has only the edits the draft holds: they come back like any others.
    const heldEdits = seen.published.edits;
    const pending = isObject(stored) && stored.change === change ? stored : closed && heldEdits.length > 0 ? { change, draft: { edits: heldEdits } } : null;
    const kept = pending ? parseDraft(pending.draft) : null;

    let draft = await load(owner);
    let liveDay: unknown;
    if (kept && draft.published?.change === change && dayToReread(draft, kept)) {
      liveDay = valueAt(rootOf(await deps.readSite(), NOTICE_KEY), "/endsOn") ?? null;
      draft = await load(owner);
    }
    if (draft.published?.change !== change) return { draft, done: null };
    if (open) {
      if (stuck) draft.published.stuck = true;
      else delete draft.published.stuck;
      await write(owner, draft);
      return { draft, done: null };
    }
    const now = (deps.now?.() ?? new Date()).getTime();
    const restoredAt: unknown = pending !== null && "restored" in pending ? pending.restored : undefined;
    if (typeof restoredAt === "string" && now - Date.parse(restoredAt) < RESTORE_SETTLES_MS) return { draft, done: null, waits: true };
    delete draft.published;
    if (!closed) {
      await write(owner, draft);
      if (held?.state === "live") await kv.delete(await pendingKeyFor(owner));
      return { draft, done: { change, state: held?.state ?? "unknown" } };
    }
    const byOther = held?.closedByOther === true;
    if (!kept) {
      await write(owner, draft);
      return { draft, done: { change, state: "stopped", ...(byOther ? { line: TAKEN_BACK_NEUTRAL } : {}) } };
    }
    const { review } = draft;
    delete draft.review;
    putBack(draft, kept, liveDay);
    // The steps made meanwhile were taken on a draft without these changes: undoing one would lose them.
    await saveHistory(owner, null);
    await write(owner, draft);
    await kv.put(await pendingKeyFor(owner), JSON.stringify({ ...pending, restored: new Date(now).toISOString() }), { expirationTtl: DRAFT_TTL });
    // Last, because it may ask GitHub: nothing is loaded before it and written after.
    if (review !== undefined) await deps.discardProposal(review);
    return { draft, done: { change, state: "stopped", line: byOther ? TAKEN_BACK : TAKEN_BACK_OWN, restored: true } };
  }

  /** The change whose edits this owner has: kept and not back yet, or back in a draft that still holds something. */
  async function heldChange(owner: Owner, draft: Draft): Promise<number | null> {
    const kept = await kv.get(await pendingKeyFor(owner), "json");
    if (!isObject(kept) || typeof kept.change !== "number") return null;
    return draft.published?.change === kept.change || (kept.restored !== undefined && countOf(draft) > 0) ? kept.change : null;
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
  function staleProblems(snapshot: Snapshot, draft: Draft, except?: string): string[] {
    const held = draft.published?.edits ?? [];
    const names = namesFor(snapshot, draft);
    const inWords = (target: string): string => (isPageTarget(target) ? whereWords(target, names) : target === NOTICE_KEY ? "your announcement" : target === BUSINESS_KEY ? "your business details" : lowerFirst(whereWords(target, names)));
    const problems: string[] = [];
    for (const edit of draft.edits) {
      // Words in a new section start from its example, and words in a removed section are not published: neither compares with the page.
      if (newBlockPointer(edit.pointer) !== null || isAddedItemPointer(edit.pointer) || !isLive(edit, draft)) continue;
      // An edit made while a change is publishing starts from that change's text, which the page file only has once it is live.
      const publishing = held.some((h) => h.page === edit.page && h.pointer === edit.pointer && deepEqual(h.value, edit.before)) || (edit.page === PRICING_KEY && held.length > 0 && deepEqual(heldPricingValue(held, edit.pointer, liveValue(snapshot, edit.page, edit.pointer)), edit.before));
      // A document must still be one Edit mode changes (a live item, a field it offers): an item archived since is not published.
      const wholeFact = edit.page === BUSINESS_KEY && factField(edit.pointer) !== undefined;
      const wholePiece = isCatalogKey(edit.page) && pieceWholeField(edit.pointer) !== undefined && isObject(rootOf(snapshot, edit.page));
      const wholePrices = edit.page === PRICING_KEY && ((PRICING_POINTERS as readonly string[]).includes(edit.pointer) || PRICING_PIECE_RE.test(edit.pointer)) && isObject(rootOf(snapshot, PRICING_KEY));
      if (edit.page !== BRAND_TARGET && !isPageTarget(edit.page) && !wholeFact && !wholePiece && !wholePrices && !docEditableFields(edit.page, rootOf(snapshot, edit.page)).some((field) => field.pointer === edit.pointer) && !(isLinkEdit(edit.page, edit.pointer) && itemIsLive(rootOf(snapshot, edit.page)))) {
        problems.push(`"${edit.label}" ${edit.page.startsWith("item:") ? onOrOf(edit.page, names) : `on ${inWords(edit.page)}`} can't be changed here any more. Open Your changes, tap Discard all changes, and make your other changes again.`);
        continue;
      }
      if (!publishing && !deepEqual((VARIANT_RE.test(edit.pointer) && isPageTarget(edit.page) ? variantNow(registry, snapshot, edit.page, edit.pointer) : isHiddenPointer(edit.pointer) && isPageTarget(edit.page) ? hiddenNow(snapshot, edit.page, edit.pointer) : STYLE_RE.test(edit.pointer) && edit.before === "" ? liveValue(snapshot, edit.page, edit.pointer) ?? "" : liveValue(snapshot, edit.page, edit.pointer)) ?? null, edit.before ?? null)) {
        problems.push(`"${edit.label}" ${edit.page.startsWith("item:") ? onOrOf(edit.page, names) : `on ${inWords(edit.page)}`} has changed since you edited it. Open Your changes, tap Discard all changes, and make that change again.`);
      }
    }
    for (const [page, byKey] of Object.entries(draft.lists)) {
      for (const [key, list] of Object.entries(byKey)) {
        const named = parseListKey(key);
        const block = named ? livePage(snapshot, page)?.blocks[named.block] : undefined;
        const now = named && isObject(block) && isObject(block.content) ? block.content[named.pointer.slice(1)] : undefined;
        const same = now === undefined && list.base.length === 0 && named?.pointer === `/${BUTTON_LIST}`;
        if (!same && (!Array.isArray(now) || !deepEqual(now, list.base))) problems.push(`A list on ${inWords(page)} has changed since you started changing it. Open Your changes, tap Discard all changes, and start again.`);
      }
    }
    for (const page of Object.keys(draft.layouts)) {
      if (has(draft.pages, page)) continue;
      const types = livePage(snapshot, page)?.blocks.map((block) => (isObject(block) ? block.type : undefined));
      const base = own(draft.base, page);
      if (!types || !base || types.length !== base.length || types.some((type, i) => type !== base[i])) {
        problems.push(`The sections on ${inWords(page)} have changed since you started changing them. Open Your changes, tap Discard all changes, and start again.`);
      }
    }
    for (const [key, entry] of Object.entries(draft.items)) {
      // The action that fixes an item's own problem is never held up by it.
      if (key === except) continue;
      const live = snapshot.items.get(key);
      if (isAdded(entry)) {
        if (live !== undefined) problems.push(`${names.get(`item:${key}`) ?? "That"} now exists on the site. Open Your changes, tap Discard all changes, and add yours again.`);
      } else if (isStatusChange(entry)) {
        if (!isObject(live) || live.status === entry.status) problems.push(`${names.get(`item:${key}`) ?? "That"} has changed since you ${entry.status === "live" ? "showed" : "hid"} it. Open Your changes, tap Discard all changes, and start again.`);
      } else if (!(isObject(live) && live.status === "live")) {
        problems.push(`${names.get(`item:${key}`) ?? "That"} has changed since you took it out. Open Your changes, tap Discard all changes, and start again.`);
      }
    }
    return problems;
  }

  /**
   * The draft's caps, then the editor's own build on all of it. The problems in plain words, or null when it is fine. A refusal by the
   * site's own checks is said in one plain line, except (`detail`) for a new page, a new item and the catalog, whose forms show which
   * part to put right. Taking something away or back (`takesBack`) is never refused for the room of its photos, though what it covered may
   * come back with them: Publish says when there are too many, and what to do.
   */
  async function problemsWith(owner: Owner, snapshot: Snapshot, content: Content, detail = false, takesBack = false): Promise<string[] | null> {
    const operations = operationsFor(content, firstMenuOrder(snapshot), (target) => rootOf(snapshot, target));
    const past = (ops: readonly unknown[]): boolean => ops.length > MAX_OPERATIONS || pagesOf(ops).size > MAX_PAGES || itemsNamed(ops).size > MAX_ITEMS;
    if (past(operations)) {
      // A draft already past a cap (changes put back on newer ones) must be able to shrink: taking back is never refused for it.
      // Review checks what is left.
      const held = operationsFor(await load(owner), firstMenuOrder(snapshot), (target) => rootOf(snapshot, target));
      if (past(held) && operations.length < held.length) return null;
    }
    if (operations.length > MAX_OPERATIONS) {
      return [FULL_CHANGES];
    }
    if (pagesOf(operations).size > MAX_PAGES) {
      return [FULL_PAGES];
    }
    if (itemsNamed(operations).size > MAX_ITEMS) {
      return [FULL_ITEMS];
    }
    if (operations.length === 0) return null;
    const files = takesBack ? new Set<string>() : newFiles(operations, snapshot, registry);
    // The stored draft is read again only when the total is past the limit, to see whether this change is what adds a file.
    if (files.size > NEW_FILES_PER_PUBLISH) {
      const held = draftFiles(snapshot, await load(owner));
      if (overFiles(held, files)) return [held.size > NEW_FILES_PER_PUBLISH ? filesFull(files, TAKE_BACK_FIRST) : filesFull(files)];
    }
    const outcome = await deps.build(summaryFor(content), operations, owner, snapshot);
    return outcome.ok ? null : detail ? outcome.problems : ownerProblems(outcome, snapshot, content.pages);
  }

  /** What the owner-worded rules read: the site with the draft on it. The upload inbox is read only for a photo that comes from it. */
  async function ruleSite(snapshot: Snapshot, draft: Draft, target: string, value: unknown): Promise<RuleSite> {
    const ref = typeof value === "string" ? value : isObject(value) && typeof value.src === "string" ? value.src : "";
    const uploads = UPLOAD_SRC_RE.test(ref) || ref.includes("](upload:") ? await deps.uploadList() : null;
    const edits = heldAndDraft(draft);
    const wordsOf = (key: string, json: unknown): SeoEntry => {
      const now = withDraftEdits({ title: valueAt(json, "/title"), description: valueAt(json, "/description") }, key, edits.filter((edit) => edit.pointer === "/title" || edit.pointer === "/description"));
      return { file: key, title: valueAt(now, "/title"), description: valueAt(now, "/description") };
    };
    return {
      hasPage: (path) => livePage(snapshot, path) !== null || has(draft.pages, path),
      seo: () => [
        ...[...snapshot.pages].filter(([path]) => path !== target && livePage(snapshot, path) !== null).map(([path, json]) => wordsOf(path, json)),
        ...Object.entries(draft.pages).map(([path, page]) => ({ file: path, title: page.title, description: page.description })),
        ...Object.entries(draft.items).flatMap(([key, entry]) => (isAdded(entry) && key.startsWith("posts/") && `item:${key}` !== target ? [wordsOf(`item:${key}`, entry.added)] : [])),
        ...[...snapshot.items].filter(([key, json]) => key.startsWith("posts/") && `item:${key}` !== target && isObject(json) && json.status === "live").map(([key, json]) => wordsOf(`item:${key}`, json)),
      ],
      uploadName: (src) => uploads?.find((upload) => `upload:${upload.id}` === src)?.name,
      links: {
        hasFile: (href) => snapshot.files.has(href),
        uploadKind: (href) => {
          const found = uploads?.find((upload) => `upload:${upload.id}` === href);
          return found ? (found.kind === "pdf" ? "pdf" : "photo") : undefined;
        },
        hasSpot: (path, anchor) => {
          const page = pageLike(snapshot, draft, path);
          return page !== null && anchorsOn(page, registry, edits).has(anchor);
        },
        booking: deps.bookingLink !== false,
        demo: deps.tryIt === true,
      },
    };
  }

  /** Which line of a post the site's own rules refuse, and why, in the owner's words: its title and summary (each its own), its photo's words, its links. Null when they say nothing. */
  async function postRefusal(snapshot: Snapshot, draft: Draft, target: string, post: { title?: unknown; description?: unknown; image?: unknown; body?: unknown }): Promise<string | null> {
    const site = await ruleSite(snapshot, draft, target, post.image);
    const words: EditableText = { pointer: "", kind: "text", label: "", max: 0, min: 0, required: false };
    const says = (on: string, pointer: string, value: unknown): string | null => ruleRefusal({ target: on, pointer, field: words, value }, site);
    if (says(target, "/title", post.title) !== null) return "Another page already has this title. Give this post its own.";
    if (says(target, "/description", post.description) !== null) return "Another page already has this summary. Give this post its own.";
    const photo = post.image === undefined || post.image === null ? null : ruleRefusal({ target, pointer: "/image", field: { pointer: "/image", kind: "image", label: "", shape: "3:2", required: false, altMax: 200 }, value: post.image }, site);
    if (photo !== null) return photo;
    for (const href of hrefsIn(post.body)) {
      const no = says("/", "/href", href);
      if (no !== null) return no;
    }
    return null;
  }

  const draftFiles = (snapshot: Snapshot | null, content: Content): Set<string> => newFiles(operationsFor(content), snapshot, registry);
  const filesState = (snapshot: Snapshot | null, content: Content): FilesHeld => {
    const files = draftFiles(snapshot, content);
    const why = twiceWhy(files);
    return { held: files.size, max: NEW_FILES_PER_PUBLISH, ...(why === "" ? {} : { why }) };
  };

  async function dropReview(draft: Draft): Promise<void> {
    if (draft.review !== undefined) await deps.discardProposal(draft.review);
    delete draft.review;
  }

  const countOf = (draft: Draft): number => changesIn(draft);
  const countText = (draft: Draft): string => `${plural(countOf(draft), "unpublished change", "unpublished changes")}.`;

  /** The collection kinds that have a live item, which decides whether a list section is offered. */
  function liveKindsOf(snapshot: Snapshot): Set<string> {
    const kinds = new Set<string>();
    for (const [key, item] of snapshot.items) if (isObject(item) && item.status === "live") kinds.add(key.split("/")[0]);
    return kinds;
  }

  const catalogPathOf = catalogPathIn;

  /** The sections of a live page that show a collection, and what the owner may add in each. */
  function collectionViews(blocks: unknown[], draft: Draft, path: string, items: Snapshot["items"]): CollectionView[] {
    const out: CollectionView[] = [];
    const takenOut = (kind: string): string[] => Object.entries(draft.items).filter(([key, entry]) => key.startsWith(`${kind}/`) && !isAdded(entry) && !(isStatusChange(entry) && entry.status === "live")).map(([key]) => key);
    const push = (block: number | string, kind: string | undefined): void => {
      if (kind === undefined) return;
      const word = ITEM_WORD[kind];
      if (word === undefined) return;
      const form = addFormFor(kind, deps);
      const why = draft.published ? publishingWhy(draft) : kind === "testimonials" && !form ? TESTIMONIAL_WHY : undefined;
      // Taken out in an earlier publish, each by its name (never a review's words).
      const taken = [...items].flatMap(([key, json]) => (key.startsWith(`${kind}/`) && !isShippedExample(key) && isObject(json) && json.status === "archived" && draft.items[key] === undefined ? [{ key, name: nameOfItem(json) ?? key.slice(kind.length + 1) }] : [])).sort((a, b) => a.name.localeCompare(b.name));
      out.push({ block, kind, word, canAdd: form !== undefined && why === undefined, ...(why ? { why } : {}), out: takenOut(kind), takenOut: taken, fields: form && why === undefined ? form.fields : [] });
    };
    blocks.forEach((block, index) => push(index, isObject(block) ? registry.find((entry) => entry.type === block.type)?.collection : undefined));
    // A section the owner added (on a live page or a new one) that lists a collection takes new items too.
    for (const entry of own(draft.layouts, path) ?? []) if (isNewEntry(entry) && entry.removed !== true) push(`@${entry.id}`, registry.find((def) => def.type === entry.type)?.collection);
    return out;
  }

  /** The items added in this draft, each with the answers its form was filled with. */
  function addedItems(draft: Draft): AddedItemView[] {
    return Object.entries(draft.items).flatMap(([key, entry]) => {
      const named = parseItemKey(key);
      if (!named || !isAdded(entry) || named.kind === "catalog") return [];
      return [{ key, kind: named.kind, word: ITEM_WORD[named.kind] ?? "item", name: nameOfItem(entry.added) ?? named.slug, values: formValuesOf(named.kind, entry.added), ...(named.kind === "posts" ? { post: { body: entry.added.body, image: entry.added.image ?? null } } : {}), ...(entry.added.photo ? { photo: entry.added.photo } : {}) }];
    });
  }

  /** A page's sections and what the rules need to judge an action on them; null when the path is neither a live page nor a draft new page. */
  function contextFor(snapshot: Snapshot, draft: Draft, path: string): { ctx: LayoutContext; entries: LayoutEntry[]; isNew: boolean } | null {
    const isNew = has(draft.pages, path);
    const live = isNew ? null : livePage(snapshot, path);
    if (!isNew && !live) return null;
    const blocks = live?.blocks ?? [];
    const liveTypes = blocks.map((block) => (isObject(block) && typeof block.type === "string" ? block.type : ""));
    const liveVariants = blocks.map((block, i) => {
      if (isObject(block) && typeof block.variant === "string") return block.variant;
      return registry.find((def) => def.type === liveTypes[i])?.variants[0]?.name ?? "default";
    });
    const ctx: LayoutContext = { page: path, registry, liveKinds: liveKindsOf(snapshot), contactPath: CONTACT_PATH, catalogPath: catalogPathOf(snapshot), liveTypes, liveVariants, liveContents: blocks.map((block) => (isObject(block) ? block.content : null)), liveHidden: blocks.map((block) => isObject(block) && block.hidden === true), edits: draft.edits };
    return { ctx, entries: own(draft.layouts, path) ?? (isNew ? [] : naturalEntries(blocks.length)), isNew };
  }

  function layoutView(snapshot: Snapshot, draft: Draft, path: string): LayoutView | null {
    const found = contextFor(snapshot, draft, path);
    return found ? { page: path, isNew: found.isNew, entries: entryViews(found.entries, found.ctx) } : null;
  }

  /** The words and photos of a new page's own sections, or of the sections the owner added to a page. */
  function newBlocksOf(draft: Draft, path: string): NonNullable<EditStateData["page"]>["blocks"] {
    const out: NonNullable<EditStateData["page"]>["blocks"] = [];
    for (const entry of own(draft.layouts, path) ?? []) {
      if (!isNewEntry(entry) || entry.removed === true) continue;
      const fields = fieldsOf(registry, { type: entry.type, content: entry.content });
      if (!fields || fields.fields.length === 0) continue;
      out.push({ index: `@${entry.id}`, type: fields.type, fields: fields.fields.map((field) => ({ ...field, ...buttonParts(entry.content, field.pointer), value: valueAt(entry.content, field.pointer) })) });
    }
    return out;
  }

  /** The hero a new page starts with: its headline is the page's name. */
  function heroFor(name: string, words: PageInput["words"] = []): LayoutEntry | null {
    const def = registry.find((item) => item.type === "hero" && item.placement.position === "first") ?? registry.find((item) => item.placement.position === "first" && item.placement.onlyOn === undefined);
    if (!def) return null;
    const content = "title" in def.fields ? { title: name, ...Object.fromEntries(words.filter((word) => def.fields[word.name]?.kind === "text").map((word) => [word.name, tidyWords(word.text)])) } : structuredClone(def.example);
    return { id: freshId(), type: def.type, ...(def.variants[0] ? { variant: def.variants[0].name } : {}), content };
  }

  const freshId = (): string => newId();

  /** The palette and fonts after the draft's brand edits, applied the way the operations apply them (same functions, same order); `skip` leaves one pointer's edit out. */
  function draftBrand(file: Record<string, unknown>, draft: Draft, skip?: string): { palette: Palette; fonts: Record<FontRole, string> } {
    const colors = file.colors as Record<string, unknown>;
    const fontsFile = file.fonts as Record<string, unknown>;
    let palette = colors as unknown as Palette;
    const fonts: Record<FontRole, string> = { display: String(fontsFile.display), body: String(fontsFile.body), accent: String(fontsFile.accent) };
    for (const edit of draft.edits) {
      const field = edit.page === BRAND_TARGET && edit.pointer !== skip ? brandField(edit.pointer) : undefined;
      if (!field || field.kind === "logo" || typeof edit.value !== "string") continue;
      if (field.kind === "font") {
        if (CURATED_FONTS[field.role].some((font) => font.id === edit.value)) fonts[field.role] = edit.value;
      } else if (HEX_RE.test(edit.value)) {
        palette = withColor(palette, field.role, edit.value);
      }
    }
    return { palette, fonts };
  }

  /** The logo after the draft: the upload's own size is there when its record has one. */
  function draftLogo(file: Record<string, unknown>, draft: Draft, uploads: StateUpload[] | null): BrandState["logo"] {
    const edit = draft.edits.find((item) => item.page === BRAND_TARGET && item.pointer === "/logo");
    const logo = edit ? edit.value : file.logo;
    if (!isObject(logo) || typeof logo.src !== "string" || typeof logo.alt !== "string") return null;
    const { src, alt } = logo;
    const record = edit ? uploads?.find((upload) => `upload:${upload.id}` === src) : undefined;
    const width = record?.width ?? logo.width;
    const height = record?.height ?? logo.height;
    return { src, alt, ...(typeof width === "number" && typeof height === "number" ? { width, height } : {}) };
  }

  /** The looks offered (build 8, L1): made from the published look, so they hold still while the owner tries them, without the one on the page now. */
  function offersFor(file: Record<string, unknown>, now: LookView): LookView[] {
    const same = (a: LookView, b: LookView): boolean => deepEqual(a.colors, b.colors) && deepEqual(a.fonts, b.fonts);
    return publishedOffers(file).filter((offer) => !same(offer, now)).slice(0, 4);
  }

  /** Every look made from the published look, the one on the page now included (so a second tap can be told it is already on). */
  function publishedOffers(file: Record<string, unknown>): LookView[] {
    const live = file.colors as unknown as Palette;
    const fontsFile = file.fonts as Record<string, unknown>;
    return looksFor(live, file, lookNow(live, { display: String(fontsFile.display), body: String(fontsFile.body), accent: String(fontsFile.accent) }), 5);
  }

  /** The brand with the draft's brand edits applied. */
  function brandState(snapshot: Snapshot, draft: Draft, uploads: StateUpload[] | null): BrandState | null {
    const file = snapshot.settings.get("brand");
    if (!isObject(file) || !isObject(file.colors) || !isObject(file.fonts)) return null;
    const { palette, fonts } = draftBrand(file, draft);
    // Which colors are approved is the site's own (published) color first; each is judged against the draft's palette.
    const live = file.colors as unknown as Palette;
    const rejudged = (list: Swatch[], role: "brand" | "accent"): Swatch[] => list.map((swatch) => judgeSwatch(palette, role, swatch.value));
    const now = lookNow(palette, fonts);
    const tried = draft.look;
    return {
      fixed: deps.fixedBrand,
      colors: { brand: palette.green, accent: palette.rust },
      palette: { ...palette },
      fonts,
      fontOptions: fontOptions(),
      fontVars: FONT_VARS,
      logo: draftLogo(file, draft, uploads),
      logoRules: logoRulesState(deps.photoBytes ?? DEFAULT_PHOTO_BYTES),
      approved: { brand: rejudged(approvedSwatches(file, live, "brand"), "brand"), accent: rejudged(approvedSwatches(file, live, "accent"), "accent") },
      swatches: { brand: rejudged(otherSwatches(file, live, "brand"), "brand"), accent: rejudged(otherSwatches(file, live, "accent"), "accent") },
      looks: deps.fixedBrand ? null : { now, offers: offersFor(file, now) },
      look: tried ? { id: tried.id, name: tried.name } : null,
    };
  }

  /** The brand edits that need the site or the inbox before they are stored: the fixed brand, an unreadable color and a logo that cannot be one. Null when the edit may go on to the build. */
  async function brandProblem(snapshot: Snapshot, draft: Draft, pointer: string, value: unknown): Promise<{ problems: string[]; nearest?: string | null } | null> {
    if (deps.fixedBrand) return { problems: [BRAND_FIXED_MESSAGE] };
    const field = brandField(pointer);
    const file = snapshot.settings.get("brand");
    if (field?.kind === "color" && typeof value === "string" && HEX_RE.test(value.trim().toLowerCase()) && isObject(file) && isObject(file.colors) && isObject(file.fonts)) {
      const judged = judgeSwatch(draftBrand(file, draft, pointer).palette, field.role, value.trim().toLowerCase());
      if (!judged.ok) return { problems: [judged.reason ?? "That color is too hard to read on this site."], nearest: judged.nearest ?? null };
    }
    if (field?.kind === "logo" && isObject(value) && typeof value.src === "string" && UPLOAD_SRC_RE.test(value.src)) {
      const alt = typeof value.alt === "string" ? value.alt.trim() : "";
      if (alt !== "" && alt.length <= LOGO_ALT_MAX) {
        const problem = logoUploadProblem(await deps.uploadList(), value.src);
        if (problem !== null) return { problems: [problem] };
      }
    }
    return null;
  }

  /** Whether a live page shows the opening hours once the draft is live: the site has hours, and a section that draws them is on a page (kept, added or shown again) and not hidden. */
  /** What **Where it goes** can offer besides the pages: the sections of each, the site's PDFs, the booking link and the demo. */
  function linkTargets(snapshot: Snapshot, draft: Draft): LinkTargets {
    const edits = heldAndDraft(draft);
    return {
      spots: listPages(snapshot.pages.values()).flatMap((entry) => {
        const page = pageLike(snapshot, draft, entry.path);
        return page ? spotsOf(page, registry, edits) : [];
      }),
      files: [...snapshot.files].sort().map((href) => ({ href, name: href.slice("/files/".length) })),
      booking: deps.bookingLink !== false,
      demo: deps.tryIt === true ? DEMO_HREF : false,
    };
  }

  /** Every live page for the Menu screen: those in the menu in their order, then the rest by name. */
  function menuPages(snapshot: Snapshot, draft: Draft): MenuPage[] {
    const listed = listPages(snapshot.pages.values());
    const edits = heldAndDraft(draft);
    const inOrder = menuInOrder(listed.map((entry) => [entry.path, snapshot.pages.get(entry.path)] as const), edits);
    const names = new Map(listed.map((entry) => [entry.path, entry.name]));
    const rest = listed.filter((entry) => !inOrder.some((item) => item.path === entry.path)).sort((a, b) => a.name.localeCompare(b.name));
    const shares = (from: number, step: number): boolean => {
      for (let at = from + step; at >= 0 && at < inOrder.length; at += step) if (inOrder[at].places.some((place) => inOrder[from].places.includes(place))) return true;
      return false;
    };
    return [
      ...inOrder.map((entry, at) => ({ path: entry.path, name: entry.label, inMenu: true, earlier: shares(at, -1), later: shares(at, 1) })),
      ...rest.map((entry) => ({ path: entry.path, name: names.get(entry.path) ?? entry.path, inMenu: false, earlier: false, later: false })),
    ];
  }

  function showsHours(snapshot: Snapshot, draft: Draft): boolean {
    const edits = heldAndDraft(draft);
    if (!isObject(valueAt(withDraftEdits(rootOf(snapshot, BUSINESS_KEY), BUSINESS_KEY, edits), "/hours"))) return false;
    if (Object.values(draft.layouts).some((entries) => entries.some((entry) => isNewEntry(entry) && entry.removed !== true && drawsHours(entry.type, deps.registry)))) return true;
    for (const path of snapshot.pages.keys()) {
      const blocks = livePage(snapshot, path)?.blocks ?? [];
      if (!blocks.some((block) => isObject(block) && drawsHours(block.type, deps.registry))) continue;
      const gone = new Set((own(draft.layouts, path) ?? []).flatMap((entry) => (!isNewEntry(entry) && entry.removed === true ? [entry.from] : [])));
      const kept = blocks.map((block, index) => {
        const hidden = edits.filter((edit) => edit.page === path && edit.pointer === `/blocks/${index}/hidden`).pop();
        return gone.has(index) ? null : hidden && isObject(block) ? { ...block, hidden: hidden.value === true } : block;
      });
      if (blocksShowHours(kept, deps.registry)) return true;
    }
    return false;
  }

  function metaState(snapshot: Snapshot, draft: Draft, path: string): { fields: EditorField[] } | null {
    if (livePage(snapshot, path) === null) return null;
    const page = snapshot.pages.get(path);
    return { fields: metaFieldsOf(page).filter((field) => !(deps.fixedMenu && field.pointer === MENU_POINTER)).map((field) => ({ ...field, value: draft.edits.find((edit) => edit.page === path && edit.pointer === field.pointer)?.value ?? valueAt(page, field.pointer) })) };
  }

  /** The address a section has, when it has one of its own. */
  function addressOf(snapshot: Snapshot, draft: Draft, page: string, key: string): string | undefined {
    if (key.startsWith("@")) return own(draft.layouts, page)?.find((item): item is NewEntry => isNewEntry(item) && keyOf(item) === key)?.anchor;
    const block = livePage(snapshot, page)?.blocks[Number(key)];
    const made = heldAndDraft(draft).filter((edit) => edit.page === page && edit.pointer === `/blocks/${key}/anchor`).pop()?.value;
    return [isObject(block) ? block.anchor : undefined, made].find((value): value is string => typeof value === "string");
  }

  /** A section as it looks now, whole: its words, its lists and its design with the draft on them, for a copy. */
  function copyOf(snapshot: Snapshot, draft: Draft, page: string, key: string): Pick<NewEntry, "variant" | "content" | "hidden"> | undefined {
    const block: SectionRef = key.startsWith("@") ? key : Number(key);
    const part = sectionNow(registry, snapshot, page, block, draft);
    if (!part) return undefined;
    const design = typeof part.design === "string" ? { variant: part.design } : {};
    if (typeof block === "string") {
      const entry = own(draft.layouts, page)?.filter(isNewEntry).find((item) => keyOf(item) === key);
      return { ...design, content: structuredClone(part.content), ...(entry?.hidden === true ? { hidden: true as const } : {}) };
    }
    const edited = withDraftEdits(snapshot.pages.get(page), page, draft.edits.filter((edit) => !edit.pointer.startsWith("/blocks/@")));
    const now = isObject(edited) && Array.isArray(edited.blocks) && isObject(edited.blocks[block]) ? edited.blocks[block] : {};
    const content: Record<string, unknown> = { ...(isObject(now.content) ? now.content : {}) };
    for (const [name, value] of Object.entries(content)) if (value === null || value === "") delete content[name];
    for (const spec of listSpecs(part.definition)) if (spec.name in part.content) content[spec.name] = part.content[spec.name];
    if (Array.isArray(content[BUTTON_LIST]) && content[BUTTON_LIST].length === 0) delete content[BUTTON_LIST];
    return { ...design, content: structuredClone(content), ...(now.hidden === true ? { hidden: true as const } : {}) };
  }

  /** How many entries a list action leaves, and how many of them show; the most first for several added at once, down to one more. */
  function countsAfter(action: ListAction, shown: readonly ShownItem[], current: ListDraft | undefined): { all: number; shown: number }[] {
    const now = { all: shown.length, shown: showing(shown) };
    const after = (all: number, seen = all): { all: number; shown: number } => ({ all: now.all + all, shown: now.shown + seen });
    const hides = (item: ShownItem | undefined): number => (item && showing([item]) === 0 ? 0 : -1);
    if (action.action === "add-item") return Array.isArray(action.items) ? Array.from({ length: Math.min(action.items.length, BATCH_MAX) }, (_, at, most = Math.min((action.items as unknown[]).length, BATCH_MAX)) => after(most - at)) : [after(1)];
    if (action.action === "restore-item" || action.action === "duplicate-item") return [after(1)];
    if (action.action === "remove-item") return [after(-1, hides(shown.find((item) => item.ref === action.index)))];
    if (action.action === "remove-batch") {
      const gone = shown.filter((item) => current?.added.some((entry) => entry.batch === action.batch && `@${entry.id}` === item.ref));
      return [after(-gone.length, -showing(gone))];
    }
    return [];
  }

  /**
   * The design a section goes to so that its list can hold this many, set in `draft`: null when the one it has does, or none does. `counts` are
   * tried in order, so several added at once go to the design that takes the most of them.
   */
  function bendTo(snapshot: Snapshot, draft: Draft, page: string, block: SectionRef, spec: ListSpec, counts: readonly { all: number; shown: number }[]): { spec: ListSpec; line: string } | null {
    const fits = (held: { min: number; max: number }, count: { all: number; shown: number }): boolean => count.all <= held.max && count.shown >= held.min;
    const [wanted] = counts;
    if (wanted === undefined || fits(spec.field, wanted)) return null;
    const part = sectionNow(registry, snapshot, page, block, draft);
    if (!part) return null;
    const designs = designsBeside(part.definition, part.design, part.content, spec.name);
    const found = counts.filter((count) => !fits(spec.field, count) || count === wanted).map((count) => designThatHolds(designs, count.all, count.shown)).find((entry) => entry !== null);
    if (!found) return null;
    const pointer = `/blocks/${block}/variant`;
    if (typeof block === "string") draft.layouts = { ...draft.layouts, [page]: (own(draft.layouts, page) ?? []).map((entry) => (isNewEntry(entry) && keyOf(entry) === block ? { ...entry, variant: found.name } : entry)) };
    else {
      const located = locateVariant(registry, snapshot, page, pointer, found.name, draft.layouts);
      if (!located.ok) return null;
      draft.edits = withEdit(draft.edits, draft.published?.edits ?? [], page, pointer, located);
    }
    return { spec: { ...spec, field: { ...spec.field, min: found.min, max: found.max } }, line: bentLine(spec.field, found, { one: spec.itemWord.toLowerCase(), many: itemWords(spec.itemWord) }) };
  }

  /** Hiding one entry of a list whose design then shows too few: to the design that takes it, set in `draft`. */
  function bendToHide(snapshot: Snapshot, draft: Draft, page: string, pointer: string): string | null {
    const [, key = "", list, at] = ITEM_HIDDEN_RE.exec(pointer) ?? [];
    const block = key.startsWith("@") ? key : Number(key);
    const part = list === undefined ? null : sectionNow(registry, snapshot, page, block, draft);
    const designed = part ? listSpecs(part.definition).find((entry) => entry.pointer === list) : undefined;
    const items = designed && part ? part.content[designed.name] : undefined;
    if (!part || !designed || !Array.isArray(items) || isButtonRow(designed)) return null;
    const spec = specNow(part.definition, designed, part.content, page, block, draft.edits, part.design);
    const seen = showing(wholeItems(items));
    const was = typeof block === "string" ? items[Number(at)] : undefined;
    if (isObject(was) && was.hidden === true) return null;
    return bendTo(snapshot, draft, page, block, spec, [{ all: items.length, shown: seen - 1 }])?.line ?? null;
  }

  /** Adds an item to, takes an item out of, or takes an item back into a list inside a section of a live page. Nothing is stored unless the whole draft builds. */
  async function listSave(owner: Owner, input: LayoutInput): Promise<ToolResult<LayoutSaveData | { problems: string[] } | null>> {
    const parsed = parseListInput(input);
    if (typeof parsed === "string") return problemsOf([parsed]);
    const { page, action } = parsed;
    return guarded<LayoutSaveData | { problems: string[] }>(async () => {
      const snapshot = await deps.readSite();
      const draft = await load(owner);
      if (draft.published) return problemsOf([publishingWhy(draft)]);
      const stale = staleProblems(snapshot, draft);
      if (stale.length > 0) return problemsOf(stale);
      // A section the owner added holds its lists whole: its words are folded in first, then the list itself changes.
      const made = typeof action.block === "string" ? foldSection(own(draft.layouts, page), page, action.block, draft.edits) : null;
      if (made) {
        draft.layouts = { ...draft.layouts, [page]: made.entries };
        draft.edits = made.edits;
      }
      const file = typeof action.block === "string" ? made?.entry : livePage(snapshot, page)?.blocks[action.block];
      const block = isObject(file) ? file : undefined;
      const definition = block ? registry.find((entry) => entry.type === block.type) : undefined;
      const designed: ListSpec | undefined = definition ? listSpecs(definition).find((entry) => entry.pointer === action.list) : undefined;
      const design = block ? (typeof action.block === "string" ? block.variant : designNow(block, page, action.block, draft.edits)) : undefined;
      let spec = definition && designed && block ? specNow(definition, designed, block.content, page, action.block, draft.edits, design) : undefined;
      const liveList = block && definition && spec ? liveListOf(definition, spec, block.content) : undefined;
      if (!definition || !spec || !liveList) return problemsOf([CANT.list]);
      if ((own(draft.layouts, page) ?? []).some((entry) => keyOf(entry) === String(action.block) && entry.removed === true)) return problemsOf(["Take that section back first."]);

      const current = typeof action.block === "string" ? undefined : listDraftFor(draft.lists, page, action.block, action.list);
      const shown = typeof action.block === "string" ? wholeItems(liveList) : shownItems(liveList, current, page, action.block, action.list, draft.edits);
      const example = isObject(definition.example) ? definition.example[spec.name] : undefined;
      // A new button's place: a spot on a page gives that section an address, in the same step.
      let asked: ListAction = action;
      if (action.action === "add-item" && isButtonRow(spec) && isObject(action.content) && isObject(action.content.action) && "spot" in action.content.action) {
        const { spot, ...rest } = action.content.action;
        const place = spotHref(snapshot, draft, spot);
        if (!place.ok) return problemsOf([place.problem]);
        draft.edits = place.edits;
        asked = { ...action, content: { action: { ...rest, href: place.href } } };
      }
      // A list its design has no room for, or too few for, goes to the design that takes it, in the same step.
      const bent = isButtonRow(spec) ? null : bendTo(snapshot, draft, page, action.block, spec, countsAfter(action, shown, current));
      if (bent) spec = bent.spec;
      let result = applyListAction(current, asked, spec, liveList, shown, example);
      if (!result.ok) return problemsOf([result.problem], result.limit);
      if (asked.action === "add-item" && isButtonRow(spec)) {
        const href = valueAt(result.draft?.added[result.draft.added.length - 1]?.content, "/action/href");
        if (typeof href === "string") {
          const no = linkRefusal(href, await ruleSite(snapshot, draft, page, href));
          if (no !== null) return problemsOf([no]);
        }
      }

      // A batch is cut to what one publish can carry: the first that fit go in, as with the list's own room.
      let why: "list" | "files" | undefined;
      let left = result.left ?? 0;
      if (result.added !== undefined && action.action === "add-item" && Array.isArray(action.items)) {
        const batch = result.draft?.added.slice(-result.added).map((item) => item.content) ?? [];
        const held = draftFiles(snapshot, draft);
        const { fit, over } = itemsThatFit(held, batch, spec.item);
        if (left > 0) why = "list";
        if (fit === 0 && batch.length > 0) return problemsOf([filesFull(over, held.size > NEW_FILES_PER_PUBLISH ? TAKE_BACK_FIRST : ADD_MORE)]);
        if (fit < batch.length) {
          why = "files";
          left = action.items.length - fit;
          result = applyListAction(current, { ...action, items: action.items.slice(0, fit) }, spec, liveList, shown, example);
          if (!result.ok) return problemsOf([result.problem]);
        }
      }

      const lists: Lists = { ...draft.lists };
      let id = result.id;
      if (typeof action.block === "string") {
        const after = listAfter(liveList, result.draft);
        const entry = own(draft.layouts, page)?.filter(isNewEntry).find((item) => keyOf(item) === action.block);
        const content = entry && isObject(entry.content) ? entry.content : {};
        if (after.length === 0 && isButtonRow(spec)) delete content[spec.name];
        else content[spec.name] = after;
        // The new item is where it stands now; there is no page file for it to be apart from.
        if (action.action === "duplicate-item") id = String(Number(action.index) + 1);
        else if (id !== undefined) id = String(liveList.length);
        else if (action.action === "move-item" && typeof action.index === "number") id = String(after.indexOf(liveList[action.index]));
      } else {
        const key = listKey(action.block, action.list);
        const onPage = { ...(own(draft.lists, page) ?? {}) };
        if (result.draft === null) delete onPage[key];
        else onPage[key] = result.draft;
        if (Object.keys(onPage).length === 0) delete lists[page];
        else lists[page] = onPage;
      }
      const problems = await problemsWith(owner, snapshot, { edits: draft.edits, layouts: draft.layouts, pages: draft.pages, lists, items: draft.items }, false, action.action !== "add-item" && action.action !== "duplicate-item");
      if (problems) return problemsOf(problems);

      await dropReview(draft);
      draft.lists = lists;
      pruneEdits(draft);
      await write(owner, draft);
      const layout = layoutView(snapshot, draft, page);
      const list = listViews((livePage(snapshot, page)?.blocks ?? []), registry, page, draft.lists, draft.layouts, draft.edits, false).find((entry) => entry.block === action.block && entry.pointer === action.list);
      if (!layout || !list) return problemsOf([CANT.list]);
      const counts = {
        ...(result.added === undefined ? {} : { added: result.added, left, max: spec.field.max, ...(why ? { why } : {}), files: filesState(snapshot, draft) }),
        ...(result.removed === undefined ? {} : { removed: result.removed }),
        ...(bent ? { bent: bent.line } : {}),
      };
      return { text: countText(draft), data: { count: countOf(draft), layout, list, ...(id === undefined ? {} : { id }), ...counts } };
    }, { problems: [GITHUB_DOWN] });
  }

  /** The collections that have something to show once the draft is live. */
  function kindsShown(snapshot: Snapshot, draft: Draft): Set<string> {
    const kinds = new Set([...snapshot.items].flatMap(([key, item]) => (isObject(item) && item.status === "live" && draft.items[key] === undefined ? [key.split("/")[0]] : [])));
    for (const [key, entry] of Object.entries(draft.items)) if (isAdded(entry) ? entry.status !== "draft" : isStatusChange(entry) && entry.status === "live") kinds.add(key.split("/")[0]);
    return kinds;
  }

  /** A page as the spots read it: its sections, without those the draft takes out or hides and those a page built today leaves out. */
  function pageLike(snapshot: Snapshot, draft: Draft, path: string): PageLike | null {
    const live = livePage(snapshot, path);
    if (!live) return null;
    const edits = heldAndDraft(draft);
    const gone = new Set<number>((own(draft.layouts, path) ?? []).flatMap((entry) => (!isNewEntry(entry) && entry.removed === true ? [entry.from] : [])));
    const kinds = kindsShown(snapshot, draft);
    live.blocks.forEach((block, index) => {
      if (!isObject(block) || typeof block.type !== "string") return;
      const definition = registry.find((entry) => entry.type === block.type);
      const typed = (pointer: string, was: unknown): unknown => {
        const edit = edits.filter((entry) => entry.page === path && entry.pointer === pointer).pop();
        return edit ? edit.value : was;
      };
      const ends = definition?.endsOn;
      const content = ends !== undefined && isObject(block.content) ? { ...block.content, [ends]: typed(`/blocks/${index}/content/${ends}`, block.content[ends]) } : block.content;
      if (sectionIsOut({ type: block.type, hidden: typed(`/blocks/${index}/hidden`, block.hidden), content }, definition, todayNow(), (kind) => kinds.has(kind))) gone.add(index);
    });
    return { path, blocks: live.blocks, gone };
  }

  const spotIn = (spot: unknown): { page: string; block: number } | null => (isObject(spot) && typeof spot.page === "string" && PAGE_PATH_RE.test(spot.page) && typeof spot.block === "number" ? { page: spot.page, block: spot.block } : null);

  /** The link to a section of a page, and the draft's edits with that section's new address when it had none. An address is never renamed. */
  function spotHref(snapshot: Snapshot, draft: Draft, spot: unknown): { ok: true; href: string; edits: Edit[] } | { ok: false; problem: string } {
    const named = spotIn(spot);
    const page = named ? pageLike(snapshot, draft, named.page) : null;
    const edits = heldAndDraft(draft);
    const found = page && named ? spotsOf(page, registry, edits).find((entry) => entry.block === named.block) : undefined;
    if (!page || !found) return { ok: false, problem: RULE_WORDS.noSpot };
    // An address that is still on its way to the site, in a change being published: a link to it has to wait for it.
    const block = page.blocks[found.block];
    const settled = (isObject(block) && (typeof block.anchor === "string" || registry.find((entry) => entry.type === block.type)?.fixedAnchor !== undefined)) || draft.edits.some((edit) => edit.page === found.page && edit.pointer === `/blocks/${found.block}/anchor`);
    if (found.anchor !== null && !settled) return { ok: false, problem: draft.published?.stuck === true ? WAITING_LINE : SPOT_ON_ITS_WAY };
    if (found.anchor !== null) return { ok: true, href: `${found.page}#${found.anchor}`, edits: draft.edits };
    const anchor = newAnchor(found.heading, anchorsOn(page, registry, edits));
    return { ok: true, href: `${found.page}#${anchor}`, edits: [...draft.edits, { page: found.page, pointer: `/blocks/${found.block}/anchor`, value: anchor, before: null, label: "Spot" }] };
  }

  /** How many of the draft's new pages go in the menu: each shows at the top of the site too. */
  const newInMenu = (draft: Draft): number => Object.values(draft.pages).filter((entry) => entry.menu).length;

  /** The menu's own changes (build 13): a page in or out, one place earlier or later, and the name of a page only this draft put in. Null when the plain edit path takes it. */
  async function menuSave(owner: Owner, snapshot: Snapshot, draft: Draft, page: string, pointer: string, value: unknown): Promise<ToolResult<EditSaveData | { problems: string[] }> | null> {
    const pending = draft.edits.find((edit) => edit.page === page && edit.pointer === MENU);
    if (pointer === MENU_LABEL && !(pending && isObject(pending.value))) return null;
    if (pointer === MENU && value !== null && !(isObject(value) && typeof value.label === "string")) return problemsOf([CANNOT]);
    if (deps.fixedMenu) return problemsOf([MENU_FIXED_MESSAGE]);
    if (draft.published) return problemsOf([publishingWhy(draft)]);
    const stale = staleProblems(snapshot, draft);
    if (stale.length > 0) return problemsOf(stale);
    if (!livePage(snapshot, page)) return problemsOf([CANT.page]);
    const file = snapshot.pages.get(page);
    const all = listPages(snapshot.pages.values()).map((entry) => [entry.path, snapshot.pages.get(entry.path)] as const);
    const now = menuInOrder(all, draft.edits);
    const live = (path: string): MenuEntry | null => menuOf(path, snapshot.pages.get(path), []);
    let edits = draft.edits.slice();
    const put = (path: string, at: string, next: unknown, before: unknown): void => {
      const old = edits.findIndex((edit) => edit.page === path && edit.pointer === at);
      const edit: Edit = { page: path, pointer: at, value: next, before: old === -1 ? before : edits[old].before, label: at === MENU_ORDER ? "Menu order" : "Menu" };
      if (deepEqual(edit.value, edit.before)) { if (old !== -1) edits.splice(old, 1); }
      else if (old === -1) edits.push(edit);
      else edits.splice(old, 1, edit);
    };
    const change = (path: string, fields: Partial<MenuEntry>): void => {
      const added = edits.find((edit) => edit.page === path && edit.pointer === MENU);
      if (added && isObject(added.value)) put(path, MENU, { ...added.value, ...fields }, live(path));
      else if (fields.order !== undefined) put(path, MENU_ORDER, fields.order, live(path)?.order);
    };
    if (pointer === MENU && value === null) {
      edits = edits.filter((edit) => !(edit.page === page && isMenuPointer(edit.pointer)));
      if (live(page) !== null) edits.push({ page, pointer: MENU, value: null, before: isObject(file) ? file.menu : null, label: "Menu" });
    } else if (pointer === MENU) {
      if (menuOf(page, file, draft.edits) !== null) return { text: countText(draft), data: { count: countOf(draft) } };
      // A page's own entry comes back as it was: one that shows only in the footer takes no room at the top.
      const own = live(page);
      const made = newMenuEntry(isObject(value) ? value.label : undefined, own !== null && !own.places.includes("header") ? [] : now, own !== null && !own.places.includes("header") ? 0 : newInMenu(draft));
      if (!made.ok) return problemsOf([made.problem]);
      edits = edits.filter((edit) => !(edit.page === page && isMenuPointer(edit.pointer)));
      // Taken out in this draft and put back: the page's own entry returns.
      if (live(page) === null) edits.push({ page, pointer: MENU, value: made.entry, before: null, label: "Menu" });
      else if (live(page)?.label !== made.entry.label) edits.push({ page, pointer: MENU_LABEL, value: made.entry.label, before: live(page)?.label, label: "Name in the menu" });
    } else if (pointer === MENU_ORDER) {
      if (value !== "earlier" && value !== "later") return problemsOf([CANNOT]);
      const others = pagesOf(operationsFor({ edits: draft.edits.filter((edit) => edit.pointer !== MENU_ORDER), layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items: draft.items }));
      const made = moveOrder(now, page, value, { live: (path) => live(path)?.order ?? null, touched: others, room: MAX_PAGES - others.size });
      if (!made.ok) return problemsOf([made.problem]);
      for (const [path, order] of made.orders) change(path, { order });
    } else {
      const label = typeof value === "string" ? value.trim() : "";
      const made = newMenuEntry(label, []);
      if (!made.ok) return problemsOf([made.problem]);
      change(page, { label });
    }
    const problems = await problemsWith(owner, snapshot, { edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items: draft.items, look: draft.look });
    if (problems) return problemsOf(problems);
    await dropReview(draft);
    forgetAsk(draft, page, pointer);
    draft.edits = edits;
    await write(owner, draft);
    return { text: countText(draft), data: { count: countOf(draft) } };
  }

  /** Tries a look (build 8, L3): its five brand edits go through `locate`, `withEdit` and the whole-draft build like any other edit. */
  async function lookSave(owner: Owner, snapshot: Snapshot, draft: Draft, id: unknown): Promise<ToolResult<EditSaveData | { problems: string[] }>> {
    const file = snapshot.settings.get("brand");
    if (!isObject(file) || !isObject(file.colors) || !isObject(file.fonts)) return problemsOf([NOT_OFFERED]);
    const offer = typeof id === "string" ? publishedOffers(file).find((item) => item.id === id) : undefined;
    const values = offer ? lookValues(offer.id) : null;
    if (!offer || !values) return problemsOf([NOT_OFFERED]);
    const stale = staleProblems(snapshot, draft);
    if (stale.length > 0) return problemsOf(stale);
    const held = draft.published?.edits ?? [];
    const isFive = (edit: Edit): boolean => edit.page === BRAND_TARGET && (LOOK_POINTERS as readonly string[]).includes(edit.pointer);
    const before = draft.edits.filter(isFive);
    let edits = draft.edits;
    for (const pointer of LOOK_POINTERS) {
      const located = locate(registry, snapshot, BRAND_TARGET, pointer, values[pointer], draft.layouts, draft.lists, draft.edits);
      if (!located.ok) return problemsOf([located.problem]);
      edits = withEdit(edits, held, BRAND_TARGET, pointer, located);
    }
    const after = edits.filter(isFive);
    if (after.length === before.length && after.every((edit, i) => edit.pointer === before[i].pointer && deepEqual(edit.value, before[i].value))) return problemsOf([LOOK_IS_ON]);
    const prior: LookRecord | null = draft.look ? { ...draft.look, prior: null } : null;
    const look: LookRecord = { id: offer.id, name: offer.name, before, prior };
    const problems = await problemsWith(owner, snapshot, { edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items: draft.items, look });
    if (problems) return problemsOf(problems);
    await dropReview(draft);
    for (const pointer of LOOK_POINTERS) forgetAsk(draft, BRAND_TARGET, pointer);
    draft.edits = edits;
    draft.look = look;
    await write(owner, draft);
    return { text: countText(draft), data: { count: countOf(draft) } };
  }

  /** A change to a piece the owner added in this draft (no file yet): judged like any piece, then merged into the piece the draft will add. */
  async function saveAddedPiece(owner: Owner, snapshot: Snapshot, draft: Draft, page: string, pointer: string, value: unknown, key: string, entry: { added: Record<string, unknown>; status?: "draft" }): Promise<ToolResult<EditSaveData | { problems: string[] }>> {
    if (draft.published) return problemsOf([publishingWhy(draft)]);
    const derived: Snapshot = { ...snapshot, items: new Map([...snapshot.items, [key, entry.added]]) };
    const located = locate(registry, derived, page, pointer, value, {}, {}, draft.edits);
    if (!located.ok) return problemsOf([located.problem]);
    const stale = staleProblems(snapshot, draft);
    if (stale.length > 0) return problemsOf(stale);
    const next: Record<string, unknown> = { ...entry.added };
    const name = pointer.slice(1);
    const emptied = located.value === null || (pointer === "/filters" && isObject(located.value) && Object.keys(located.value).length === 0) || (pointer === "/options" && Array.isArray(located.value) && located.value.length === 0);
    if (emptied) delete next[name];
    else next[name] = located.value;
    if (deepEqual(next, entry.added)) return { text: countText(draft), data: { count: countOf(draft) } };
    const items: Items = { ...draft.items, [key]: { ...entry, added: next } };
    const problems = await problemsWith(owner, snapshot, { edits: draft.edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items }, true);
    if (problems) return problemsOf(problems);
    await dropReview(draft);
    draft.items = items;
    await write(owner, draft);
    return { text: countText(draft), data: { count: countOf(draft) } };
  }

  /** New answers for an item the owner added in this draft: judged as adding it was, and still the one added item. */
  async function changeDoc(owner: Owner, input: ItemInput): Promise<ToolResult<ItemSaveData | { problems: string[] } | null>> {
    const named = parseItemKey(input.key);
    if (!named || ITEM_WORD[named.kind] === undefined) return problemsOf(["Say which item."]);
    const key = `${named.kind}/${named.slug}`;
    const word = ITEM_WORD[named.kind] ?? "item";
    return guarded<ItemSaveData | { problems: string[] }>(async () => {
      const snapshot = await deps.readSite();
      const draft = await load(owner);
      if (draft.published) return problemsOf([publishingWhy(draft)]);
      const stale = staleProblems(snapshot, draft, key);
      if (stale.length > 0) return problemsOf(stale);
      const entry = draft.items[key];
      if (!entry || !isAdded(entry)) return problemsOf(["That one is already on your site. Tap its words to change them."]);
      const made: NewItem = changedItem(named.kind, entry.added, input.values, deps);
      if (!made.ok) return problemsOf(made.problems);
      // The owner's tick vouched for these words and this name, so new ones need it again.
      const vouched = ["quote", "name"].every((name) => made.item[name] === entry.added[name]);
      if (named.kind === "testimonials" && !vouched && input.consent !== true) return problemsOf([CONSENT_WHY]);
      const answer = (): ToolResult<ItemSaveData> => ({ text: countText(draft), data: { count: countOf(draft), item: key, word } });
      if (deepEqual(made.item, entry.added)) return answer();
      const no = named.kind === "posts" ? await postRefusal(snapshot, draft, `item:${key}`, made.item) : null;
      if (no !== null) return problemsOf([no]);
      const items: Items = { ...draft.items, [key]: { ...entry, added: made.item } };
      const problems = await problemsWith(owner, snapshot, { edits: draft.edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items }, named.kind !== "posts");
      if (problems) return problemsOf(problems);
      await dropReview(draft);
      draft.items = items;
      await write(owner, draft);
      return answer();
    }, { problems: [GITHUB_DOWN] });
  }

  /** One field set on a page or a document: checked, built with the whole draft, then stored. */
  async function saveAs(owner: Owner, snapshot: Snapshot, draft: Draft, page: string, pointer: string, value: unknown, more: { end?: unknown; endsOn?: unknown; consent?: unknown } = {}): Promise<ToolResult<EditSaveData | { problems: string[] }>> {
    const addedKey = isCatalogKey(page) ? page.slice("item:".length) : null;
    const addedEntry = addedKey === null ? undefined : draft.items[addedKey];
    if (addedKey !== null && addedEntry && isAdded(addedEntry)) return saveAddedPiece(owner, snapshot, draft, page, pointer, value, addedKey, addedEntry);
    if (isPageTarget(page) && VARIANT_RE.test(pointer)) {
      const key = VARIANT_RE.exec(pointer)?.[1] ?? "";
      const no = designRefusal(registry, snapshot, page, key.startsWith("@") ? key : Number(key), value, draft);
      if (no !== null) return problemsOf([no], "design");
    }
    const bent = value === true && isPageTarget(page) ? bendToHide(snapshot, draft, page, pointer) : null;
    const saved = await saveOne(owner, snapshot, draft, page, pointer, value, more);
    return bent === null || saved.isError || !saved.data || "problems" in saved.data ? saved : { ...saved, data: { ...saved.data, bent } };
  }

  async function saveOne(owner: Owner, snapshot: Snapshot, draft: Draft, page: string, pointer: string, value: unknown, more: { end?: unknown; endsOn?: unknown; consent?: unknown }): Promise<ToolResult<EditSaveData | { problems: string[] }>> {
    if (deps.fixedMenu && pointer === MENU_POINTER) return problemsOf([MENU_FIXED_MESSAGE]);
    // An event's day and its end come together: the start is judged beside the new end, never beside the one it replaces.
    const withEnd = pointer === "/start" && "end" in more && parseDocKey(page)?.type === "item";
    const apart = withEnd ? draft.edits.filter((edit) => !(edit.page === page && edit.pointer === "/end")) : draft.edits;
    const located = locate(registry, page === PRICING_KEY ? withAddedPieces(snapshot, draft.items) : snapshot, page, pointer, value, draft.layouts, draft.lists, apart, todayNow());
    if (!located.ok) return problemsOf([located.problem], located.limit);
    if (/^item:testimonials\//.test(page) && (pointer === "/quote" || pointer === "/name") && more.consent !== true && located.value !== (draft.edits.find((edit) => edit.page === page && edit.pointer === pointer)?.value ?? located.current)) return problemsOf([CONSENT_WHY]);
    if (page === BRAND_TARGET) {
      const refused = await brandProblem(snapshot, draft, pointer, value);
      if (refused) return fail(refused.problems.join("\n"), { problems: refused.problems, ...(refused.nearest !== undefined ? { nearest: refused.nearest } : {}) });
    }

    if (isPageTarget(page) && changesNewPart(pointer, located.value)) return saveNewPart(owner, snapshot, draft, page, pointer, located);

    const rule = ruleRefusal({ target: page, pointer, field: located.field, value: located.value, current: located.current }, await ruleSite(snapshot, draft, page, located.value));
    if (rule !== null) return problemsOf([rule]);
    const stale = staleProblems(snapshot, draft);
    if (stale.length > 0) return problemsOf(stale);
    const held = draft.published?.edits ?? [];
    if (page === NOTICE_KEY && pointer === "/endsOn" && located.value !== null && noticeWith(snapshot, [...held, ...draft.edits]).text === "") return problemsOf([WORDS_FIRST]);
    let edits = page === NOTICE_KEY ? withNoticeEdit(snapshot, held, draft.edits, pointer, located, todayNow()) : withEdit(apart, held, page, pointer, located);
    if (page === NOTICE_KEY && pointer === "/text" && located.value !== "" && more.endsOn !== undefined) {
      const day = locateNotice(snapshot, "/endsOn", more.endsOn, todayNow());
      if (!day.ok) return problemsOf([day.problem]);
      edits = markLastDay(draft.edits, withEdit(edits, held, NOTICE_KEY, "/endsOn", day));
    }
    if (page === BUSINESS_KEY && pointer === SPECIAL_POINTER) edits = onItsOwn(edits);
    if (takesButtonOut(page, pointer, located.value)) edits = edits.filter((edit) => !(edit.page === page && edit.pointer.startsWith(`${pointer}/`)));
    if (withEnd && more.end !== endMovedWith(page, located.value, rootOf(snapshot, page), edits)) {
      const ends = locate(registry, snapshot, page, "/end", more.end, draft.layouts, draft.lists, edits, todayNow());
      if (!ends.ok) return problemsOf([ends.problem]);
      // An event with no end keeps none: that is no change. One that had an end and is given none loses it.
      if (!(more.end === null && ends.current === null)) edits = [...edits, { page, pointer: "/end", value: ends.value, before: ends.current, label: changeName(ends.field) }];
    }
    // The whole address replaces any single line changed before it.
    if (page === BUSINESS_KEY && pointer === "/address") edits = edits.filter((edit) => !(edit.page === page && ADDRESS_LINE_RE.test(edit.pointer)));
    const handBrand = page === BRAND_TARGET && isLookPointer(pointer);
    const problems = await problemsWith(owner, snapshot, { edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items: draft.items, ...(handBrand ? {} : { look: draft.look }) }, isCatalogKey(page) || page === PRICING_KEY);
    if (problems) return problemsOf(problems);
    await dropReview(draft);
    forgetAsk(draft, page, pointer);
    if (handBrand) delete draft.look;
    draft.edits = edits;
    await write(owner, draft);
    return { text: countText(draft), data: { count: countOf(draft) } };
  }

  /** The first page that shows each type of section once the draft is live: nothing hidden or taken out, sections the owner added included. */
  function sectionsShown(snapshot: Snapshot, draft: Draft): ShownAt {
    const edits = heldAndDraft(draft);
    const paths = [...listPages(snapshot.pages.values()).map((entry) => entry.path), ...Object.keys(draft.pages)];
    return shownAt(
      paths.map((path) => {
        const blocks = livePage(snapshot, path)?.blocks ?? [];
        const entries: LayoutEntry[] = own(draft.layouts, path) ?? blocks.map((_, from) => ({ from }));
        const sections = entries.flatMap((entry) => {
          if (entry.removed === true) return [];
          if (isNewEntry(entry)) return [{ type: entry.type, key: keyOf(entry) }];
          const block = blocks[entry.from];
          const hidden = edits.filter((edit) => edit.page === path && edit.pointer === `/blocks/${entry.from}/hidden`).pop();
          if (!isObject(block) || typeof block.type !== "string" || (hidden ? hidden.value === true : block.hidden === true)) return [];
          return [{ type: block.type, key: String(entry.from) }];
        });
        return { path, sections };
      }),
      deps.registry,
    );
  }

  /** The change list (build 9, F2): one row per change, newest first, each with the request that takes it back and where it shows. Without the site, titles are generic. */
  function rowsOf(snapshot: Snapshot | null, draft: Draft): ChangeRow[] {
    const at = snapshot ? sectionsShown(snapshot, draft) : null;
    const place = (target: string, pointer: string): ShowsWhere => (snapshot && at ? showsWhere(target, pointer, at, showsHours(snapshot, draft)) : { href: isPageTarget(target) ? target : null });
    const names = namesFor(snapshot, draft);
    const where = (target: string): string => whereWords(target, names);
    const stamps = draft.stamps ?? {};
    const rows: ChangeRow[] = [];
    const add = (row: Omit<ChangeRow, "at">): void => void rows.push({ ...row, at: stamps[row.id] ?? 0 });
    const covered = coveredBy(draft.look, draft.edits);
    const partOf = partsOf(draft.edits);
    // The first words of the item an edit is in, as the site has them; "" when it is in none, or the item has no words.
    const itemWordsOf = (edit: Edit): string => {
      const [, at, list, index] = /^\/blocks\/(\d+)\/content(\/[^/]+)\/(\d+)\//.exec(edit.pointer) ?? [];
      const block = snapshot && index !== undefined && isPageTarget(edit.page) ? livePage(snapshot, edit.page)?.blocks[Number(at)] : undefined;
      const definition = isObject(block) ? registry.find((entry) => entry.type === block.type) : undefined;
      const spec = definition ? listSpecs(definition).find((entry) => entry.pointer === list) : undefined;
      return spec && isObject(block) ? firstWords(spec, valueAt(block.content, `${list}/${index}`)) : "";
    };
    // Where a button goes is said by its words and the name of the place, never by an address.
    const pagesNow = [...names].flatMap(([path, name]) => (isPageTarget(path) ? [{ path, name }] : []));
    const spots = snapshot && draft.edits.some((edit) => isButtonPlace(edit)) ? linkTargets(snapshot, draft).spots : [];
    const spot = (path: string, anchor: string): string | undefined => spots.find((entry) => entry.page === path && entry.anchor === anchor)?.heading;
    const buttonSays = (edit: Edit): string => {
      const pointer = edit.pointer.replace(/href$/, "label");
      const typed = draft.edits.find((other) => other.page === edit.page && other.pointer === pointer)?.value;
      const says = typed ?? (snapshot ? pageField(registry, snapshot, edit.page, pointer, draft.layouts, draft.lists)?.current : "");
      return typeof says === "string" ? quote(says) : "";
    };
    for (const edit of draft.edits) {
      if (!isLive(edit, draft) || covered.includes(edit) || partOf.has(edit) || isSpotEdit(edit) || edit.pointer === MENU_ORDER) continue;
      const parts = edit.pointer === "/body" && !isPageTarget(edit.page) ? ownerBodyChanges(edit.before, edit.value, makeCtx()) : draft.edits.filter((part) => partOf.get(part) === edit).map((part) => partLine(part, todayNow()));
      const onPage = isPageTarget(edit.page);
      const target = onPage ? edit.pointer : `${edit.page}${edit.pointer}`;
      let shows = place(edit.page, edit.pointer);
      // A day off no page shows in its hours is said by the announcement that came with it.
      const said = shows.href === null && draft.edits.some((part) => partOf.get(part) === edit && part.page === NOTICE_KEY);
      if (said) shows = place(NOTICE_KEY, "/text");
      const ends = isEnding(edit.label) && typeof edit.value === "string" ? edit.value : null;
      const goes = isButtonPlace(edit) && typeof edit.value === "string" ? edit.value : null;
      const was = goes !== null ? (typeof edit.before === "string" && edit.before !== "" ? placeName(edit.before, pagesNow, { spot }) : undefined) : wasWords(typeof edit.before === "string" && (isEnding(edit.label) || isDateEdit(edit, edit.before)) ? whenWords(edit.before, todayNow()) : edit.before, edit.value);
      add({ ...(was === undefined ? {} : { was }), ...shows, ...(ends === null ? {} : { note: endsNote(ends, todayNow(), deps.timedAuto === true) }), ...(parts.length === 0 ? {} : { parts }), id: `e:${edit.page}|${edit.pointer}`, text: goes !== null ? buttonGoes(buttonSays(edit), goes, pagesNow, { spot }) : editText({ ...edit, label: nameOnPage(edit.label, edit.page, edit.pointer, draft) }, todayNow(), itemWordsOf(edit)), where: where(edit.page), target: said ? `${NOTICE_KEY}/text` : target, back: { route: "revert", body: { page: edit.page, pointer: edit.pointer } } });
    }
    const reordered = draft.edits.find((edit) => edit.pointer === MENU_ORDER);
    if (reordered) add({ id: "menu-order", text: "The order of your menu", where: "Menu", href: reordered.page, target: null, near: "menu", back: { route: "revert", body: { page: reordered.page, pointer: MENU_ORDER } } });
    if (draft.look && covered.length > 0) add({ id: "look", text: `Look: ${draft.look.name}`, where: where(BRAND_TARGET), href: null, target: null, note: EVERY_PAGE_NOTE, back: { route: "revert", body: { page: BRAND_TARGET, pointer: "/look" } } });
    for (const [path, info] of Object.entries(draft.pages)) add({ id: `p:${path}`, text: `New page: ${info.name}`, where: info.name, href: path, target: null, near: "page", back: { route: "page/drop", body: { path } } });
    for (const [page, entries] of Object.entries(draft.layouts)) {
      if (has(draft.pages, page)) continue;
      const view = snapshot ? layoutView(snapshot, draft, page) : null;
      const moved = movedFrom(entries);
      for (const entry of entries) {
        const key = keyOf(entry);
        const part = isNewEntry(entry) ? partOfPage(view?.entries.find((item) => item.key === key)?.heading ?? "") : partOfFile(view?.entries ?? [], key);
        const base = { id: `s:${page}|${key}`, where: where(page), href: page };
        if (isNewEntry(entry)) {
          const from = entry.insteadOf === undefined ? undefined : entries.find((item) => keyOf(item) === entry.insteadOf);
          const was = from && standsFor(entries, from) === entry ? partOfPage(view?.entries.find((item) => item.key === entry.insteadOf)?.heading ?? "") : null;
          if (was !== null) add({ ...base, text: `Changed ${was} to another kind of part`, target: `section:${key}`, back: { route: "layout", body: { page, action: "restore", block: entry.insteadOf } } });
          else if (entry.removed !== true) add({ ...base, text: `Added ${entry.copyOf === undefined ? "" : "a copy of "}${part}`, target: `section:${key}`, back: { route: "layout", body: { page, action: "remove", block: key } } });
        } else if (standsFor(entries, entry)) continue;
        else if (entry.removed === true) add({ ...base, text: `Removed ${part}`, target: `section:${key}`, back: { route: "layout", body: { page, action: "restore", block: key } } });
        else if (moved.has(entry.from)) add({ ...base, text: `Moved ${part}`, target: `section:${key}`, back: { route: "layout", body: { page, action: "move", block: key, to: backPlace(entries, entry) } } });
      }
    }
    for (const [page, byKey] of Object.entries(draft.lists)) {
      if (has(draft.pages, page)) continue;
      const views = snapshot ? listViews(livePage(snapshot, page)?.blocks ?? [], registry, page, draft.lists, draft.layouts, draft.edits, false) : [];
      for (const [key, list] of Object.entries(byKey)) {
        const named = parseListKey(key);
        if (!named) continue;
        const view = views.find((item) => item.block === named.block && item.pointer === named.pointer);
        const item = (view?.itemWord ?? "Item").toLowerCase();
        const says = (words: string): string => (words !== "" ? `: ${quote(words)}` : "");
        const block = snapshot ? livePage(snapshot, page)?.blocks[named.block] : undefined;
        const definition = isObject(block) ? registry.find((entry) => entry.type === block.type) : undefined;
        const spec = definition ? listSpecs(definition).find((entry) => entry.pointer === named.pointer) : undefined;
        const wordsOf = (content: unknown): string => {
          const on = spec ? itemSays(spec, content) : { words: "", shows: "" };
          return on.words || on.shows;
        };
        const base = { where: where(page), href: page, target: `section:${named.block}` };
        const entries = (snapshot ? layoutView(snapshot, draft, page) : null)?.entries ?? [];
        const home = entries.find((entry) => entry.key === String(named.block));
        const inPart = home ? (partNames(entries).get(home.key) ?? called(home.heading || home.title)) : "";
        const tookOut = (index: number): string => {
          const on = spec ? itemSays(spec, list.base[index]) : { words: "", shows: "" };
          return on.words !== "" ? `${item} ${index + 1}${says(on.words)}` : byItsPlace(item, index + 1, inPart, on.shows);
        };
        for (const index of list.removed) add({ ...base, id: `l:${page}|${key}|r${index}`, text: `Took out ${tookOut(index)}`, back: { route: "layout", body: { page, action: "restore-item", block: named.block, list: named.pointer, index } } });
        const part = partOfPage(home?.heading ?? "", home && partNames(entries).get(home.key));
        for (const group of addedGroups(list.added)) if (group.batch !== undefined) add({ ...base, id: `l:${page}|${key}|b${group.batch}`, text: `Added ${group.items.length} ${itemWords(item)} to ${part}`, back: { route: "layout", body: { page, action: "remove-item", block: named.block, list: named.pointer, batch: group.batch } } });
        for (const added of addedGroups(list.added).flatMap((group) => (group.batch === undefined ? group.items : []))) add({ ...base, id: `l:${page}|${key}|a${added.id}`, text: `Added ${item}${says(wordsOf(foldedItem(added, page, named.block, named.pointer, draft.edits)))}`, back: { route: "layout", body: { page, action: "remove-item", block: named.block, list: named.pointer, index: `@${added.id}` } } });
        if (movedCount(list) > 0) add({ ...base, id: `l:${page}|${key}|o`, text: `Reordered the ${itemWords(item)}`, back: { route: "layout", body: { page, action: "reset-order", block: named.block, list: named.pointer } } });
      }
    }
    for (const [key, entry] of Object.entries(draft.items)) {
      const named = parseItemKey(key);
      if (!named) continue;
      const word = itemWordFor(named.kind, snapshot);
      const json = isAdded(entry) ? entry.added : snapshot?.items.get(key);
      const name = nameOfItem(json);
      const base = { id: `i:${key}`, where: upperFirst(named.kind), ...place(`item:${key}`, ""), target: `item:${key}` };
      const links = isAdded(entry) && named.kind === "posts" ? newPostLinks(entry.added.body) : [];
      if (isAdded(entry)) add({ ...base, ...(links.length === 0 ? {} : { parts: links }), text: `${named.kind === "posts" ? "New post" : `Added ${word}`}: ${name ?? named.slug}${entry.status === "draft" ? " (not shown yet)" : ""}`, back: { route: "layout", body: { page: "/", action: "remove-doc", item: key } } });
      else if (isStatusChange(entry)) add({ ...base, text: entry.status === "live" ? `${named.kind === "catalog" ? `Showed ${word} again` : `Put back ${word}`}: ${name ?? named.slug}` : `Hid ${word}: ${name ?? named.slug}`, back: { route: "layout", body: { page: "/", action: "restore-doc", item: key } } });
      else add({ ...base, text: `Took out ${word}: ${name ?? named.slug}`, back: { route: "layout", body: { page: "/", action: "restore-doc", item: key } } });
    }
    return rows.reverse().sort((a, b) => b.at - a.at);
  }

  /** Remembers the day an upload went into a gallery, for the question about new photos: one read and one write, only when that happened. */
  async function notePhoto(store: BufferedKv, snapshot: Snapshot | null, before: Draft, after: Draft): Promise<void> {
    if (deps.nudges !== true) return;
    const sectionType = (page: string, key: string): unknown => {
      if (key.startsWith("@")) return own(after.layouts, page)?.filter(isNewEntry).find((entry) => `@${entry.id}` === key)?.type;
      const block = snapshot === null ? undefined : livePage(snapshot, page)?.blocks[Number(key)];
      return isObject(block) ? block.type : undefined;
    };
    const srcOf = (value: unknown): unknown => (isObject(value) ? value.src : undefined);
    // A photo picked in the gallery's own Add comes in with the whole new item, not as an edit.
    const held = new Set(JSON.stringify(before.lists).match(UPLOAD_SRCS_RE) ?? []);
    const inItem = Object.entries(after.lists).some(([page, byKey]) =>
      Object.entries(byKey).some(([key, list]) => sectionType(page, String(parseListKey(key)?.block ?? "")) === "gallery" && list.added.some((item) => (JSON.stringify(item.content ?? null).match(UPLOAD_SRCS_RE) ?? []).some((src) => !held.has(src)))),
    );
    const added = inItem || after.edits.some((edit) => {
      const src = srcOf(edit.value);
      const key = /^\/blocks\/([^/]+)\/content\//.exec(edit.pointer)?.[1];
      if (!isPageTarget(edit.page) || key === undefined || typeof src !== "string" || !UPLOAD_SRC_RE.test(src)) return false;
      return srcOf(edited(before, edit.page, edit.pointer)?.value) !== src && sectionType(edit.page, key) === "gallery";
    });
    if (!added) return;
    const next = withPhotoDay(await store.get(NUDGE_SITE_KEY), todayNow());
    if (next !== null) await store.put(NUDGE_SITE_KEY, JSON.stringify(next));
  }

  /**
   * Records one step of history for a draft-changing call: the draft as it was before, labelled in plain words. Nothing is recorded if the call changed nothing or failed.
   * The call runs against a buffered copy of the store, so the draft key and the history key are each put once.
   */
  async function tracked<T>(owner: Owner, page: string, run: (methods: InnerMethods) => Promise<ToolResult<T>>, labelOf: (before: Draft, after: Draft, result: ToolResult<T>, names: ReadonlyMap<string, string>, seen: Snapshot | null) => string, readsNames = false): Promise<ToolResult<T>> {
    const buffer = new BufferedKv(kv);
    // The site is read by the call itself; its page names, when it was read, put the labels in the owner's words.
    let seen: Snapshot | null = null;
    const readSite = async (): Promise<Snapshot> => {
      seen = await deps.readSite();
      return seen;
    };
    const scoped = build({ ...deps, kv: buffer as unknown as DraftKv, readSite });
    const before = await scoped.load(owner);
    const result = await run(scoped.inner);
    if (!result.isError) {
      const after = await scoped.load(owner);
      if (contentKey(before) !== contentKey(after)) {
        const was = rowSigs(before);
        const now = rowSigs(after);
        const stamps: Record<string, number> = {};
        const at = Math.max(Date.now(), ...Object.values(after.stamps ?? {}), 0) + 1;
        for (const [id, sig] of now) stamps[id] = was.get(id) === sig ? (after.stamps?.[id] ?? 0) : at;
        after.stamps = stamps;
        // A later change leaves a plan's step behind: Take back the AI's last change no longer reaches it (Undo still does).
        if (after.lastAsk?.plan && contentKey({ ...after, lastAsk: undefined }) !== contentKey({ ...before, lastAsk: undefined })) delete after.lastAsk;
        // A Take back needs no site of its own; its step does, to be named. With GitHub away it is named by what it is.
        if (readsNames && seen === null) await guarded<null>(async () => ({ text: String((await readSite()).pages.size), data: null }), null);
        const history = await scoped.loadHistory(owner, before);
        const all = [...history.undo, { label: labelOf(before, after, result, namesFor(seen, after), seen).slice(0, 120), page, at: new Date(at).toISOString(), snapshot: snapOf(before) }];
        const kept = keptSteps(after, all, []);
        after.top = topOf(kept);
        await scoped.saveHistory(owner, kept);
        await scoped.write(owner, after);
        await notePhoto(buffer, seen, before, after);
      }
    }
    await buffer.flush();
    return result;
  }

  /** The design of a section the owner added, whether it (or one of its items) shows, or its own button out: a change to the section itself, which goes on the page as it is then. */
  async function saveNewPart(owner: Owner, snapshot: Snapshot, draft: Draft, page: string, pointer: string, located: Extract<Located, { ok: true }>): Promise<ToolResult<EditSaveData | { problems: string[] }>> {
    const [, key = "", part = ""] = NEW_PART_RE.exec(pointer) ?? [];
    if (draft.published) return problemsOf([publishingWhy(draft)]);
    const stale = staleProblems(snapshot, draft);
    if (stale.length > 0) return problemsOf(stale);
    const made = foldSection(own(draft.layouts, page), page, key, draft.edits);
    if (!made) return problemsOf([CANT.part]);
    // Its words stay the owner's own changes while only its design changes, or whether it shows.
    const words = part.startsWith("content/");
    const entry: NewEntry | undefined = words ? made.entry : own(draft.layouts, page)?.filter(isNewEntry).find((item) => keyOf(item) === key);
    if (!entry) return problemsOf([CANT.part]);
    const next: NewEntry = { ...entry };
    if (part === "variant") next.variant = String(located.value);
    else if (part === "hidden") {
      if (located.value === true) next.hidden = true;
      else delete next.hidden;
    } else setPointer(next.content, part.slice("content".length), located.value);
    const edits = words ? made.edits : draft.edits;
    const layouts = { ...draft.layouts, [page]: (own(draft.layouts, page) ?? []).map((item) => (keyOf(item) === key ? next : item)) };
    const problems = await problemsWith(owner, snapshot, { edits, layouts, pages: draft.pages, lists: draft.lists, items: draft.items, look: draft.look });
    if (problems) return problemsOf(problems);
    await dropReview(draft);
    forgetAsk(draft, page, pointer);
    draft.edits = edits;
    draft.layouts = layouts;
    await write(owner, draft);
    return { text: countText(draft), data: { count: countOf(draft) } };
  }

  /** The words and the place of a button that is not published yet, from its one screen: both land as one step, or neither does. */
  async function saveNewButton(owner: Owner, { label, ...link }: Parameters<DraftMethods["editSave"]>[1]): ReturnType<DraftMethods["editSave"]> {
    const pointer = typeof link.pointer === "string" ? link.pointer : "";
    if (!NEW_BUTTON_LINK_RE.test(pointer)) return problemsOf(["Say which button to change."]);
    return guarded<EditSaveData | { problems: string[] }>(async () => {
      const names = namesFor(await deps.readSite(), await load(owner));
      let problems: string[] = [];
      const done = await applyAsOne(owner, `button on ${whereWords(pageOf(link.page), names)}`, async (ops) => {
        for (const step of [{ page: link.page, pointer: pointer.replace(/href$/, "label"), value: label }, link]) {
          const saved = await ops.editSave(owner, step);
          if (!saved.isError) continue;
          problems = isObject(saved.data) && Array.isArray(saved.data.problems) ? saved.data.problems.map(String) : [saved.text];
          return { landed: 0, value: null };
        }
        return { landed: 1, value: null };
      }, false);
      if (done.isError) return problemsOf([done.text]);
      if (problems.length > 0) return problemsOf(problems);
      return { text: done.text, data: { count: done.data?.count ?? 0 } };
    }, { problems: [GITHUB_DOWN] });
  }

  const pageOf = (value: unknown): string => (typeof value === "string" ? value : "/");
  /** "photo 2" for an item of a section the owner added. */
  const newItemName = (entry: NewEntry, pointer: string): string => {
    const [, , list, at] = ITEM_HIDDEN_RE.exec(pointer) ?? [];
    const definition = registry.find((item) => item.type === entry.type);
    const spec = definition ? listSpecs(definition).find((item) => item.pointer === list) : undefined;
    return `${(spec?.itemWord ?? "Item").toLowerCase()} ${Number(at) + 1}`;
  };
  const edited = (draft: Draft, page: string, pointer: string): Edit | undefined => draft.edits.find((edit) => edit.page === page && edit.pointer === pointer);

  /** The headline is the one at the top of a page; the heading of any other part is a section heading, as the ask box says it (ask/context.ts). */
  function nameOnPage(label: string, page: string, pointer: string, draft: Draft): string {
    const key = /^\/blocks\/([^/]+)\//.exec(pointer)?.[1];
    if (label.toLowerCase() !== "headline" || key === undefined || !isPageTarget(page)) return label;
    const top = own(draft.layouts, page)?.find((entry) => entry.removed !== true);
    return key === (top ? keyOf(top) : "0") ? label : "Section heading";
  }

  /** "headline on Home", "your business facts", "look Classic": what a text, photo, brand or business change was, in the owner's words. */
  function editLabel(before: Draft, after: Draft, page: string, pointer: string, names: ReadonlyMap<string, string>, snapshot: Snapshot | null, value?: unknown): string {
    const part = isPageTarget(page) && changesNewPart(pointer, value) ? NEW_PART_RE.exec(pointer) : null;
    const entry = part ? own(after.layouts, page)?.filter(isNewEntry).find((item) => keyOf(item) === part[1]) : undefined;
    if (entry && VARIANT_RE.test(pointer)) return `design of ${partOfPage(partHeading(foldedContent(entry, page, after.edits)))} on ${whereWords(page, names)}`;
    if (entry && !isHiddenPointer(pointer)) return `took out a button on ${whereWords(page, names)}`;
    if (isPageTarget(page) && isHiddenPointer(pointer)) {
      const [, key = "", list = "", at] = ITEM_HIDDEN_RE.exec(pointer) ?? [];
      const item = at === undefined ? null : entryName(snapshot, before, page, { block: key.startsWith("@") ? key : Number(key), list, index: Number(at) });
      const label = item ?? (edited(after, page, pointer) ?? edited(before, page, pointer))?.label ?? (entry && HIDDEN_RE.test(pointer) ? partOfPage(partHeading(foldedContent(entry, page, after.edits))) : entry ? newItemName(entry, pointer) : "section");
      return value === true ? `hid ${label} on ${whereWords(page, names)}` : `showed ${label} again on ${whereWords(page, names)}`;
    }
    if (isPageTarget(page) && pointer === MENU) return isObject(value) ? `put ${whereWords(page, names)} in the menu` : `took ${whereWords(page, names)} out of the menu`;
    if (isPageTarget(page) && pointer === MENU_ORDER) return "the order of your menu";
    if (page === BRAND_TARGET && pointer === "/look") return after.look ? `look ${after.look.name}` : "your look";
    const addedPiece = isCatalogKey(page) ? after.items[page.slice("item:".length)] : undefined;
    if (addedPiece && isAdded(addedPiece)) return `${pieceWholeField(pointer)?.label.toLowerCase() ?? (/^\/(?:name|description)$/.test(pointer) ? pointer.slice(1) : "words")} of ${String(addedPiece.added.name ?? "the new piece")}`;
    const edit = edited(after, page, pointer) ?? edited(before, page, pointer) ?? (pointer === "/start" ? (edited(after, page, "/end") ?? edited(before, page, "/end")) : undefined);
    const label = lowerFirst(nameOnPage(edit?.label ?? "text", page, pointer, after));
    if (page === BUSINESS_KEY) return pointer === SPECIAL_POINTER ? "your days off and different hours" : "your business details";
    if (page === NOTICE_KEY) return pointer === "/endsOn" ? "the announcement's last day" : value === "" || value === null ? "took the announcement down" : "the announcement";
    if (page === PRICING_KEY) return "your prices";
    if (page === VOICE_KEY) return "your voice";
    if (page === BRAND_TARGET) return `your ${label}`;
    return `${label} ${onOrOf(page, names)}`;
  }

  /** "on Home", "of your post “Fresh bread”". */
  const onOrOf = (target: string, names: ReadonlyMap<string, string>): string => (isPageTarget(target) ? `on ${whereWords(target, names)}` : `of ${lowerFirst(whereWords(target, names))}`);

  /** What a Take back was, for its own Undo and Redo: the change by name, after "took back" (step-words.ts says what undoing one means). */
  function revertLabel(before: Draft, page: string, pointer: string, names: ReadonlyMap<string, string>, seen: Snapshot | null): string {
    if (page === BRAND_TARGET && pointer === "/look") return `took back look ${before.look?.name ?? ""}`.trim();
    const edit = edited(before, page, pointer);
    if (page === BUSINESS_KEY && edit) return `took back your ${lowerFirst(edit.label)}`;
    const was = editLabel(before, before, page, pointer, names, seen, edit?.value);
    return `took back ${was.replace(/^(?:hid|showed|put|took)\b/, (did) => ({ hid: "hiding", showed: "showing", put: "putting", took: "taking" })[did] ?? did)}`;
  }

  /** What a plan's one step of history is called: its one change by name where it was a text or photo, else how many landed. */
  function planLabel(before: Draft, after: Draft, landed: number, snapshot: Snapshot): string {
    const was = rowSigs(before);
    const now = rowSigs(after);
    const changed = [...new Set([...was.keys(), ...now.keys()])].filter((id) => was.get(id) !== now.get(id));
    const only = changed.length === 1 ? /^e:([^|]*)\|(.*)$/.exec(changed[0] ?? "") : null;
    const value = only ? edited(after, only[1] ?? "", only[2] ?? "")?.value : undefined;
    return askStepLabel(landed, only ? editLabel(before, after, only[1] ?? "", only[2] ?? "", namesFor(snapshot, after), snapshot, value) : "");
  }

  /** One entry of a list as an ask names it (ask/names.ts), by what is on it; null for one with no words, which goes by its place. */
  function entryName(snapshot: Snapshot | null, draft: Draft, page: string, input: Pick<LayoutInput, "block" | "list" | "index">): string | null {
    const { block: key, list: pointer, index } = input;
    const added = typeof key === "string" ? own(draft.layouts, page)?.filter(isNewEntry).find((entry) => keyOf(entry) === key) : undefined;
    const block = added ? { type: added.type, content: foldedContent(added, page, draft.edits) } : snapshot ? livePage(snapshot, page)?.blocks[Number(key)] : undefined;
    const definition = isObject(block) ? registry.find((entry) => entry.type === block.type) : undefined;
    const spec = definition && listSpecs(definition).find((entry) => entry.pointer === pointer);
    const live = isObject(block) && spec ? valueAt(block.content, spec.pointer) : undefined;
    if (!spec || !Array.isArray(live)) return null;
    const all = added ? wholeItems(live) : shownItems(live, listDraftFor(draft.lists, page, Number(key), spec.pointer), page, Number(key), spec.pointer, draft.edits);
    const at = all.findIndex((item) => String(item.ref) === String(index));
    const words = firstWords(spec, at === -1 ? live[Number(index)] : all[at].content);
    if (words === "") return null;
    return entryCalled(spec.itemWord, words, at === -1 ? null : whichOf(all.map((item) => ({ words: firstWords(spec, item.content), copy: typeof item.ref === "string" })))[at]);
  }

  /** A part of a page for Your changes: which of the page's own parts it is, where two of them have one heading. */
  function partOfFile(entries: readonly EntryView[], key: string): string {
    const heading = entries.find((entry) => entry.key === key)?.heading ?? "";
    const own1 = entries.filter((entry) => !entry.isNew).sort((a, b) => Number(a.key) - Number(b.key)).map((entry) => ({ ...entry, removed: false }));
    return partOfPage(heading, partNames(own1).get(key));
  }

  function layoutLabel(input: LayoutInput, data: unknown, names: ReadonlyMap<string, string>, before: Draft, snapshot: Snapshot | null): string {
    const where = whereWords(pageOf(input.page), names);
    const shown = isObject(data) ? data : {};
    if (typeof input.action === "string" && LIST_ACTIONS.has(input.action)) {
      const list = isObject(shown.list) ? shown.list : {};
      const item = (typeof list.itemWord === "string" ? list.itemWord : "Item").toLowerCase();
      const which = entryName(snapshot, before, pageOf(input.page), input) ?? (typeof input.index === "number" ? `${item} ${input.index + 1}` : `the new ${item}`);
      const several = [shown.added, shown.removed].find((n): n is number => typeof n === "number" && n > 1);
      if (several !== undefined) return `${input.action === "add-item" ? "added" : "took out"} ${several} ${itemWords(item)} on ${where}`;
      if (input.action === "add-item") return `added ${aThing(item)} on ${where}`;
      if (input.action === "duplicate-item") return `duplicated ${which} on ${where}`;
      if (input.action === "move-item") return `moved ${which} ${input.direction === "up" ? "up" : "down"} on ${where}`;
      if (input.action === "reset-order") return `put the ${itemWords(item)} back in order on ${where}`;
      if (input.action === "remove-item") return `took out ${which} on ${where}`;
      return `put back ${which} on ${where}`;
    }
    const entries = isObject(shown.layout) && Array.isArray(shown.layout.entries) ? shown.layout.entries : [];
    const key = input.action === "add" || input.action === "duplicate" ? shown.id : input.block;
    const found = entries.find((entry): entry is Record<string, unknown> => isObject(entry) && entry.key === key);
    // A section that was never published is gone from the page's entries once it is taken out: its name is the one it had.
    const gone = found ? undefined : own(before.layouts, pageOf(input.page))?.find((entry): entry is NewEntry => isNewEntry(entry) && keyOf(entry) === key);
    // Which one it was, where two parts have one heading: as the page stood before.
    const was = snapshot && input.action !== "add" && input.action !== "duplicate" ? layoutView(snapshot, before, pageOf(input.page)) : null;
    const title = partOfPage(found && typeof found.heading === "string" ? found.heading : gone ? partHeading(foldedContent(gone, pageOf(input.page), before.edits)) : "", partNames(was?.entries ?? []).get(String(key)));
    if (input.action === "add" && key !== undefined && input.insteadOf !== undefined) return `changed ${title} to another kind of part on ${where}`;
    if (input.action === "add") return `added ${title} on ${where}`;
    if (input.action === "duplicate") return `duplicated ${title} on ${where}`;
    if (input.action === "remove") return `removed ${title} from ${where}`;
    if (input.action === "restore") return `put back ${title} on ${where}`;
    return `moved ${title} ${input.direction === "up" ? "up" : input.direction === "down" ? "down" : `on ${where}`}`;
  }

  /** The steps there is room for, with the newest one that gave way noted in the draft. */
  function keptSteps(draft: Draft, undo: readonly HistoryStep[], redo: readonly HistoryStep[]): History {
    const kept = trimmedHistory({ undo: undo.slice(-HISTORY_CAP), redo: redo.slice(-HISTORY_CAP) });
    const gone = gaveWay(undo, kept.undo);
    if (gone !== undefined) draft.trimmed = gone;
    return kept;
  }

  const STEP_GONE = "That step can't be undone now: the page changed since.";
  const MOVED_ON = "Your changes moved on in another window. Here they are now.";

  /** Undo or Redo: the newest step's snapshot comes back and the draft as it is now goes to the other list. */
  async function stepHistory(owner: Owner, action: unknown, expect?: unknown): Promise<ToolResult<HistoryData | { problems: string[]; moved?: boolean } | null>> {
    if (action !== "undo" && action !== "redo") return problemsOf(["Say whether to undo or redo."]);
    return guarded<HistoryData | { problems: string[]; moved?: boolean } | null>(async () => {
      const draft = await load(owner);
      const history = await loadHistory(owner, draft);
      const from = action === "undo" ? history.undo : history.redo;
      const step = from.at(-1);
      if (!step) return fail(action === "undo" ? "There is nothing to undo." : "There is nothing to redo.", null);
      if (typeof expect === "string" && expect !== step.at) return fail(MOVED_ON, { problems: [MOVED_ON], moved: true });
      const restored = parseDraft(step.snapshot);
      const current = snapOf(draft);
      const snapshot = await deps.readSite();
      const check: Draft = { ...restored, ...(draft.published ? { published: draft.published } : {}) };
      const stale = staleProblems(snapshot, check);
      if (stale.length > 0) {
        forgetSteps(draft);
        await write(owner, draft);
        await saveHistory(owner, null);
        return fail(STEP_GONE, null);
      }
      await dropReview(draft);
      // It keeps its own stamp both ways: the ask that made it is found by it.
      const back = { label: step.label, page: step.page, at: step.at, snapshot: current };
      restoreSnap(draft, restored);
      const kept = action === "undo" ? keptSteps(draft, history.undo.slice(0, -1), [...history.redo, back]) : keptSteps(draft, [...history.undo, back], history.redo.slice(0, -1));
      const top = topOf(kept);
      if (top) draft.top = top;
      else delete draft.top;
      await write(owner, draft);
      await saveHistory(owner, kept);
      return { text: stepSentence(action === "undo" ? "Undid" : "Redid", step.label), data: { count: countOf(draft), label: step.label, history: nextLabels(draft.top) } };
    }, { problems: [GITHUB_DOWN] });
  }

  const CURRENCY_SIGNS: Record<string, string> = { USD: "$", CAD: "$", AUD: "$", NZD: "$", GBP: "\u00a3", EUR: "\u20ac" };
  const NO_PRICE_EDITS = "Say which prices to change.";
  const noImpact: Impact = { total: 0, lines: [], more: 0 };

  /** Every piece the visitor can or will see (live, and drafts), as the price function reads it, with the draft's edits applied. */
  function priceItemsOf(snapshot: Snapshot, draft: Draft): Map<string, ImpactItem> {
    const out = new Map<string, ImpactItem>();
    const edits = heldAndDraft(draft);
    const put = (slug: string, json: Record<string, unknown>): void => {
      if (pieceStatus(draft, `catalog/${slug}`, json) === "archived") return;
      const price = checkPrice(json.price);
      if (!price.ok) return;
      const options = Array.isArray(json.options) ? json.options.filter((entry): entry is string => typeof entry === "string") : [];
      out.set(slug, { slug, name: typeof json.name === "string" ? json.name : slug, order: typeof json.order === "number" ? json.order : 0, item: { price: price.value, options, perPerson: json.perPerson === true } });
    };
    for (const [key, json] of snapshot.items) {
      if (!key.startsWith("catalog/") || !isObject(json)) continue;
      const applied = withDraftEdits(json, `item:${key}`, edits);
      if (isObject(applied)) put(key.slice("catalog/".length), { ...applied, status: json.status });
    }
    for (const [key, entry] of Object.entries(draft.items)) if (key.startsWith("catalog/") && isAdded(entry)) put(key.slice("catalog/".length), entry.added);
    return out;
  }

  /** The pieces a base price change may touch: every live or draft piece with the draft applied (hidden ones are left out). */
  function pricePiecesOf(snapshot: Snapshot, draft: Draft): PricePiece[] {
    const out: PricePiece[] = [];
    const edits = heldAndDraft(draft);
    const put = (slug: string, json: Record<string, unknown>): void => {
      if (pieceStatus(draft, `catalog/${slug}`, json) === "archived") return;
      out.push({ slug, name: typeof json.name === "string" ? json.name : slug, price: json.price, filters: json.filters });
    };
    for (const [key, json] of snapshot.items) {
      if (!key.startsWith("catalog/") || !isObject(json)) continue;
      const applied = withDraftEdits(json, `item:${key}`, edits);
      if (isObject(applied)) put(key.slice("catalog/".length), { ...applied, status: json.status });
    }
    for (const [key, entry] of Object.entries(draft.items)) if (key.startsWith("catalog/") && isAdded(entry)) put(key.slice("catalog/".length), entry.added);
    return out;
  }

  /** The words of a check or a save: the edits applied to a copy of the draft, the site's own checks run on it, and what it would move. With `commit`, one step of history. */
  async function catalogPlan(owner: Owner, input: CatalogEditsInput, commit: boolean): Promise<ToolResult<CatalogCheckData | CatalogSaveData | { problems: string[] }>> {
    if (deps.catalog !== true) return problemsOf([CATALOG_OFF]);
    const list = input.edits;
    if (!Array.isArray(list) || list.length < 1) return problemsOf([NO_PRICE_EDITS]);
    if (list.length > MAX_PRICE_EDITS) return problemsOf([`One change can hold at most ${MAX_PRICE_EDITS} edits. Make this one first, then the next.`]);
    const wanted: { page: string; pointer: string; value: unknown }[] = [];
    for (const entry of list) {
      if (!isObject(entry) || typeof entry.page !== "string" || typeof entry.pointer !== "string" || !("value" in entry) || !(entry.page === PRICING_KEY || (isCatalogKey(entry.page) && targetOk(entry.page)))) return problemsOf([NO_PRICE_EDITS]);
      wanted.push({ page: entry.page, pointer: entry.pointer, value: entry.value });
    }
    const slugGiven = input.slug === undefined || input.slug === null ? null : input.slug;
    if (slugGiven !== null && (typeof slugGiven !== "string" || !SLUG_RE.test(slugGiven))) return problemsOf([NO_PRICE_EDITS]);

    const snapshot = await deps.readSite();
    const draft = await load(owner);
    const settings = catalogSettingsOf(snapshot.settings.get("catalog"));
    if (settings === null) return problemsOf([NO_CATALOG]);
    const step = amountStep(pricingRawOf(snapshot, draft));
    const base = { impact: noImpact, warn: false, step, itemWord: settings.itemWord };
    const refuse = (problems: string[]): ToolResult<CatalogCheckData> => (commit ? fail(problems.join("\n"), { problems, ...base, refused: true }) : { text: problems.join("\n"), data: { problems, ...base } });
    const stale = staleProblems(snapshot, draft);
    if (stale.length > 0) return refuse(stale);

    const held = draft.published?.edits ?? [];
    let edits = draft.edits;
    const items: Items = { ...draft.items };
    const refused: string[] = [];
    for (const edit of wanted) {
      if (edit.page !== PRICING_KEY && edit.pointer !== "/price" && edit.pointer !== "/options") {
        refused.push("Only prices can be changed here.");
        continue;
      }
      const key = edit.page.slice("item:".length);
      const entry = items[key];
      if (edit.page !== PRICING_KEY && entry && isAdded(entry)) {
        // A piece the owner added in this draft has no file yet: its change goes into the piece the draft will add.
        const derived: Snapshot = { ...snapshot, items: new Map([...snapshot.items, [key, entry.added]]) };
        const located = locate(registry, derived, edit.page, edit.pointer, edit.value, {}, {}, edits);
        if (!located.ok) refused.push(located.problem);
        else {
          const rest = { ...entry.added };
          if (edit.pointer === "/options" && Array.isArray(located.value) && located.value.length === 0) delete rest.options;
          else rest[edit.pointer.slice(1)] = located.value;
          items[key] = { ...entry, added: rest };
        }
        continue;
      }
      const located = locate(registry, edit.page === PRICING_KEY ? withAddedPieces(snapshot, items) : snapshot, edit.page, edit.pointer, edit.value, draft.layouts, draft.lists, edits);
      if (!located.ok) refused.push(located.problem);
      else edits = withEdit(edits, held, edit.page, edit.pointer, located);
    }
    if (refused.length > 0) return refuse([...new Set(refused)]);

    const after: Draft = { ...draft, edits, items };
    const built = await problemsWith(owner, snapshot, { edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items, look: draft.look }, true);
    const rawPricing = snapshot.settings.get("pricing");
    const tableFor = (d: Draft) => pricingOf(withDraftEdits(rawPricing, PRICING_KEY, heldAndDraft(d)));
    const beforeTable = tableFor(draft);
    const afterTable = tableFor(after);
    const was = priceItemsOf(snapshot, draft);
    const now = priceItemsOf(snapshot, after);
    const named = afterTable ?? beforeTable;
    const pieces: Record<string, string> = {};
    const groups: Record<string, string> = {};
    const choices: Record<string, string> = {};
    for (const [slug, found] of now) pieces[slug] = found.name;
    for (const group of named?.groups ?? []) {
      groups[group.id] = group.name;
      for (const choice of group.choices) choices[choice.id] = choice.label;
    }
    const names: PlainNames = { pieces, groups, choices, symbol: named ? (CURRENCY_SIGNS[named.currency] ?? "$") : "$" };
    if (built) return refuse(plainProblems(built, names));

    const changed = new Map<string, PriceItem>();
    for (const [slug, earlier] of was) if (now.has(slug) && !deepEqual(earlier.item, now.get(slug)?.item)) changed.set(slug, earlier.item);
    const impact = beforeTable && afterTable ? priceImpact(beforeTable, afterTable, [...now.values()], changed) : noImpact;
    const inView = slugGiven ?? (() => {
      const pieces = [...new Set(wanted.filter((edit) => isCatalogKey(edit.page)).map((edit) => edit.page.slice("item:catalog/".length)))];
      return pieces.length === 1 ? pieces[0] : null;
    })();
    let shown: string | undefined;
    if (inView !== null && afterTable) {
      const added = after.items[`catalog/${inView}`];
      const file = snapshot.items.get(`catalog/${inView}`);
      const record = added && isAdded(added) ? added.added : isObject(file) ? withDraftEdits(file, `item:catalog/${inView}`, heldAndDraft(after)) : null;
      if (isObject(record)) shown = visitorPrice(record, afterTable, inView);
    }
    const piece = [...new Set(wanted.filter((edit) => isCatalogKey(edit.page)).map((edit) => edit.page.slice("item:catalog/".length)))];
    const label = input.label ?? (piece.length === 1 ? `${now.get(piece[0] ?? "")?.name ?? "one"}'s price` : "prices");
    const data = { problems: [] as string[], impact, warn: impact.total >= CATALOG_WARN_PIECES, ...(shown !== undefined ? { shown } : {}), step, itemWord: settings.itemWord };
    if (!commit) return { text: "Checked.", data };
    await dropReview(draft);
    for (const edit of wanted) forgetAsk(draft, edit.page, edit.pointer);
    draft.edits = edits;
    draft.items = items;
    await write(owner, draft);
    return { text: countText(draft), data: { ...data, count: countOf(draft), label } };
  }

  const pricingRawOf = (snapshot: Snapshot, draft: Draft): unknown => withDraftEdits(snapshot.settings.get("pricing"), PRICING_KEY, heldAndDraft(draft));

  /** The jobs this site can do, from the published pages and settings (never the draft). */
  function jobsOf(snapshot: Snapshot): { list: QuickJob[]; doable: string[] } {
    const view = siteViewOf({
      pages: snapshot.pages.values(),
      business: snapshot.settings.get("business"),
      notice: snapshot.settings.get("notice"),
      sections: deps.registry,
      settings: { fixedMenu: deps.fixedMenu, fixedBrand: deps.fixedBrand, uploads: deps.uploadsOn, catalog: deps.catalog === true, reviews: deps.reviews === true, booking: false, giftCards: false, ...deps.features },
    });
    const list = quickJobs(view, quickOrder(snapshot.quickChanges));
    // A link may only name a job the list offers: the browser knows no other.
    return { list, doable: list.map((job) => job.id) };
  }

  const inner: InnerMethods = {
    async quickJobs() {
      // A short cut, never the way in: whatever goes wrong here, the owner page and Edit mode still open without it.
      try {
        return { text: "Quick changes.", isError: false, data: jobsOf(await (deps.readPagesAndSettings ?? deps.readSite)()) };
      } catch {
        return { text: GITHUB_DOWN, isError: true, data: null };
      }
    },

    async editState(owner, path, docKeys = []) {
      return guarded<EditStateData | null>(async () => {
        const seen = await load(owner);
        const [snapshot, listed, uploads] = await Promise.all([path === null ? Promise.resolve(null) : deps.readSite(), deps.changes(seen.published?.change), path === null ? Promise.resolve(null) : deps.uploadList()]);
        const changes = listed ?? [];
        const latest = changes[0];
        // Before anything reads the draft: a change that was closed puts its changes back into it.
        const { draft, done: publishedDone } = listed === null ? { draft: seen, done: null } : await settle(owner, seen, changes);
        const takenBack = latest?.state === "stopped" && latest.closedByOther === true && latest.told !== undefined;
        const back = takenBack && (await heldChange(owner, draft)) === latest.change;
        const blocks: NonNullable<EditStateData["page"]>["blocks"] = [];
        const found = snapshot !== null && typeof path === "string" && PAGE_PATH_RE.test(path) ? livePage(snapshot, path) : null;
        found?.blocks.forEach((block, index) => {
          const fields = fieldsOf(registry, block);
          if (!fields || fields.fields.length === 0) return;
          const content = isObject(block) ? block.content : undefined;
          blocks.push({ index, type: fields.type, fields: fields.fields.map((field) => ({ ...field, value: valueAt(content, field.pointer) })) });
        });
        const newPage = snapshot !== null && typeof path === "string" ? own(draft.pages, path) : undefined;
        if (snapshot !== null && typeof path === "string") blocks.push(...newBlocksOf(draft, path));
        const docs: EditorDoc[] = [];
        if (snapshot !== null) {
          for (const key of [...new Set(docKeys)].slice(0, MAX_DOC_KEYS)) {
            if (!targetOk(key) || key === NOTICE_KEY) continue;
            const addedPiece = isCatalogKey(key) ? draft.items[key.slice("item:".length)] : undefined;
            const doc = addedPiece && isAdded(addedPiece) ? addedPiece.added : rootOf(snapshot, key);
            const { fields, body } = docFieldsAndBody(key, doc);
            const named = parseDocKey(key);
            const rule = named?.type === "item" ? ITEM_LINK[named.kind] : undefined;
            const url = isObject(doc) && doc.status === "live" ? valueAt(doc, "/url") : undefined;
            const link = rule && typeof url === "string" ? { pointer: "/url", label: rule.label, kind: rule.kind, max: rule.max, value: heldAndDraft(draft).find((edit) => edit.page === key && edit.pointer === "/url")?.value ?? url } : undefined;
            const piece = isCatalogKey(key) && isObject(doc) ? pieceOf(snapshot, draft, key, doc) : undefined;
            if (fields.length > 0 || body || link || piece) docs.push({ key, fields: fields.map((field) => ({ ...field, value: valueAt(doc, field.pointer) ?? missingValue(key, field.pointer) })), ...(link ? { link: { ...link, value: String(link.value) } } : {}), ...(body ? { body: { ...body, value: valueAt(doc, body.pointer) } } : {}), ...(piece ? { piece } : {}) });
          }
        }
        // The announcement comes along on every page that can be edited, so one can be added where none shows. On a page with nothing else to
        // edit it comes only when the page shows it: the editor says "This page can't be edited here." when no page and no document came.
        if (snapshot !== null && (found !== null || newPage !== undefined || docs.length > 0 || docKeys.includes(NOTICE_KEY))) {
          const notice = rootOf(snapshot, NOTICE_KEY);
          const { fields } = docFieldsAndBody(NOTICE_KEY, notice);
          if (fields.length > 0) docs.push({ key: NOTICE_KEY, fields: fields.map((field) => ({ ...field, value: valueAt(notice, field.pointer) ?? missingValue(NOTICE_KEY, field.pointer) })) });
        }
        const businessNow = snapshot === null ? null : withDraftEdits(snapshot.settings.get("business"), BUSINESS_KEY, heldAndDraft(draft));
        const lastAsk = draft.lastAsk ? { count: draft.lastAsk.plan ? draft.lastAsk.plan.count : draft.lastAsk.items.length + (draft.lastAsk.layout ? 1 : 0) } : null;
        const data: EditStateData = {
          ...(path === null || snapshot === null
            ? {}
            : {
                page: found || newPage ? { path: path ?? "", blocks } : null,
                docs,
                business: businessState(businessNow, withDraftEdits(snapshot.settings.get("voice"), VOICE_KEY, heldAndDraft(draft)), todayNow()),
                showsHours: showsHours(snapshot, draft),
                google: googleProfile(businessNow),
                jobs: jobsOf(snapshot).list,
                collections: collectionViews(found?.blocks ?? [], draft, path ?? "", snapshot.items),
                linkTo: linkTargets(snapshot, draft),
                noButtons: [
                  ...(found?.blocks ?? []).map((block, index) => ({ key: index as SectionRef, type: isObject(block) ? block.type : undefined })),
                  ...(own(draft.layouts, path ?? "") ?? []).filter(isNewEntry).map((entry) => ({ key: keyOf(entry) as SectionRef, type: entry.type })),
                ].flatMap(({ key, type }) => {
                  const rule = registry.find((entry) => entry.type === type)?.buttons;
                  return typeof rule === "object" ? [{ block: key, reason: rule.none }] : [];
                }),
                menuPages: deps.fixedMenu ? null : menuPages(snapshot, draft),
                items: addedItems(draft),
                lists: found || newPage ? listViews(found?.blocks ?? [], registry, path ?? "", draft.lists, draft.layouts, draft.edits, draft.published !== undefined) : [],
                uploads: withUsage(uploads, snapshot, draft),
                pages: listPages(snapshot.pages.values()).map((entry) => ({ path: entry.path, name: entry.name })),
                menu: deps.fixedMenu ? [] : listPages(snapshot.pages.values()).flatMap((entry) => (entry.menuLabel === null ? [] : [{ path: entry.path, label: entry.menuLabel }])),
                meta: PAGE_PATH_RE.test(path) ? metaState(snapshot, draft, path) : null,
                brand: brandState(snapshot, draft, uploads),
                layout: layoutView(snapshot, draft, path),
                newPage: newPage ? { path, name: newPage.name, title: newPage.title, description: newPage.description, menu: newPage.menu } : null,
              }),
          newPages: Object.entries(draft.pages).map(([newPath, page]) => ({ path: newPath, name: page.name })),
          timed: { auto: deps.timedAuto === true },
          today: todayNow(),
          draft: { edits: draft.edits, count: countOf(draft), review: draft.review ?? null, published: draft.published ?? null, lastAsk, ...(snapshot === null ? {} : { changes: rowsOf(snapshot, draft) }) },
          history: nextLabels(draft.top),
          files: filesState(snapshot, draft),
          publishedDone,
          change: latest ? { change: latest.change, state: latest.state, title: latest.title, ...(latest.state === "stuck" ? { line: latest.told === true ? STOPPED_TOLD : STOPPED_UNTOLD, waiting: WAITING_LINE } : {}), ...(takenBack ? { line: back ? TAKEN_BACK : TAKEN_BACK_NEUTRAL } : {}), ...(back ? { restored: true as const } : {}) } : null,
          undoable: latest !== undefined && latest.state !== "stopped",
          uploadsOn: deps.uploadsOn,
          fixedMenu: deps.fixedMenu,
          can: { reviews: deps.reviews === true },
        };
        return { text: "Edit mode state.", data };
      }, null);
    },

    async editSave(owner, input) {
      const { page, pointer, value } = input;
      const more = { ...("end" in input && input.end !== undefined ? { end: input.end } : {}), endsOn: input.endsOn, consent: input.consent };
      if (!targetOk(page) || typeof pointer !== "string") return problemsOf(["Say which page and which text to change."]);
      return guarded<EditSaveData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        if (page === BRAND_TARGET && deps.fixedBrand) return problemsOf([BRAND_FIXED_MESSAGE]);
        if (page === BRAND_TARGET && pointer === "/look") return lookSave(owner, snapshot, draft, value);
        if (isPageTarget(page) && isMenuPointer(pointer)) {
          const menu = await menuSave(owner, snapshot, draft, page, pointer, value);
          if (menu !== null) return menu;
        }
        // A spot on a page, for a button or for a link inside words: the link and, when the section has none, its new address, as one step.
        const found = spotIn(input.spot);
        if (input.spot !== undefined && isPageTarget(page) && (pointer.endsWith("/href") || (found !== null && typeof value === "string"))) {
          const made = spotHref(snapshot, draft, input.spot);
          if (!made.ok) return problemsOf([made.problem]);
          draft.edits = made.edits;
          if (pointer.endsWith("/href")) return saveAs(owner, snapshot, draft, page, pointer, made.href, more);
          const words = withSpot(String(value), found?.page ?? "", made.href);
          const saved = await saveAs(owner, snapshot, draft, page, pointer, words, more);
          return saved.isError || saved.data === null || "problems" in saved.data ? saved : { ...saved, data: { ...saved.data, value: words } };
        }
        // A line tapped while the whole address is being changed updates that change, so the two never disagree.
        const wholeAddress = page === BUSINESS_KEY ? draft.edits.find((edit) => edit.page === page && edit.pointer === "/address") : undefined;
        const line = ADDRESS_LINE_RE.exec(pointer);
        if (wholeAddress && line && Array.isArray(wholeAddress.value) && Number(line[1]) < wholeAddress.value.length) {
          return saveAs(owner, snapshot, draft, page, "/address", wholeAddress.value.map((entry: unknown, index: number) => (index === Number(line[1]) ? value : entry)));
        }
        return saveAs(owner, snapshot, draft, page, pointer, value, more);
      }, { problems: [GITHUB_DOWN] });
    },

    async saveClosure(owner, input, options = {}) {
      return guarded<ClosureSaveData | { problems: string[] }>(async () => {
        const today = todayNow();
        const wrong = specialHoursProblems([input.entry], today);
        if (wrong.length > 0) return problemsOf(wrong);
        const entry: SpecialHours | undefined = currentSpecialHours([input.entry], today)[0];
        if (entry === undefined) return problemsOf([PAST_DAY]);
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        const stale = staleProblems(snapshot, draft);
        if (stale.length > 0) return problemsOf(stale);
        const held = draft.published?.edits ?? [];
        const old = isObject(input.replaces) ? input.replaces : null;
        const listed = currentSpecialHours(valueAt(withDraftEdits(rootOf(snapshot, BUSINESS_KEY), BUSINESS_KEY, heldAndDraft(draft)), SPECIAL_POINTER), today);
        const kept = listed.filter((item) => !(old !== null && item.from === old.from && item.to === old.to));
        const hours = locate(registry, snapshot, BUSINESS_KEY, SPECIAL_POINTER, withSpecialHours(kept, entry, today), {}, {}, [], today);
        if (!hours.ok) return problemsOf([hours.problem]);
        let edits = onItsOwn(withEdit(draft.edits, held, BUSINESS_KEY, SPECIAL_POINTER, hours));

        const shows = showsHours(snapshot, draft);
        const announced = input.announce !== false && (isObject(input.announce) || !shows);
        const given = isObject(input.announce) && typeof input.announce.text === "string" ? input.announce.text.trim() : "";
        const words = given === "" ? closureNotice(entry, today) : given;
        if (announced) {
          for (const [pointer, value] of [["/text", words], ["/endsOn", (isObject(input.announce) ? input.announce.endsOn : undefined) ?? entry.to]] as const) {
            const located = locate(registry, snapshot, NOTICE_KEY, pointer, value, {}, {}, [], today);
            if (!located.ok) return problemsOf([located.problem]);
            edits = withNoticeEdit(snapshot, held, edits, pointer, located, today);
          }
          edits = markLastDay(draft.edits, edits);
          if (hasLink(snapshot)) edits = withoutLink(edits);
          edits = edits.map((edit) => (isAnnouncementWords(edit) ? { ...edit, withHours: true } : edit));
        } else if (input.until === true) {
          const now = noticeWith(snapshot, [...held, ...edits]);
          if (now.text !== "" && now.endsOn === null) {
            const located = locate(registry, snapshot, NOTICE_KEY, "/endsOn", entry.to, {}, {}, [], today);
            if (!located.ok) return problemsOf([located.problem]);
            edits = markLastDay(draft.edits, withNoticeEdit(snapshot, held, edits, "/endsOn", located, today)).map((edit) => (isAnnouncementDay(edit) ? { ...edit, withHours: true } : edit));
          }
        }

        const touched = CLOSURE_PLACES.map(([page, pointer]) => {
          const at = (list: Edit[]): Edit | undefined => list.find((edit) => edit.page === page && edit.pointer === pointer);
          return { page, pointer, prior: at(draft.edits) ?? null, now: at(edits) };
        }).filter((item) => !deepEqual(item.prior?.value, item.now?.value));
        const data = { closure: closureName(entry, today), announced, text: announced ? words : null, showsHours: shows, changed: touched.map(({ page, pointer, now }) => ({ page, pointer, label: now ? editText(now, today) : `Back to what the site has: ${pointer === SPECIAL_POINTER ? "different hours" : "the announcement"}` })) };
        if (touched.length === 0) return { text: "Nothing needed changing.", data: { ...data, count: countOf(draft) } };
        const problems = await problemsWith(owner, snapshot, { edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items: draft.items, look: draft.look });
        if (problems) return problemsOf(problems);
        await dropReview(draft);
        for (const { page, pointer } of touched) forgetAsk(draft, page, pointer);
        if (options.fromAsk) draft.lastAsk = { items: touched.map(({ page, pointer, prior }) => ({ page, pointer, prior })) };
        draft.edits = edits;
        await write(owner, draft);
        return { text: countText(draft), data: { ...data, count: countOf(draft) } };
      }, { problems: [GITHUB_DOWN] });
    },

    async aiContext(owner) {
      try {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        return {
          voice: aiVoice(withDraftEdits(snapshot.settings.get("voice"), VOICE_KEY, heldAndDraft(draft))),
          facts: aiFacts(withDraftEdits(snapshot.settings.get("business"), BUSINESS_KEY, heldAndDraft(draft))),
        };
      } catch (caught) {
        if (caught instanceof GitHubError) return { voice: null, facts: null };
        throw caught;
      }
    },

    async editRevert(owner, input) {
      const draft = await load(owner);
      if (input.page === BRAND_TARGET && input.pointer === "/look") {
        // Take it back: the five brand edits go back to what they were before the look, with no build (like dropping an ask).
        const look = draft.look;
        if (look !== undefined) {
          const isFive = (edit: Edit): boolean => edit.page === BRAND_TARGET && (LOOK_POINTERS as readonly string[]).includes(edit.pointer);
          const at = draft.edits.findIndex(isFive);
          const rest = draft.edits.filter((edit) => !isFive(edit));
          rest.splice(at === -1 ? rest.length : at, 0, ...look.before);
          await dropReview(draft);
          for (const pointer of LOOK_POINTERS) forgetAsk(draft, BRAND_TARGET, pointer);
          draft.edits = rest;
          if (look.prior) draft.look = look.prior;
          else delete draft.look;
          await write(owner, draft);
        }
        return { text: countText(draft), data: { count: countOf(draft) } };
      }
      if (input.page === BRAND_TARGET && typeof input.pointer === "string" && isLookPointer(input.pointer)) delete draft.look;
      // What was saved with it in one step goes with it (src/edit-mode/day-off.ts); so does an event's end, which may be before its old day.
      const both = input.pointer === "/start" && typeof input.page === "string" && input.page.startsWith("item:events/");
      const left = input.pointer === MENU_ORDER ? draft.edits.filter((edit) => edit.pointer !== MENU_ORDER) : typeof input.page === "string" && typeof input.pointer === "string" ? takenBack(draft.edits, input.page, input.pointer) : draft.edits;
      const edits = both ? left.filter((edit) => !(edit.page === input.page && edit.pointer === "/end")) : left;
      // A section goes back to its old design only with what that design has room for.
      if (typeof input.page === "string" && isPageTarget(input.page) && typeof input.pointer === "string" && VARIANT_RE.test(input.pointer)) {
        const page = input.page;
        const block = Number(VARIANT_RE.exec(input.pointer)?.[1]);
        const full = await guarded<null>(async () => {
          const snapshot = await deps.readSite();
          const live = livePage(snapshot, page)?.blocks[block];
          const no = isObject(live) ? designRefusal(registry, snapshot, page, block, live.variant, { ...draft, edits }) : null;
          return no === null ? { text: "", data: null } : fail(no, null);
        }, null);
        if (full.isError) return full;
      }
      // A page that goes back in the menu needs room there: a draft with too many at the top could save nothing more.
      if (input.pointer === MENU) {
        const full = await guarded<null>(async () => {
          const snapshot = await deps.readSite();
          const all = listPages(snapshot.pages.values()).map((entry) => [entry.path, snapshot.pages.get(entry.path)] as const);
          const over = (list: readonly Edit[]): boolean => headerIsOver(menuInOrder(all, list), newInMenu(draft));
          return over(edits) && !over(draft.edits) ? fail(MENU_WORDS.full, null) : { text: "", data: null };
        }, null);
        if (full.isError) return full;
      }
      // A section's own button comes back only where there is room for it beside the buttons of its row.
      if (typeof input.page === "string" && typeof input.pointer === "string" && draft.edits.some((edit) => edit.page === input.page && edit.pointer === input.pointer && takesButtonOut(edit.page, edit.pointer, edit.value))) {
        const page = input.page;
        const block = Number(OWN_BUTTON_RE.exec(input.pointer)?.[1]);
        const full = await guarded<null>(async () => {
          const snapshot = await deps.readSite();
          const row = listViews(livePage(snapshot, page)?.blocks ?? [], registry, page, draft.lists, draft.layouts, edits, false).find((list) => list.block === block && list.row);
          return row && row.refs.length > row.max ? fail(OWN_BUTTON_FULL, null) : { text: "", data: null };
        }, null);
        if (full.isError) return full;
      }
      const hadAsk = draft.lastAsk !== undefined;
      forgetAsk(draft, input.page, input.pointer);
      for (const gone of draft.edits) if (!edits.some((edit) => edit.page === gone.page && edit.pointer === gone.pointer)) forgetAsk(draft, gone.page, gone.pointer);
      if (edits.length !== draft.edits.length || hadAsk !== (draft.lastAsk !== undefined)) {
        await dropReview(draft);
        draft.edits = edits;
        await write(owner, draft);
      }
      return { text: countText(draft), data: { count: countOf(draft) } };
    },

    async editApplyAsk(owner, page, items) {
      if (typeof page !== "string" || !PAGE_PATH_RE.test(page)) return problemsOf(["Say which page and which text to change."]);
      return guarded<EditApplyData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        const held = draft.published?.edits ?? [];
        const stale = staleProblems(snapshot, draft);
        if (stale.length > 0) return problemsOf(stale);
        let edits = draft.edits;
        const touched = new Map<string, { prior: Edit | null; label: string }>();
        for (const item of items) {
          if (deps.fixedMenu && item.pointer === MENU_POINTER) return problemsOf([MENU_FIXED_MESSAGE]);
          const located = locate(registry, snapshot, page, item.pointer, item.value, draft.layouts, draft.lists, draft.edits);
          if (!located.ok) return problemsOf([located.problem]);
          const rule = ruleRefusal({ target: page, pointer: item.pointer, field: located.field, value: located.value, current: located.current }, await ruleSite(snapshot, draft, page, located.value));
          if (rule !== null) return problemsOf([rule]);
          if (!touched.has(item.pointer)) touched.set(item.pointer, { prior: edits.find((edit) => edit.page === page && edit.pointer === item.pointer) ?? null, label: changeName(located.field) });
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
        if (changed.length === 0) return { text: "Nothing needed changing.", data: { count: countOf(draft), changed: [] } };
        const problems = await problemsWith(owner, snapshot, { edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items: draft.items });
        if (problems) return problemsOf(problems);
        await dropReview(draft);
        draft.edits = edits;
        draft.lastAsk = { items: changed };
        await write(owner, draft);
        return { text: countText(draft), data: { count: countOf(draft), changed: labels, where: whereWords(page, namesFor(snapshot, draft)) } };
      }, { problems: [GITHUB_DOWN] });
    },

    async editDropAsk(owner) {
      const draft = await load(owner);
      if (!draft.lastAsk) return fail("There is no ask to take back.", null);
      const plan = draft.lastAsk.plan;
      if (plan) {
        // A plan is one history step: dropping it is undoing that step, and only while it is still the newest.
        if (draft.top?.undo?.at !== plan.step) {
          delete draft.lastAsk;
          await write(owner, draft);
          return fail("There is no ask to take back.", null);
        }
        const undone = await stepHistory(owner, "undo");
        return undone.isError || !undone.data || !("count" in undone.data) ? fail(undone.text, null) : { text: undone.text, data: { count: undone.data.count } };
      }
      let edits = draft.edits;
      for (const { page, pointer, prior } of draft.lastAsk.items) {
        const at = edits.findIndex((edit) => edit.page === page && edit.pointer === pointer);
        edits = edits.filter((_, index) => index !== at);
        if (prior !== null) edits.splice(at === -1 ? edits.length : at, 0, prior);
      }
      const layout = draft.lastAsk.layout;
      if (layout) {
        if (layout.entries === null) delete draft.layouts[layout.page];
        else draft.layouts[layout.page] = layout.entries;
        if (layout.base === null) delete draft.base[layout.page];
        else draft.base[layout.page] = layout.base;
      }
      // Never refused for the room of what comes back: the owner is taking a change away, and Publish says when there are too many photos.
      await dropReview(draft);
      delete draft.lastAsk;
      draft.edits = edits;
      pruneEdits(draft);
      await write(owner, draft);
      return { text: countText(draft), data: { count: countOf(draft) } };
    },

    async layoutSave(owner, input, options = {}) {
      if (typeof input.action === "string" && LIST_ACTIONS.has(input.action)) return listSave(owner, input);
      const parsed = parseLayoutInput(input);
      if (typeof parsed === "string") return problemsOf([parsed]);
      const { page, action } = parsed;
      return guarded<LayoutSaveData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        if (draft.published) return problemsOf([publishingWhy(draft)]);
        const stale = staleProblems(snapshot, draft);
        if (stale.length > 0) return problemsOf(stale);
        const where = contextFor(snapshot, draft, page);
        if (!where) return problemsOf([CANT.page]);
        const asked: LayoutAction =
          action.action === "duplicate" ? { ...action, copy: copyOf(snapshot, draft, page, action.block) }
          : action.action === "add" && action.insteadOf !== undefined ? { ...action, anchor: addressOf(snapshot, draft, page, action.insteadOf) }
          : action;
        const result = applyLayoutAction(where.entries, asked, where.ctx);
        if (!result.ok) return problemsOf([result.problem], result.limit);

        const layouts = { ...draft.layouts };
        const base = { ...draft.base };
        if (!where.isNew && isNatural(result.entries)) {
          delete layouts[page];
          delete base[page];
        } else {
          layouts[page] = result.entries;
          if (!where.isNew) base[page] = own(draft.base, page) ?? where.ctx.liveTypes.slice();
        }
        const problems = await problemsWith(owner, snapshot, { edits: draft.edits, layouts, pages: draft.pages, lists: draft.lists, items: draft.items }, false, action.action !== "add" && action.action !== "duplicate");
        if (problems) return problemsOf(problems);

        const prior = { page, entries: own(draft.layouts, page) ?? null, base: own(draft.base, page) ?? null };
        await dropReview(draft);
        draft.layouts = layouts;
        draft.base = base;
        pruneEdits(draft);
        if (options.fromAsk) draft.lastAsk = { items: [], layout: prior };
        else if (draft.lastAsk?.layout?.page === page) {
          if (draft.lastAsk.items.length === 0 && !draft.lastAsk.plan) delete draft.lastAsk;
          else delete draft.lastAsk.layout;
        }
        await write(owner, draft);
        const layout = layoutView(snapshot, draft, page);
        if (!layout) return problemsOf([CANT.page]);
        const data: LayoutSaveData = {
          count: countOf(draft),
          layout,
          ...(result.id === undefined ? {} : { id: result.id }),
          ...(result.position === undefined ? {} : { position: result.position, total: result.total ?? 0 }),
          ...(result.said === undefined ? {} : { said: result.said }),
        };
        return { text: countText(draft), data };
      }, { problems: [GITHUB_DOWN] });
    },

    async pageSave(owner, input) {
      const { name, title, description, menu } = input;
      if (typeof name !== "string" || name.trim() === "" || name.trim().length > NAME_MAX) return problemsOf([`Give the page a name of up to ${NAME_MAX} characters.`]);
      if (typeof title !== "string" || typeof description !== "string" || typeof menu !== "boolean") return problemsOf(["Give the page a name, a search title, a search description and say whether it goes in the menu."]);
      if (menu && deps.fixedMenu) return problemsOf([MENU_FIXED_MESSAGE]);
      if (menu && name.trim().length > MENU_LABEL_MAX) {
        return problemsOf([`A name shown in the menu can be at most ${MENU_LABEL_MAX} characters. Use a shorter name, or leave the page out of the menu.`]);
      }
      return guarded<{ count: number; path: string; first: string; photoLeft?: true } | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        if (draft.published) return problemsOf([publishingWhy(draft)]);
        const stale = staleProblems(snapshot, draft);
        if (stale.length > 0) return problemsOf(stale);
        const taken = new Set([...snapshot.pages.keys(), ...Object.keys(draft.pages)]);
        if (menu) {
          const all = listPages(snapshot.pages.values()).map((entry) => [entry.path, snapshot.pages.get(entry.path)] as const);
          if (headerIsOver(menuInOrder(all, draft.edits), newInMenu(draft) + 1)) return problemsOf([MENU_WORDS.full]);
        }
        const made = pathFromName(name.trim(), taken);
        if (!made.ok) return problemsOf([made.problem]);
        const hero = heroFor(name.trim(), input.words);
        const spot = input.photo && hero && "content" in hero ? Object.entries(registry.find((def) => def.type === hero.type)?.fields ?? {}).find(([, field]) => field.kind === "image")?.[0] : undefined;
        if (spot !== undefined && hero && "content" in hero) (hero.content as Record<string, unknown>)[spot] = input.photo;
        // An ask never puts a design's example words on a page: a top section that takes no title is the owner's to write.
        if (input.words !== undefined && hero && "content" in hero && !("title" in (hero.content as Record<string, unknown>))) return problemsOf(["On this site a new page starts with a part that needs words of its own. Start the page from New, then ask for the rest"]);
        if (!hero) return problemsOf(["This site has no top section to start a page with."]);
        const pages = { ...draft.pages, [made.path]: { name: name.trim(), title: title.trim(), description: description.trim(), menu } };
        const layouts = { ...draft.layouts, [made.path]: [hero] };
        const problems = await problemsWith(owner, snapshot, { edits: draft.edits, layouts, pages, lists: draft.lists, items: draft.items }, true);
        if (problems) return problemsOf(problems);
        await dropReview(draft);
        draft.pages = pages;
        draft.layouts = layouts;
        await write(owner, draft);
        return { text: countText(draft), data: { count: countOf(draft), path: made.path, first: keyOf(hero), ...(input.photo && spot === undefined ? { photoLeft: true as const } : {}) } };
      }, { problems: [GITHUB_DOWN] });
    },

    async itemSave(owner, input) {
      const action = input.action;
      if (action === "change-doc") return changeDoc(owner, input);
      if (action !== "add-doc" && action !== "duplicate-doc" && action !== "remove-doc" && action !== "restore-doc") return problemsOf(["Say whether to add, duplicate, take out or take back an item."]);
      return guarded<ItemSaveData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        if (draft.published) return problemsOf([publishingWhy(draft)]);
        const target = action === "add-doc" ? null : parseItemKey(input.item);
        const stale = staleProblems(snapshot, draft, target ? `${target.kind}/${target.slug}` : undefined);
        if (stale.length > 0) return problemsOf(stale);
        const items = { ...draft.items };
        let key = "";
        // The items one publish would change: those added or taken out and those whose words changed.
        const touched = new Set<string>(Object.keys(items));
        for (const edit of draft.edits) {
          const doc = parseDocKey(edit.page);
          if (doc?.type === "item") touched.add(`${doc.kind}/${doc.slug}`);
        }
        const capped = (word: string, next: string): string[] => [itemsFull(`${next} ${word}`)];
        let word = "item";
        if (action === "add-doc") {
          const kind = typeof input.kind === "string" ? input.kind : "";
          if (!addFormFor(kind, deps)) return problemsOf([kind === "testimonials" ? TESTIMONIAL_WHY : CANT.kind]);
          if (kind === "testimonials" && input.consent !== true) return problemsOf([CONSENT_WHY]);
          word = ITEM_WORD[kind] ?? "item";
          if (touched.size >= MAX_ITEMS) return problemsOf(capped(word, "add the next"));
          const taken = new Set<string>();
          let top = 0;
          for (const [name, json] of snapshot.items) {
            if (!name.startsWith(`${kind}/`)) continue;
            taken.add(name.slice(kind.length + 1));
            if (isObject(json) && typeof json.order === "number" && json.order > top) top = json.order;
          }
          for (const [name, entry] of Object.entries(items)) {
            if (!name.startsWith(`${kind}/`)) continue;
            taken.add(name.slice(kind.length + 1));
            if (isAdded(entry) && typeof entry.added.order === "number" && entry.added.order > top) top = entry.added.order;
          }
          const made = newItemFor(kind, input.values, todayNow(), Math.min(top + 1, 999), taken, deps);
          if (!made.ok) return problemsOf(made.problems);
          key = `${kind}/${made.slug}`;
          const no = kind === "posts" ? await postRefusal(snapshot, draft, `item:${key}`, made.item) : null;
          if (no !== null) return problemsOf([no]);
          items[key] = { added: made.item };
        } else if (action === "duplicate-doc") {
          const from = parseItemKey(input.item);
          if (!from) return problemsOf(["Say which item."]);
          if (from.kind === "testimonials") return problemsOf([NO_REVIEW_COPY]);
          word = itemWordFor(from.kind, snapshot);
          const was = items[`${from.kind}/${from.slug}`];
          const live = snapshot.items.get(`${from.kind}/${from.slug}`);
          if (ITEM_WORD[from.kind] === undefined || (was && !isAdded(was)) || (!was && !(isObject(live) && live.status === "live"))) return problemsOf([`That ${word} isn't on the site.`]);
          if (touched.size >= MAX_ITEMS) return problemsOf(capped(word, "duplicate this"));
          const taken = new Set([...snapshot.items.keys(), ...Object.keys(items)].filter((name) => name.startsWith(`${from.kind}/`)).map((name) => name.slice(from.kind.length + 1)));
          const now = was && isAdded(was) ? was.added : itemNow(`item:${from.kind}/${from.slug}`, live, heldAndDraft(draft));
          const others = from.kind === "posts" ? (await ruleSite(snapshot, draft, "", null)).seo() : [];
          const isUsed = (text: string, field: "title" | "description"): boolean => others.some((entry) => typeof entry[field] === "string" && seoKey(entry[field]) === seoKey(text));
          const made = copyItem(from.kind, now, todayNow(), taken, isUsed);
          key = `${from.kind}/${made.slug}`;
          items[key] = { added: made.item };
        } else {
          const named = parseItemKey(input.item);
          // A catalog piece is hidden, not taken out. A new change needs catalog editing on; taking back one already in the draft never does.
          const hides = named?.kind === "catalog" && (deps.catalog === true || draft.items[`${named.kind}/${named.slug}`] !== undefined);
          if (!named || (ITEM_WORD[named.kind] === undefined && !hides)) return problemsOf(["Say which item."]);
          key = `${named.kind}/${named.slug}`;
          word = itemWordFor(named.kind, snapshot);
          const here = items[key];
          const live = snapshot.items.get(key);
          if (action === "remove-doc") {
            // Taking out what was only just put back cancels the putting back.
            if (here && (isAdded(here) || (isStatusChange(here) && here.status === "live" && named.kind !== "catalog"))) delete items[key];
            else if (here) return problemsOf([`That ${word} is already taken out.`]);
            else if (!isObject(live) || live.status !== "live") return problemsOf([`That ${word} isn't on the site.`]);
            else if (!touched.has(key) && touched.size >= MAX_ITEMS) return problemsOf(capped(word, "take out this"));
            else items[key] = hides ? { status: "archived" } : { out: true };
          } else if (!here && named.kind !== "catalog" && isObject(live) && live.status === "archived" && !isShippedExample(key)) {
            // Taken out in an earlier publish: it goes back on the site. A review needs the owner's tick, as every save of one does.
            if (named.kind === "testimonials" && input.consent !== true) return problemsOf([CONSENT_WHY]);
            if (!touched.has(key) && touched.size >= MAX_ITEMS) return problemsOf(capped(word, "put back this"));
            items[key] = { status: "live" };
          } else {
            if (!here || isAdded(here)) return problemsOf([`That ${word} isn't taken out.`]);
            delete items[key];
          }
        }
        const problems = await problemsWith(owner, snapshot, { edits: draft.edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items }, !key.startsWith("posts/"), action !== "add-doc" && action !== "duplicate-doc");
        if (problems) return problemsOf(problems);
        await dropReview(draft);
        draft.items = items;
        // Words changed in an item that is no longer there go with it.
        if (action === "remove-doc" && !(key in items)) draft.edits = draft.edits.filter((edit) => edit.page !== `item:${key}`);
        await write(owner, draft);
        return { text: countText(draft), data: { count: countOf(draft), item: key, word } };
      }, { problems: [GITHUB_DOWN] });
    },

    async catalogState(owner) {
      if (deps.catalog !== true) return problemsOf([CATALOG_OFF]);
      return guarded<CatalogListData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const settings = catalogSettingsOf(snapshot.settings.get("catalog"));
        if (settings === null) return problemsOf([NO_CATALOG]);
        const draft = await load(owner);
        return { text: "The catalog's pieces.", data: { itemWord: settings.itemWord, filters: settings.filters, pieces: catalogPieces(snapshot, draft), pricing: pricingOf(withDraftEdits(snapshot.settings.get("pricing"), PRICING_KEY, heldAndDraft(draft))), step: amountStep(withDraftEdits(snapshot.settings.get("pricing"), PRICING_KEY, heldAndDraft(draft))) } };
      }, { problems: [GITHUB_DOWN] });
    },

    async catalogNew(owner, input) {
      if (deps.catalog !== true) return problemsOf([CATALOG_OFF]);
      return guarded<CatalogNewData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        if (draft.published) return problemsOf([publishingWhy(draft)]);
        const stale = staleProblems(snapshot, draft);
        if (stale.length > 0) return problemsOf(stale);
        const settings = catalogSettingsOf(snapshot.settings.get("catalog"));
        if (settings === null) return problemsOf([NO_CATALOG]);
        if (itemsTouched(draft).size >= MAX_ITEMS) return problemsOf([itemsFull(`add the next ${settings.itemWord.singular}`)]);
        const taken = new Set<string>();
        let top = 0;
        for (const [name, json] of snapshot.items) {
          if (!name.startsWith("catalog/")) continue;
          taken.add(name.slice("catalog/".length));
          if (isObject(json) && typeof json.order === "number" && json.order > top) top = json.order;
        }
        for (const [name, entry] of Object.entries(draft.items)) {
          if (!name.startsWith("catalog/")) continue;
          taken.add(name.slice("catalog/".length));
          if (isAdded(entry) && typeof entry.added.order === "number" && entry.added.order > top) top = entry.added.order;
        }
        const groups = groupIdsOf(withDraftEdits(snapshot.settings.get("pricing"), PRICING_KEY, heldAndDraft(draft)));
        const made = newPieceFor(input, { settings, images: snapshot.images, taken, top, groups, defaultOptions: usualOptions(snapshot, draft, groups) });
        if (!made.ok) return problemsOf(made.problems);
        const items: Items = { ...draft.items, [`catalog/${made.slug}`]: { added: made.item, status: "draft" } };
        const problems = await problemsWith(owner, snapshot, { edits: draft.edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items }, true);
        if (problems) return problemsOf(problems);
        await dropReview(draft);
        draft.items = items;
        await write(owner, draft);
        return { text: countText(draft), data: { count: countOf(draft), slug: made.slug, word: settings.itemWord.singular, name: String(made.item.name) } };
      }, { problems: [GITHUB_DOWN] });
    },

    async catalogStatus(owner, input) {
      if (deps.catalog !== true) return problemsOf([CATALOG_OFF]);
      const { slug, status } = input;
      if (typeof slug !== "string" || !SLUG_RE.test(slug) || (status !== "live" && status !== "archived")) return problemsOf(["Say which piece, and whether to show it or hide it."]);
      const key = `catalog/${slug}`;
      return guarded<CatalogStatusData | { problems: string[] }>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        if (draft.published) return problemsOf([publishingWhy(draft)]);
        const stale = staleProblems(snapshot, draft, key);
        if (stale.length > 0) return problemsOf(stale);
        const settings = catalogSettingsOf(snapshot.settings.get("catalog"));
        if (settings === null) return problemsOf([NO_CATALOG]);
        const word = settings.itemWord.singular;
        const items: Items = { ...draft.items };
        const here = items[key];
        const live = snapshot.items.get(key);
        let name = slug;
        if (here && isAdded(here)) {
          // A piece that is not published yet is "shown" (live) or not (a draft); nothing of it is on the site either way.
          name = typeof here.added.name === "string" ? here.added.name : slug;
          const shown = here.added.status === "live";
          if (shown === (status === "live")) return problemsOf([`That ${word} is already ${shown ? "shown" : "hidden"}.`]);
          items[key] = status === "live" ? { added: { ...here.added, status: "live" } } : { added: { ...here.added, status: "draft" }, status: "draft" };
        } else {
          if (!isObject(live)) return problemsOf([`There is no ${word} like that.`]);
          name = typeof live.name === "string" ? live.name : slug;
          const effective = pieceStatus(draft, key, live);
          // A piece whose file is a draft was never shown, so it is already hidden.
          if (effective === status || (effective === "draft" && status === "archived")) return problemsOf([`That ${word} is already ${status === "live" ? "shown" : "hidden"}.`]);
          if (live.status === status) delete items[key];
          else if (!itemsTouched(draft).has(key) && itemsTouched(draft).size >= MAX_ITEMS) return problemsOf([itemsFull(`${status === "live" ? "show" : "hide"} the next ${word}`)]);
          else items[key] = { status };
        }
        const problems = await problemsWith(owner, snapshot, { edits: draft.edits, layouts: draft.layouts, pages: draft.pages, lists: draft.lists, items }, true, true);
        if (problems) return problemsOf(problems);
        await dropReview(draft);
        draft.items = items;
        await write(owner, draft);
        return { text: countText(draft), data: { count: countOf(draft), slug, status, word, name } };
      }, { problems: [GITHUB_DOWN] });
    },

    async catalogAskContext(owner) {
      if (deps.catalog !== true) return { text: "Catalog editing is off.", data: null };
      return guarded<AskCatalogData>(async () => {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        const settings = catalogSettingsOf(snapshot.settings.get("catalog"));
        if (settings === null) return { text: NO_CATALOG, data: null };
        const table = pricingOf(pricingRawOf(snapshot, draft));
        return {
          text: "The catalog's ids.",
          data: {
            itemWord: settings.itemWord,
            groups: (table?.groups ?? []).map((group) => ({ id: group.id, name: group.name, choices: group.choices.map((choice) => ({ id: choice.id, label: choice.label })) })),
            filters: settings.filters.map((filter) => ({ id: filter.id, name: filter.name, values: filter.values.map((value) => ({ id: value.id, label: value.label })) })),
          },
        };
      }, null);
    },

    async catalogPriceChange(owner, change, commit) {
      const down = (): ToolResult<PriceChangeData> => fail(GITHUB_DOWN, { state: "refused", problems: [GITHUB_DOWN] });
      if (deps.catalog !== true) return fail(CATALOG_OFF, { state: "invalid", problem: CATALOG_OFF });
      try {
        const snapshot = await deps.readSite();
        const draft = await load(owner);
        const settings = catalogSettingsOf(snapshot.settings.get("catalog"));
        const planned = planPriceChange(change, { pricing: pricingRawOf(snapshot, draft), settings, pieces: pricePiecesOf(snapshot, draft) });
        if (!planned.ok || settings === null) return { text: planned.ok ? NO_CATALOG : planned.problem, data: { state: "invalid", problem: planned.ok ? NO_CATALOG : planned.problem } };
        const { plan } = planned;
        if (plan.touched.length > BASE_PIECES_MAX) {
          const over: PriceChangeData = { state: "over", line: plan.line, touched: plan.touched.length, itemWord: settings.itemWord };
          return commit ? fail("Too many pieces for one publish.", over) : { text: "Too many pieces for one publish.", data: over };
        }
        const result = await catalogPlan(owner, { edits: plan.edits, label: plan.label }, commit);
        const data = result.data as Partial<CatalogSaveData>;
        const problems = Array.isArray(data.problems) ? data.problems : [];
        if (problems.length > 0 || result.isError) {
          const words = problems.length > 0 ? problems : [result.text];
          const refused: PriceChangeData = { state: "refused", problems: words };
          return commit ? fail(words.join("\n"), refused) : { text: words.join("\n"), data: refused };
        }
        const catalogPath = catalogPathIn(snapshot);
        const ok: PriceChangeData = { state: "ok", line: plan.line, label: plan.label, touched: plan.touched.length, pieces: plan.touched, impact: data.impact ?? noImpact, warn: data.warn === true, itemWord: settings.itemWord, catalogPath, ...(typeof data.count === "number" ? { count: data.count } : {}) };
        return { text: result.text, data: ok };
      } catch (caught) {
        if (caught instanceof GitHubError) return down();
        throw caught;
      }
    },

    async catalogCheck(owner, input) {
      return guarded<CatalogCheckData | { problems: string[] }>(() => catalogPlan(owner, input, false), { problems: [GITHUB_DOWN] });
    },

    async catalogSave(owner, input) {
      return guarded<CatalogSaveData | CatalogCheckData | { problems: string[] }>(() => catalogPlan(owner, input, true), { problems: [GITHUB_DOWN] });
    },

    async pageDrop(owner, path) {
      const draft = await load(owner);
      if (draft.published) return problemsOf([publishingWhy(draft)]);
      if (typeof path !== "string" || !has(draft.pages, path)) return fail("That isn't one of your new pages.", null);
      await dropReview(draft);
      delete draft.pages[path];
      delete draft.layouts[path];
      delete draft.base[path];
      draft.edits = draft.edits.filter((edit) => edit.page !== path);
      if (draft.lastAsk?.layout?.page === path) {
        if (draft.lastAsk.items.length === 0 && !draft.lastAsk.plan) delete draft.lastAsk;
        else delete draft.lastAsk.layout;
      }
      await write(owner, draft);
      return { text: countText(draft), data: { count: countOf(draft) } };
    },

    async editSections() {
      return guarded<SectionChoice[] | null>(async () => {
        const kinds = liveKindsOf(await deps.readSite());
        const choices = registry.filter((def) => pickable(def, kinds)).flatMap((def) => def.variants.map((variant) => ({ type: def.type, variant: variant.name, ...(def.variants.length > 1 ? { looks: looksOf(variant) } : {}), title: def.title, description: `${def.description} ${variant.description}`.trim(), takes: sectionTakes(def), needs: sectionNeeds(def), examples: exampleSentences(def.example) })));
        return { text: "The sections that can be added.", data: choices };
      }, null);
    },

    async editDiscard(owner) {
      const draft = await load(owner);
      // Changes that came back from a closed change are discarded with the rest. One still on its way keeps what was kept for it.
      const kept = await kv.get(await pendingKeyFor(owner), "json");
      if (isObject(kept) && kept.restored !== undefined) await kv.delete(await pendingKeyFor(owner));
      await dropReview(draft);
      delete draft.lastAsk;
      delete draft.asked;
      delete draft.look;
      delete draft.top;
      delete draft.trimmed;
      delete draft.stamps;
      draft.edits = [];
      draft.layouts = {};
      draft.base = {};
      draft.pages = {};
      draft.lists = {};
      draft.items = {};
      await saveHistory(owner, null);
      await write(owner, draft);
      return { text: "Your unpublished changes were discarded.", data: null };
    },

    async editReview(owner) {
      return guarded<EditReviewData | { problems: string[] } | null>(async () => {
        let draft = await load(owner);
        // A published change that was closed comes back first, so it is reviewed with the rest: this publish replaces what was kept.
        if (draft.published) {
          const found = await deps.change(draft.published.change);
          if (found === null) return fail(GITHUB_DOWN, null);
          const settled = await settle(owner, draft, [found]);
          if (settled.waits) return fail(LOOK_AGAIN, null);
          draft = settled.draft;
        }
        if (countOf(draft) === 0 && draft.edits.length === 0) return fail(NO_DRAFT, null);
        const snapshot = await deps.readSite();
        const stale = staleProblems(snapshot, draft);
        if (stale.length > 0) return problemsOf(stale);
        const operations = operationsFor(draft, firstMenuOrder(snapshot), (target) => rootOf(snapshot, target));
        if (operations.length === 0) return fail(NO_DRAFT, null);
        // Every save keeps within these, so only changes put back on top of newer ones (settle) can be past them. The line says
        // the way out: each row of Your changes has Take back.
        if (operations.length > MAX_OPERATIONS) return problemsOf([`One publish holds at most ${MAX_OPERATIONS} changes. Open Your changes, tap Take back on a few, tap Publish, then make those again.`]);
        if (pagesOf(operations).size > MAX_PAGES) return problemsOf([`One publish can change at most ${MAX_PAGES} pages. Open Your changes, tap Take back on the changes for one page, tap Publish, then make those again.`]);
        if (itemsNamed(operations).size > MAX_ITEMS) return problemsOf([`One publish can change at most ${MAX_ITEMS} items, such as posts, events and people. Open Your changes, tap Take back on a few, tap Publish, then make those again.`]);
        const files = draftFiles(snapshot, draft);
        if (files.size > NEW_FILES_PER_PUBLISH) return problemsOf([filesFull(files, "Open Your changes, tap Take back on a few, tap Publish, then make those again.")]);
        await dropReview(draft);
        const summary = summaryFor(draft);
        let data: Record<string, unknown>;
        let stored: ToolResult;
        try {
          const outcome = await deps.build(summary, operations, owner, snapshot);
          if (!outcome.ok) return problemsOf(ownerProblems(outcome, snapshot, draft.pages));
          stored = await outcome.store();
          data = isObject(stored.data) ? stored.data : {};
          if (stored.isError || typeof data.proposal_id !== "string" || typeof data.change_list !== "string") return fail(stored.text, null);
          draft.review = data.proposal_id;
        } finally {
          // However it ends, the draft is written once: Workers KV takes one write per key per second.
          await write(owner, draft);
        }
        const brand = operations.some((op) => isObject(op) && (op.op === "set_brand_color" || op.op === "set_font" || (op.op === "set" && op.settings === "brand")));
        const tried = coveredBy(draft.look, draft.edits).length > 0 ? draft.look : undefined;
        const changeList = tried ? `New look: ${tried.name}\n${data.change_list}` : data.change_list;
        return { text: stored.text, data: { proposal: data.proposal_id, changeList, summary, brand, changes: rowsOf(snapshot, draft) } };
      }, null);
    },

    async editPublished(owner, proposalId, change) {
      const draft = await load(owner);
      if (draft.review !== proposalId) return;
      // Edits on a page whose sections changed no longer line up with the live page's numbers, so they are not held as "publishing".
      const restructured = new Set([...Object.keys(draft.layouts), ...Object.keys(draft.pages), ...Object.keys(draft.lists)]);
      const held = draft.edits.filter((edit) => !restructured.has(edit.page) && isLive(edit, draft));
      // An announcement being taken down takes its last day with it, so an edit made meanwhile starts from none.
      const down = held.some((edit) => edit.page === NOTICE_KEY && edit.pointer === "/text" && edit.value === "");
      // The last change's own record goes only once that change is on the site, or back in the draft. A publish opens nothing while it is
      // unsettled (service.ts), so this is the last line: if its record is still here and it was not seen merged, it comes back now.
      const earlier = await kv.get(await pendingKeyFor(owner), "json");
      const lost = isObject(earlier) && earlier.restored === undefined && typeof earlier.change === "number" && earlier.change !== change && deps.landed?.(earlier.change) !== true ? parseDraft(earlier.draft) : null;
      if (lost) lost.edits = lost.edits.filter((old) => !draft.edits.some((edit) => edit.page === old.page && edit.pointer === old.pointer));
      // Everything as it was, for as long as the change is not live: whatever becomes of it, nothing the owner did is lost.
      await kv.put(await pendingKeyFor(owner), JSON.stringify({ change, draft: snapOf(draft) }), { expirationTtl: DRAFT_TTL });
      draft.published = { change, edits: down ? [...held, { page: NOTICE_KEY, pointer: "/endsOn", value: null, before: null, label: "Last day" }] : held };
      // Never before the newest step it takes with it, whose stamp may be a moment ahead of the clock.
      draft.publishedAt = new Date(Math.max(Date.now(), Date.parse(draft.top?.undo?.at ?? "") || 0)).toISOString();
      draft.edits = [];
      draft.layouts = {};
      draft.base = {};
      draft.pages = {};
      draft.lists = {};
      draft.items = {};
      delete draft.lastAsk;
      delete draft.look;
      delete draft.review;
      delete draft.top;
      delete draft.trimmed;
      delete draft.stamps;
      if (lost) putBack(draft, lost);
      await saveHistory(owner, null);
      await write(owner, draft);
    },

    async editAwaits(owner, proposalId) {
      const draft = await load(owner);
      return draft.review === proposalId ? (draft.published?.change ?? null) : null;
    },

    editHeld: async (owner) => heldChange(owner, await load(owner)),
  };

  function outlinePage(snapshot: Snapshot, draft: Draft, path: string, name: string, isNew: boolean): PlanOutlinePage {
    const blocks: PlanOutlinePage["blocks"] = [];
    const found = livePage(snapshot, path);
    found?.blocks.forEach((block, index) => {
      const fields = fieldsOf(registry, block);
      if (!fields || fields.fields.length === 0) return;
      const content = isObject(block) ? block.content : undefined;
      blocks.push({ index, type: fields.type, fields: fields.fields.map((field) => ({ ...field, value: valueAt(content, field.pointer) })) });
    });
    blocks.push(...newBlocksOf(draft, path));
    const lists = listViews(found?.blocks ?? [], registry, path, draft.lists, draft.layouts, draft.edits, draft.published !== undefined);
    const rows: PlanOutlinePage["rows"] = {};
    const shows: PlanOutlinePage["shows"] = {};
    const designs: PlanOutlinePage["designs"] = {};
    const phones: PlanOutlinePage["phones"] = {};
    const seen = (key: string, type: unknown, content: unknown): void => {
      const definition = registry.find((entry) => entry.type === type);
      if (definition?.collection !== undefined) shows[key] = { kind: definition.collection, ...(isObject(content) && typeof content.count === "number" ? { count: content.count } : {}) };
      if (definition && definition.variants.length > 1) {
        designs[key] = Object.fromEntries(definition.variants.map((variant) => [variant.name, looksOf(variant)]));
        phones[key] = Object.fromEntries(definition.variants.flatMap((variant) => (variant.onPhone === undefined ? [] : [[variant.name, variant.onPhone]])));
      }
      if (typeof definition?.buttons === "object") rows[key] = { room: 0, why: definition.buttons.none };
    };
    found?.blocks.forEach((block, index) => isObject(block) && seen(String(index), block.type, block.content));
    for (const entry of own(draft.layouts, path) ?? []) if (isNewEntry(entry)) seen(keyOf(entry), entry.type, entry.content);
    const layout = layoutView(snapshot, draft, path);
    const holds: PlanOutlinePage["holds"] = {};
    for (const { key, type, removed } of layout?.entries ?? []) if (!removed) holds[key] = holdsOf(registry.find((entry) => entry.type === type), copyOf(snapshot, draft, path, key)?.content);
    for (const list of lists) if (list.row) rows[String(list.block)] = { room: list.canAdd ? list.max - list.refs.length : 0 };
    return { path, name, isNew, blocks, layout, lists: lists.filter((list) => !list.row), meta: metaState(snapshot, draft, path)?.fields.filter((field) => field.pointer !== MENU_LABEL) ?? [], buttons: outlineButtons(found, draft, path, blocks, lists), rows, shows, designs, phones, holds, types: (found?.blocks ?? []).map((block) => (isObject(block) ? String(block.type) : "")) };
  }

  /** Every button of a page as the draft has it, by the label field it is offered with. */
  function outlineButtons(found: { blocks: unknown[] } | null, draft: Draft, path: string, blocks: PlanOutlinePage["blocks"], lists: ListView[]): OutlineButton[] {
    const edit = (pointer: string): Edit | undefined => draft.edits.find((item) => item.page === path && item.pointer === pointer);
    const out: OutlineButton[] = [];
    for (const { index, type, fields } of blocks) {
      const file = typeof index === "number" ? found?.blocks[index] : (own(draft.layouts, path) ?? []).find((entry) => isNewEntry(entry) && keyOf(entry) === index);
      const content = isObject(file) ? file.content : undefined;
      const definition = registry.find((entry) => entry.type === type);
      for (const field of fields) {
        if (field.kind !== "text" || !field.label.endsWith(BUTTON_TEXT)) continue;
        const inside = field.pointer.slice(0, -"/label".length);
        const pointer = `/blocks/${index}/content${inside}`;
        const [, rowPointer, at] = /^(\/[A-Za-z][A-Za-z0-9_-]*)\/(\d+)(?:\/|$)/.exec(inside) ?? [];
        const list = at === undefined ? undefined : lists.find((entry) => entry.row && entry.block === index && entry.pointer === rowPointer);
        if (edit(pointer)?.value === null || (list && list.removed.includes(Number(at)))) continue;
        const now = (name: string): unknown => edit(`${pointer}/${name}`)?.value ?? valueAt(content, `${inside}/${name}`);
        const declared = definition?.fields[inside.slice(1)];
        out.push({ section: String(index), pointer, label: String(now("label") ?? ""), max: field.max, href: String(now("href") ?? ""), style: String(now("style") ?? ""), ...(list ? { row: { block: index, list: list.pointer, ref: Number(at) } } : {}), optional: declared?.kind === "action" && declared.required === false });
      }
    }
    for (const list of lists) {
      // A new section holds its buttons whole, so they are among its fields above.
      if (!list.row || typeof list.block === "string") continue;
      for (const added of list.added) {
        const label = added.fields[0];
        if (label) out.push({ section: String(list.block), pointer: label.pointer.slice(0, -"/label".length), label: String(label.value ?? ""), max: label.kind === "text" ? label.max : 0, href: added.href ?? "", style: added.style ?? "", row: { block: list.block, list: list.pointer, ref: `@${added.id}` }, optional: false });
      }
    }
    return out;
  }

  /** The collection items, for the asks: a review only by its name, never its words. */
  function outlineDocs(snapshot: Snapshot, draft: Draft): OutlineDoc[] {
    const out: OutlineDoc[] = [];
    const edits = heldAndDraft(draft);
    const place = (json: unknown) => ({ date: isObject(json) && typeof json.date === "string" ? json.date : isObject(json) && typeof json.start === "string" ? json.start : "", order: isObject(json) && typeof json.order === "number" ? json.order : 0 });
    for (const [key, json] of snapshot.items) {
      const named = parseItemKey(key);
      const word = named ? ITEM_WORD[named.kind] : undefined;
      if (!named || word === undefined || !isObject(json) || (json.status !== "live" && json.status !== "archived")) continue;
      const held = draft.items[key];
      const live = held && isStatusChange(held) ? held.status === "live" : held ? false : json.status === "live";
      // A made-up example was never on the site, and a review taken out in an earlier publish goes back only with the owner's own tick.
      if (!live && held === undefined && (isShippedExample(key) || named.kind === "testimonials")) continue;
      const doc = itemNow(`item:${key}`, json, edits);
      const fields: OutlineDoc["fields"] = [];
      if (live && named.kind !== "testimonials") {
        const offered = docFieldsAndBody(`item:${key}`, json);
        for (const field of offered.fields) fields.push({ pointer: field.pointer, label: field.label, kind: field.kind, name: changeName(field), max: field.kind === "text" ? field.max : field.kind === "image" ? field.altMax : 16, ...(field.kind === "text" && field.format ? { format: field.format } : {}), value: valueAt(doc, field.pointer) });
        const link = ITEM_LINK[named.kind];
        if (link && isObject(doc) && typeof doc.url === "string") fields.push({ pointer: "/url", label: link.label, kind: "address", name: link.label, max: link.max, value: doc.url });
        if (offered.body && isObject(doc) && Array.isArray(doc.body)) doc.body.forEach((part, at) => {
          if (isObject(part) && (part.type === "paragraph" || part.type === "heading") && typeof part.text === "string") fields.push({ pointer: `/body/${at}/text`, label: part.type === "heading" ? "Heading in the post" : "Paragraph in the post", kind: "part", name: part.type === "heading" ? "Heading" : "Paragraph", max: part.type === "heading" ? 120 : 1200, ...(part.type === "heading" ? {} : { format: ["bold"] }), value: part.text });
        });
      }
      out.push({ key, kind: named.kind, word, name: nameOfItem(doc) ?? named.slug, state: live ? "live" : "out", fields, ...(live && isObject(doc) && Array.isArray(doc.body) ? { body: doc.body } : {}), ...place(doc) });
    }
    for (const item of addedItems(draft)) {
      const entry = draft.items[item.key];
      const form = item.kind === "testimonials" ? [] : (addFormFor(item.kind, deps)?.fields ?? []);
      out.push({ key: item.key, kind: item.kind, word: item.word, name: item.name, state: "new", fields: form.map((field) => ({ pointer: `/${field.name}`, label: field.label, kind: field.kind === "video" || field.kind === "audio" ? ("address" as const) : ("text" as const), name: field.label, max: field.max, value: item.values[field.name] ?? "" })), values: item.values, ...place(entry && isAdded(entry) ? entry.added : null) });
    }
    return out;
  }

  function outlineSite(snapshot: Snapshot, draft: Draft): OutlineSite {
    const state = brandState(snapshot, draft, null);
    const file = snapshot.settings.get("brand");
    const offers = state && !state.fixed && isObject(file) && isObject(file.colors) && isObject(file.fonts) ? publishedOffers(file) : [];
    const business = withDraftEdits(snapshot.settings.get("business"), BUSINESS_KEY, heldAndDraft(draft));
    return {
      linkTo: linkTargets(snapshot, draft),
      menu: deps.fixedMenu ? null : menuPages(snapshot, draft),
      brand: state && !state.fixed ? { looks: offers.map(({ id, name, fontNames }) => ({ id, name, fonts: [...new Set([fontNames.display, fontNames.body])].join(" and ") })), colors: { ...state.colors, buttons: state.palette[colorUses().buttons.token] }, fonts: state.fonts, options: state.fontOptions } : null,
      notice: noticeWith(snapshot, heldAndDraft(draft)),
      business: isObject(business) ? business : {},
      showsHours: showsHours(snapshot, draft),
      today: todayNow(),
    };
  }

  /** Runs `run` over one read of the site and makes what it landed one step of history. With `asAsk` it is also the "last ask". A null `label` is an ask's: the step is named for what it changed. */
  async function applyAsOne<V>(owner: Owner, label: string | null, run: (ops: PlanOps) => Promise<{ landed: number; value: V }>, asAsk: boolean, mark?: AskSave<V>): Promise<ToolResult<{ value: V; count: number; label?: string; step: string | null } | null>> {
    let snapshot: Snapshot;
    try {
      snapshot = await deps.readSite();
    } catch (caught) {
      if (caught instanceof GitHubError) return fail(GITHUB_DOWN, null);
      throw caught;
    }
    // The same methods as every tap, over the site as read once and a buffered store: the plan's many steps neither read the site
    // again nor write a KV key more than once (Workers KV refuses a second write to a key within a second).
    const buffer = new BufferedKv(kv);
    // A review the steps make stale is dropped only once something has landed.
    const stale = new Set<string>();
    const scoped = build({ ...deps, kv: buffer as unknown as DraftKv, readSite: async () => snapshot, discardProposal: async (id) => void stale.add(id) });
    const start = await scoped.load(owner);
    const made = mark && madeBefore({ before: start.asked }, mark.id, mark.after);
    if (made) return { text: countText(start), data: { value: mark.again(made), count: made.count, step: made.step } };
    const startSnap = snapOf(start);
    const history = await scoped.loadHistory(owner, start);
    const whole: PlanOps["whole"] = async (several) => {
      const before = buffer.held();
      const saved = await several();
      if (saved?.isError) buffer.putBack(before);
      return saved;
    };
    const takeBack: PlanOps["takeBack"] = async (step) => {
      const now = await scoped.load(owner);
      const { lastAsk, top, asked } = now;
      if (step === "" || top?.undo?.at !== step) return fail(countOf(now) === 0 ? CANT.noBack : CANT.back, null);
      // The newest change may be the owner's own tap, or one the ask line made with no AI: it goes back as Undo takes it.
      const undone = lastAsk?.plan?.step === step ? await scoped.methods.editDropAsk(owner) : await scoped.methods.editHistory(owner, "undo", step);
      return { ...undone, about: asked?.find((ask) => ask.step === step)?.did.flatMap((done) => done.about) ?? [] };
    };
    const done = await run({ ...scoped.methods, whole, takeBack });
    const after = await scoped.load(owner);
    if (done.landed === 0 || contentKey(after) === contentKey(start)) {
      // Nothing landed: the steps' own history entries are dropped with the buffer, and the stored draft and history stay as they were.
      return { text: "Nothing changed.", data: { value: done.value, count: countOf(after), step: null } };
    }
    for (const id of stale) await deps.discardProposal(id);
    const at = new Date().toISOString();
    // One step keeps the name its own tap would have given it; several are counted.
    const only = done.landed === 1 ? (await scoped.loadHistory(owner, after)).undo.at(-1)?.label : undefined;
    const named = label ?? (only === undefined ? planLabel(start, after, done.landed, snapshot) : askStepLabel(1, only));
    // What the steps' own entries dropped is nothing of the history that is kept.
    delete after.trimmed;
    if (start.trimmed !== undefined) after.trimmed = start.trimmed;
    const kept = keptSteps(after, [...history.undo, { label: named.slice(0, 120), page: "/", at, snapshot: startSnap }], []);
    after.top = topOf(kept);
    if (asAsk) after.lastAsk = { items: [], plan: { step: at, count: done.landed } };
    if (mark) after.asked = [...(start.asked ?? []), { id: mark.id, ...mark.said({ value: done.value, count: countOf(after), label: named }), step: at, count: countOf(after) }].slice(-ASKED_MAX);
    const flat = new BufferedKv(kv);
    const out = build({ ...deps, kv: flat as unknown as DraftKv, readSite: async () => snapshot });
    await out.saveHistory(owner, kept);
    await out.write(owner, after);
    await notePhoto(flat, snapshot, start, after);
    await flat.flush();
    return { text: countText(after), data: { value: done.value, count: countOf(after), label: named, step: at } };
  }

  /** Every section a visitor can see on the live pages as the draft leaves them, with its text fields and their words: nothing hidden or taken out. */
  function shownSections(snapshot: Snapshot, draft: Draft): { page: PageEntry; type: string; block: number; file: unknown; content: unknown; texts: { field: EditableText; pointer: string; value: unknown }[] }[] {
    const sections: ReturnType<typeof shownSections> = [];
    for (const entry of listPages(snapshot.pages.values())) {
      const page = snapshot.pages.get(entry.path);
      const blocks = isObject(page) && Array.isArray(page.blocks) ? page.blocks : [];
      const removed = new Set<number>((own(draft.layouts, entry.path) ?? []).flatMap((item) => (item.removed === true && "from" in item ? [item.from] : [])));
      const listed = listViews(blocks, registry, entry.path, draft.lists, draft.layouts, draft.edits, draft.published !== undefined);
      blocks.forEach((block, index) => {
        if (removed.has(index)) return;
        const found = fieldsOf(registry, block);
        if (!found) return;
        const content = isObject(block) ? block.content : undefined;
        // A hidden section or list entry is not on the page, so it is not a place the words appear.
        const hiddenAt = (pointer: string, fileValue: unknown): boolean => {
          const edit = heldAndDraft(draft).filter((item) => item.page === entry.path && item.pointer === pointer).pop();
          return edit ? edit.value === true : fileValue === true;
        };
        if (hiddenAt(`/blocks/${index}/hidden`, isObject(block) ? block.hidden : undefined)) return;
        const texts: { field: EditableText; pointer: string; value: unknown }[] = [];
        for (const field of found.fields) {
          if (field.kind !== "text") continue;
          const pointer = `/blocks/${index}/content${field.pointer}`;
          const inEntry = /^(\/[A-Za-z][A-Za-z0-9_-]*)\/(\d+)\//.exec(field.pointer);
          if (inEntry && hiddenAt(`/blocks/${index}/content${inEntry[1]}/${inEntry[2]}/hidden`, valueAt(content, `${inEntry[1]}/${inEntry[2]}/hidden`))) continue;
          if (listed.some((list) => list.block === index && list.removed.some((key) => field.pointer.startsWith(`${list.pointer}/${key}/`)))) continue;
          const edit = heldAndDraft(draft).filter((item) => item.page === entry.path && item.pointer === pointer).pop();
          texts.push({ field, pointer, value: edit ? edit.value : valueAt(content, field.pointer) });
        }
        sections.push({ page: entry, type: found.type, block: index, file: block, content, texts });
      });
    }
    return sections;
  }

  /** Every text place on the live pages (as the draft has it) and in the business details that holds exactly `wanted`, the place being changed included. */
  function placesHolding(snapshot: Snapshot, draft: Draft, wanted: string): SamePlace[] {
    const places: SamePlace[] = [];
    for (const { page: entry, content, texts } of shownSections(snapshot, draft)) {
      for (const { field, pointer, value } of texts) {
        if (typeof value === "string" && value.trim() === wanted) places.push({ page: entry.path, pointer, label: changeName(field), where: entry.name });
        // A button's look is held next to its label; an absent look never matches (build 10: Everywhere for a look).
        if (ACTION_STYLES.some((style) => style === wanted) && field.pointer.endsWith("/label") && field.label.endsWith(BUTTON_TEXT)) {
          const stylePointer = `${pointer.slice(0, -"/label".length)}/style`;
          const styleEdit = heldAndDraft(draft).filter((item) => item.page === entry.path && item.pointer === stylePointer).pop();
          const stored = styleEdit ? styleEdit.value : valueAt(content, `${field.pointer.slice(0, -"/label".length)}/style`);
          if (stored === wanted) places.push({ page: entry.path, pointer: stylePointer, label: `${changeName(field)} look`, where: entry.name });
        }
      }
    }
    const business = withDraftEdits(snapshot.settings.get("business"), BUSINESS_KEY, heldAndDraft(draft));
    for (const field of docEditableFields(BUSINESS_KEY, business)) {
      if (field.kind !== "text") continue;
      const value = valueAt(business, field.pointer);
      if (typeof value === "string" && value.trim() === wanted) places.push({ page: BUSINESS_KEY, pointer: field.pointer, label: changeName(field), where: "Your business details" });
    }
    return places;
  }

  /** The events a visitor still sees although they are over: live, not taken out, listed on a page, and still in the build that is live. */
  // The owner's own unpublished dates count: an event moved to a later day is dealt with. What the live build holds is read from the file.
  async function eventsShown(snapshot: Snapshot, draft: Draft, listedOn: string | undefined, today: string): Promise<NudgeSite["events"]> {
    if (listedOn === undefined) return [];
    const over = [...snapshot.items].flatMap(([key, data]) => {
      if (!key.startsWith("events/") || !isObject(data) || data.status !== "live" || has(draft.items, key)) return [];
      const now = itemNow(`item:${key}`, data, heldAndDraft(draft)) as Record<string, unknown>;
      const end = typeof now.end === "string" && now.end !== "" ? now.end : now.start;
      if (typeof end !== "string" || end.slice(0, 10) >= today) return [];
      return [{ data, event: { name: String(now.name ?? ""), end, item: key, page: listedOn } }];
    });
    if (over.length === 0) return [];
    const waited = await buildWaited();
    return over.filter(({ data }) => stillBuilt(waited, { events: [data] })).map(({ event }) => event);
  }

  /** What the live pages were still waiting for when they were made; nothing when that cannot be read, so the owner is never told of a thing that may be gone. */
  const buildWaited = async (): Promise<readonly number[]> => (await deps.builtMoments?.()) ?? [];

  /** Whether the live pages still hold this ended thing. A page is made once, at the build: what ended before that is not on it, whatever its file says. */
  const stillBuilt = (waited: readonly number[], what: { notice?: unknown; events?: readonly unknown[]; block?: unknown }): boolean =>
    moments({ notice: what.notice ?? null, specialHours: [], events: what.events ?? [], pages: what.block === undefined ? [] : [{ status: "live", blocks: [what.block] }], registry, timeZone: deps.timeZone ?? "UTC" }, 0).some((moment) => waited.includes(moment) && !timerWill(moment));

  /** With the timer on, a thing that ended is about to come down by itself: it is not asked about until the timer's second try, and the build after it, have had their time. */
  const timerWill = (moment: number): boolean => deps.timedAuto === true && (deps.now?.() ?? new Date()).getTime() < moment + RETRY_MS + 2 * TICK_MS;

  const sameWords = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" && value.trim().length <= SAME_WORDS_MAX ? value.trim() : null);
  const cutWords = (text: string): string => {
    const one = plainText(text).replace(/\s+/g, " ").trim();
    return one.length > 24 ? `${one.slice(0, 23).trimEnd()}\u2026` : one;
  };

  // Every call that changes the draft records one step of history; an ask, whatever it changes, is one step.
  const methods: DraftMethods = {
    ...inner,
    async editOnce(owner, id, run) {
      const seen = (await load(owner)).sent?.find((entry) => entry.id === id);
      if (seen) return seen.facts;
      const buffer = new BufferedKv(kv);
      const scoped = build({ ...deps, kv: buffer as unknown as DraftKv });
      const landed = await run(scoped.methods);
      // A request that saved nothing is as harmless the second time.
      const key = await keyFor(owner);
      if (landed !== null && buffer.held().has(key)) {
        const after = await scoped.load(owner);
        after.sent = [...(after.sent ?? []), { id, facts: factsOf(landed) }].slice(-SENT_MAX);
        buffer.amend(key, JSON.stringify(after), DRAFT_TTL);
      }
      await buffer.flush();
      return null;
    },
    async editAgain(owner, { page, list, saved, closure }) {
      const draft = await load(owner);
      const out: Record<string, unknown> = { count: countOf(draft) };
      const wordsAt = (at: unknown, pointer: unknown): void => {
        const words = typeof at === "string" && typeof pointer === "string" ? edited(draft, at, pointer)?.value : undefined;
        if (typeof words === "string") out[pointer === saved ? "value" : "text"] = words;
      };
      if (saved !== undefined) wordsAt(page, saved);
      if (closure) wordsAt(NOTICE_KEY, "/text");
      if (closure) out.changed = CLOSURE_PLACES.flatMap(([at, pointer]) => {
        const now = edited(draft, at, pointer);
        return now ? [{ page: at, pointer, label: editText(now, todayNow()) }] : [];
      });
      if (typeof page !== "string" || saved !== undefined) return out;
      const snapshot = await deps.readSite();
      const layout = layoutView(snapshot, draft, page);
      if (layout) out.layout = layout;
      if (list) {
        const found = listViews(livePage(snapshot, page)?.blocks ?? [], registry, page, draft.lists, draft.layouts, draft.edits, false).find((entry) => entry.block === list.block && entry.pointer === list.pointer);
        if (found) out.list = found;
        if (list.files) out.files = filesState(snapshot, draft);
      }
      return out;
    },
    planOutline: (owner) =>
      guarded<PlanOutline | null>(async () => {
        const [snapshot, draft, uploads] = await Promise.all([deps.readSite(), load(owner), deps.uploadList()]);
        const pages = [
          ...listPages(snapshot.pages.values()).map((entry) => outlinePage(snapshot, draft, entry.path, entry.name, false)),
          ...Object.entries(draft.pages).map(([path, info]) => outlinePage(snapshot, draft, path, info.name, true)),
        ];
        return { text: "The site's outline.", data: { room: Math.max(0, MAX_OPERATIONS - operationsFor(draft, firstMenuOrder(snapshot), (target) => rootOf(snapshot, target)).length), pages, draftEdits: draft.edits, uploads: withUsage(uploads, snapshot, draft), docs: outlineDocs(snapshot, draft), site: outlineSite(snapshot, draft) } };
      }, null),
    nudgeSite: (owner) =>
      guarded<NudgeSite | null>(async () => {
        const [snapshot, draft] = await Promise.all([deps.readSite(), load(owner)]);
        const today = todayNow();
        const edits = heldAndDraft(draft);
        const every = shownSections(snapshot, draft);
        // A section whose last day has passed (a special offer) is not one visitors are meant to read: nothing in it is asked about, only the section itself.
        const over = every.flatMap(({ page, type, block, file, content }) => {
          const field = registry.find((definition) => definition.type === type)?.endsOn;
          if (field === undefined) return [];
          const edit = edits.filter((item) => item.page === page.path && item.pointer === `/blocks/${block}/content/${field}`).pop();
          const endsOn = edit ? edit.value : valueAt(content, `/${field}`);
          return isDay(endsOn) && endsOn < today ? [{ page: page.path, block, endsOn, file }] : [];
        });
        const sections = every.filter(({ page, block }) => !over.some((offer) => offer.page === page.path && offer.block === block));
        const waited = over.length === 0 ? [] : await buildWaited();
        const pageWith = (type: string): string | undefined => sections.find((section) => section.type === type)?.page.path;
        // The change list's own times, else the newest step's: when the owner last changed the draft.
        const times = [...Object.values(draft.stamps ?? {}), Date.parse(draft.top?.undo?.at ?? "")].filter((time) => time > 0);
        const jobs = jobsOf(snapshot).list;
        // Asked only where the gallery's own Add can work: the job is one this site can do, and the gallery is still on its page.
        const galleryAt = jobs.find((job) => job.id === "gallery-photos")?.where?.page;
        const gallery = sections.some((section) => section.type === "gallery" && section.page.path === galleryAt) ? galleryAt : undefined;
        const notice = withDraftEdits(rootOf(snapshot, NOTICE_KEY), NOTICE_KEY, edits);
        const ended = isObject(notice) && isDay(notice.endsOn) && notice.endsOn < today;
        const site: NudgeSite = {
          today,
          now: (deps.now?.() ?? new Date()).toISOString(),
          business: withDraftEdits(rootOf(snapshot, BUSINESS_KEY), BUSINESS_KEY, edits),
          notice: ended && !stillBuilt(await buildWaited(), { notice }) ? null : notice,
          showsHours: showsHours(snapshot, draft),
          events: await eventsShown(snapshot, draft, pageWith("event-list"), today),
          offers: over.filter(({ file }) => stillBuilt(waited, { block: file })).map(({ page, block, endsOn }) => ({ page, block, endsOn })),
          jobs,
          // A policy's dates are meant to be in the past.
          texts: sections.filter((section) => section.type !== "legal-sections").flatMap(({ page, texts }) => texts.flatMap(({ pointer, value }) => (typeof value === "string" ? [{ page: page.path, pageName: page.name, pointer, text: value }] : []))),
          gallery: gallery === undefined ? null : { page: gallery },
          ...(times.length === 0 ? {} : { draft: { count: countOf(draft), lastChange: new Date(Math.max(...times)).toISOString() } }),
        };
        return { text: "What the site's questions look at.", data: site };
      }, null),
    planApply: (owner, run, mark) => applyAsOne(owner, null, run, true, mark),
    async askMarks(owner) {
      const draft = await load(owner);
      const { asked = [], trimmed } = draft;
      const { undo } = await loadHistory(owner, draft);
      const newest = undo.at(-1)?.label;
      return { last: asked.at(-1) ?? null, ...(asked.length > 1 ? { before: asked.slice(0, -1) } : {}), ...(trimmed === undefined ? {} : { trimmed }), steps: undo.map((step) => step.at), ...(newest === undefined ? {} : { newest }), published: draft.publishedAt ?? null };
    },
    planTry: async (owner, run) => {
      const tried = await applyAsOne(owner, null, async (ops) => ({ landed: 0, value: await run(ops) }), true);
      return tried.isError || !tried.data ? fail(tried.text, null) : { text: tried.text, data: tried.data.value };
    },
    async editWords(owner) {
      const draft = await load(owner);
      const worded = draftWords(registry, draft);
      const warningsFor = (keep: readonly string[]): { entry: Worded; warning: WordsWarning }[] => worded.flatMap((entry) => wordsWarnings(entry.text, entry.word, keep).map((warning) => ({ entry, warning })));
      let warned = warningsFor([]);
      let named = true;
      if (warned.some(({ warning }) => warning.fix !== undefined)) {
        let name: unknown = heldAndDraft(draft).filter((edit) => edit.page === BUSINESS_KEY && edit.pointer === "/name").pop()?.value;
        if (typeof name !== "string") {
          const business = await guarded<unknown>(async () => ({ text: "The business file.", data: await deps.readBusiness() }), null);
          name = !business.isError && isObject(business.data) ? business.data.name : undefined;
        }
        named = typeof name === "string";
        if (typeof name === "string") warned = warningsFor([name]);
      }
      const lines: DraftWord[] = warned
        .sort((a, b) => Number(a.warning.id === "caps") - Number(b.warning.id === "caps"))
        .map(({ entry: { fixable, ...place }, warning }) => {
          const { fix, ...line } = warning;
          // Without the name a fix could rewrite it, so the line is shown alone.
          return { ...place, ...line, ...(fix !== undefined && fixable && named ? { fix } : {}) };
        });
      return [...draftExamples(registry, draft), ...lines, ...emptyPages(registry, draft)];
    },
    editSame: (owner, input) =>
      guarded<{ places: SamePlace[]; total: number } | { problems: string[] }>(async () => {
        const wanted = sameWords(input.value);
        if (wanted === null || !targetOk(input.page) || typeof input.pointer !== "string") return problemsOf(["Say which words and which place."]);
        const places = placesHolding(await deps.readSite(), await load(owner), wanted).filter((place) => !(place.page === input.page && place.pointer === input.pointer));
        return { text: places.length === 0 ? "Nowhere else." : `${plural(places.length, "other place", "other places")}.`, data: { places: places.slice(0, SAME_MAX), total: places.length } };
      }, { problems: [GITHUB_DOWN] }),
    async editSavePost(owner, input) {
      const target = parseDocKey(input.page);
      if (target?.type !== "item" || target.kind !== "posts") return problemsOf(["Say which post to change."]);
      const page = String(input.page);
      const given = ([["/title", input.title], ["/description", input.description], ["/image", input.image], ["/body", input.body]] as const).filter(([, value]) => value !== undefined);
      return guarded<EditSaveData | { problems: string[] }>(async () => {
        const no = await postRefusal(await deps.readSite(), await load(owner), page, input);
        if (no !== null) return problemsOf([no]);
        let problems: string[] = [];
        const name = typeof input.title === "string" ? cutWords(input.title) : "";
        const done = await applyAsOne(owner, name === "" ? "your post" : `your post ${name}`, async (ops) => {
          for (const [pointer, value] of given) {
            const saved = await ops.editSave(owner, { page, pointer, value });
            if (!saved.isError) continue;
            problems = isObject(saved.data) && Array.isArray(saved.data.problems) ? saved.data.problems.map(String) : [saved.text];
            return { landed: 0, value: null };
          }
          return { landed: given.length, value: null };
        }, false);
        if (done.isError) return problemsOf([done.text]);
        if (problems.length > 0) return problemsOf(problems);
        return { text: done.text, data: { count: done.data?.count ?? 0 } };
      }, { problems: [GITHUB_DOWN] });
    },
    async editSaveGroup(owner, input) {
      const wanted = sameWords(input.was);
      const targets = Array.isArray(input.targets) ? input.targets : [];
      const picked = targets.filter((entry): entry is { page: string; pointer: string } => isObject(entry) && targetOk(entry.page) && typeof entry.pointer === "string");
      const keys = new Set(picked.map((entry) => `${entry.page}\n${entry.pointer}`));
      if (wanted === null || typeof input.value !== "string" || picked.length < 1 || picked.length !== targets.length || keys.size !== picked.length || picked.length > SAME_MAX) return problemsOf(["Say which words, and the places to change."]);
      return guarded<EditSaveData | { problems: string[] }>(async () => {
        const holding = new Set(placesHolding(await deps.readSite(), await load(owner), wanted).map((place) => `${place.page}\n${place.pointer}`));
        if (picked.some((entry) => !holding.has(`${entry.page}\n${entry.pointer}`))) return problemsOf(["Those words have changed since you looked. Try again."]);
        const problems: string[] = [];
        const label = `everywhere: ${cutWords(wanted)} \u2192 ${cutWords(input.value as string)}`;
        const done = await applyAsOne(owner, label, async (ops) => {
          let landed = 0;
          for (const entry of picked) {
            const saved = await ops.editSave(owner, { page: entry.page, pointer: entry.pointer, value: input.value });
            if (saved.isError) {
              const list = isObject(saved.data) && Array.isArray(saved.data.problems) ? saved.data.problems.map(String) : [saved.text];
              problems.push(...list);
              return { landed: 0, value: null };
            }
            landed += 1;
          }
          return { landed, value: null };
        }, false);
        if (done.isError) return problemsOf([done.text]);
        if (problems.length > 0) return problemsOf(problems.slice(0, 3));
        return { text: done.text, data: { count: done.data?.count ?? 0 } };
      }, { problems: [GITHUB_DOWN] });
    },
    // The review may put a closed change back into the draft before it is stored as reviewed: the draft key is still put once.
    async editReview(owner) {
      const buffer = new BufferedKv(kv);
      try {
        return await build({ ...deps, kv: buffer as unknown as DraftKv }).inner.editReview(owner);
      } finally {
        await buffer.flush();
      }
    },
    editHistory: stepHistory,
    historyLabels: async (owner) => nextLabels((await load(owner)).top),
    editSave: (owner, input) => input.label !== undefined ? saveNewButton(owner, input) : tracked(owner, pageOf(input.page), (m) => m.editSave(owner, input), (before, after, _result, names, seen) => editLabel(before, after, pageOf(input.page), String(input.pointer), names, seen, input.value)),
    editRevert: (owner, input) =>
      tracked(
        owner,
        pageOf(input.page),
        (m) => m.editRevert(owner, input),
        (before, _after, _result, names, seen) => revertLabel(before, pageOf(input.page), String(input.pointer), names, seen),
        true,
      ),
    editApplyAsk: (owner, page, items) =>
      tracked(owner, pageOf(page), (m) => m.editApplyAsk(owner, page, items), (before, after, result, names, seen) => {
        const changed = result.data !== null && "changed" in result.data ? (result.data as unknown as EditApplyData).changed : [];
        const first = changed[0]?.pointer ?? "";
        return askStepLabel(changed.length, changed.length === 1 ? editLabel(before, after, pageOf(page), first, names, seen, edited(after, pageOf(page), first)?.value) : "");
      }),
    editDropAsk: (owner) => tracked(owner, "/", (m) => m.editDropAsk(owner), () => "took back the AI's last change"),
    saveClosure: (owner, input, options = {}) => tracked(owner, "/", (m) => m.saveClosure(owner, input, options), (_before, _after, result) => (isObject(result.data) && "closure" in result.data ? String(result.data.closure) : "different hours")),
    layoutSave: (owner, input, options = {}) => tracked(owner, pageOf(input.page), (m) => m.layoutSave(owner, input, options), (before, _after, result, names, seen) => layoutLabel(input, result.data, names, before, seen)),
    pageSave: (owner, input) => tracked(owner, "/", (m) => m.pageSave(owner, input), () => `new page ${String(input.name).trim()}`),
    itemSave: (owner, input) =>
      tracked(owner, "/", (m) => m.itemSave(owner, input), (before, after, result, _names, seen) => {
        const data: Record<string, unknown> = isObject(result.data) ? result.data : {};
        const word = typeof data.word === "string" ? data.word : "item";
        const key = typeof data.item === "string" ? data.item : "";
        const held = after.items[key];
        const json = held && isAdded(held) ? held.added : undefined;
        const was = before.items[key];
        const gone = was && isAdded(was) ? was.added : undefined;
        const name = nameOfItem(json) ?? nameOfItem(seen?.items.get(key)) ?? nameOfItem(gone) ?? "";
        if (input.action === "add-doc") return `added ${word} ${name}`.trim();
        if (input.action === "duplicate-doc") return `duplicated ${word} ${name}`.trim();
        if (input.action === "change-doc") return `changed ${word}: ${name}`;
        return `${input.action === "remove-doc" ? "took out" : "put back"} ${word} ${name}`.trim();
      }),
    catalogNew: (owner, input) =>
      tracked(owner, "/", (m) => m.catalogNew(owner, input), (_before, _after, result) => {
        const data: Record<string, unknown> = isObject(result.data) ? result.data : {};
        return `added ${String(data.word ?? "piece")} ${String(data.name ?? "")}`.trim();
      }),
    catalogStatus: (owner, input) =>
      tracked(owner, "/", (m) => m.catalogStatus(owner, input), (_before, _after, result) => {
        const data: Record<string, unknown> = isObject(result.data) ? result.data : {};
        return `${data.status === "live" ? "showed" : "hid"} ${String(data.word ?? "piece")} ${String(data.name ?? "")}`.trim();
      }),
    catalogPriceChange: (owner, change, commit) =>
      commit
        ? tracked(owner, "/", (m) => m.catalogPriceChange(owner, change, true), (_before, _after, result) => (isObject(result.data) && "label" in result.data ? String(result.data.label) : "prices"))
        : inner.catalogPriceChange(owner, change, false),
    catalogSave: (owner, input) =>
      tracked(owner, "/", (m) => m.catalogSave(owner, input), (_before, _after, result) => (isObject(result.data) && "label" in result.data ? String(result.data.label) : "prices")),
    pageDrop: (owner, path) => tracked(owner, pageOf(path), (m) => m.pageDrop(owner, path), (before) => `took back new page ${own(before.pages, pageOf(path))?.name ?? ""}`.trim()),
  };
  return { methods, inner, load, write, loadHistory, saveHistory };
}
