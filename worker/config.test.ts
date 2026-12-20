import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { siteConfig } from "../site.config.ts";
import { buildEditorConfig, buildWorkerConfig, workerConfig } from "./config.ts";

describe("buildWorkerConfig: payments and the gift card tabs", () => {
  test("the template has payments off and the default tab names", () => {
    assert.equal(workerConfig.payments, null);
    assert.equal(workerConfig.sheetTabs.giftCards, "Gift cards");
    assert.equal(workerConfig.sheetTabs.giftCardsPreview, "Gift cards preview");
  });

  test("a config without the new keys gets the defaults", () => {
    const older = { ...siteConfig, payments: undefined, booking: undefined, contact: { ...siteConfig.contact, sheetTabs: { production: "A", preview: "B" } } };
    const built = buildWorkerConfig(older);
    assert.equal(built.payments, null);
    assert.equal(built.booking, null);
    assert.deepEqual(built.sheetTabs, { production: "A", preview: "B", forms: "Forms", formsPreview: "Forms preview", giftCards: "Gift cards", giftCardsPreview: "Gift cards preview", bookings: "Bookings", bookingsPreview: "Bookings preview" });
  });

  test("a set payments value and custom tab names are carried through", () => {
    const built = buildWorkerConfig({
      ...siteConfig,
      payments: { provider: "stripe", currency: "gbp" },
      contact: { ...siteConfig.contact, sheetTabs: { ...siteConfig.contact.sheetTabs, giftCards: "Cards", giftCardsPreview: "Cards test" } },
    });
    assert.deepEqual(built.payments, { provider: "stripe", currency: "gbp" });
    assert.equal(built.sheetTabs.giftCards, "Cards");
    assert.equal(built.sheetTabs.giftCardsPreview, "Cards test");
  });

  test("booking: the template has it off; a set value is carried through with the business's time zone", () => {
    assert.equal(workerConfig.booking, null);
    const built = buildWorkerConfig({ ...siteConfig, business: { ...siteConfig.business, timeZone: "America/Chicago" }, booking: { calendarId: "cal@example.test", busyCalendarIds: ["busy@example.test"], previewCalendarId: null } });
    assert.deepEqual(built.booking, { calendarId: "cal@example.test", busyCalendarIds: ["busy@example.test"], previewCalendarId: null });
    assert.equal(built.timeZone, "America/Chicago");
  });

  test("giftCardRedemption: off in the template and when missing; on only with the setting, payments and booking all set", () => {
    assert.equal(workerConfig.giftCardRedemption, false);
    assert.equal(buildWorkerConfig({ ...siteConfig, payments: undefined, booking: undefined }).giftCardRedemption, false);
    const payments = { provider: "stripe", currency: "usd" } as const;
    const booking = { calendarId: "cal@example.test", busyCalendarIds: [], previewCalendarId: null };
    const base = { ...siteConfig, business: { ...siteConfig.business, timeZone: "America/Chicago" } };
    assert.equal(buildWorkerConfig({ ...base, payments, booking, giftCardRedemption: true }).giftCardRedemption, true);
    assert.equal(buildWorkerConfig({ ...base, payments, booking, giftCardRedemption: false }).giftCardRedemption, false);
    assert.equal(buildWorkerConfig({ ...base, payments, booking }).giftCardRedemption, false);
    assert.equal(buildWorkerConfig({ ...base, payments: null, booking, giftCardRedemption: true }).giftCardRedemption, false);
    assert.equal(buildWorkerConfig({ ...base, payments, booking: null, giftCardRedemption: true }).giftCardRedemption, false);
  });
});

describe("buildWorkerConfig: try-it mode", () => {
  const editorOff = { enabled: false, ownerEmails: [], access: { teamDomain: null, aud: null }, github: { owner: null, repo: null, appId: null, installationId: null, botLogin: null }, workersSubdomain: null, dailyChangeLimit: 10, ignoredChecks: [] };
  const withTryIt = (tryIt: unknown) => buildWorkerConfig({ ...siteConfig, editor: { ...siteConfig.editor, ...editorOff, editMode: { enabled: false, tryIt } } } as never).tryIt;

  test("the real site config has it off", () => {
    assert.deepEqual(workerConfig.tryIt, { production: false, previews: false, ai: { enabled: false, model: "claude-haiku-5-5", dailyAsks: 50, visitorAsks: 5 } });
  });

  test("it needs neither the editor nor Edit mode, and the demo ask needs try-it itself", () => {
    assert.equal(withTryIt({ enabled: true, previews: true, ai: { enabled: true, dailyAsks: 9 } })?.ai.enabled, true);
    assert.equal(withTryIt({ enabled: true, ai: { enabled: true, dailyAsks: 9 } })?.ai.dailyAsks, 9);
    assert.equal(withTryIt({ enabled: true, ai: { enabled: true } })?.ai.visitorAsks, 5);
    assert.equal(withTryIt({ enabled: false, ai: { enabled: true } })?.ai.enabled, false);
    assert.equal(withTryIt({ enabled: true })?.ai.enabled, false);
    assert.equal(withTryIt(undefined)?.production, false);
  });
});

describe("Edit mode default", () => {
  const withEditor = (enabled: boolean, editMode?: { enabled: boolean }) => buildEditorConfig({ ...siteConfig, editor: { ...siteConfig.editor, enabled, ...(editMode ? { editMode: { ...siteConfig.editor.editMode, ...editMode } } : {}) } });

  test("the template says Edit mode is on, and a site with the editor on gets it, with the ask box and catalog editing still off", () => {
    assert.equal(siteConfig.editor.editMode.enabled, true);
    const editor = withEditor(true);
    assert.equal(editor.editMode, true);
    assert.equal(editor.ask.enabled, false);
    assert.equal(editor.catalog, false);
    assert.equal(editor.uploads.enabled, false);
  });

  test("a site with the editor off has no Edit mode, and editMode false turns it off on a site with the editor on", () => {
    assert.equal(withEditor(false).editMode, false);
    assert.equal(withEditor(true, { enabled: false }).editMode, false);
  });
});
