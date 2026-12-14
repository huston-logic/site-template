// Tests for scripts/config-rules.mjs: the checks `npm run check:config` makes on site.config.ts, and which Worker
// secret names each form destination needs. Fixture configs only; nothing reads the real site.config.ts.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CONTACT_PATH_FILE, configProblems, contactPathSource, driftedFiles, secretsFor, wranglerText, EDITOR_PATHS } from "./config-rules.mjs";

/** A configured site: a real Worker name, its own ids, the default Sheet destination. */
function config(contact = {}, domain = {}) {
  return {
    domain: { workerName: "example-site", ...domain },
    contact: {
      destination: "sheet",
      pipelineUrl: null,
      sheetWriter: "apps-script",
      rateLimitIds: { production: "2001", preview: "2002" },
      rateLimit: { limit: 5, periodSeconds: 60 },
      ...contact,
    },
  };
}

describe("secretsFor", () => {
  test("pipeline needs RESEND_API_KEY, TURNSTILE_SECRET_KEY and INTAKE_SECRET only", () => {
    assert.deepEqual(secretsFor({ destination: "pipeline", sheetWriter: "apps-script" }), ["RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "INTAKE_SECRET"]);
  });

  test("sheet with the Apps Script writer needs the two webhook secrets", () => {
    assert.deepEqual(secretsFor({ destination: "sheet", sheetWriter: "apps-script" }), ["RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "SHEET_WEBHOOK_URL", "SHEET_WEBHOOK_SECRET"]);
  });

  test("sheet with the service-account writer needs the two Google secrets", () => {
    assert.deepEqual(secretsFor({ destination: "sheet", sheetWriter: "service-account" }), ["RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "GOOGLE_SERVICE_ACCOUNT_KEY", "GOOGLE_SHEET_ID"]);
  });

  test("a missing destination counts as sheet", () => {
    assert.ok(secretsFor({ sheetWriter: "apps-script" }).includes("SHEET_WEBHOOK_URL"));
  });

  test("an unknown destination or writer throws instead of guessing", () => {
    assert.throws(() => secretsFor({ destination: "airtable", sheetWriter: "apps-script" }), /destination/);
    assert.throws(() => secretsFor({ destination: "sheet", sheetWriter: "csv" }), /sheetWriter/);
  });
});

describe("secretsFor: payments", () => {
  const stripe = { provider: "stripe", currency: "usd" };
  test("payments set appends the two Stripe secrets after the contact ones", () => {
    assert.deepEqual(secretsFor({ destination: "pipeline", sheetWriter: "apps-script" }, stripe), ["RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "INTAKE_SECRET", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]);
    assert.deepEqual(secretsFor({ destination: "sheet", sheetWriter: "apps-script" }, stripe).slice(-2), ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]);
  });
  test("payments null or missing lists no Stripe secret", () => {
    for (const payments of [null, undefined]) assert.ok(!secretsFor({ destination: "sheet", sheetWriter: "apps-script" }, payments).some((name) => name.startsWith("STRIPE")));
  });
});

describe("configProblems: contact.pagePath", () => {
  test("a missing pagePath is /contact; the default and a one-word hyphenated address pass", () => {
    assert.deepEqual(configProblems(config()), []);
    assert.deepEqual(configProblems(config({ pagePath: "/contact", bookingFallbackPath: "/contact#book" })), []);
    assert.deepEqual(configProblems(config({ pagePath: "/contact-us", bookingFallbackPath: "/contact-us#book" })), []);
    assert.deepEqual(configProblems(config({ pagePath: "/contact-us", bookingFallbackPath: "/contact-us#talk" })), []);
  });
  test("a bad address gives one problem naming contact.pagePath", () => {
    for (const pagePath of ["/", "contact", "/Contact", "/a/b", "/blocks", "/api", "/blog", "/booking", "/gift-cards", "/mcp", "/owner", "/oauth", "/contact-", "/-contact", "/con--tact", "/contact/", 5]) {
      const problems = configProblems(config({ pagePath }));
      assert.equal(problems.length, 1, `${JSON.stringify(pagePath)}: ${problems.join(" | ")}`);
      assert.match(problems[0], /contact\.pagePath/);
    }
  });
  test("bookingFallbackPath must start with <pagePath>#", () => {
    const problems = configProblems(config({ pagePath: "/contact-us", bookingFallbackPath: "/contact#book" }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /contact\.bookingFallbackPath/);
    assert.equal(configProblems(config({ bookingFallbackPath: "/contact-us#book" })).length, 1);
    assert.equal(configProblems(config({ bookingFallbackPath: "/contact" })).length, 1);
    assert.equal(configProblems(config({ pagePath: "/contact-us", bookingFallbackPath: "/contact-us" })).length, 1);
  });
});

describe("the generated contact path module", () => {
  test("is the committed file for the real site.config.ts, and a changed pagePath is reported as drift", async () => {
    const { readFileSync } = await import("node:fs");
    const committed = readFileSync(new URL(`../${CONTACT_PATH_FILE}`, import.meta.url), "utf8");
    const { siteConfig } = await import("../site.config.ts");
    assert.equal(contactPathSource(siteConfig.contact.pagePath), committed);
    assert.equal(driftedFiles({ [CONTACT_PATH_FILE]: contactPathSource("/contact") }, () => committed).length, 0);
    const drifted = driftedFiles({ [CONTACT_PATH_FILE]: contactPathSource("/contact-us") }, () => committed);
    assert.equal(drifted.length, 1);
    assert.match(drifted[0], /contact-path\.generated\.ts/);
  });
  test("holds only the two constants, nothing from site.config.ts", () => {
    const text = contactPathSource("/contact-us");
    assert.match(text, /CONTACT_PATH: string = "\/contact-us"/);
    assert.ok(!/import/.test(text));
  });
});

describe("configProblems: sheet tabs", () => {
  const tabs = { production: "Submissions", preview: "Preview", forms: "Forms", formsPreview: "Forms preview", giftCards: "Gift cards", giftCardsPreview: "Gift cards preview" };
  test("three different pairs pass", () => assert.deepEqual(configProblems(config({ sheetTabs: tabs })), []));
  test("a production tab and its preview tab with the same name are refused, each pair on its own", () => {
    assert.match(configProblems(config({ sheetTabs: { ...tabs, preview: "Submissions" } }))[0], /sheetTabs\.production and \.preview are both "Submissions"/);
    assert.match(configProblems(config({ sheetTabs: { ...tabs, formsPreview: "Forms" } }))[0], /sheetTabs\.forms and \.formsPreview/);
    assert.match(configProblems(config({ sheetTabs: { ...tabs, giftCardsPreview: "Gift cards" } }))[0], /sheetTabs\.giftCards and \.giftCardsPreview/);
  });
});

describe("configProblems: payments", () => {
  const withPayments = (payments) => ({ ...config(), payments });
  test("null, missing and good values have no problems", () => {
    assert.deepEqual(configProblems(withPayments(null)), []);
    assert.deepEqual(configProblems(config()), []);
    for (const currency of ["usd", "cad", "gbp", "eur", "aud", "nzd"]) assert.deepEqual(configProblems(withPayments({ provider: "stripe", currency })), [], currency);
  });
  test("another provider, a zero-decimal or unknown currency, a missing key and extra keys are problems", () => {
    assert.match(configProblems(withPayments({ provider: "square", currency: "usd" }))[0], /payments\.provider must be "stripe"/);
    assert.match(configProblems(withPayments({ provider: "stripe", currency: "jpy" }))[0], /payments\.currency must be one of usd, cad, gbp, eur, aud, nzd/);
    assert.match(configProblems(withPayments({ provider: "stripe", currency: "USD" }))[0], /payments\.currency/);
    assert.match(configProblems(withPayments({ provider: "stripe" }))[0], /payments\.currency/);
    assert.match(configProblems(withPayments({ provider: "stripe", currency: "usd", mode: "live" }))[0], /payments\.mode is not a payments setting/);
    assert.match(configProblems(withPayments("stripe"))[0], /payments must be null or/);
  });
});

describe("wranglerText: payments", () => {
  const stripe = { provider: "stripe", currency: "usd" };
  test("payments set lists the Stripe secrets and adds the Images binding, with a comment", () => {
    const text = wranglerText({ ...config(), payments: stripe });
    assert.match(text, /"STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"/);
    assert.match(text, /"images": \{ "binding": "IMAGES" \}/);
    const parsed = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
    assert.deepEqual(parsed.images, { binding: "IMAGES" });
    const before = text.slice(0, text.indexOf('"images"'));
    assert.match(before.trimEnd().split("\n").at(-1), /^\s*\/\/ /);
  });
  test("payments with uploads on has one Images binding, not two", () => {
    const text = wranglerText({ ...withUploads(), payments: stripe });
    assert.equal(text.match(/"images"/g).length, 1);
    assert.match(text, /UPLOADS/);
  });
  test("payments null generates the same text as no payments setting", () => {
    assert.equal(wranglerText({ ...config(), payments: null }), wranglerText(config()));
    assert.doesNotMatch(wranglerText({ ...config(), payments: null }), /STRIPE|IMAGES/);
  });
});

describe("PayPal", () => {
  const paypal = { provider: "paypal", currency: "usd" };
  const sheet = { destination: "sheet", sheetWriter: "apps-script" };
  const site = (contact = {}) => ({ ...config({ ...sheet, ...contact }), payments: paypal });
  test("it needs the Google Sheet through the Apps Script, which is its database", () => {
    assert.deepEqual(configProblems(site()), []);
    assert.match(configProblems(site({ sheetWriter: "service-account" })).join(" "), /"paypal", which needs contact\.destination "sheet"/);
    assert.match(configProblems(site({ destination: "pipeline", pipelineUrl: "https://pipeline.example.test" })).join(" "), /"paypal", which needs/);
  });
  test("its four tabs must differ from each other and from every other tab", () => {
    const paypalTabs = { orders: "PayPal orders", ordersPreview: "PayPal orders preview", uses: "Gift card uses", usesPreview: "Gift card uses preview" };
    assert.deepEqual(configProblems(site({ paypalTabs })), []);
    assert.match(configProblems(site({ paypalTabs: { ...paypalTabs, usesPreview: "Gift card uses" } })).join(" "), /paypalTabs must be four tab names/);
    assert.match(configProblems(site({ paypalTabs: { ...paypalTabs, orders: "Submissions" }, sheetTabs: { production: "Submissions", preview: "Preview" } })).join(" "), /paypalTabs/);
  });
  test("wrangler.jsonc lists its two secrets, no Stripe one, and the timer once, with or without booking", () => {
    const text = wranglerText(site());
    assert.match(text, /"PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET"/);
    assert.doesNotMatch(text, /STRIPE/);
    assert.equal(JSON.parse(text.replace(/^\s*\/\/.*$/gm, "")).triggers.crons[0], "*/15 * * * *");
    const booking = { calendarId: "a@calendar.example.test", busyCalendarIds: [], previewCalendarId: null };
    assert.equal(wranglerText({ ...site(), booking }).match(/"crons"/g).length, 1);
    assert.doesNotMatch(wranglerText({ ...config(), payments: { provider: "stripe", currency: "usd" } }), /crons|PAYPAL/);
  });
});

describe("configProblems: destination", () => {
  test("a valid sheet config has no problems", () => {
    assert.deepEqual(configProblems(config()), []);
  });

  test("a valid pipeline config has no problems", () => {
    assert.deepEqual(configProblems(config({ destination: "pipeline", pipelineUrl: "https://pipeline.example.test" })), []);
  });

  test("an unknown destination is a problem", () => {
    const problems = configProblems(config({ destination: "airtable" }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /contact\.destination must be "sheet" or "pipeline"/);
  });

  test("pipeline without a URL, with http, with a path or with a placeholder is a problem", () => {
    for (const pipelineUrl of [null, "", "http://pipeline.example.test", "https://pipeline.example.test/intake", "https://pipeline.example.test/", "[[Pipeline URL]]", "not a url"]) {
      const problems = configProblems(config({ destination: "pipeline", pipelineUrl }));
      assert.equal(problems.length, 1, `expected one problem for ${JSON.stringify(pipelineUrl)}`);
      assert.match(problems[0], /contact\.pipelineUrl/);
    }
  });

  test("a URL with credentials or a query is not a plain https origin", () => {
    for (const pipelineUrl of ["https://user:pw@pipeline.example.test", "https://pipeline.example.test?x=1"]) {
      assert.equal(configProblems(config({ destination: "pipeline", pipelineUrl })).length, 1, pipelineUrl);
    }
  });

  test("pipelineUrl is not required for the sheet destination", () => {
    assert.deepEqual(configProblems(config({ destination: "sheet", pipelineUrl: null })), []);
  });
});

describe("configProblems: rate-limit ids", () => {
  test("missing ids are a problem", () => {
    assert.ok(configProblems(config({ rateLimitIds: undefined })).some((p) => /contact\.rateLimitIds/.test(p)));
    assert.ok(configProblems(config({ rateLimitIds: { production: "2001" } })).some((p) => /rateLimitIds\.preview/.test(p)));
  });

  test("ids that are not whole numbers are a problem", () => {
    for (const bad of ["", "abc", "20.5", "-1", "[[Rate limit namespace id (production)]]", 2001]) {
      const problems = configProblems(config({ rateLimitIds: { production: bad, preview: "2002" } }));
      assert.ok(problems.some((p) => /rateLimitIds\.production/.test(p)), `expected a problem for ${JSON.stringify(bad)}`);
    }
  });

  test("the same id for production and preview is a problem", () => {
    assert.ok(configProblems(config({ rateLimitIds: { production: "2001", preview: "2001" } })).some((p) => /different/.test(p)));
  });

  test("a configured site may not reuse the template's 1001 or 1002", () => {
    for (const ids of [{ production: "1001", preview: "2002" }, { production: "2001", preview: "1002" }, { production: "1001", preview: "1002" }]) {
      assert.ok(configProblems(config({ rateLimitIds: ids })).some((p) => /1001|1002/.test(p)), JSON.stringify(ids));
    }
  });

  test("the template itself (a [[placeholder]] Worker name) may keep 1001 and 1002", () => {
    const template = config({ rateLimitIds: { production: "1001", preview: "1002" } }, { workerName: "[[Worker name]]" });
    assert.deepEqual(configProblems(template), []);
  });

  test("the template with a malformed id still fails", () => {
    const template = config({ rateLimitIds: { production: "x", preview: "1002" } }, { workerName: "[[Worker name]]" });
    assert.ok(configProblems(template).length > 0);
  });
});

/** A configured site with the editor on and every value set. */
function withEditor(editor = {}, contact = {}, domain = {}) {
  return {
    ...config(contact, domain),
    editor: {
      enabled: true,
      ownerEmails: ["owner@example.test"],
      access: { teamDomain: "example-team", aud: "abc123" },
      github: { owner: "example-org", repo: "example-site", appId: "12345", installationId: "67890", botLogin: "example-bot[bot]" },
      workersSubdomain: "example-sub",
      dailyChangeLimit: 10,
      rateLimitId: "2003",
      kv: { oauth: "a".repeat(32), editor: "b".repeat(32) },
      ignoredChecks: ["change-report"],
      ...editor,
    },
  };
}

describe("wranglerText: editor bindings", () => {
  test("a disabled or missing editor adds no editor bindings", () => {
    for (const c of [config(), { ...config(), editor: { enabled: false } }]) {
      const text = wranglerText(c);
      assert.match(text, /"main": "\.\/worker\/index\.ts"/);
      assert.match(text, /"binding": "ASSETS"/);
      assert.match(text, /"run_worker_first": \["\/api\/\*"\]/);
      assert.doesNotMatch(text, /OAUTH_KV|EDITOR_KV|EDITOR_RATE_LIMIT|GITHUB_APP_PRIVATE_KEY|\/mcp|\/owner/);
    }
  });

  test("section pieces are never served from the public side: the Worker runs first for /_sections/* only with the editor on", () => {
    assert.ok(EDITOR_PATHS.includes("/_sections/*"));
    assert.match(wranglerText(withEditor()), /"run_worker_first": \[[^\]]*"\/_sections\/\*"/);
    assert.doesNotMatch(wranglerText(config()), /_sections/);
  });

  test("the owner's files are never served from the public side: the Worker runs first for /_owner/* only with the editor on", () => {
    assert.ok(EDITOR_PATHS.includes("/_owner/*"));
    assert.match(wranglerText(withEditor()), /"run_worker_first": \[[^\]]*"\/_owner\/\*"/);
    assert.doesNotMatch(wranglerText(config()), /_owner/);
  });

  test("an enabled editor adds its paths, both KV namespaces, the rate limit and the secret", () => {
    const text = wranglerText(withEditor());
    for (const path of EDITOR_PATHS) assert.ok(text.includes(`"${path}"`), path);
    assert.match(text, /"binding": "OAUTH_KV", "id": "a{32}"/);
    assert.match(text, /"binding": "EDITOR_KV", "id": "b{32}"/);
    assert.match(text, /"name": "EDITOR_RATE_LIMIT", "namespace_id": "2003", "simple": \{ "limit": 30, "period": 60 \}/);
    assert.match(text, /"GITHUB_APP_PRIVATE_KEY"/);
  });

  test("previews get none of the editor bindings", () => {
    const text = wranglerText(withEditor());
    const previews = text.slice(text.indexOf('"previews"'));
    assert.doesNotMatch(previews, /OAUTH_KV|EDITOR_KV|EDITOR_RATE_LIMIT|GITHUB_APP_PRIVATE_KEY|\/mcp/);
    assert.match(previews, /CONTACT_RATE_LIMIT/);
  });

  test("the generated text with the editor on is valid JSON once comments are removed", () => {
    const text = wranglerText(withEditor());
    const parsed = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
    assert.equal(parsed.assets.run_worker_first.length, 1 + EDITOR_PATHS.length);
    assert.equal(parsed.kv_namespaces.length, 2);
    assert.equal(parsed.ratelimits.length, 2);
  });
});

describe("configProblems: editor", () => {
  test("a disabled editor is not checked", () => {
    assert.deepEqual(configProblems({ ...config(), editor: { enabled: false, ownerEmails: [] } }), []);
  });

  test("a fully set editor has no problems", () => {
    assert.deepEqual(configProblems(withEditor()), []);
  });

  test("each missing value fails with a plain message naming it", () => {
    const cases = [
      [{ ownerEmails: [] }, /editor\.ownerEmails needs at least one owner email/],
      [{ ownerEmails: ["not-an-email"] }, /editor\.ownerEmails has a value that is not an email/],
      [{ access: { teamDomain: null, aud: "x" } }, /editor\.access\.teamDomain/],
      [{ access: { teamDomain: "Team.cloudflareaccess.com", aud: "x" } }, /editor\.access\.teamDomain/],
      [{ access: { teamDomain: "team", aud: null } }, /editor\.access\.aud/],
      [{ github: { owner: null, repo: "r", appId: "1", installationId: "2", botLogin: "b" } }, /editor\.github\.owner/],
      [{ github: { owner: "o", repo: null, appId: "1", installationId: "2", botLogin: "b" } }, /editor\.github\.repo/],
      [{ github: { owner: "o", repo: "r", appId: "abc", installationId: "2", botLogin: "b" } }, /editor\.github\.appId/],
      [{ github: { owner: "o", repo: "r", appId: "1", installationId: null, botLogin: "b" } }, /editor\.github\.installationId/],
      [{ github: { owner: "o", repo: "r", appId: "1", installationId: "2", botLogin: null } }, /editor\.github\.botLogin/],
      [{ workersSubdomain: null }, /editor\.workersSubdomain/],
      [{ kv: { oauth: null, editor: "b".repeat(32) } }, /editor\.kv\.oauth/],
      [{ kv: { oauth: "a".repeat(32), editor: "short" } }, /editor\.kv\.editor/],
      [{ dailyChangeLimit: 0 }, /editor\.dailyChangeLimit/],
      [{ rateLimitId: 2003 }, /editor\.rateLimitId must be a whole number/],
    ];
    for (const [override, pattern] of cases) {
      const problems = configProblems(withEditor(override));
      assert.equal(problems.length, 1, `${JSON.stringify(override)} gave ${JSON.stringify(problems)}`);
      assert.match(problems[0], pattern);
    }
  });

  test("the editor rate-limit id may not equal a contact id", () => {
    for (const rateLimitId of ["2001", "2002"]) {
      assert.ok(configProblems(withEditor({ rateLimitId })).some((p) => /same as a contact form id/.test(p)), rateLimitId);
    }
  });

  test("a configured site may not use the template's 1003, the template itself may", () => {
    assert.ok(configProblems(withEditor({ rateLimitId: "1003" })).some((p) => /template's own id/.test(p)));
    const template = withEditor({ rateLimitId: "1003" }, { rateLimitIds: { production: "1001", preview: "1002" } }, { workerName: "[[Worker name]]" });
    assert.deepEqual(configProblems(template), []);
  });
});

/** A site with the editor on and uploads set the way the template's defaults are, but enabled. */
function withUploads(uploads = {}, editor = {}) {
  return withEditor({
    uploads: {
      enabled: true,
      bucket: "example-site-uploads",
      maxPhotoBytes: 20_000_000,
      maxPdfBytes: 10_000_000,
      maxTotalBytes: 200_000_000,
      maxPerDay: 50,
      expireDays: 30,
      types: ["jpeg", "png", "webp", "heic", "pdf"],
      ...uploads,
    },
    ...editor,
  });
}

describe("configProblems: editor.uploads", () => {
  test("nothing is checked while the uploads block is missing", () => {
    assert.deepEqual(configProblems(withEditor()), []);
    assert.deepEqual(configProblems({ ...config(), editor: { enabled: false } }), []);
  });

  test("a complete enabled block has no problems", () => {
    assert.deepEqual(configProblems(withUploads()), []);
  });

  test("a disabled block with a null bucket and default numbers has no problems", () => {
    assert.deepEqual(configProblems(withUploads({ enabled: false, bucket: null })), []);
  });

  test("each bad value fails with a plain message naming it", () => {
    const cases = [
      [{ maxPhotoBytes: 0 }, /editor\.uploads\.maxPhotoBytes must be a whole number of at least 1/],
      [{ maxPhotoBytes: 1.5 }, /editor\.uploads\.maxPhotoBytes must be a whole number/],
      [{ maxPhotoBytes: "20000000" }, /editor\.uploads\.maxPhotoBytes must be a whole number/],
      [{ maxPhotoBytes: 20_000_001 }, /editor\.uploads\.maxPhotoBytes is over the 20000000-byte limit/],
      [{ maxPdfBytes: 10_000_001 }, /editor\.uploads\.maxPdfBytes is over the 10000000-byte limit/],
      [{ maxPdfBytes: -5 }, /editor\.uploads\.maxPdfBytes must be a whole number/],
      [{ maxTotalBytes: 0 }, /editor\.uploads\.maxTotalBytes must be a whole number/],
      [{ maxPerDay: 0 }, /editor\.uploads\.maxPerDay must be a whole number/],
      [{ expireDays: 0 }, /editor\.uploads\.expireDays must be a whole number from 1 to 90/],
      [{ expireDays: 91 }, /editor\.uploads\.expireDays must be a whole number from 1 to 90/],
      [{ expireDays: 2.5 }, /editor\.uploads\.expireDays must be a whole number from 1 to 90/],
      [{ types: [] }, /editor\.uploads\.types needs at least one of/],
      [{ types: "jpeg" }, /editor\.uploads\.types needs at least one of/],
      [{ types: ["jpeg", "gif"] }, /editor\.uploads\.types has "gif"/],
      [{ types: ["jpeg", "jpeg"] }, /editor\.uploads\.types lists "jpeg" more than once/],
    ];
    for (const [override, pattern] of cases) {
      const problems = configProblems(withUploads(override));
      assert.equal(problems.length, 1, `${JSON.stringify(override)} gave ${JSON.stringify(problems)}`);
      assert.match(problems[0], pattern);
    }
  });

  test("the numbers are checked even while uploads are disabled", () => {
    assert.ok(configProblems(withUploads({ enabled: false, bucket: null, expireDays: 400 })).some((p) => /expireDays/.test(p)));
  });

  test("the limits at their caps are fine", () => {
    assert.deepEqual(configProblems(withUploads({ maxPhotoBytes: 20_000_000, maxPdfBytes: 10_000_000, expireDays: 90 })), []);
    assert.deepEqual(configProblems(withUploads({ expireDays: 1, types: ["pdf"] })), []);
  });

  test("enabled uploads need the editor to be enabled", () => {
    const c = withUploads({}, { enabled: false });
    const problems = configProblems(c);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /editor\.uploads\.enabled is true, but editor\.enabled is not/);
  });

  test("enabled uploads need a valid R2 bucket name", () => {
    for (const bucket of [null, "", "ab", "a".repeat(64), "Example-Uploads", "-example", "example-", "exa_mple", "[[Bucket]]", 7]) {
      const problems = configProblems(withUploads({ bucket }));
      assert.equal(problems.length, 1, `expected one problem for ${JSON.stringify(bucket)}`);
      assert.match(problems[0], /editor\.uploads\.bucket must be an R2 bucket name/);
    }
    for (const bucket of ["abc", "a".repeat(63), "site-uploads-2"]) {
      assert.deepEqual(configProblems(withUploads({ bucket })), [], bucket);
    }
  });

  test("a disabled block does not need a bucket", () => {
    assert.deepEqual(configProblems(withUploads({ enabled: false, bucket: null })), []);
  });
});

describe("wranglerText: uploads bindings", () => {
  test("uploads on add the R2 bucket and the Images binding, each with a comment", () => {
    const text = wranglerText(withUploads());
    assert.match(text, /"r2_buckets": \[\{ "binding": "UPLOADS", "bucket_name": "example-site-uploads" \}\]/);
    assert.match(text, /"images": \{ "binding": "IMAGES" \}/);
    const parsed = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
    assert.deepEqual(parsed.r2_buckets, [{ binding: "UPLOADS", bucket_name: "example-site-uploads" }]);
    assert.deepEqual(parsed.images, { binding: "IMAGES" });
    const before = text.slice(0, text.indexOf('"r2_buckets"'));
    assert.match(before.trimEnd().split("\n").at(-1), /^\s*\/\/ /);
    const imagesBefore = text.slice(0, text.indexOf('"images"'));
    assert.match(imagesBefore.trimEnd().split("\n").at(-1), /^\s*\/\/ /);
  });

  test("previews get no uploads bindings", () => {
    const text = wranglerText(withUploads());
    assert.doesNotMatch(text.slice(text.indexOf('"previews"')), /UPLOADS|IMAGES/);
  });

  test("uploads off, uploads missing and editor off add no bindings", () => {
    for (const c of [withEditor(), withUploads({ enabled: false, bucket: null }), withUploads({}, { enabled: false }), config()]) {
      assert.doesNotMatch(wranglerText(c), /r2_buckets|UPLOADS|IMAGES/);
    }
  });

  test("uploads off generates the same text as no uploads block at all", () => {
    assert.equal(wranglerText(withUploads({ enabled: false, bucket: null })), wranglerText(withEditor()));
  });
});

describe("forms caps", () => {
  const withForms = (forms) => ({ ...config(), forms });
  test("the template's caps pass, and a site without the block is not checked", () => {
    assert.deepEqual(configProblems(withForms({ maxForms: 10, maxFields: 12, maxAnswerChars: 8000, maxBodyBytes: 32768 })), []);
    assert.deepEqual(configProblems(config()), []);
  });
  test("each cap must be a whole number of at least 1, and no other key is allowed", () => {
    const problems = configProblems(withForms({ maxForms: 0, maxFields: 1.5, maxAnswerChars: "8000", maxBodyBytes: 100, extra: 1 }));
    assert.equal(problems.length, 4);
    assert.ok(problems.some((line) => line.includes("forms.maxForms")));
    assert.ok(problems.some((line) => line.includes("forms.maxFields")));
    assert.ok(problems.some((line) => line.includes("forms.maxAnswerChars")));
    assert.ok(problems.some((line) => line.includes("forms.extra is not a form setting")));
  });
});

describe("configProblems: reports", () => {
  test("null and missing are fine; good values pass", () => {
    assert.deepEqual(configProblems({ ...config(), reports: { ga4PropertyId: null, searchConsoleSite: null } }), []);
    assert.deepEqual(configProblems({ ...config(), reports: { ga4PropertyId: "123456789", searchConsoleSite: "sc-domain:example.com" } }), []);
    assert.deepEqual(configProblems({ ...config(), reports: { ga4PropertyId: "123456789", searchConsoleSite: "https://www.example.com/" } }), []);
  });
  test("a measurement id, a number, or a site without the slash fails", () => {
    const problems = configProblems({ ...config(), reports: { ga4PropertyId: "G-ABC123DEF4", searchConsoleSite: "https://www.example.com" } });
    assert.equal(problems.length, 2);
    assert.match(problems[0], /reports\.ga4PropertyId/);
    assert.match(problems[1], /reports\.searchConsoleSite/);
    assert.equal(configProblems({ ...config(), reports: { ga4PropertyId: 123456789, searchConsoleSite: "example.com" } }).length, 2);
  });
});

describe("configProblems: tracking", () => {
  const none = { ga4MeasurementId: null, googleAds: { id: null, leadLabel: null, purchaseLabel: null }, metaPixelId: null };

  test("a site with no tracking group, or all IDs null, has no tracking problems", () => {
    assert.deepEqual(configProblems(config()), []);
    assert.deepEqual(configProblems({ ...config(), tracking: none }), []);
  });

  test("a bad ID fails the check, even when another part of the config is also wrong", () => {
    const tracking = { ...none, ga4MeasurementId: "UA-1", metaPixelId: "[[PIXEL]]" };
    const problems = configProblems({ ...config(), tracking });
    assert.equal(problems.length, 2);
    assert.match(problems[0], /tracking\.ga4MeasurementId must be null or a GA4 measurement ID/);
    assert.match(problems[1], /tracking\.metaPixelId must be null or a Meta Pixel ID/);
    const broken = { ...config(), contact: { ...config().contact, rateLimitIds: undefined }, tracking };
    assert.equal(configProblems(broken).length, 3);
  });

  test("a conversion label without the Ads id fails the check", () => {
    const tracking = { ...none, googleAds: { id: null, leadLabel: "LeadLabel1", purchaseLabel: null } };
    assert.match(configProblems({ ...config(), tracking }).join("\n"), /tracking\.googleAds\.id must be set when a conversion label is set/);
  });
});
