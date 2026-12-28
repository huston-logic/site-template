// The one list of what an owner can do in Edit mode (build 13; docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md, 5.1).
// `tap` names the taps that do it, as the draft code's own lists name them (worker/editor/edit-mode/tap-keys.ts); `busy` says how the busy
// owner (scripts/busy-owner.mjs) does it, and in which of its two copies of the site, or why it does not. Tests fail when a tap is on no
// entry, and when an entry has neither a recipe nor a reason, so a new ability is proved by being on this list. Import-free.

/** `busy` is the copy with everything added, `spare` the one with everything taken away. The recipes are in worker/editor/busy-owner/. */
export type BusyUse = { copy: "busy" | "spare" | "both"; recipe: string } | { none: string };

/**
 * How asking does it (5.1), on the abilities added since build 12: the AI's step, the words the ask line does without the AI, or why asking
 * never does it. `later` stands only on the entries pull request 5 gives a step: tap-keys.test.ts lists them by id, and an entry that has its
 * step comes off that list.
 */
export type AskUse = { step: string } | { free: string } | { never: string } | { later: "pull request 5" };

export interface Ability {
  id: string;
  /** What it does, in the owner's words. */
  does: string;
  tap: readonly string[];
  busy: BusyUse;
  ask?: AskUse;
}

const busy = (recipe: string): BusyUse => ({ copy: "busy", recipe });
const spare = (recipe: string): BusyUse => ({ copy: "spare", recipe });
const both = (recipe: string): BusyUse => ({ copy: "both", recipe });
/** Placeholder: pull request 5 writes the AI's step here. */
const LATER: AskUse = { later: "pull request 5" };

