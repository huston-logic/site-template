// Pure renderers for the monthly note: data in, strings out. No file, network or clock access here.
// buildNote() makes one plain model; the owner's page and the email draw the same words, so they cannot drift apart.

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const OWNER_WORD_LIMIT = 250;
const WORTH_HEADING = "Worth a look";
const FORBIDDEN = [/unlock/i, /leverage/i, /synergy/i, /ai-powered/i, /digital transformation/i, /!/];

export function monthName(month) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  return m ? `${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}` : month;
}

const escapeHtml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const num = (n) => Number(n).toLocaleString("en-US");
const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
const has = (data, id) => data.facts?.[id] !== undefined;
const val = (data, id) => data.facts[id].value;

/** The owner's words, as { title, intro, sections: [{ heading, paragraphs, items }], signoff }. Only sections whose numbers exist. */
export function buildNote(data) {
  const from = data.from ?? { name: "Grant Huston", business: "Huston Logic" };
  const sections = [];

  if (has(data, "changes.passed")) {
    const paragraphs = [`${plural(val(data, "changes.passed"), "change", "changes")} passed their checks and were added to your site.`];
    const mine = has(data, "changes.owner") ? val(data, "changes.owner") : 0;
    const security = has(data, "changes.security") ? val(data, "changes.security") : 0;
    if (mine > 0) paragraphs.push(`You published ${num(mine)} of them yourself.`);
    if (security > 0) paragraphs.push(`${plural(security, "was a security update", "were security updates")}.`);
    // Upkeep (docs, tooling, status notes) is counted above but not listed: the owner reads only work they would notice.
    const shown = (data.lists?.work ?? []).filter((w) => w.upkeep !== true);
    const work = shown.slice(0, 4).map((w) => w.text);
    const more = Math.max(0, shown.length - work.length);
    if (work.length > 0) paragraphs.push("What I did for you:");
    sections.push({ heading: "What changed", paragraphs, items: work, after: more > 0 ? `And ${plural(more, "more", "more")}.` : undefined });
  }

  if (has(data, "speed.performance") || has(data, "speed.accessibility")) {
    const paragraphs = [];
    if (has(data, "speed.performance")) paragraphs.push(`Speed scores ${num(val(data, "speed.performance"))} out of 100.`);
    if (has(data, "speed.accessibility")) paragraphs.push(`Accessibility scores ${num(val(data, "speed.accessibility"))} out of 100.`);
    if (has(data, "speed.date")) paragraphs.push(`Checked on ${val(data, "speed.date")}.`);
    sections.push({ heading: "Speed and accessibility", paragraphs, items: [] });
  }

  const kinds = [["count.contact", "from your contact form"], ["count.form", "from your other forms"], ["count.booking", "bookings"], ["count.order", "orders"]].filter(([id]) => has(data, id));
  if (kinds.length > 0) {
    sections.push({ heading: "People who got in touch", paragraphs: [], items: kinds.map(([id, label]) => (id === "count.booking" || id === "count.order" ? `${num(val(data, id))} ${label}` : `${num(val(data, id))} messages ${label}`)) });
  }

  if (has(data, "visits.total")) {
    const top = (data.lists?.sources ?? []).slice(0, 3).map((s) => `${s.name}: ${num(s.value)}`);
    sections.push({ heading: "Visits", paragraphs: [`Your site had ${plural(val(data, "visits.total"), "visit", "visits")}.`, ...(top.length > 0 ? ["Most came from:"] : [])], items: top });
  }

  if (has(data, "search.clicks")) {
    const top = (data.lists?.queries ?? []).slice(0, 3).map((q) => `${q.name}: ${num(q.clicks)}`);
    sections.push({
      heading: "Google searches",
      paragraphs: [`Your site showed up ${plural(val(data, "search.impressions"), "time", "times")} in Google searches and was clicked ${plural(val(data, "search.clicks"), "time", "times")}.`, ...(top.length > 0 ? ["Searches that brought the most visits:"] : [])],
      items: top,
    });
  }

  if (has(data, "credits.used")) {
    sections.push({ heading: "Your editing assistant", paragraphs: [`You used ${plural(val(data, "credits.used"), "ask", "asks")} this month.`], items: [] });
  }

  if (data.worth) sections.push({ heading: WORTH_HEADING, paragraphs: [data.worth], items: [] });

  sections.push({ heading: "One thing worth doing next month", paragraphs: [data.next], items: [] });

  if (data.plan === "plus" && (data.suggestions ?? []).length > 0) {
    sections.push({ heading: "My suggestions", paragraphs: [], items: data.suggestions.slice(0, 3) });
  }

  return {
    title: `Your site in ${monthName(data.month)}`,
    intro: `I'm ${from.name} at ${from.business}. This is a short look at your site last month.`,
    sections,
    signoff: `${from.name}, ${from.business}`,
  };
}

/** The words a reader sees, in order. */
export function noteText(note) {
  const parts = [note.title, note.intro];
  for (const s of note.sections) parts.push(s.heading, ...s.paragraphs, ...s.items, ...(s.after ? [s.after] : []));
  parts.push(note.signoff);
  return parts.join("\n");
}

