// The handoff guide (docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md, B2 to B4): data in, one full HTML
// document out. Import-free, so the build, the command and the accessibility test all draw the same guide. Every value is escaped,
// there is no style attribute and no inline script; the one script, print.js, is a same-origin file the caller asks for.
// The words are second person, plain and short, and state only what this site's settings allow.

export interface GuidePage {
  path: string;
  name: string;
}

export interface GuideData {
  name: string;
  url: string;
  host: string;
  pages: GuidePage[];
  headline: string;
  forms: { id: string; name: string }[];
  contactPath: string;
  on: { editor: boolean; editMode: boolean; askBox: boolean; uploads: boolean; booking: boolean; payments: boolean; signInLink: boolean };
  limits: { fixedBrand: boolean; fixedMenu: boolean };
  credits: number | null;
  asks: {
    small: { say: string; what: string };
    medium: { say: string; what: string };
    big: { say: string; what: string };
    /** Examples for what only this site has (booking, events, team, ...), each shown only when the feature is live. */
    more: { say: string; what: string }[];
  };
  /** Who the site speaks as (voice.json `speaks`): the guide's sentences about the business follow it. */
  speaker: "we" | "I" | "neutral";
  brand: { palette: { ink: string; accent: string; tint: string; line: string }; logo: { src: string; alt: string } | null };
  facts: {
    planName: string;
    priceText: string;
    feeOverride: boolean;
    /** The fee says the plan costs nothing: the guide shows it as included, with no price. */
    free: boolean;
    lines: string[];
    note: string;
    both: string[];
    fromName: string;
    fromBusiness: string;
  };
  /** Plain names of everything blank. While any is listed the guide is a DRAFT. */
  missing: string[];
}

export interface GuideOptions {
  /** Screenshot name (text, photo, ...) to the image address. A name with no entry has no figure. */
  shots: Record<string, string>;
  /** True adds the "Print or save as PDF" button and the one same-origin script (print.js) that turns it on. */
  printScript: boolean;
}

export const esc = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (value: string, fallback: string): string => (HEX.test(value) ? value.toLowerCase() : fallback);

