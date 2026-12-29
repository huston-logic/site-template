// The tools an ask is given (build 13, 5.2 and 5.3): one small tool per kind of step, the same for the first call and for the plan that Build
// runs. They are not strict. The API compiles the shapes of a request's strict tools and refuses a set that comes out too large, at a size it
// does not publish: these 18 tools with 79 keys, strict, were refused on a live site on 2026-12-28 (a 400 on every ask). So the Worker holds
// each call to its tool's shape itself: `inputOf` brings it to the whole shape or refuses it, and steps.ts checks what it says.
// Every key is still listed as required and has one type: a key a call does not use holds "", 0, false or "none".
// No list of ids is in a tool: they are in the message, so the tools and the system text stay the same from ask to ask and are cached.
import { SOCIAL_NETWORKS, WEEKDAYS } from "../../../../src/settings/business-facts.ts";
import { ASK_DOC_KINDS, ASK_LIMITS, REACHES, SIZE_TOOL, SIZES } from "./contract.ts";

/** What this site lets an ask do: a tool for something the site does not have is not offered. */
export interface Offer {
  /** False where the menu is set by Huston Logic. */
  menu: boolean;
  /** False where the brand is. */
  style: boolean;
  /** False while uploads are off. */
  files: boolean;
  /** Catalog editing is on: `size_up` may carry a percent price change. */
  catalog: boolean;
}

export const STEP_TOOLS = ["change_text", "set_photo", "add_section", "section", "add_item", "item", "button", "add_doc", "doc", "set_announcement", "set_closure", "set_hours", "set_social", "set_menu", "set_style", "new_page", "take_back"] as const;
export type StepTool = (typeof STEP_TOOLS)[number];
export const LEAVE_TOOL = "leave_out";
export const QUESTION_TOOL = "ask_owner";
/** The page a plan's last `new_page` made. */
export const NEW_PAGE = "@new";

export const SECTION_DOES = ["move", "duplicate", "hide", "show", "remove", "put_back", "design"] as const;
export const ITEM_DOES = ["move", "duplicate", "hide", "show", "remove", "put_back"] as const;
export const BUTTON_DOES = ["add", "change", "move", "remove"] as const;
export const DOC_DOES = ["duplicate", "take_out", "put_back"] as const;
export const MENU_DOES = ["add", "take_out", "rename", "move"] as const;
export const SIDES = ["before", "after", "none"] as const;
export const SHOWS = ["same", "center", "top", "bottom", "left", "right"] as const;
export const STYLES = ["look", "main_color", "accent_color", "heading_font", "body_font", "accent_font"] as const;
export const BUTTON_LOOKS = ["same", "button", "link"] as const;
/** What a closure's or a week's time holds when it is the usual one. */
export const USUAL = "usual";
/** What an announcement's last day holds when the call did not say one: the day it has stays. */
export const KEEP = "same";

type Schema = Record<string, unknown>;
const text = (description: string): Schema => ({ type: "string", description });
const number = (description: string): Schema => ({ type: "integer", description });
const yes = (description: string): Schema => ({ type: "boolean", description });
const one = (values: readonly string[], description: string): Schema => ({ type: "string", enum: [...values], description });
const object = (properties: Record<string, Schema>): Schema => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (items: Schema, description: string): Schema => ({ type: "array", items, description });
const tool = (name: string, description: string, properties: Record<string, Schema>): unknown => ({ name, description, input_schema: object(properties) });

/** An item's words: the names are the list's own, so a path to an item that is there is never one. */
const ITEM_WORDS = list(
  object({
    name: text("The line's name, exactly as the list's \"takes\" writes it, such as question or price. Never a path or an item's number."),
    text: text("The words. For a photo, what it shows, saying a little more than the file's name. For a day, YYYY-MM-DD."),
    target: text("For a photo, the id of a file in <files>. Otherwise \"\"."),
  }),
  "The new item's words: every line the list's \"takes\" marks required, always, and the others only when you have something true to say.",
);
const WORDS = list(
  object({
    name: text("The line, by its name in \"takes\". In a list, n is the item's number: items/1/question, items/2/question."),
    text: text("The words. For a photo, what it shows, saying a little more than the file's name. For a button, what it says. For a day, YYYY-MM-DD. For a video, its YouTube or Vimeo address."),
    target: text("For a photo, the id of a file in <files>. For a button, where it goes, as button's goes_to. Otherwise \"\"."),
  }),
  "The words of the new part: every line its \"takes\" marks required, always, with at least \"at_least\" items in a list, and the others only when you have something true to say. A heading alone is not enough where paragraphs are required.",
);
/** One of the owner's files on a new thing: the two keys a call holds "" in while it brings none. */
const PHOTO = (files: boolean, where: string): Record<string, Schema> => ({
  photo: text(files ? `${where}: the id of a file in <files>, when the owner wants one of their photos on it. Otherwise "".` : "Always \"\"."),
  photo_shows: text(files ? "What that photo shows, in a few words, for people who can't see it, saying a little more than the file's name. Otherwise \"\"." : "Always \"\"."),
});
const GOES = "Where it goes: a \"to\" from <places> (a page like /contact, a spot like spot2, demo, booking, a file's id), a phone number, an email address, or a web address.";