export const wordCount = (text) => (text.match(/\S+/g) ?? []).length;

/** Problems with the owner copy: too long, or a word it must not use. Empty means fine. */
export function noteProblems(note) {
  const text = noteText(note);
  const problems = [];
  if (wordCount(text) >= OWNER_WORD_LIMIT) problems.push(`The owner's note is ${wordCount(text)} words; the limit is under ${OWNER_WORD_LIMIT}.`);
  // "Worth a look" quotes the owner's own page, so it is counted above but not held to the words Huston Logic must not use.
  const ours = noteText({ ...note, sections: note.sections.filter((section) => section.heading !== WORTH_HEADING) });
  for (const pattern of FORBIDDEN) if (pattern.test(ours)) problems.push(`The owner's note holds a word it must not use (${pattern.source}).`);
  return problems;
}

const DEFAULT_THEME = { ink: "#1c1917", ink2: "#44403c", silver: "#f5f5f4", line: "#a8a29e", link: "#1e4fa3", white: "#ffffff" };
const HEX = /^#[0-9a-fA-F]{3,8}$/;
/** The theme's colors go into a style block, so each must be a hex color; anything else falls back to the default. */
const themeOf = (theme = {}) => Object.fromEntries(Object.entries({ ...DEFAULT_THEME, ...theme }).map(([k, v]) => [k, typeof v === "string" && HEX.test(v) ? v : (DEFAULT_THEME[k] ?? "#000000")]));

function bodyHtml(note) {
  return note.sections
    .map((s) => {
      const paragraphs = s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
      const items = s.items.length > 0 ? `<ul>${s.items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>` : "";
      const after = s.after ? `<p>${escapeHtml(s.after)}</p>` : "";
      return `<section><h2>${escapeHtml(s.heading)}</h2>${paragraphs}${items}${after}</section>`;
    })
    .join("\n");
}

/** The screen look of the owner's note and notes list: one white sheet on the silver page. The review copy does not use it. */
function sheetCss(t) {
  return `body{background:${t.silver}}
.wrap{background:${t.white};border:1px solid ${t.line};border-radius:12px;width:calc(100% - 2rem);margin:1.5rem auto 3rem;padding:1.25rem 1rem 1.5rem}
@media (min-width:40rem){.wrap{padding:2rem 2.5rem 2.5rem}}
h1{font-size:2rem;font-weight:700}
.months{list-style:none;padding:0;margin:1.25rem 0 0;border-top:1px solid ${t.line}}
.months li{margin:0;border-bottom:1px solid ${t.line}}
.months .link{display:flex;width:100%;min-height:48px;font-weight:600;color:${t.link};text-decoration:underline;text-decoration-color:${t.line};text-underline-offset:.25em}
.months .link:hover{text-decoration-color:currentColor}`;
}

function pageShell(title, inner, theme, extraCss = "") {
  const t = themeOf(theme);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escapeHtml(title)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:${t.white};color:${t.ink};font:1.0625rem/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:40rem;margin:0 auto;padding:1.5rem 1rem 3rem}
h1{font-size:1.75rem;line-height:1.2;margin:0 0 1rem}
h2{font-size:1.25rem;line-height:1.3;margin:2rem 0 .5rem}
p,ul,ol{margin:.5rem 0}
li{margin:.25rem 0;overflow-wrap:anywhere}
a{color:${t.link};text-underline-offset:.2em}
a:focus-visible{outline:3px solid #9a3412;outline-offset:2px}
.muted{color:${t.ink2}}
.skip{position:absolute;left:-999px}
.skip:focus{left:1rem;top:1rem;background:${t.white};padding:.5rem}
.link{display:inline-flex;align-items:center;min-height:44px}
table{border-collapse:collapse;width:100%;margin:.5rem 0}
th,td{border:1px solid ${t.line};padding:.5rem;text-align:left;vertical-align:top;overflow-wrap:anywhere}
th{background:${t.silver}}
small{font-size:.875rem;color:${t.ink2}}
${extraCss}
</style>
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>
<main id="main"><div class="wrap">
${inner}
</div></main>
</body>
</html>
`;
}

/**
 * The owner's page. `back` adds a link to the notes list (used inside the owner area).
 * @param {object} data
 * @param {{ theme?: object, back?: string }} [options]
 */
export function renderOwnerNote(data, { theme, back } = {}) {
  const note = buildNote(data);
  const backLink = back ? `<p><a class="link" href="${escapeHtml(back)}">All your notes</a></p>` : "";
  const inner = `${backLink}<h1>${escapeHtml(note.title)}</h1>\n<p>${escapeHtml(note.intro)}</p>\n${bodyHtml(note)}\n<p>${escapeHtml(note.signoff)}</p>`;
  return pageShell(note.title, inner, theme, sheetCss(themeOf(theme)));
}

/**
 * Email-safe: tables and inline styles only, no style block, no script, no outside resource.
 * @param {object} data
 * @param {{ theme?: object }} [options]
 */
export function renderNoteEmail(data, { theme } = {}) {
  const t = themeOf(theme);
  const note = buildNote(data);
  const font = "font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:" + t.ink;
  const rows = note.sections
    .map((s) => {
      const paragraphs = s.paragraphs.map((p) => `<p style="margin:6px 0">${escapeHtml(p)}</p>`).join("");
      const items = s.items.length > 0 ? `<ul style="margin:6px 0;padding-left:22px">${s.items.map((i) => `<li style="margin:3px 0">${escapeHtml(i)}</li>`).join("")}</ul>` : "";
      const after = s.after ? `<p style="margin:6px 0">${escapeHtml(s.after)}</p>` : "";
      return `<tr><td style="padding:16px 0 0 0;${font}"><h2 style="font-size:19px;line-height:1.3;margin:0 0 6px 0;color:${t.ink}">${escapeHtml(s.heading)}</h2>${paragraphs}${items}${after}</td></tr>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(note.title)}</title></head>
