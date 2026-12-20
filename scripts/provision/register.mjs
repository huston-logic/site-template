// The rate-limit id register in docs/HOSTING.md: a table with one row per site and a "(next new site)" row.
const NEXT_MARK = "(next new site)";

function cellsOf(line) {
  return line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
}
const firstNumber = (cell) => {
  const m = /\d+/.exec(cell ?? "");
  return m ? m[0] : null;
};

function tableLines(md) {
  return md.split("\n").map((line, index) => ({ line, index })).filter(({ line }) => /^\|.*\|\s*$/.test(line));
}

export function parseRegister(md) {
  const rows = [];
  let next = null;
  for (const { line } of tableLines(md)) {
    const [site, production, preview, editor, ...notes] = cellsOf(line);
    if (site === undefined || site === "Site" || /^-+$/.test(site.replace(/:/g, ""))) continue;
    if (site.includes(NEXT_MARK)) {
      next = { production: Number(firstNumber(production)), preview: Number(firstNumber(preview)), editor: Number(firstNumber(editor)) };
      continue;
    }
    rows.push({ site, production: firstNumber(production), preview: firstNumber(preview), editor: firstNumber(editor), notes: notes.join(" | ") });
  }
  return { rows, next };
}

/** Reuses the row that ends with this Worker's name in backticks and parentheses, exactly as a new row is written, or gives the next ids to a new row above "(next new site)". */
export function reserveIds(md, { site, workerName, today = new Date().toISOString().slice(0, 10) }) {
  const { rows, next } = parseRegister(md);
  const mark = `\`${workerName}\``;
  const existing = rows.find((r) => r.site.endsWith(`(${mark})`));
  if (existing) {
    const num = (cell) => (cell === null || cell === undefined ? null : Number(cell));
    return { md, ids: { production: num(existing.production), preview: num(existing.preview), editor: num(existing.editor) }, reused: true };
  }
  if (!next || [next.production, next.preview, next.editor].some((n) => !Number.isInteger(n))) throw new Error("docs/HOSTING.md: the (next new site) row was not found");
  const ids = { ...next };
  const taken = new Set(rows.flatMap((r) => [r.production, r.preview, r.editor]).filter(Boolean));
  for (const id of Object.values(ids)) if (taken.has(String(id))) throw new Error(`docs/HOSTING.md: id ${id} is already in the register`);
  const lines = md.split("\n");
  const at = tableLines(md).find(({ line }) => cellsOf(line)[0]?.includes(NEXT_MARK));
  if (!at) throw new Error("docs/HOSTING.md: the (next new site) row was not found");
  const nextCells = cellsOf(at.line);
  const bump = (cell, from, to) => cell.replace(String(from), String(to));
  nextCells[1] = bump(nextCells[1], ids.production, ids.production + 3);
  nextCells[2] = bump(nextCells[2], ids.preview, ids.preview + 3);
  nextCells[3] = bump(nextCells[3], ids.editor, ids.editor + 3);
  const newRow = `| ${site} (${mark}) | ${ids.production} | ${ids.preview} | ${ids.editor} | Reserved by npm run provision on ${today}. |`;
  lines.splice(at.index, 1, newRow, `| ${nextCells.join(" | ")} |`);
  return { md: lines.join("\n"), ids, reused: false };
}
