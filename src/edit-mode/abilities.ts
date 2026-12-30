// The one list of what an owner can do in Edit mode (build 13; docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md, 5.1).
// `tap` names the taps that do it, as the draft code's own lists name them (worker/editor/edit-mode/tap-keys.ts); `busy` says how the busy
// owner (scripts/busy-owner.mjs) does it, and in which of its two copies of the site, or why it does not. `ask` says how the ask box does the
// same thing: the AI's tool (worker/editor/edit-mode/ask/tools.ts), the plain words it understands without the AI, or why it never does.
// Tests fail when a tap is on no entry, and when an entry has no recipe, no way to ask or no reason, so a new ability is proved by being on
// this list. What only shows the page and changes nothing (Show before, See it as visitors will) is not on it. Import-free.

/** `busy` is the copy with everything added, `spare` the one with everything taken away. The recipes are in worker/editor/busy-owner/. */
export type BusyUse = { copy: "busy" | "spare" | "both"; recipe: string } | { none: string };

/** `does` is the tool's own word for it, where one tool does several things. */
export type AskUse = { tool: string; does?: string } | { free: string } | { never: string };

export interface Ability {
  id: string;
  /** What it does, in the owner's words. */
  does: string;
  tap: readonly string[];
  busy: BusyUse;
  ask: AskUse;
}

const busy = (recipe: string): BusyUse => ({ copy: "busy", recipe });
const spare = (recipe: string): BusyUse => ({ copy: "spare", recipe });
const both = (recipe: string): BusyUse => ({ copy: "both", recipe });

const tool = (name: string, does?: string): AskUse => ({ tool: name, ...(does === undefined ? {} : { does }) });
const never = (reason: string): AskUse => ({ never: reason });
const CATALOG_NEVER = "A piece is changed on its own screen, where its photos, filters and prices are seen together.";

