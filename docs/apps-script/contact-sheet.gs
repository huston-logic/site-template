/**
 * Contact form -> Google Sheet writer (a Google Apps Script web app).
 *
 * The site's contact Worker (worker/apps-script.ts) POSTs JSON { secret, tab, row } to this script's web-app URL. The
 * script checks the shared secret, accepts only the configured tab names, and writes the row as plain text.
 * Setup steps: README, "Contact form", "Apps Script setup". Secret names: docs/SECRETS.md.
 *
 * Script Properties (Project Settings > Script properties). No value lives in this file.
 *   SHEET_SECRET    required  The shared secret. Must equal the Worker secret SHEET_WEBHOOK_SECRET.
 *   TAB_PRODUCTION  optional  Tab for live submissions. Default "Submissions" (contact.sheetTabs.production).
 *   TAB_PREVIEW     optional  Tab for branch previews. Default "Preview" (contact.sheetTabs.preview).
 *   TAB_FORMS         optional  Tab for live submissions of every other form. Default "Forms" (contact.sheetTabs.forms).
 *   TAB_FORMS_PREVIEW optional  Tab for branch previews of the other forms. Default "Forms preview" (contact.sheetTabs.formsPreview).
 *   TAB_GIFT_CARDS         optional  Tab for live gift card sales. Default "Gift cards" (contact.sheetTabs.giftCards).
 *   TAB_GIFT_CARDS_PREVIEW optional  Tab for branch previews of gift card sales. Default "Gift cards preview" (contact.sheetTabs.giftCardsPreview).
 *   TAB_BOOKINGS         optional  Tab for live bookings. Default "Bookings" (contact.sheetTabs.bookings).
 *   TAB_BOOKINGS_PREVIEW optional  Tab for branch previews of bookings. Default "Bookings preview" (contact.sheetTabs.bookingsPreview).
 *   TAB_PAYPAL_ORDERS         optional  PayPal sites: tab of the live PayPal orders. Default "PayPal orders" (contact.paypalTabs.orders).
 *   TAB_PAYPAL_ORDERS_PREVIEW optional  PayPal sites: the same for branch previews. Default "PayPal orders preview" (contact.paypalTabs.ordersPreview).
 *   TAB_GIFT_CARD_USES         optional  PayPal sites: tab of the live gift card uses. Default "Gift card uses" (contact.paypalTabs.uses).
 *   TAB_GIFT_CARD_USES_PREVIEW optional  PayPal sites: the same for branch previews. Default "Gift card uses preview" (contact.paypalTabs.usesPreview).
 *
 * Header row of each tab (row 1), the same order the Worker sends (worker/messages.ts, sheetRow):
 *   Received (UTC) | Need | Topic | Name | Email | Business | Message | Tools | Website | Source | Mode | Came from | Campaign | Click ID | First seen (UTC) | Days to note
 * Header row of the two forms tabs (worker/messages.ts, formSheetRow), one header for every form:
 *   Received (UTC) | Form | Name | Email | Answers | Mode | Came from | Campaign | Click ID | First seen (UTC) | Days to note
 * The last five columns are the lead source (worker/attribution.ts). Rows save with or without their headers.
 * Header row of the two gift card tabs (worker/gift-cards/ledger.ts). The code is in column B, and a row whose code is
 * already in column B of its tab is not added again, so a repeated payment notice never lists a sale twice:
 *   Sold (UTC) | Code | Amount | Buyer | Buyer email | Recipient | Message | Stripe payment | Came from | Campaign | Click ID | First seen (UTC) | Days to note | Used | Balance | Notes
 * Used, Balance and Notes stay empty for the owner to fill in. On a site with gift certificate redemption on, the Worker also
 * sends { secret, tab, use: { code, used, balance } } to a gift card tab after each use (worker/gift-cards/sheet-copy.ts): the
 * script finds the row whose column B is the code and rewrites its Used (N) and Balance (O) cells as plain text. Stripe holds the
 * real balance; these two cells are only a copy, and a code that is not in the tab changes nothing. A script without this
 * message answers {"ok":false} to it, which the Worker only logs, so redeploy this file to keep the copy up to date.
 * Header row of the two bookings tabs (worker/booking/ledger.ts). The Stripe reference is in column J (the 10th column),
 * and a row whose reference is already in column J of its tab is not added again, so a repeated payment notice never lists
 * a booking twice:
 *   Booked (UTC) | Service | Sessions | Party size | Name | Email | Phone | Paid | Due later | Stripe reference | Catalog item | Came from | Campaign | Click ID | First seen (UTC) | Days to note | Status | Notes
 * The Worker writes Status ("Booked" or "Needs attention") and leaves Notes empty for the owner to fill in.
 * On a site with gift certificate redemption on, a booking row has two more columns, S and T (20 in all), and so does any booking
 * a gift certificate paid for. Add these two headers after Notes:
 *   ... | Notes | Paid by card | Paid by certificate
 * Paid (H) is everything paid so far, by card and by certificate; Paid by certificate is like "$249.00 (ABCD-EFGH-JKMN)", or empty.
 *
 * PayPal sites only (docs/PAYMENTS.md, "PayPal"). This Sheet is their database, through two more pairs of tabs:
 * Header row of the two PayPal orders tabs (one row per checkout; the Worker writes all of it, so leave it alone):
 *   Reference | PayPal order | Started (UTC) | State | Details | Steps
 *   Messages { secret, tab, order: { do, ... } }: open, read, move (only from the states it names), mark, unfinished.
 * Header row of the two gift card uses tabs (one row per use; the owner may add a row for a use by hand: Code, and Used or Given back):
 *   When (UTC) | Code | Used | Given back | For | Entry | Details
 *   Messages { secret, tab (a gift card tab), gift: { do, uses (its uses tab), code, ... } }: read, post, note.
 * A certificate's balance is its Amount, minus Used, plus Given back. post adds up and writes in one run under the script lock, and
 * refuses an overspend, so two bookings can never spend the same value. Until the site has written a use for a code, the owner's own
 * Balance cell (what is left) or Used cell (what is gone) counts; the first use records the difference as a "Used before" row. A gift card row may have a
 * 17th column, Q "Works until" (YYYY-MM-DD). These messages answer with data, and a refusal names one fixed word.
 *
 * Deploy as: Web app, Execute as "Me", Who has access "Anyone". The secret is what keeps the URL private.
 * Every other failure returns {"ok":false} with no details.
 */

