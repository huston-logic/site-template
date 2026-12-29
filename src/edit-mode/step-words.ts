// The words for what an ask changed: the Undo and Redo step's name and line, and what the screen says once the AI has changed
// something (Edit mode build 13, part E). Import-free, so the Worker, the editor and the demo share them. A step is never named
// with the owner's typed words: it is named for what changed.

/** A step an ask made. One change keeps that change's own name (`one`); several are counted. */
export function askStepLabel(count: number, one: string): string {
  if (count === 1 && one !== "") return one;
  return `${count} ${count === 1 ? "change" : "changes"} you asked for`;
}

/**
 * "Undid: headline on Home." One full stop, and none after a label that already ends a sentence or was cut with "…". Undoing a Take
 * back brings the owner's change back, so it says that ("Your change is back: headline on Home."), and never undoes a taking back in words.
 */
export function stepSentence(verb: "Undid" | "Redid", label: string): string {
  const back = /^took back /.test(label.trim());
  const said = label.trim().replace(/^took back /, "");
  return `${!back ? verb : verb === "Undid" ? "Your change is back" : "Taken back again"}: ${said}${/[.!?…]$/.test(said) ? "" : "."}`;
}

/** "Changed: headline on Home, not yet published." Up to three things are named; more are counted. */
export function changedLine(labels: string[], where: string): string {
  const named = labels.map((label) => (label.length > 1 && label[1] !== label[1]?.toLowerCase() ? label : label.charAt(0).toLowerCase() + label.slice(1)));
  const what = named.length > 3 ? `${named.length} things` : named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}` : (named[0] ?? "");
  return `Changed: ${what}${where === "" ? "" : ` on ${where}`}, not yet published.`;
}

/** One change, said as it is now that it is made: "Changed: “Our tea” is hidden now, not yet published." A line of two sentences keeps them apart from the last part. */
export function changedTo(line: string): string {
  const said = line.trim();
  const two = /[.!?] /.test(said.replace(/\u201c[^\u201d]*\u201d/g, "")) || /[.!?]$/.test(said);
  return `Changed: ${said}${two ? `${/[.!?]$/.test(said) ? "" : "."} Not` : ", not"} yet published.`;
}

/** Said when a new announcement took the place of one that was showing: "It replaces “Now taking holiday orders”." Empty when none was, or when the words are the same. */
export function replacedLine(was: { text: string; endsOn?: string | null }, now: string | null, today: string): string {
  const old = was.text.trim();
  if (old === "" || (was.endsOn ?? today) < today || now === null || now.trim() === "" || now.trim() === old) return "";
  return `It replaces \u201c${old.replace(/\.$/, "")}\u201d.`;
}

/** One part of an ask that was not made, in the Worker's plain sentence. With no kind, the owner does that part here themselves. */
export interface LeftPart {
  what: string;
  /** What it is, in the owner's own words where the answer has them ("online ordering"). */
  name?: string;
  kind?: "build" | "person";
}

/** A part by its name alone, never why it was not made: "Online ordering needs a person." and "A new page: “Cakes” (it is too long)." without one of its own are cut before the reason. */
export function leftName(part: LeftPart): string {
  const own = (part.name ?? "").trim();
  if (own !== "") return own;
  const what = part.what.trim().replace(/ \([^()]*\)[.!?…]*$/, "").replace(/[.!…]+$/, "");
  const quoted = what.replace(/\u201c[^\u201d]*\u201d/g, (words) => "x".repeat(words.length));
  const reason = /(?:,? (?:needs?|is|are|has to|have to|takes?|did not fit|does not|do not|cannot|can't|could not)\b|: \d)/.exec(quoted);
  return reason !== null && reason.index > 0 ? what.slice(0, reason.index) : what;
}

/**
 * The screen for the parts that were not made, and the one place that decides its buttons. A part with no kind is a plain line
 * (`notes`): no heading of its own and no button. Parts that no step could do are counted under "I couldn't do", with
 * **Send to a person** (`person`, with those parts' names as its `words`) and, only where one needs building and the site has builds on,
 * the offer to build it before that.
 */
export function leftView(left: LeftPart[], buildsOn: boolean): { head: string; parts: string[]; notes: string[]; person: boolean; build: boolean; words: string } {
  const lines = (list: LeftPart[]): string[] => list.map((part) => part.what.trim()).filter((what) => what !== "").map((what) => (/[.!?…]$/.test(what) ? what : `${what}.`));
  const parts = lines(left.filter((part) => part.kind !== undefined));
  return {
    head: parts.length === 0 ? "" : `I couldn't do ${parts.length} ${parts.length === 1 ? "part" : "parts"}:`,
    parts,
    notes: lines(left.filter((part) => part.kind === undefined)),
    person: parts.length > 0,
    build: buildsOn && left.some((part) => part.kind === "build"),
    words: left.filter((part) => part.kind !== undefined && part.what.trim() !== "").map(leftName).join(". "),
  };
}

/** The same line several times is one line with its count: "A new photo in “From the oven” on Home (6 times)". */
export function sameAsOne(lines: string[]): string[] {
  return [...new Set(lines)].map((line) => {
    const times = lines.filter((other) => other === line).length;
    return times === 1 ? line : `${line} (${times} times)`;
  });
}

/** "17:00" as a chip says it: "5:00 pm". Anything else is shown as it came. */
export function chipTime(time: string): string {
  const found = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!found) return time;
  const hour = Number(found[1]);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${found[2]} ${hour < 12 ? "am" : "pm"}`;
}