/** The tools of one request. `plan` is the call after Build: every section number is then said with its page, a new page can be made, and nothing is asked or sized. */
export function askTools(offer: Offer, plan = false): unknown[] {
  const page: Record<string, Schema> = plan ? { page: text(`The page's path, as in <site_outline>. ${NEW_PAGE} is the page your last new_page made.`) } : {};
  const at = (what: string): string => (plan ? `${what}, on that page.` : `${what}.`);
  return [
    tool("change_text", "Write new words for things that are there: any field with an id (f1, f2, ...), or a day of one (YYYY-MM-DD, or YYYY-MM-DDTHH:MM where it has a time). Give the complete new words of each.", {
      changes: list(object({ field: text("The field's id."), text: text("The complete new words. \"\" empties a line that is not required.") }), "One entry per field."),
    }),
    ...(offer.files
      ? [tool("set_photo", "Put one of the owner's files in a photo that is there, or only choose which part of the photo shows.", {
          photo: text("The photo's id (p1, p2, ...)."),
          file: text("The id of a file in <files>. \"\" keeps the photo that is there."),
          description: text("What the new photo shows, in a few words, for people who can't see it. Go by the picture or the file's name and description, and say a little more than the name: the name alone is refused. For a file named \"front window\": \"The shop's front window, seen from the street\". \"\" when file is \"\"."),
          shows: one(SHOWS, "Which part of the photo shows when it is cropped; same leaves it."),
        })]
      : [tool("set_photo", "Choose which part of a photo that is there shows.", { photo: text("The photo's id (p1, p2, ...)."), file: text("Always \"\"."), description: text("Always \"\"."), shows: one(SHOWS, "Which part of the photo shows when it is cropped.") })]),
    tool("add_section", "Add a new part to a page, with every word it shows. A line you leave out is not filled in for you.", {
      ...page,
      design: text("A design from <section_choices>, exactly as written there."),
      after: number(at("The number of the section it goes under")),
      words: WORDS,
    }),
    tool("section", "Move, hide, show again, take out or put back a whole section, or change its design.", {
      ...page,
      section: number(at("The section's number")),
      do: one(SECTION_DOES, "hide keeps it off the page until show. remove takes it out; put_back returns one marked taken_out."),
      to: number("move: the number of the section it goes next to. Otherwise 0."),
      side: one(SIDES, "move: before puts it just above that section, after just below. Otherwise none."),
      design: text("design: the new design, one of the section's \"designs\". Otherwise \"\"."),
    }),
    tool("add_item", "Add one item to a list in a section: a question, a price, a step, a photo. Each line goes by its bare name in the list's \"takes\": a new question has the words named question and answer.", { list: text("The list's id (l1, l2, ...)."), words: ITEM_WORDS }),
    tool("item", "Move, duplicate, hide, show again, take out or put back one item of a list.", {
      list: text("The list's id (l1, l2, ...)."),
      item: number("The item's number in that list."),
      do: one(ITEM_DOES, "duplicate puts a copy right after it; hide keeps it for later; remove takes it out."),
      to: number("move: the number of the item it goes next to. Otherwise 0."),
      side: one(SIDES, "move: before puts it just above that item, after just below. Otherwise none."),
    }),
    tool("button", "Add a button to a section, or change, move or remove one that is there.", {
      do: one(BUTTON_DOES, "move swaps the two buttons of a section: name either one."),
      ...page,
      section: number(`add: the number of the section it goes in, under its words${plan ? ", on that page" : ""}. Otherwise 0.`),
      button: text("change, move and remove: the button's id (b1, b2, ...). Otherwise \"\"."),
      words: text("What the button says, naming where it goes. \"\" keeps the words it has."),
      goes_to: text(`${GOES} \"\" keeps where it goes.`),
      look: one(BUTTON_LOOKS, "button is filled, link is a line of text; same unless the owner asked."),
    }),
    tool("add_doc", "Add a post, an event, a person on the team, a video or an episode. Only facts the owner gave: leave every other key \"\".", {
      kind: one(ASK_DOC_KINDS, "What to add."),
      name: text("Its name or title."),
      start: text("events: the day it starts, YYYY-MM-DD, with THH:MM when the owner gave a time. Otherwise \"\"."),
      end: text("events: the time it ends, HH:MM. Otherwise \"\"."),
      place: text("events: where it is. Otherwise \"\"."),
      role: text("team: what the person does. Otherwise \"\"."),
      url: text("videos: a YouTube or Vimeo address. episodes: a Spotify or Apple Podcasts address. Otherwise \"\"."),
      description: text("events: a line about it. posts: one sentence for the list of posts. Otherwise \"\"."),
      body: text("posts: the post itself, with a blank line between paragraphs. Otherwise \"\"."),
      ...PHOTO(offer.files, "posts and team"),
    }),
    tool("doc", "Duplicate a post, event, person, video or episode, take one or a review off the site, or put back one that was taken out. This is also how one is hidden. A new page that is not published yet is dropped the same way.", {
      doc: text("Its id (d1, d2, ...)."),
      do: one(DOC_DOES, "duplicate adds a second one like it; take_out; put_back."),
    }),
    tool("set_announcement", "Put up, change or take down the announcement: the line at the top of every page. This is the one for a notice, a banner or an announcement in the owner's own words, whatever it says.", {
      do: one(["put_up", "take_down"], "What to do."),
      text: text("put_up: the whole line. \"\" keeps the words it has and only changes the last day."),
      last_day: text("put_up: the last day it shows, YYYY-MM-DD, when the owner said when it ends. \"\" for no last day."),
    }),
    tool("set_closure", "The business is closed, or open at other hours than usual, on certain days. Never for the hours of every week, and never for a notice the owner gave the words of.", {
      do: one(["set", "remove"], "remove takes away days off or different hours that are listed now."),
      from: text("The first day, YYYY-MM-DD."),
      to: text("The last day, YYYY-MM-DD; the same as from for one day."),
      closed: yes("true when closed on those days, false when open at other hours."),
      opens: text(`Open at other hours: when it opens, HH:MM. ${USUAL} when that is not what changes. \"\" when it changes and the owner did not say the time.`),
      closes: text(`Open at other hours: when it closes, HH:MM. ${USUAL} when that is not what changes. \"\" when it changes and the owner did not say the time: closing early with no time is opens ${USUAL}, closes \"\".`),
      announce: yes("true when the owner asked to tell people at the top of the site and gave no words for it: a standard line is written."),
    }),
    tool("set_hours", "Change the regular hours of every week.", {
      days: list(one(WEEKDAYS, "A day."), "The days that change."),
      closed: yes("true when it is closed on those days every week."),
      opens: text(`When it opens, HH:MM; ${USUAL} keeps the time it has.`),
      closes: text(`When it closes, HH:MM; ${USUAL} keeps the time it has.`),
    }),
    tool("set_social", "Add, change or take out a link to a social page of the business.", {
      network: one(SOCIAL_NETWORKS.map((entry) => entry.id), "Which one."),
      address: text("Its address, as the owner gave it. \"\" takes the link out."),
    }),
    ...(offer.menu
      ? [tool("set_menu", "Put a page in the menu, take it out, rename it there or move it.", {
          page: text("The page's path."),
          do: one(MENU_DOES, "What to do."),
          name: text("add and rename: what the menu calls it, a short name. Otherwise \"\"."),
          next_to: text("move: the path of the page in the menu it goes next to. Otherwise \"\"."),
          side: one(SIDES, "move: before or after that page. Otherwise none."),
        })]
      : []),
    ...(offer.style
      ? [tool("set_style", "Change the look of the whole site: one of its looks, a color or a font. <site> says what each color is seen on. A look changes the colors and the fonts together.", {
          what: one(STYLES, "What to change."),
          value: text("look: an id from <site>. A color: #rrggbb, dark enough to read white words on. A font: an id from <site>."),
        })]
      : []),
    ...(plan
      ? [tool("new_page", "Start a new page. It has one section, its top. Add the others straight after with add_section on page \"@new\".", {
          name: text("Its name, a few words."),
          title: text("The title search results show, at most 60 letters."),
          description: text("The line search results show, 50 to 160 letters."),
          menu: yes("true to put it in the menu."),
          words: list(object({ name: text("eyebrow, title or intro."), text: text("The words."), target: text("Always \"\".") }), "The words of its top section."),
          ...PHOTO(offer.files, "a photo in its top section, where <section_choices> shows one there. Else add_section puts it under the top"),
        })]
      : []),
    ...(plan ? [] : [tool("take_back", "Take back the newest change, when the owner says it was wrong or not what they meant (\"no, the other one\", \"put it back\") or wants the last thing undone (\"undo that\"). Then call the tools for what they want instead, if they said. Not when the owner only wants more on top of it.", {})]),
    tool(LEAVE_TOOL, "Say one part of the ask that no other tool can do. Do every other part.", {
      what: text("The part, as one plain sentence that says what it needs, never what you or your tools cannot do."),
      name: text("What it is, by its name alone, in the owner's own words: \"online ordering\". Never why."),
      kind: one(["build", "person"], "build: something new has to be built for the site. person: it needs a person, an account, a payment or an outside service."),
      ...(plan ? {} : {
        page: text("The path of the page it is on, when it can be done but on another page than this one. Otherwise \"\"."),
        instead: text("The closest thing you can do now, as one plain line that starts with \"I can\": \"I can add a part that says how to order, with a button to call you.\" The owner gets a button for it. \"\" when nothing comes close."),
      }),
    }),
    ...(plan ? [] : [tool(QUESTION_TOOL, "Ask the owner one short question when a fact you need is missing. It stands alone: nothing changes until they answer.", {
      question: text("One short question in plain words."),
      choices: list(text("A short answer."), `Up to ${ASK_LIMITS.maxChoices} answers the owner can tap, when you can offer real ones. Empty when only they know.`),
    }), sizeTool(offer.catalog)]),
  ];
}