export const ABILITIES: readonly Ability[] = [
  // Words, photos, days and buttons in a section
  { id: "change-words", does: "Change any words on a page", tap: ["set section text"], busy: busy("words"), ask: tool("change_text") },
  { id: "empty-words", does: "Empty a line that may be left out", tap: ["set section text"], busy: spare("emptied"), ask: tool("change_text") },
  { id: "change-photo", does: "Swap a photo and say what it shows", tap: ["set section image"], busy: busy("photos"), ask: tool("set_photo") },
  { id: "change-day", does: "Set a section's last day", tap: ["set section date"], busy: busy("words"), ask: tool("change_text") },
  { id: "button-link", does: "Change where a button goes", tap: ["set section href"], busy: busy("buttons"), ask: tool("button", "change") },
  { id: "button-look", does: "Change how a button looks", tap: ["set section style"], busy: busy("buttons"), ask: tool("button", "change") },
  // Build 13's taps: a section's row of buttons, where a button goes, and Format (docs/EDITING.md, "Buttons", "Where it goes", "Format")
  { id: "add-button", does: "Add a button to a section", tap: ["button add"], busy: busy("button-rows"), ask: tool("button", "add") },
  { id: "move-button", does: "Change which of two buttons comes first", tap: ["button move"], busy: busy("button-rows"), ask: tool("button", "move") },
  { id: "remove-button", does: "Take a button out", tap: ["button remove"], busy: spare("bare-buttons"), ask: tool("button", "remove") },
  { id: "own-button-out", does: "Take out the one button a section brings, where it may do without", tap: ["set section button"], busy: spare("bare-buttons"), ask: tool("button", "remove") },
  { id: "button-to-page", does: "Send a button to one of the pages", tap: ["goes to page"], busy: busy("button-rows"), ask: tool("button", "change") },
  { id: "button-to-spot", does: "Send a button to a spot on a page", tap: ["goes to spot"], busy: busy("button-rows"), ask: tool("button", "change") },
  { id: "button-to-demo", does: "Send a button to the demo", tap: ["goes to demo"], busy: busy("button-rows"), ask: tool("button", "change") },
  { id: "button-to-phone", does: "Make a button call a number", tap: ["goes to phone"], busy: busy("button-rows"), ask: tool("button", "change") },
  { id: "button-to-email", does: "Make a button start an email", tap: ["goes to email"], busy: busy("button-rows"), ask: tool("button", "change") },
  { id: "button-to-file", does: "Make a button open one of the files", tap: ["goes to file"], busy: busy("button-rows"), ask: tool("button", "change") },
  { id: "button-to-website", does: "Send a button to another website", tap: ["goes to website"], busy: busy("button-rows"), ask: tool("button", "change") },
  { id: "button-to-booking", does: "Send a button to the booking link", tap: ["goes to booking"], busy: busy("button-rows"), ask: tool("button", "change") },
  { id: "format-bold", does: "Make words bold", tap: ["mark bold"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-italic", does: "Make words italic", tap: ["mark italic"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-accent", does: "Put words in the accent style", tap: ["mark accent"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-link-page", does: "Link words to one of the pages", tap: ["mark link to page"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-link-spot", does: "Link words to a spot on a page", tap: ["mark link to spot"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-link-demo", does: "Link words to the demo", tap: ["mark link to demo"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-link-phone", does: "Make words call a number", tap: ["mark link to phone"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-link-email", does: "Make words start an email", tap: ["mark link to email"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-link-file", does: "Make words open one of the files", tap: ["mark link to file"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-link-website", does: "Link words to another website", tap: ["mark link to website"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-link-booking", does: "Link words to the booking link", tap: ["mark link to booking"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-list", does: "Make lines a list", tap: ["mark list"], busy: busy("formats"), ask: tool("change_text") },
  { id: "format-new-line", does: "Start a new line", tap: ["mark newline"], busy: busy("formats"), ask: tool("change_text") },
  { id: "same-words", does: "Change the same words everywhere", tap: ["draft everywhere"], busy: busy("everywhere"), ask: tool("change_text") },
  // Sections
  { id: "add-section", does: "Add a section", tap: ["layout add"], busy: both("sections"), ask: tool("add_section") },
  { id: "move-section", does: "Move a section", tap: ["layout move"], busy: busy("moves"), ask: tool("section", "move") },
  { id: "duplicate-section", does: "Duplicate a section", tap: ["layout duplicate"], busy: busy("moves"), ask: tool("section", "duplicate") },
  { id: "remove-section", does: "Remove a section", tap: ["layout remove"], busy: spare("bare-pages"), ask: tool("section", "remove") },
  { id: "restore-section", does: "Take a removed section back", tap: ["layout restore"], busy: busy("moves"), ask: tool("section", "put_back") },
  { id: "section-design", does: "Change how a section looks", tap: ["set section variant"], busy: busy("designs"), ask: tool("section", "design") },
  { id: "hide-section", does: "Hide a section", tap: ["set section hidden"], busy: spare("bare-pages"), ask: tool("section", "hide") },
  { id: "show-section", does: "Show a hidden section again", tap: ["set section hidden"], busy: busy("shown-again"), ask: tool("section", "show") },
  // Lists inside a section
  { id: "add-list-item", does: "Add an item to a list", tap: ["layout add-item"], busy: busy("lists"), ask: tool("add_item") },
  { id: "move-list-item", does: "Move an item in a list", tap: ["layout move-item"], busy: busy("lists"), ask: tool("item", "move") },
  { id: "duplicate-list-item", does: "Duplicate an item in a list", tap: ["layout duplicate-item"], busy: busy("lists"), ask: tool("item", "duplicate") },
  { id: "reset-list-order", does: "Put a list back in order", tap: ["layout reset-order"], busy: busy("lists"), ask: tool("item", "move") },
  { id: "remove-list-item", does: "Remove an item from a list", tap: ["layout remove-item"], busy: spare("short-lists"), ask: tool("item", "remove") },
  { id: "restore-list-item", does: "Take a removed item back", tap: ["layout restore-item"], busy: busy("lists"), ask: tool("item", "put_back") },
  { id: "hide-list-item", does: "Hide an item in a list, or show it again", tap: ["set listed hidden"], busy: spare("short-lists"), ask: tool("item", "hide") },
  // Pages
  { id: "new-page", does: "Make a new page", tap: ["page"], busy: busy("new-page"), ask: tool("new_page") },
  { id: "drop-new-page", does: "Drop a new page before it is published", tap: ["page/drop"], busy: busy("new-page"), ask: tool("doc", "take_out") },
  { id: "page-search-words", does: "Change a page's title and line on Google", tap: ["set page /title", "set page /description"], busy: busy("page-words"), ask: tool("change_text") },
  { id: "menu-name", does: "Change a page's name in the menu", tap: ["set page /menu/label"], busy: busy("page-words"), ask: tool("set_menu", "rename") },
  { id: "menu-in", does: "Put a page in the menu", tap: ["menu in"], busy: busy("menu"), ask: tool("set_menu", "add") },
  { id: "menu-out", does: "Take a page out of the menu", tap: ["menu out"], busy: spare("no-menu"), ask: tool("set_menu", "take_out") },
  { id: "menu-move", does: "Move a page earlier or later in the menu", tap: ["menu move"], busy: busy("menu"), ask: tool("set_menu", "move") },
  // Posts, events, people, videos, episodes and reviews
  { id: "add-item", does: "Add a post, an event, a person, a video, an episode or a review", tap: ["layout add-doc"], busy: busy("new-items"), ask: tool("add_doc") },
  { id: "change-added-item", does: "Change one just added", tap: ["layout change-doc"], busy: busy("new-items"), ask: tool("change_text") },
  { id: "duplicate-item", does: "Duplicate a post, an event, a person, a video or an episode", tap: ["layout duplicate-doc"], busy: busy("new-items"), ask: tool("doc", "duplicate") },
  { id: "remove-item", does: "Take one off the site", tap: ["layout remove-doc"], busy: spare("no-items"), ask: tool("doc", "take_out") },
  { id: "restore-item", does: "Take it back", tap: ["layout restore-doc"], busy: busy("new-items"), ask: tool("doc", "put_back") },
  { id: "put-back-item", does: "Put back one taken out in an earlier publish", tap: ["item put back"], busy: busy("put-back"), ask: tool("doc", "put_back") },
  { id: "title-in-list", does: "Change a post's title, or a name, where it is listed", tap: ["set posts /title", "set team /name", "set events /name", "set videos /title", "set episodes /title"], busy: busy("item-words"), ask: tool("change_text") },
  { id: "post-words", does: "Change a post's title, summary, photo and words", tap: ["set posts /title", "set posts /description", "set posts /image", "set posts /body", "draft post"], busy: busy("item-words"), ask: tool("change_text") },
  { id: "event-words", does: "Change an event", tap: ["set events /name", "set events /start", "set events /end", "set events /place", "set events /description"], busy: busy("item-words"), ask: tool("change_text") },
  { id: "team-words", does: "Change a person", tap: ["set team /name", "set team /role", "set team /bio", "set team /photo"], busy: busy("item-words"), ask: tool("change_text") },
  { id: "video-words", does: "Change a video and its address", tap: ["set videos /title", "set videos /caption", "set videos /url"], busy: busy("item-words"), ask: tool("change_text") },
  { id: "episode-words", does: "Change an episode and its address", tap: ["set episodes /title", "set episodes /summary", "set episodes /url"], busy: busy("item-words"), ask: tool("change_text") },
  { id: "review-words", does: "Fix a review's words", tap: ["set testimonials /quote", "set testimonials /name", "set testimonials /role", "set testimonials /organization"], busy: busy("item-words"), ask: never("A review is a customer's own words, so the AI is never shown them and never writes one.") },
  // The announcement, hours and the business
  { id: "announcement", does: "Put up an announcement with a last day", tap: ["set notice /text", "set notice /endsOn"], busy: busy("announcement"), ask: tool("set_announcement", "put_up") },
  { id: "announcement-down", does: "Take the announcement down", tap: ["set notice /text"], busy: spare("facts"), ask: tool("set_announcement", "take_down") },
  { id: "closure", does: "Say you are closed, or open at different hours", tap: ["closure"], busy: busy("announcement"), ask: tool("set_closure", "set") },
  { id: "special-hours", does: "Change the list of days off and different hours", tap: ["set business /specialHours"], busy: both("facts"), ask: tool("set_closure", "remove") },
  { id: "hours", does: "Change the opening hours", tap: ["set business /hours", "set business /hoursNote"], busy: both("facts"), ask: tool("set_hours") },
  { id: "business-details", does: "Change the name, phone, email and address", tap: ["set business /name", "set business /phone", "set business /email", "set business /address", "set business /address/<line>"], busy: busy("facts"), ask: tool("change_text") },
  { id: "social-and-area", does: "Change the social links and the area served", tap: ["set business /social", "set business /serviceArea"], busy: both("facts"), ask: tool("set_social") },
  { id: "voice", does: "Say how the site should sound", tap: ["set voice /tone", "set voice /speaks", "set voice /use", "set voice /avoid", "set voice /example"], busy: busy("facts"), ask: never("The voice boxes tell the AI how to write, so only the owner writes them.") },
  // The look
  { id: "look", does: "Try a ready-made look", tap: ["set brand /look"], busy: busy("look"), ask: tool("set_style") },
  { id: "colors-and-fonts", does: "Pick a color or a font", tap: ["set brand /colors/brand", "set brand /colors/accent", "set brand /fonts/display", "set brand /fonts/body", "set brand /fonts/accent"], busy: busy("look"), ask: tool("set_style") },
  { id: "logo", does: "Change the logo", tap: ["set brand /logo"], busy: busy("look"), ask: never("A new logo is picked by eye from the owner's own files and checked against the logo rules on its screen.") },
  // The catalog
  { id: "piece-new", does: "Add a piece to the catalog", tap: ["catalog/new"], busy: busy("catalog"), ask: never(CATALOG_NEVER) },
  { id: "piece-status", does: "Show or hide a piece", tap: ["catalog/status"], busy: both("catalog"), ask: never(CATALOG_NEVER) },
  { id: "piece-words", does: "Change a piece's words, photos and filters", tap: ["set catalog /name", "set catalog /description", "set catalog /photos", "set catalog /filters", "set catalog /available", "set catalog /options"], busy: busy("catalog"), ask: never(CATALOG_NEVER) },
  { id: "prices", does: "Change a piece's price and the pricing table", tap: ["catalog/save", "set catalog /price", "set pricing /groups", "set pricing /exact", "set pricing /amounts", "set pricing /perPerson", "set pricing /rounding", "set pricing /spread", "set pricing /note", "set pricing /amounts/<piece>", "set pricing /exact/<piece>"], busy: busy("catalog"), ask: tool("size_up") },
  // Taking changes back
  { id: "take-back", does: "Take one change back", tap: ["revert"], busy: busy("second-thoughts"), ask: { tool: "take_back" } },
  { id: "undo-redo", does: "Undo and Redo", tap: ["history"], busy: busy("second-thoughts"), ask: { free: "undo" } },
  { id: "discard", does: "Discard every change", tap: ["discard"], busy: { none: "It empties the draft, so nothing of it is ever published." }, ask: never("It throws every change away at once, so it takes the owner's own tap and a yes.") },
  { id: "answer-question", does: "Answer the site's question", tap: ["nudge"], busy: { none: "Each answer runs a closure, takes an event out, hides a section or takes the announcement down: each has its own recipe here." }, ask: never("The site asks and the owner answers with one tap; the same change can be asked for in words.") },
];

/** The entries a tap is on. */
export const abilitiesFor = (tap: string): readonly Ability[] => ABILITIES.filter((ability) => ability.tap.includes(tap));
