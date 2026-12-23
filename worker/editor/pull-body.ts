// The text of the pull request a publish opens. GitHub refuses a body over 65,536 characters (422), and the change would never open, so
// the change list is cut to fit. Lengths are JavaScript's own (UTF-16 code units).

/** Well under GitHub's limit, so what GitHub or the platform adds never tips it over. */
export const PULL_BODY_MAX = 60_000;
const SHORTENED = "This list was shortened to fit. The full change is on this pull request's page, under Files changed.";

/** Keeps "@name" in the owner's words from notifying a GitHub account. */
export const defuse = (text: string): string => text.replace(/@/g, "@\u200b");

export function pullBody(proposal: { id: string; changeList: string }, confirmation: string): string {
  const said = confirmation.split(/\r?\n/).map((line) => `> ${defuse(line)}`);
  const build = (list: string, after: string[]): string => {
    const longestRun = (list.match(/`+/g) ?? []).reduce((most, run) => Math.max(most, run.length), 0);
    const fence = "`".repeat(Math.max(3, longestRun + 1));
    return ["Needs your eyes: none", "", "Made by the site editor and approved by the site owner in chat.", "The owner said:", ...said, "", `Proposal ${proposal.id}.`, "", `${fence}text`, list, fence, ...after].join("\n");
  };
  const list = defuse(proposal.changeList);
  const whole = build(list, []);
  if (whole.length <= PULL_BODY_MAX) return whole;
  const rows = list.split("\n");
  const short = (count: number): string => build(rows.slice(0, count).join("\n"), ["", SHORTENED]);
  // The most rows that fit: more rows never make a shorter body.
  let fits = 0;
  let over = rows.length;
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    if (short(middle).length <= PULL_BODY_MAX) fits = middle;
    else over = middle;
  }
  return short(fits);
}