/** The part of size_up that is only there with catalog editing on. */
const PRICE_CHANGE = object({
  target: one(["none", "choice", "base"], "none unless the owner asked to raise or lower prices by a percent. choice: one option's price. base: every piece's base price."),
  group: text("choice: the option group's id from <catalog_prices>. Otherwise \"\"."),
  choice: text("choice: the choice's id from <catalog_prices>. Otherwise \"\"."),
  percent: { type: "number", description: "From -50 to 100; up is positive. Only a number the owner gave. 0 when target is none." },
  filter: text("base: a filter's id from <catalog_prices>, to change only pieces with one of its values. Otherwise \"\"."),
  value: text("base: that filter's value id. Otherwise \"\"."),
});

function sizeTool(catalog: boolean): unknown {
  return tool(SIZE_TOOL, "Say that the ask is a big job, and change nothing yet. It stands alone.", {
    size: one(SIZES, `How much work it is, never where: page or site goes in reach. medium: the other tools can do it, but on several pages, with a new page, or in more than ${ASK_LIMITS.maxSteps} steps. big: a whole project that has to be built, such as a shop. huston: a whole project about accounts, payments or outside systems. One thing you can't do is ${LEAVE_TOOL}, not this.`),
    understood: list(text("A line."), "One to three short plain lines saying what the owner wants, each starting with \"You want\" or \"I will\"."),
    needs: text("big and huston: what has to be built or set up. Otherwise \"\"."),
    pages: list(text("A path."), "medium: the pages it touches, at most 5. Otherwise empty."),
    photos: list(text("A file's id."), `medium: the files to look at, at most ${ASK_LIMITS.maxPlanPhotos}. Otherwise empty.`),
    huston_part: text("medium: the part only a person can set up, as a short phrase with no full stop, like Connecting your calendar. Otherwise \"\"."),
    reach: one(REACHES, "Where it is, never how much work. medium: page when it is only about this page, site when it reaches others. Otherwise page."),
    ...(catalog ? { price_change: PRICE_CHANGE } : {}),
  });
}