function luminance(color: string): number {
  const channel = (offset: number): number => {
    const v = parseInt(color.slice(offset, offset + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** WCAG contrast ratio of two #rrggbb colors. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** "on": editing works; "tap-off": signing in is on but tapping is not; "off": the editor is not on. Said once, at the top. */
const editingState = (data: GuideData): "on" | "tap-off" | "off" => (!data.on.editor ? "off" : !data.on.editMode ? "tap-off" : "on");

const li = (text: string): string => `<li>${esc(text)}</li>`;
const ul = (items: string[]): string => `<ul>${items.map(li).join("")}</ul>`;
const ol = (items: string[]): string => `<ol class="steps">${items.map(li).join("")}</ol>`;

function css(data: GuideData): string {
  const ink = hex(data.brand.palette.ink, "#1c1917");
  const tint = hex(data.brand.palette.tint, "#f5f5f4");
  const line = hex(data.brand.palette.line, "#d6d3d1");
  const accent = hex(data.brand.palette.accent, "#1e4fa3");
  // Colored text must read on white (AA, 4.5 to 1). When the brand color is too light for that, headings stay in ink and the color is only a rule.
  const accentText = contrast(accent, "#ffffff") >= 4.5 ? accent : ink;
  const inkOnTint = contrast(ink, tint) >= 4.5 ? ink : "#1c1917";
  return `:root{--ink:${ink};--tint:${tint};--line:${line};--accent:${accent};--accent-text:${accentText};--on-tint:${inkOnTint}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:var(--ink);font:1rem/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:46rem;margin:0 auto;padding:1.5rem 1.25rem 4rem}
h1,h2,h3{line-height:1.2;margin:0 0 .75rem;overflow-wrap:anywhere}
h1{font-size:2.25rem}
h2{font-size:1.6rem;color:var(--accent-text);border-bottom:3px solid var(--accent);padding-bottom:.4rem}
h3{font-size:1.15rem;margin-top:1.75rem}
p,li{overflow-wrap:anywhere}
a{color:var(--accent-text);text-decoration:underline;text-underline-offset:.15em}
a:focus-visible,button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
section{margin:0 0 3rem}
.cover{padding-top:1rem}
.cover .logo{display:block;max-width:14rem;max-height:6rem;width:auto;height:auto;margin:0 0 1.5rem}
.cover .name{font-size:2.25rem;font-weight:700;margin:0 0 1.5rem}
.cover .host{font-size:1.1rem;margin:0 0 2rem}
.cover .made{margin-top:2rem;font-size:.85rem}
.box{background:var(--tint);color:var(--on-tint);border:2px solid var(--line);border-left:8px solid var(--accent);border-radius:6px;padding:1rem 1.25rem;margin:1.5rem 0}
.box h2,.box h3{border:0;color:var(--on-tint);padding:0;margin:0 0 .5rem;font-size:1.1rem}
.draft{position:fixed;top:0;right:0;z-index:5;background:#fff;color:#000;border:3px solid #000;border-top:0;border-right:0;padding:.35rem .9rem;font-weight:700;font-size:.9rem;letter-spacing:.04em}
.steps{padding-left:1.4rem;margin:.5rem 0 1rem}
.steps li{margin:.35rem 0}
figure{margin:1rem 0;break-inside:avoid}
figure img{display:block;max-width:100%;height:auto;max-height:26rem;width:auto;border:2px solid var(--line);border-radius:8px}
figcaption{font-size:.9rem;margin-top:.35rem}
.ask{border:2px solid var(--line);border-radius:6px;padding:.75rem 1rem;margin:.75rem 0;break-inside:avoid}
.ask q{display:block;font-weight:700;quotes:none;margin:.25rem 0 .35rem}
.card ol{list-style:none;counter-reset:five;padding:0;margin:1.5rem 0}
.card li{counter-increment:five;font-size:1.3rem;margin:.9rem 0;padding-left:3rem;position:relative;break-inside:avoid}
.card li::before{content:counter(five);position:absolute;left:0;top:0;width:2.1rem;height:2.1rem;border-radius:50%;border:3px solid var(--ink);text-align:center;font-weight:700;font-size:1.1rem;line-height:1.7rem}
dl{margin:0}
dt{font-weight:700;margin-top:.75rem}
dd{margin:0}
#print{min-height:44px;padding:.5rem 1.1rem;font:inherit;font-weight:600;color:#fff;background:var(--ink);border:2px solid var(--ink);border-radius:6px;cursor:pointer;margin:0 0 1rem}
[hidden]{display:none !important}
@page{size:Letter;margin:.7in .75in .9in}
@media print{
body{font-size:11pt;line-height:1.5}
main{max-width:none;padding:0}
section{break-before:page;margin:0}
section.cover{break-before:auto}
h2,h3{break-after:avoid}
figure,.steps,.ask,.box,.card li{break-inside:avoid}
.steps li{break-inside:avoid}
a{color:inherit}
#print{display:none !important}
.draft{top:auto;bottom:0;right:0;border:3px solid #000}
}
@media screen{
body{background:var(--tint)}
main{background:#fff;border:1px solid var(--line);border-radius:12px;margin:1.5rem auto 3rem;width:calc(100% - 2rem);padding:1.5rem 1.25rem 3rem}
.back{display:inline-flex;align-items:center;min-height:44px;margin:0 0 .5rem}
}
@media print{.back{display:none !important}}
@media (max-width:30rem){h1,.cover .name{font-size:1.75rem}h2{font-size:1.4rem}.card li{font-size:1.15rem}}
`;
}

function shot(data: GuideOptions, name: string, alt: string, caption: string): string {
  const src = data.shots[name];
  if (src === undefined) return "";
  return `<figure><img src="${esc(src)}" alt="${esc(alt)}" width="390" height="844"><figcaption>${esc(caption)}</figcaption></figure>`;
}

function glance(data: GuideData): string {
  const us = data.speaker === "we" ? "us" : data.speaker === "I" ? "me" : "you";
  const your = data.speaker === "we" ? "our" : data.speaker === "I" ? "my" : "your";
  const does: string[] = [`Visitors can send ${us} a message from ${your} contact page (${data.contactPath}).`];
  for (const form of data.forms.filter((f) => f.id !== "contact")) does.push(`Visitors can fill in "${form.name}".`);
  if (data.on.booking) does.push(data.speaker === "neutral" ? "Visitors can book a time." : `Visitors can book a time with ${us}.`);
  if (data.on.payments) does.push("Visitors can pay on the site.");
  if (data.on.editMode) does.push("You can change words, photos and buttons by tapping them.");
  if (data.on.askBox) does.push("You can ask for a change in plain words, in the ask box.");
  if (data.on.uploads) does.push("You can add photos and files from your phone.");
  const off: string[] = [];
  if (!data.on.booking) off.push("online booking");
  if (!data.on.payments) off.push("payments");
  if (editingState(data) === "on" && !data.on.askBox) off.push("the ask box");
  if (editingState(data) === "on" && !data.on.uploads) off.push("photo uploads");
  return `<section id="glance" aria-labelledby="h-glance"><h2 id="h-glance">1. Your site at a glance</h2>
<p>Your site is at <a href="${esc(data.url)}">${esc(data.host)}</a>.</p>
<h3>Pages that are live</h3>
<ul>${data.pages.map((page) => `<li>${esc(page.name)} (${esc(page.path)})</li>`).join("")}</ul>
<h3>What it does</h3>
${ul(does)}
${off.length > 0 ? `<p>Your site does not have these yet: ${esc(off.join(", "))}. Section 5 says what each one needs.</p>` : ""}
</section>`;
}

function signingIn(data: GuideData): string {
  const where = data.on.signInLink
    ? `Open ${data.host}/owner, or tap "Site owner? Sign in" at the bottom of any page.`
    : `Open ${data.host}/owner.`;
  return `<section id="signing-in" aria-labelledby="h-signin"><h2 id="h-signin">2. Signing in</h2>
<p>There is one place to sign in.</p>
${ol([where, "Type your email address, then the code sent to it.", ...(editingState(data) !== "tap-off" ? ["Choose Edit this site to change your pages. The first time, a ring on a headline says: Tap to change."] : [])])}
<h3>Add it to your home screen</h3>
${ul(["iPhone: tap Share, then Add to Home Screen.", "Android: open the browser menu, then Add to Home screen or Install."])}
</section>`;
}

function tapping(data: GuideData, o: GuideOptions): string {
  const parts: string[] = [];
  const intro = "Tap anything on your site while you are signed in. Words are ready to type at once. Anything else opens a panel from the bottom, named for what you tapped. More has the rest, and the ask box is on every screen. Nothing goes public until you publish.";
  parts.push(`<p>${esc(intro)}</p>`);
  parts.push(`<h3>Change words</h3>${ol(["Tap the words.", "Type your new words.", "Press Done."])}${shot(o, "text", "The card that opens when the headline is tapped, with the words ready to change.", "Tap words, then type.")}`);
  if (data.on.uploads || editingState(data) !== "on") {
    parts.push(`<h3>Change a photo</h3>${ol(["Tap the photo.", "Press Choose a photo and pick one. It is on the page at once. For one you added before, choose More, then Pick from your files.", "Check that the description still fits. Press Describe it to change it. A description is required."])}${shot(o, "photo", "The Photo screen with Choose a photo first.", "Tap a photo, then Choose a photo.")}`);
  } else {
    parts.push(`<h3>Change a photo</h3><p>Photos need uploads, and your site does not have uploads yet. To change a photo now, send it to Huston Logic (section 6).</p>`);
  }
  parts.push(`<h3>Change a button</h3>${ol(["Tap the button and type its new words, then press Done.", "To change where it goes, tap it, choose More, then Where it goes."])}${shot(o, "button", "The More screen of a button, with Where it goes.", "Tap a button, then More.")}`);
  parts.push(`<h3>Move, add or take out a section</h3>${ol(["Tap the empty space of the section.", "Press Move up, Move down, Hide or Remove.", "To add one, choose More, then New, then Section, and pick a design."])}${shot(o, "section", "The sheet for a part of the page, with Move up, Move down, Hide and Remove.", "Tap the empty space of a section.")}`);
  const menuLine = data.limits.fixedMenu
    ? "Your menu is part of your site's design. A new page does not appear in it until Huston Logic adds it."
    : "A page you add can show in the menu.";
  parts.push(`<h3>Switch page, or add a page</h3>${ol(["Choose More, then Switch page to see every page. Tap one to go to it. Your unpublished changes come with you.", "To add a page, choose More, then New, then Page."])}<p>${esc(menuLine)}</p>${shot(o, "switch-page", "The Switch page screen listing the pages.", "Switch page lists your pages.")}`);
  if (data.limits.fixedBrand) {
    parts.push(`<h3>Style</h3><p>Your colors, fonts and logo are part of your site's design, so you do not change them here. To change them, send a request to Huston Logic (section 6).</p>`);
  } else {
    parts.push(`<h3>Style and looks</h3>${ol(["Choose More, then Style.", "Under Looks, tap Try the look on one. The whole site shows in that look at once.", "Keep it by publishing, or take it back with Undo."])}<p>Style changes show on every page.</p>${shot(o, "style", "The Style screen with the looks to try.", "Style and looks.")}`);
  }
  parts.push(`<h3>Business details</h3>${ol(["Choose Quick changes, then Business, and press what you want to change.", "Change your phone number, email or address under Phone, email and address. Press Hours to change your hours or add a day off, and Announcement for the line at the top of the site. Under How your site sounds, say how it should sound.", "Press Save."])}${shot(o, "business", "The Business screen with a short list of what the business has.", "Business details.")}`);
  if (data.on.uploads || editingState(data) !== "on") parts.push(`<h3>Files</h3>${ol(["Choose More, then Files.", "See the photos and files you added, and where each is used.", "Add a new one from here, then tap a photo, choose More and Pick from your files."])}${shot(o, "files", "The Files screen.", "Files you added.")}`);
  parts.push(`<h3>Undo, and the list of your changes</h3>${ol(["Press Undo in the bar at the bottom to take back your last unpublished change.", "Press the number in the bar (for example, 3 changes) to see them all. Redo, Show before and Discard all changes are there too.", "Press Take back on a row to reverse just that one.", "After you publish, Undo last change takes back the last one that is live."])}${shot(o, "undo", "The bar at the bottom with Undo and the number of unpublished changes.", "Undo, and the list of changes.")}`);
  parts.push(`<h3>Publish</h3>${ol(["Press Publish.", "Read the list of changes. Press See it as visitors will to look at the page without the editor, and Back to editing to come back.", "Press Publish under the list only if it is right.", "The bar says it is going live. That takes about five minutes, and you can close the page."])}${shot(o, "publish", "The review step before a change is published.", "Review, then publish.")}`);
  return `<section id="tapping" aria-labelledby="h-tap"><h2 id="h-tap">3. Changing things by tapping</h2>${parts.join("\n")}</section>`;
}

function asking(data: GuideData): string {
  const quiet = editingState(data) !== "on";
  const lead =
    data.on.askBox || quiet
      ? `The ask box lets you say what you want in plain words. It is on every screen: tap the thing you mean, type or speak${data.on.uploads ? ", add a photo if you like" : ""}, and press Send. It remembers what you said, so you can go on from there. A small change is made at once, with Undo. Anything bigger is read back to you first. Nothing goes public until you publish.`
      : "The ask box is not switched on for your site yet, so asks go to Huston Logic (section 6). Here is what you can ask once it is on.";
  const credits =
    data.credits !== null
      ? `Your plan has ${data.credits} asks a month. A small ask uses 1 ask. A medium ask uses 5.`
      : "Your plan's asks a month are listed in section 8.";
  const ask = (title: string, a: { say: string; what: string }): string =>
    `<div class="ask"><h3>${esc(title)}</h3><q>${esc(a.say)}</q><p>${esc(a.what)}</p></div>`;
  return `<section id="asking" aria-labelledby="h-ask"><h2 id="h-ask">4. Asking</h2>
<p>${esc(lead)}</p>
${ask("A small ask", data.asks.small)}
${ask("A medium ask", data.asks.medium)}
${ask("A big ask", data.asks.big)}
${data.asks.more.length > 0 ? `<h3>More that fit your site</h3>${data.asks.more.map((a) => ask("An ask for your site", a)).join("")}` : ""}
<p>${esc(credits)}</p>
<p>When your asks run out, the ask box stops until next month. Tapping still works, and you can send a request to Huston Logic.</p>
</section>`;
}

function onlyUs(data: GuideData): string {
  const rows: [string, string][] = [];
  if (data.limits.fixedBrand) rows.push(["Colors, fonts and logo", "They are part of your site's design, and changing one changes how every page looks."]);
  if (data.limits.fixedMenu) rows.push(["The menu", "It is built into your site's design, so a new page needs a change to the site itself."]);
  rows.push([`The contact form and where its messages go (${data.contactPath})`, "It is connected to email and spam protection, and a wrong change would stop messages reaching you."]);
  if (!data.on.payments) rows.push(["Taking payments", "It needs a payment account connected, so your site does not have it yet."]);
  if (!data.on.booking) rows.push(["Online booking", "It needs a calendar connected, so your site does not have it yet."]);
  if (editingState(data) === "on" && !data.on.uploads) rows.push(["Photo and file uploads", "They need private storage set up, so your site does not have them yet."]);
  if (editingState(data) === "on" && !data.on.askBox) rows.push(["The ask box", "It needs an AI account connected, so it is not switched on."]);
  rows.push(["Your domain and hosting", "They are set up in accounts that Huston Logic looks after for you."]);
  rows.push(["New kinds of sections, and new features", "The site has a fixed set of section designs. A new one has to be built and checked first."]);
  return `<section id="only-us" aria-labelledby="h-us"><h2 id="h-us">5. What only Huston Logic changes on your site</h2>
<p>For these, use Send to a person (section 6).</p>
<dl>${rows.map(([what, why]) => `<dt>${esc(what)}</dt><dd>${esc(why)}</dd>`).join("")}</dl></section>`;
}

function sendIt(data: GuideData): string {
  return `<section id="send" aria-labelledby="h-send"><h2 id="h-send">6. Send to a person</h2>
<p>Use it when you want something that section 5 lists, when the editor says it cannot do something, or when you are not sure.</p>
${ol(["Open any screen in the editor. It ends with Send to a person.", "Say what you need, in your own words.", "Press Send to a person. You get a copy by email."])}
<h3>What happens next</h3>
${data.facts.both.length > 0 ? ul(data.facts.both) : "<p>Huston Logic reads it and answers you.</p>"}
</section>`;
}

function checked(data: GuideData): string {
  return `<section id="checked" aria-labelledby="h-check"><h2 id="h-check">7. What is checked on every change</h2>
<p>Every change is checked before it goes live. The site still has to build, and its pages still have to pass accessibility and speed checks. If a check fails, the change does not go live, and your owner page says which check failed.</p>
<h3>Undo a change that is live</h3>
${data.on.editor ? ol(["Open " + data.host + "/owner.", "Find the change under Recent changes and press Undo. You can also press Undo last change in the editor.", "Review it like any change, then publish."]) : "<p>Undo is on your owner page, once editing is on.</p>"}
</section>`;
}

function planSection(data: GuideData): string {
  const f = data.facts;
  const price = f.free
    ? "This plan is included at no charge."
    : f.feeOverride
      ? `Your fee: ${f.priceText}.`
      : f.priceText !== ""
        ? `Your price: ${f.priceText}.`
        : "";
  return `<section id="plan" aria-labelledby="h-plan"><h2 id="h-plan">8. Your plan, and what is yours</h2>
<h3>Your plan${f.planName !== "" ? `: ${esc(f.planName)}` : ""}</h3>
${price !== "" ? `<p>${esc(price)}</p>` : ""}
${f.lines.length > 0 ? ul(f.lines) : ""}
${f.note !== "" ? `<p>${esc(f.note)}</p>` : ""}
${f.both.length > 0 ? ul(f.both) : ""}
<h3>What is yours</h3>
${ul(["Your words and your pictures are yours.", "Your domain is registered in your name, and your email stays with you.", "If you leave, Huston Logic moves the site's code to your own GitHub account and the site to your own Cloudflare account, on a date you agree. After the move you run it, and Huston Logic's responsibility for it ends."])}
</section>`;
}

function card(data: GuideData): string {
  const where = `Sign in at ${data.host}/owner.`;
  const from = [data.facts.fromName, data.facts.fromBusiness].filter((part) => part !== "").join(", ");
  return `<section id="card" class="card" aria-labelledby="h-card"><h2 id="h-card">The five things you'll do most</h2>
<ol>${[where, "Tap what you want to change.", "Press Publish, read the list, then Publish again.", "Press Undo if something is wrong.", "Ask in the ask box, or use Send to a person."].map(li).join("")}</ol>
${from !== "" ? `<p>Questions? ${esc(from)}.</p>` : ""}
</section>`;
}

function cover(data: GuideData, o: GuideOptions): string {
  const logo = data.brand.logo !== null ? `<img class="logo" src="${esc(data.brand.logo.src)}" alt="${esc(data.brand.logo.alt)}">` : "";
  const title = data.name !== "" ? data.name : "Your site";
  const missing =
    data.missing.length > 0
      ? `<div class="box" role="note"><h2>Missing before handoff</h2>${ul(data.missing)}</div>`
      : "";
  const state = editingState(data);
  const who = data.facts.fromName !== "" ? data.facts.fromName : "Huston Logic";
  const notOn =
    state === "off"
      ? `<div class="box" role="note"><h2>Before you start</h2><p>Editing is not switched on for your site yet. The steps below show how it works once it is on, and until then you can ask ${esc(who)} for any change.</p></div>`
      : state === "tap-off"
        ? `<div class="box" role="note"><h2>Before you start</h2><p>Changing things by tapping, and the ask box, are not switched on for your site yet. The steps below show how they work once they are on.</p></div>`
        : "";
  return `<section id="cover" class="cover" aria-labelledby="h-cover">
${logo}
<h1 id="h-cover" class="name">${esc(title)}: your site guide</h1>
<p class="host">${esc(data.host)}</p>
${o.printScript ? `<button type="button" id="print" hidden>Print or save as PDF</button>` : ""}
${notOn}
${missing}
<p class="made">Made by Huston Logic</p>
</section>`;
}

export function renderGuide(data: GuideData, options: GuideOptions): string {
  const draft = data.missing.length > 0 ? `<div class="draft" role="note">DRAFT: not ready to hand over</div>` : "";
  const title = `${data.name !== "" ? data.name : "Your site"}: your site guide`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>
${css(data)}</style>
</head>
<body>
<main id="main">
${draft}
${options.printScript ? `<a class="back" href="/owner">Back to the owner page</a>\n` : ""}${cover(data, options)}
${glance(data)}
${signingIn(data)}
${tapping(data, options)}
${asking(data)}
${onlyUs(data)}
${sendIt(data)}
${checked(data)}
${planSection(data)}
${card(data)}
</main>
${options.printScript ? `<script src="/owner/guide/print.js" defer></script>\n` : ""}</body>
</html>
`;
}
