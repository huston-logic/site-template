// The two Google boxes of a new page (build 12): filled from the page's name and the business's name and town, nothing invented
// and no claim, within the editor's limits (title 1 to 60, description 50 to 160). Import-free: the editor and the demo run it.

/** A detail that can be shown: written, and not a [[placeholder]]. */
const written = (value: unknown): string => (typeof value === "string" && !value.includes("[[") ? value.trim() : "");

/** The town of an address: what comes before the comma of its last line, when that reads as a name and not a street. */
function townOf(address: unknown): string {
  const last = Array.isArray(address) ? written(address[address.length - 1]) : "";
  return /^([^,0-9]+),/.exec(last)?.[1]?.trim() ?? "";
}

export function newPageWords(name: string, business: { name?: unknown; address?: unknown } | null | undefined): { title: string; description: string } {
  const page = name.trim().slice(0, 60);
  if (page === "") return { title: "", description: "" };
  const from = written(business?.name);
  const town = townOf(business?.address);
  const both = from ? `${page} | ${from}` : page;
  const end = ". This page tells you more about it.";
  const lead = from ? `${page} from ${from}` : page;
  const options = [`${lead}${town ? ` in ${town}` : ""}${end}`, `${lead}${end}`, `${page}${end}`];
  let description = options.find((text) => text.length <= 160) ?? options[2]!.slice(0, 160);
  if (description.length < 50) description += " Get in touch with any questions.";
  return { title: both.length <= 60 ? both : page, description };
}