/** What the models allow over the strict tools of one request (the small ones: suggest, describe, tidy and the demo). */
export const TOOL_LIMITS = { strict: 20, optional: 24, unions: 16 } as const;

/** Counts a request's tools against those limits. */
export function countTools(tools: readonly unknown[]): { strict: number; optional: number; unions: number } {
  const total = { strict: 0, optional: 0, unions: 0 };
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node !== "object" || node === null) return;
    const schema = node as Schema;
    if (Array.isArray(schema.type) || schema.anyOf !== undefined || schema.oneOf !== undefined || (Array.isArray(schema.enum) && schema.enum.includes(null))) total.unions += 1;
    if (schema.type === "object" && typeof schema.properties === "object" && schema.properties !== null) {
      const required = Array.isArray(schema.required) ? schema.required : [];
      total.optional += Object.keys(schema.properties).filter((key) => !required.includes(key)).length;
      Object.values(schema.properties).forEach(walk);
      return;
    }
    Object.values(schema).forEach(walk);
  };
  for (const entry of tools) {
    if ((entry as Schema).strict === true) total.strict += 1;
    walk((entry as Schema).input_schema);
  }
  return total;
}

/** Whether an input is exactly what a tool's schema says: the types, the enums, every key and no other. */
export function fits(schema: unknown, value: unknown): boolean {
  const { type, enum: values, properties, items } = schema as { type?: unknown; enum?: unknown[]; properties?: Record<string, unknown>; items?: unknown };
  if (values !== undefined && !values.includes(value)) return false;
  if (type === "string") return typeof value === "string";
  if (type === "boolean") return typeof value === "boolean";
  if (type === "integer") return Number.isInteger(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  if (type === "array") return Array.isArray(value) && value.every((entry) => fits(items, entry));
  if (type !== "object" || typeof value !== "object" || value === null || Array.isArray(value) || properties === undefined) return false;
  const given = value as Record<string, unknown>;
  return Object.keys(given).length === Object.keys(properties).length && Object.entries(properties).every(([key, inner]) => key in given && fits(inner, given[key]));
}

/** The input schema of a request's tool, or undefined when the request does not have it. */
export const schemaOf = (tools: readonly unknown[], name: string): unknown => (tools as { name: string; input_schema: unknown }[]).find((entry) => entry.name === name)?.input_schema;

// ---- A call brought to its tool's whole shape ----

type Input = Record<string, unknown>;
const isInput = (value: unknown): value is Input => typeof value === "object" && value !== null && !Array.isArray(value);
const isBlank = (value: unknown): boolean => typeof value === "string" && value.trim() === "";
/** A key that is there and says something. */
const says = (input: Input, key: string): boolean => typeof input[key] === "string" && !isBlank(input[key]);
const timed = (input: Input): boolean => says(input, "opens") || says(input, "closes");
/** A closure's time when it is left out: one time given alone is the one that changes, so the other is the usual one. With neither said it is asked for. */
const otherTime = (given: unknown): string => (typeof given === "string" && /^\s*\d{1,2}:\d\d\s*$/.test(given) ? USUAL : "");
const beside = (input: Input): Input => (input.do === "move" ? {} : { to: 0, side: "none" });
const NEW_WORDS: Input = { words: [], "words.text": "", "words.target": "" };

/**
 * The keys each tool's call may leave out, with what each then holds: "not used", "as it is", or nothing yet, which steps.ts asks for or names.
 * Never a value that takes out or changes something that is there. Every other key is one the call cannot go without: no words would empty a
 * line, no address would take a link out, no side would pick one. A key inside a list is written after a dot. "" given for words is not a key
 * left out: it holds what the tool says it means.
 */
const NO_PHOTO: Input = { photo: "", photo_shows: "" };
const MAY_LEAVE_OUT: Record<StepTool | typeof LEAVE_TOOL | typeof QUESTION_TOOL | typeof SIZE_TOOL, (input: Input) => Input> = {
  change_text: () => ({}),
  set_photo: (input) => ({ description: "", shows: "same", ...(says(input, "description") ? {} : { file: "" }) }),
  add_section: () => NEW_WORDS,
  section: (input) => ({ ...beside(input), ...(input.do === "design" ? {} : { design: "" }) }),
  add_item: () => NEW_WORDS,
  item: beside,
  button: (input) => (input.do === "add" ? { button: "", look: "same" } : { page: "", section: 0, words: "", goes_to: "", look: "same" }),
  add_doc: () => ({ start: "", end: "", place: "", role: "", url: "", description: "", body: "", ...NO_PHOTO }),
  doc: () => ({}),
  set_announcement: () => ({ text: "", last_day: KEEP }),
  set_closure: (input) => ({ opens: otherTime(input.closes), closes: otherTime(input.opens), announce: false, ...(input.do === "remove" || timed(input) ? { closed: false } : {}) }),
  set_hours: (input) => ({ ...(input.closed === true || timed(input) ? { opens: USUAL, closes: USUAL } : {}), ...(timed(input) ? { closed: false } : {}) }),
  set_social: () => ({}),
  set_menu: (input) => ({ ...(input.do === "move" ? {} : { next_to: "", side: "none" }), ...(input.do === "rename" ? {} : { name: "" }) }),
  set_style: () => ({}),
  new_page: () => ({ title: "", description: "", menu: false, ...NEW_WORDS, ...NO_PHOTO }),
  take_back: () => ({}),
  [LEAVE_TOOL]: () => ({ name: "", kind: "person", page: "", instead: "" }),
  [QUESTION_TOOL]: () => ({ choices: [] }),
  [SIZE_TOOL]: () => ({ needs: "", pages: [], photos: [], huston_part: "" }),
};

/** The calls that change nothing: a key of their own is dropped whatever it holds, so what they do say is not lost with it. */
const SAY_ONLY: readonly string[] = [LEAVE_TOOL, QUESTION_TOOL, SIZE_TOOL];
/** Keys in which a model only comments on its own call. */
const COMMENTS: readonly string[] = ["reason", "note", "explanation", "comment", "thought"];
const saysNothing = (value: unknown): boolean => value === null || value === undefined || value === 0 || value === false || isBlank(value) || (Array.isArray(value) && value.length === 0);

/** What was given, as its schema's types: undefined is a key left out. A key the schema does not have stays when it says something, so the call does not fit. */
function tidied(schema: Schema, value: unknown, sayOnly: boolean): unknown {
  const { type } = schema;
  if (value === null || (isBlank(value) && (type !== "string" || schema.enum !== undefined))) return undefined;
  if (typeof value === "string" && ((type === "integer" && /^\s*-?\d+\s*$/.test(value)) || (type === "number" && /^\s*-?\d+(\.\d+)?\s*$/.test(value)))) return Number(value);
  if (typeof value === "string" && type === "boolean" && /^\s*(true|false)\s*$/i.test(value)) return value.trim().toLowerCase() === "true";
  if (type === "array" && Array.isArray(value)) return value.map((entry) => tidied(schema.items as Schema, entry, sayOnly));
  if (type !== "object" || !isInput(value)) return value;
  const known = schema.properties as Record<string, Schema>;
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, given]) => {
      if (!Object.hasOwn(known, key)) return sayOnly || COMMENTS.includes(key) || saysNothing(given) ? [] : [[key, given]];
      const held = tidied(known[key], given, sayOnly);
      return held === undefined ? [] : [[key, held]];
    }),
  );
}