<body style="margin:0;padding:0;background:${t.white}">
<main>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${t.white}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="${font}"><h1 style="font-size:26px;line-height:1.2;margin:0 0 10px 0;color:${t.ink}">${escapeHtml(note.title)}</h1><p style="margin:6px 0">${escapeHtml(note.intro)}</p></td></tr>
${rows}
<tr><td style="padding:20px 0 0 0;${font}">${escapeHtml(note.signoff)}</td></tr>
</table></td></tr></table>
</main>
</body></html>
`;
}

/**
 * Grant's copy: the note, then every number with its source, then what is left out and the word count.
 * @param {object} data
 * @param {{ theme?: object }} [options]
 */
export function renderReview(data, { theme } = {}) {
  const note = buildNote(data);
  const words = wordCount(noteText(note));
  const problems = noteProblems(note);
  const facts = Object.entries(data.facts ?? {})
    .map(([id, f]) => `<tr><td>${escapeHtml(id)}</td><td>${escapeHtml(f.value)}</td><td><small>${escapeHtml(f.source)}</small></td></tr>`)
    .join("");
  const listRows = (name, rows, show) => (rows ?? []).map((r) => `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(show(r))}</td><td><small>${escapeHtml(r.source)}</small></td></tr>`).join("");
  const lists =
    listRows("work", data.lists?.work, (r) => (r.upkeep === true ? `${r.text} (upkeep: counted, not listed for the owner)` : r.text)) +
    listRows("source", data.lists?.sources, (r) => `${r.name}: ${r.value}`) +
    listRows("campaign", data.lists?.campaigns, (r) => `${r.name}: ${r.visits} visits, ${r.keyEvents} key events${r.cost !== undefined ? `, cost ${r.cost}` : ""}`) +
    listRows("search", data.lists?.queries, (r) => `${r.name}: ${r.clicks} clicks, ${r.impressions} impressions`);
  const missing = (data.missing ?? []).map((m) => `<li><strong>${escapeHtml(m.section)}:</strong> not connected: ${escapeHtml(m.step)}</li>`).join("");
  const skipped = (data.skipped ?? []).map((s) => `<li>${escapeHtml(s)}</li>`).join("");
  const inner = `<h1>Review copy: ${escapeHtml(monthName(data.month))}</h1>
<p class="muted">For ${escapeHtml(data.from?.name ?? "Grant Huston")} only. Plan: ${escapeHtml(data.plan)}. Owner copy: ${words} words (limit: under ${OWNER_WORD_LIMIT}).</p>
${problems.length > 0 ? `<h2>Problems</h2><ul>${problems.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : ""}
<h2>Not connected</h2>
${missing ? `<ul>${missing}</ul>` : "<p>Nothing is missing.</p>"}
${skipped ? `<h2>Left out on purpose</h2><ul>${skipped}</ul>` : ""}
<h2>Every number and where it came from</h2>
<table><thead><tr><th scope="col">Number</th><th scope="col">Value</th><th scope="col">Source</th></tr></thead><tbody>${facts}${lists}</tbody></table>
<h2>What the owner will read</h2>
<div style="border:1px solid #a8a29e;padding:1rem">
<h3>${escapeHtml(note.title)}</h3>
<p>${escapeHtml(note.intro)}</p>
${bodyHtml(note).replace(/<h2>/g, "<h4>").replace(/<\/h2>/g, "</h4>")}
<p>${escapeHtml(note.signoff)}</p>
</div>`;
  return pageShell(`Review copy: ${monthName(data.month)}`, inner, theme);
}

/**
 * The notes list the build writes into the owner area, newest first.
 * @param {string[]} months
 * @param {{ theme?: object, home?: string }} [options]
 */
export function renderNotesList(months, { theme, home = "/owner" } = {}) {
  const sorted = [...months].sort().reverse();
  const items = sorted.map((m) => `<li><a class="link" href="/owner/notes/${escapeHtml(m)}">${escapeHtml(monthName(m))}</a></li>`).join("");
  const inner = `<p><a class="link" href="${escapeHtml(home)}">Owner home</a></p><h1>Your notes</h1>\n<p>A short note about your site, once a month.</p>\n<ul class="months">${items}</ul>`;
  return pageShell("Your notes", inner, theme, sheetCss(themeOf(theme)));
}