var MAX_COLUMNS = 20;
var MAX_CELL_LENGTH = 6000;
var MAX_DETAILS_LENGTH = 40000;
var ORDER_STATES = ["open", "capturing", "done", "closed"];

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var expected = props.getProperty("SHEET_SECRET");
    var production = props.getProperty("TAB_PRODUCTION") || "Submissions";
    var preview = props.getProperty("TAB_PREVIEW") || "Preview";
    var forms = props.getProperty("TAB_FORMS") || "Forms";
    var formsPreview = props.getProperty("TAB_FORMS_PREVIEW") || "Forms preview";
    var giftCards = props.getProperty("TAB_GIFT_CARDS") || "Gift cards";
    var giftCardsPreview = props.getProperty("TAB_GIFT_CARDS_PREVIEW") || "Gift cards preview";
    var bookings = props.getProperty("TAB_BOOKINGS") || "Bookings";
    var bookingsPreview = props.getProperty("TAB_BOOKINGS_PREVIEW") || "Bookings preview";

    var orders = props.getProperty("TAB_PAYPAL_ORDERS") || "PayPal orders";
    var ordersPreview = props.getProperty("TAB_PAYPAL_ORDERS_PREVIEW") || "PayPal orders preview";
    var uses = props.getProperty("TAB_GIFT_CARD_USES") || "Gift card uses";
    var usesPreview = props.getProperty("TAB_GIFT_CARD_USES_PREVIEW") || "Gift card uses preview";

    var data = JSON.parse(e.postData.contents);
    // Refuse everything while the secret is unset, so a half-finished setup never accepts rows.
    if (!expected || typeof data.secret !== "string" || !sameText(data.secret, expected)) return reply(false);
    if (data.tab !== production && data.tab !== preview && data.tab !== forms && data.tab !== formsPreview && data.tab !== giftCards && data.tab !== giftCardsPreview && data.tab !== bookings && data.tab !== bookingsPreview && data.tab !== orders && data.tab !== ordersPreview) return reply(false);
    var isGiftCardTab = data.tab === giftCards || data.tab === giftCardsPreview;
    var isBookingsTab = data.tab === bookings || data.tab === bookingsPreview;

    // A PayPal site's records. Each message is one run under the script lock.
    if (data.order !== undefined) return data.tab === orders || data.tab === ordersPreview ? locked(data.tab, function (sheet) { return orderMessage(sheet, data.order); }) : reply(false);
    if (data.gift !== undefined) {
      // A live gift card tab goes with the live uses tab only, and a preview's with the preview's.
      var usesTab = data.tab === giftCards ? uses : data.tab === giftCardsPreview ? usesPreview : null;
      if (usesTab === null || !data.gift || data.gift.uses !== usesTab) return reply(false);
      return locked(data.tab, function (sheet) { return giftMessage(sheet, SpreadsheetApp.getActiveSpreadsheet().getSheetByName(usesTab), data.gift); });
    }
    // Those tabs take no plain rows.
    if (data.tab === orders || data.tab === ordersPreview) return reply(false);

    // A certificate's use (gift card tabs only): rewrite Used (N) and Balance (O) of the row whose column B is the code.
    if (data.use !== undefined) {
      if (!isGiftCardTab || !data.use || typeof data.use.code !== "string" || typeof data.use.used !== "string" || typeof data.use.balance !== "string") return reply(false);
      if (data.use.code.length > 40 || data.use.used.length > 40 || data.use.balance.length > 40) return reply(false);
      var useLock = LockService.getScriptLock();
      useLock.waitLock(10000);
      try {
        var useSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(data.tab);
        if (!useSheet) return reply(false);
        var found = rowOfValue(useSheet, 2, data.use.code);
        if (found < 1) return reply(false);
        var cells = useSheet.getRange(found, 14, 1, 2);
        cells.setNumberFormat("@");
        cells.setValues([[data.use.used, data.use.balance]]);
      } finally {
        useLock.releaseLock();
      }
      return reply(true);
    }

    var row = data.row;
    if (!Array.isArray(row) || row.length === 0 || row.length > MAX_COLUMNS) return reply(false);
    for (var i = 0; i < row.length; i++) {
      if (typeof row[i] !== "string" || row[i].length > MAX_CELL_LENGTH) return reply(false);
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(data.tab);
      if (!sheet) return reply(false);
      // A gift card is sold once: a row whose code (column B) is already in the tab counts as saved, and is not added again.
      if (isGiftCardTab && row.length > 1 && valueIsListed(sheet, 2, row[1])) return reply(true);
      // A booking is saved once: a row whose Stripe reference (column J) is already in the tab counts as saved.
      if (isBookingsTab && row.length > 9 && valueIsListed(sheet, 10, row[9])) return reply(true);
      var target = sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length);
      // Plain text first ("@"), then the values: nothing the visitor typed can turn into a formula or a date.
      target.setNumberFormat("@");
      target.setValues([row]);
    } finally {
      lock.releaseLock();
    }
    return reply(true);
  } catch (err) {
    return reply(false);
  }
}