/**
 * A call's input as its tool's own keys: a number, true or false written as text is read as what it says, null is a key left out, and so is ""
 * where the key holds no words. A key left out holds what `MAY_LEAVE_OUT` says; any other stays out, and then the call does not fit. Undefined
 * for a tool the request does not have, and for an input that is not an object.
 */
export function wholeInput(tools: readonly unknown[], name: string, input: unknown): Input | undefined {
  const schema = schemaOf(tools, name) as Schema | undefined;
  if (schema === undefined || !isInput(input) || !Object.hasOwn(MAY_LEAVE_OUT, name)) return undefined;
  const made = tidied(schema, input, SAY_ONLY.includes(name)) as Input;
  const known = schema.properties as Record<string, Schema>;
  // A part no tool can do is told in its own words, whatever kind it was called.
  if (name === LEAVE_TOOL && !(known.kind.enum as unknown[]).includes(made.kind)) delete made.kind;
  for (const [path, empty] of Object.entries(MAY_LEAVE_OUT[name as keyof typeof MAY_LEAVE_OUT](made))) {
    const [key, inner] = path.split(".");
    if (!Object.hasOwn(known, key)) continue;
    if (inner === undefined) { if (!Object.hasOwn(made, key)) made[key] = empty; continue; }
    if (Array.isArray(made[key])) for (const entry of made[key]) if (isInput(entry) && !Object.hasOwn(entry, inner)) entry[inner] = empty;
  }
  return made;
}

/** The one way in for a call's input: brought to its tool's whole shape, or undefined when it does not fit even then. */
export function inputOf(tools: readonly unknown[], name: string, input: unknown): Input | undefined {
  const made = wholeInput(tools, name, input);
  return made !== undefined && fits(schemaOf(tools, name), made) ? made : undefined;
}
