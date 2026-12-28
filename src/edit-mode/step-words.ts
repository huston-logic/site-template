// The words for what an ask changed: the Undo and Redo step's name and line, and what the screen says once the AI has changed
// something (Edit mode build 13, part E). Import-free, so the Worker, the editor and the demo share them. A step is never named
// with the owner's typed words: it is named for what changed.

/** A step an ask made. One change keeps that change's own name (`one`); several are counted. */
export function askStepLabel(count: number, one: string): string {
  if (count === 1 && one !== "") return one;
  return `${count} ${count === 1 ? "change" : "changes"} you asked for`;
}

/** "Undid: headline on Home." One full stop, and none after a label that already ends a sentence or was cut with "…". */
export function stepSentence(verb: "Undid" | "Redid", label: string): string {
  const said = label.trim();
  return `${verb}: ${said}${/[.!?…]$/.test(said) ? "" : "."}`;
}

/** "Changed: headline on Home, not yet published." Up to three things are named; more are counted. */
export function changedLine(labels: string[], where: string): string {
  const named = labels.map((label) => (label.length > 1 && label[1] !== label[1]?.toLowerCase() ? label : label.charAt(0).toLowerCase() + label.slice(1)));
  const what = named.length > 3 ? `${named.length} things` : named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}` : (named[0] ?? "");
  return `Changed: ${what}${where === "" ? "" : ` on ${where}`}, not yet published.`;
}