/** True when `value` is already in the given column (1 is A) of the sheet. Runs under the script lock. */
function valueIsListed(sheet, column, value) {
  var last = sheet.getLastRow();
  if (last < 1 || !value) return false;
  var values = sheet.getRange(1, column, last, 1).getValues();
  for (var i = 0; i < values.length; i++) if (String(values[i][0]) === value) return true;
  return false;
}

/** The row number (1 is the first row) whose value in the given column (1 is A) is `value`, or 0. Runs under the script lock. */
function rowOfValue(sheet, column, value) {
  var last = sheet.getLastRow();
  if (last < 1 || !value) return 0;
  var values = sheet.getRange(1, column, last, 1).getValues();
  for (var i = 0; i < values.length; i++) if (String(values[i][0]) === value) return i + 1;
  return 0;
}

// ---- PayPal sites ----

/** Runs one message under the script lock, so no other run reads or writes in between. */
function locked(tab, run) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
    var answer = sheet ? run(sheet) : null;
    SpreadsheetApp.flush();
    return answer ? replyWith(answer) : reply(false);
  } finally {
    lock.releaseLock();
  }
}

function isText(value, max) {
  return typeof value === "string" && value.length <= max;
}

/** Plain text first ("@"), then the values, as everywhere in this file. */
function writePlain(sheet, row, column, values) {
  var range = sheet.getRange(row, column, 1, values.length);
  range.setNumberFormat("@");
  range.setValues([values]);
}