export const ABILITIES: readonly Ability[] = [
  // Words, photos, days and buttons in a section
  { id: "change-words", does: "Change any words on a page", tap: ["set section text"], busy: busy("words") },
  { id: "empty-words", does: "Empty a line that may be left out", tap: ["set section text"], busy: spare("emptied") },
  { id: "change-photo", does: "Swap a photo and say what it shows", tap: ["set section image"], busy: busy("photos") },
  { id: "change-day", does: "Set a section's last day", tap: ["set section date"], busy: busy("words") },
  { id: "button-link", does: "Change where a button goes", tap: ["set section href"], busy: busy("buttons") },
  { id: "button-look", does: "Change how a button looks", tap: ["set section style"], busy: busy("buttons") },
  // Build 13's taps: a section's row of buttons, where a button goes, and Format (docs/EDITING.md, "Buttons", "Where it goes", "Format")
  { id: "add-button", does: "Add a button to a section", tap: ["button add"], busy: busy("button-rows"), ask: LATER },
  { id: "move-button", does: "Change which of two buttons comes first", tap: ["button move"], busy: busy("button-rows"), ask: LATER },
  { id: "remove-button", does: "Take a button out", tap: ["button remove"], busy: spare("bare-buttons"), ask: LATER },
  { id: "button-to-page", does: "Send a button to one of the pages", tap: ["goes to page"], busy: busy("button-rows"), ask: LATER },
  { id: "button-to-spot", does: "Send a button to a spot on a page", tap: ["goes to spot"], busy: busy("button-rows"), ask: LATER },
  { id: "button-to-demo", does: "Send a button to the demo", tap: ["goes to demo"], busy: busy("button-rows"), ask: LATER },
  { id: "button-to-phone", does: "Make a button call a number", tap: ["goes to phone"], busy: busy("button-rows"), ask: LATER },
  { id: "button-to-email", does: "Make a button start an email", tap: ["goes to email"], busy: busy("button-rows"), ask: LATER },
  { id: "button-to-file", does: "Make a button open one of the files", tap: ["goes to file"], busy: busy("button-rows"), ask: LATER },
  { id: "button-to-website", does: "Send a button to another website", tap: ["goes to website"], busy: busy("button-rows"), ask: LATER },
  { id: "button-to-booking", does: "Send a button to the booking link", tap: ["goes to booking"], busy: busy("button-rows"), ask: LATER },
  { id: "format-bold", does: "Make words bold", tap: ["mark bold"], busy: busy("formats"), ask: LATER },
  { id: "format-italic", does: "Make words italic", tap: ["mark italic"], busy: busy("formats"), ask: LATER },
  { id: "format-accent", does: "Put words in the accent style", tap: ["mark accent"], busy: busy("formats"), ask: LATER },
  { id: "format-link-page", does: "Link words to one of the pages", tap: ["mark link to page"], busy: busy("formats"), ask: LATER },
  { id: "format-link-spot", does: "Link words to a spot on a page", tap: ["mark link to spot"], busy: busy("formats"), ask: LATER },
  { id: "format-link-demo", does: "Link words to the demo", tap: ["mark link to demo"], busy: busy("formats"), ask: LATER },
  { id: "format-link-phone", does: "Make words call a number", tap: ["mark link to phone"], busy: busy("formats"), ask: LATER },
  { id: "format-link-email", does: "Make words start an email", tap: ["mark link to email"], busy: busy("formats"), ask: LATER },
  { id: "format-link-file", does: "Make words open one of the files", tap: ["mark link to file"], busy: busy("formats"), ask: LATER },
  { id: "format-link-website", does: "Link words to another website", tap: ["mark link to website"], busy: busy("formats"), ask: LATER },
  { id: "format-link-booking", does: "Link words to the booking link", tap: ["mark link to booking"], busy: busy("formats"), ask: LATER },
  { id: "format-list", does: "Make lines a list", tap: ["mark list"], busy: busy("formats"), ask: LATER },
  { id: "format-new-line", does: "Start a new line", tap: ["mark newline"], busy: busy("formats"), ask: LATER },
  { id: "same-words", does: "Change the same words everywhere", tap: ["draft everywhere"], busy: busy("everywhere") },
  // Sections
  { id: "add-section", does: "Add a section", tap: ["layout add"], busy: both("sections") },
  { id: "move-section", does: "Move a section", tap: ["layout move"], busy: busy("moves") },
  { id: "remove-section", does: "Remove a section", tap: ["layout remove"], busy: spare("bare-pages") },
  { id: "restore-section", does: "Take a removed section back", tap: ["layout restore"], busy: busy("moves") },
  { id: "section-design", does: "Change how a section looks", tap: ["set section variant"], busy: busy("designs") },
  { id: "hide-section", does: "Hide a section", tap: ["set section hidden"], busy: spare("bare-pages") },
  { id: "show-section", does: "Show a hidden section again", tap: ["set section hidden"], busy: busy("shown-again") },
  // Lists inside a section
  { id: "add-list-item", does: "Add an item to a list", tap: ["layout add-item"], busy: busy("lists") },
  { id: "move-list-item", does: "Move an item in a list", tap: ["layout move-item"], busy: busy("lists") },
  { id: "reset-list-order", does: "Put a list back in order", tap: ["layout reset-order"], busy: busy("lists") },
  { id: "remove-list-item", does: "Remove an item from a list", tap: ["layout remove-item"], busy: spare("short-lists") },
  { id: "restore-list-item", does: "Take a removed item back", tap: ["layout restore-item"], busy: busy("lists") },
  { id: "hide-list-item", does: "Hide an item in a list, or show it again", tap: ["set listed hidden"], busy: spare("short-lists") },
  // Pages
  { id: "new-page", does: "Make a new page", tap: ["page"], busy: busy("new-page") },
  { id: "drop-new-page", does: "Drop a new page before it is published", tap: ["page/drop"], busy: busy("new-page") },
  { id: "page-search-words", does: "Change a page's title and line on Google", tap: ["set page /title", "set page /description"], busy: busy("page-words") },
  { id: "menu-name", does: "Change a page's name in the menu", tap: ["set page /menu/label"], busy: busy("page-words") },
  { id: "menu-in", does: "Put a page in the menu", tap: ["menu in"], busy: busy("menu"), ask: LATER },
  { id: "menu-out", does: "Take a page out of the menu", tap: ["menu out"], busy: spare("no-menu"), ask: LATER },
  { id: "menu-move", does: "Move a page earlier or later in the menu", tap: ["menu move"], busy: busy("menu"), ask: LATER },
  // Posts, events, people, videos, episodes and reviews
  { id: "add-item", does: "Add a post, an event, a person, a video, an episode or a review", tap: ["layout add-doc"], busy: busy("new-items") },
  { id: "change-added-item", does: "Change one just added", tap: ["layout change-doc"], busy: busy("new-items") },
  { id: "remove-item", does: "Take one off the site", tap: ["layout remove-doc"], busy: spare("no-items") },
  { id: "restore-item", does: "Take it back", tap: ["layout restore-doc"], busy: busy("new-items") },
  { id: "put-back-item", does: "Put back one taken out in an earlier publish", tap: ["item put back"], busy: busy("put-back"), ask: LATER },
  { id: "title-in-list", does: "Change a post's title, or a name, where it is listed", tap: ["set posts /title", "set team /name", "set events /name", "set videos /title", "set episodes /title"], busy: busy("item-words"), ask: LATER },
  { id: "post-words", does: "Change a post's title, summary, photo and words", tap: ["set posts /title", "set posts /description", "set posts /image", "set posts /body", "draft post"], busy: busy("item-words") },
  { id: "event-words", does: "Change an event", tap: ["set events /name", "set events /start", "set events /end", "set events /place", "set events /description"], busy: busy("item-words") },
  { id: "team-words", does: "Change a person", tap: ["set team /name", "set team /role", "set team /bio", "set team /photo"], busy: busy("item-words") },
  { id: "video-words", does: "Change a video and its address", tap: ["set videos /title", "set videos /caption", "set videos /url"], busy: busy("item-words") },
  { id: "episode-words", does: "Change an episode and its address", tap: ["set episodes /title", "set episodes /summary", "set episodes /url"], busy: busy("item-words") },
  { id: "review-words", does: "Fix a review's words", tap: ["set testimonials /quote", "set testimonials /name", "set testimonials /role", "set testimonials /organization"], busy: busy("item-words") },
  // The announcement, hours and the business
  { id: "announcement", does: "Put up an announcement with a last day", tap: ["set notice /text", "set notice /endsOn"], busy: busy("announcement") },
  { id: "announcement-down", does: "Take the announcement down", tap: ["set notice /text"], busy: spare("facts") },
  { id: "closure", does: "Say you are closed, or open at different hours", tap: ["closure"], busy: busy("announcement") },
  { id: "special-hours", does: "Change the list of days off and different hours", tap: ["set business /specialHours"], busy: both("facts") },
  { id: "hours", does: "Change the opening hours", tap: ["set business /hours", "set business /hoursNote"], busy: both("facts") },
  { id: "business-details", does: "Change the name, phone, email and address", tap: ["set business /name", "set business /phone", "set business /email", "set business /address", "set business /address/<line>"], busy: busy("facts") },
  { id: "social-and-area", does: "Change the social links and the area served", tap: ["set business /social", "set business /serviceArea"], busy: both("facts") },
  { id: "voice", does: "Say how the site should sound", tap: ["set voice /tone", "set voice /speaks", "set voice /use", "set voice /avoid", "set voice /example"], busy: busy("facts") },
  // The look
  { id: "look", does: "Try a ready-made look", tap: ["set brand /look"], busy: busy("look") },
  { id: "colors-and-fonts", does: "Pick a color or a font", tap: ["set brand /colors/brand", "set brand /colors/accent", "set brand /fonts/display", "set brand /fonts/body", "set brand /fonts/accent"], busy: busy("look") },
  { id: "logo", does: "Change the logo", tap: ["set brand /logo"], busy: busy("look") },
  // The catalog
  { id: "piece-new", does: "Add a piece to the catalog", tap: ["catalog/new"], busy: busy("catalog") },
  { id: "piece-status", does: "Show or hide a piece", tap: ["catalog/status"], busy: both("catalog") },
  { id: "piece-words", does: "Change a piece's words, photos and filters", tap: ["set catalog /name", "set catalog /description", "set catalog /photos", "set catalog /filters", "set catalog /available", "set catalog /options"], busy: busy("catalog") },
  { id: "prices", does: "Change a piece's price and the pricing table", tap: ["catalog/save", "set catalog /price", "set pricing /groups", "set pricing /exact", "set pricing /amounts", "set pricing /perPerson", "set pricing /rounding", "set pricing /spread", "set pricing /note", "set pricing /amounts/<piece>", "set pricing /exact/<piece>"], busy: busy("catalog") },
  // Taking changes back
  { id: "take-back", does: "Take one change back", tap: ["revert"], busy: busy("second-thoughts") },
  { id: "undo-redo", does: "Undo and Redo", tap: ["history"], busy: busy("second-thoughts") },
  { id: "discard", does: "Discard every change", tap: ["discard"], busy: { none: "It empties the draft, so nothing of it is ever published." } },
  { id: "answer-question", does: "Answer the site's question", tap: ["nudge"], busy: { none: "Each answer runs a closure, takes an event out, hides a section or takes the announcement down: each has its own recipe here." } },
];

/** The entries a tap is on. */
export const abilitiesFor = (tap: string): readonly Ability[] => ABILITIES.filter((ability) => ability.tap.includes(tap));
