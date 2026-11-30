/**
 * Contact form -> Google Sheet writer (a Google Apps Script web app).
 *
 * The site's contact Worker (worker/apps-script.ts) POSTs JSON { secret, tab, row } to this script's web-app URL. The
 * script checks the shared secret, accepts only the eight configured tab names, and writes the row as plain text.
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
 * Deploy as: Web app, Execute as "Me", Who has access "Anyone". The secret is what keeps the URL private.
 * Every failure returns {"ok":false} with no details.
 */

var MAX_COLUMNS = 20;
var MAX_CELL_LENGTH = 6000;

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

    var data = JSON.parse(e.postData.contents);
    // Refuse everything while the secret is unset, so a half-finished setup never accepts rows.
    if (!expected || typeof data.secret !== "string" || !sameText(data.secret, expected)) return reply(false);
    if (data.tab !== production && data.tab !== preview && data.tab !== forms && data.tab !== formsPreview && data.tab !== giftCards && data.tab !== giftCardsPreview && data.tab !== bookings && data.tab !== bookingsPreview) return reply(false);
    var isGiftCardTab = data.tab === giftCards || data.tab === giftCardsPreview;
    var isBookingsTab = data.tab === bookings || data.tab === bookingsPreview;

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