/** One message about a PayPal order. null refuses it. Columns: A reference, B PayPal order, C started, D state, E details, F steps. */
function orderMessage(sheet, m) {
  if (!m || typeof m !== "object") return null;
  var at;
  if (m["do"] === "open") {
    if (!isText(m.ref, 60) || !isText(m.id, 60) || !isText(m.started, 40) || !isText(m.details, MAX_DETAILS_LENGTH) || !m.ref || !m.id) return null;
    at = rowOfValue(sheet, 1, m.ref);
    if (at) return String(sheet.getRange(at, 2, 1, 1).getValues()[0][0]) === m.id ? { ok: true } : null;
    writePlain(sheet, sheet.getLastRow() + 1, 1, [m.ref, m.id, m.started, "open", m.details, ""]);
    return { ok: true };
  }
  if (m["do"] === "read") {
    if (!isText(m.ref, 60)) return null;
    at = rowOfValue(sheet, 1, m.ref);
    if (!at) return { ok: true, row: null };
    var c = sheet.getRange(at, 1, 1, 6).getValues()[0].map(String);
    return { ok: true, row: { ref: c[0], id: c[1], started: c[2], state: c[3], details: c[4], steps: c[5] } };
  }
  if (m["do"] === "move") {
    if (!isText(m.ref, 60) || !Array.isArray(m.from) || ORDER_STATES.indexOf(m.to) < 0) return null;
    at = rowOfValue(sheet, 1, m.ref);
    if (!at) return null;
    var was = String(sheet.getRange(at, 4, 1, 1).getValues()[0][0]);
    var moved = m.from.indexOf(was) >= 0;
    if (moved && was !== m.to) writePlain(sheet, at, 4, [m.to]);
    return { ok: true, moved: moved, was: was };
  }
  if (m["do"] === "mark") {
    if (!isText(m.id, 60) || !m.marks || typeof m.marks !== "object") return null;
    at = rowOfValue(sheet, 2, m.id);
    if (!at) return null;
    var steps = parseObject(String(sheet.getRange(at, 6, 1, 1).getValues()[0][0]));
    Object.keys(m.marks).forEach(function (key) {
      if (isText(m.marks[key], 100)) steps[key] = m.marks[key];
    });
    var text = JSON.stringify(steps);
    if (text.length > MAX_CELL_LENGTH) return null;
    writePlain(sheet, at, 6, [text]);
    return { ok: true };
  }
  if (m["do"] === "unfinished") {
    if (!isText(m.since, 40)) return null;
    var refs = [];
    var last = sheet.getLastRow();
    var rows = last < 2 ? [] : sheet.getRange(2, 1, last - 1, 4).getValues();
    for (var i = rows.length - 1; i >= 0 && refs.length < 50; i--) if (String(rows[i][3]) === "capturing" && String(rows[i][2]) >= m.since) refs.push(String(rows[i][0]));
    return { ok: true, refs: refs };
  }
  return null;
}

/** One message about a gift card: its row on the gift card tab and its uses on the uses tab. null refuses it. */
function giftMessage(cards, usesSheet, m) {
  if (!usesSheet || !isText(m.code, 40) || !m.code) return null;
  var card = giftCard(cards, usesSheet, m.code);
  if (m["do"] === "read") {
    if (!card) return { ok: true, card: null };
    if (card.unclear) return { ok: false, error: "unclear" };
    return { ok: true, card: card };
  }
  if (!card) return { ok: false, error: "not_found" };
  var i;
  if (m["do"] === "post") {
    if (card.unclear) return { ok: false, error: "unclear" };
    if (!isText(m.entry, 250) || !/^gift-/.test(m.entry) || !isText(m.when, 40) || !isText(m.used, 20) || !isText(m.back, 20) || !isText(m.what, 500) || !isText(m.details, MAX_CELL_LENGTH)) return null;
    var used = m.used === "" ? 0 : toMinor(m.used);
    var back = m.back === "" ? 0 : toMinor(m.back);
    if (used === null || back === null || used + back <= 0) return null;
    // The same entry again is the same use, never a second one. Anything else under that name is refused.
    for (i = 0; i < card.uses.length; i++) {
      if (card.uses[i].entry !== m.entry) continue;
      if (card.uses[i].used !== used || card.uses[i].back !== back || !sameDetails(card.uses[i].details, m.details)) return { ok: false, error: "conflict" };
      return { ok: true, balance: card.balance };
    }
    if (used > 0 && card.balance < used) return { ok: false, error: "insufficient" };
    var next = usesSheet.getLastRow() + 1;
    // The first use the site writes also writes down what the owner's own cells say was used before it.
    if (card.earlier > 0) {
      writePlain(usesSheet, next, 1, [m.when, card.code, fromMinor(card.earlier), "", "Used before", "earlier-" + card.code, "{\"kind\":\"earlier\"}"]);
      next += 1;
    }
    writePlain(usesSheet, next, 1, [m.when, card.code, m.used, m.back, m.what, m.entry, m.details]);
    return { ok: true, balance: card.balance - used + back };
  }
  if (m["do"] === "note") {
    if (!isText(m.entry, 250) || !isText(m.what, 500) || !m.details || typeof m.details !== "object") return null;
    for (i = 0; i < card.uses.length; i++) {
      if (card.uses[i].entry !== m.entry) continue;
      var details = parseObject(card.uses[i].details);
      Object.keys(m.details).forEach(function (key) {
        if (isText(m.details[key], 500)) details[key] = m.details[key];
      });
      writePlain(usesSheet, card.uses[i].row, 5, [m.what]);
      writePlain(usesSheet, card.uses[i].row, 7, [JSON.stringify(details)]);
      return { ok: true };
    }
    return { ok: false, error: "not_found" };
  }
  return null;
}

/** A gift card with its uses and its balance in cents, or null when no row has the code. `unclear` when a cell cannot be read as money. */
function giftCard(cards, usesSheet, code) {
  var wanted = plainCode(code);
  var last = cards.getLastRow();
  var rows = last < 2 || !wanted ? [] : cards.getRange(2, 1, last - 1, Math.min(17, cards.getMaxColumns())).getValues();
  var found = null;
  for (var i = 0; i < rows.length && !found; i++) if (plainCode(rows[i][1]) === wanted) found = rows[i].map(String);
  if (!found) return null;

  var face = toMinor(found[2]);
  var unclear = face === null;
  var uses = [];
  var sum = 0;
  var bySite = false;
  var usesLast = usesSheet.getLastRow();
  var useRows = usesLast < 2 ? [] : usesSheet.getRange(2, 1, usesLast - 1, 7).getValues();
  for (var j = 0; j < useRows.length; j++) {
    var u = useRows[j].map(String);
    if (plainCode(u[1]) !== wanted) continue;
    var used = u[2].trim() === "" ? 0 : toMinor(u[2]);
    var back = u[3].trim() === "" ? 0 : toMinor(u[3]);
    if (used === null || back === null) unclear = true;
    // Only the site names its entries like this; whatever an owner types in that cell is still their own row.
    var own = /^(gift|earlier)-/.test(u[5]);
    if (own) bySite = true;
    sum += (used || 0) - (back || 0);
    uses.push({ row: j + 2, when: u[0], used: used || 0, back: back || 0, entry: own ? u[5] : "row-" + (j + 2), details: own && u[6] ? u[6] : "{}" });
  }

  // Until the site has written a use, the owner's own cells count: Balance (O) is what was left, else Used (N) is what was gone.
  // They say what happened before the uses tab, so any row on that tab comes off as well.
  var earlier = 0;
  if (!unclear && !bySite) {
    var usedCell = found[13].trim();
    var balanceCell = found[14].trim();
    var left = balanceCell !== "" ? toMinor(balanceCell) : usedCell !== "" ? (toMinor(usedCell) === null ? null : face - toMinor(usedCell)) : face;
    if (left === null || left < 0 || left > face) unclear = true;
    else earlier = face - left;
  }
  return { code: found[1].trim(), sold: found[0], face: face || 0, payment: found[7].trim(), notes: found[15], until: (found[16] || "").trim(), earlier: earlier, uses: uses, balance: (face || 0) - sum - earlier, unclear: unclear };
}

/** "abcd efgh-jkmn" and "ABCD-EFGH-JKMN" are one code. */
function plainCode(text) {
  return String(text).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** "$1,250.00", "1250" and "249.5" in cents; null for anything that is not plain money. */
function toMinor(text) {
  var match = /^[^0-9.,\-]{0,4}\s*(\d{1,3}(?:,\d{3})+|\d{1,9})(?:\.(\d{1,2}))?$/.exec(String(text).trim());
  if (!match) return null;
  var cents = ((match[2] || "") + "00").slice(0, 2);
  return Number(match[1].replace(/,/g, "")) * 100 + Number(cents);
}

function fromMinor(minor) {
  return Math.floor(minor / 100) + "." + ("0" + (minor % 100)).slice(-2);
}

function parseObject(text) {
  try {
    var value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch (err) {
    return {};
  }
}

/** A use keeps what it was written with, though notes may be added to it later (its state). */
function sameDetails(stored, sent) {
  var a = parseObject(stored);
  var b = parseObject(sent);
  return Object.keys(b).every(function (key) {
    return a[key] === b[key];
  });
}

function replyWith(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

/** Compares two strings without stopping at the first difference. */
function sameText(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON);
}
