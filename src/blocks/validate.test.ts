import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTACT_PATH, REQUIRED_LIVE, RESERVED_PATHS, THANKS_PATH } from "./schema.ts";
import type { Fields } from "./schema.ts";
import { validateFields, validatePages, validateRegistry } from "./validate.ts";
import type { Context } from "./validate.ts";
import type { AnyBlockDefinition } from "./schema.ts";

const repo = { imageExists: () => true, fileExists: () => true };
const ctx: Context = { repo, pages: null };
const archivedCtx: Context = {
  repo,
  pages: new Map([
    ["/old", { status: "archived", anchors: new Set<string>() }],
    ["/contact", { status: "live", anchors: new Set<string>() }],
  ]),
};
const SPOTIFY = "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk";

const run = (fields: Fields, value: unknown, c: Context = ctx) => validateFields(fields, value, "item.json", c);
const has = (problems: string[], text: string) => assert.ok(problems.some((p) => p.includes(text)), `${text} in ${JSON.stringify(problems)}`);

describe("date field", () => {
  const fields: Fields = { when: { kind: "date", label: "Date" } };
  it("takes a real YYYY-MM-DD date", () => {
    assert.deepEqual(run(fields, { when: "2026-02-28" }), []);
    assert.deepEqual(run(fields, { when: "2028-02-29" }), []);
  });
  it("refuses other shapes and dates that do not exist", () => {
    for (const bad of ["2026-2-3", "2026-02-30", "2026-13-01", "Feb 3 2026", "2026-02-03T10:00:00Z", 20260203, null]) {
      has(run(fields, { when: bad }), "when");
    }
    has(run(fields, { when: "2027-02-29" }), "not a real date");
  });
});

describe("number field", () => {
  const fields: Fields = { order: { kind: "number", label: "Order", min: 0, max: 999 } };
  it("takes whole numbers from min to max", () => {
    for (const ok of [0, 5, 999]) assert.deepEqual(run(fields, { order: ok }), []);
  });
  it("refuses fractions, out-of-range values, text and NaN", () => {
    for (const bad of [-1, 1000, 1.5, "5", Number.NaN, Infinity]) has(run(fields, { order: bad }), "order");
    has(run(fields, { order: 1000 }), "at most 999");
    has(run(fields, { order: -1 }), "at least 0");
    has(run(fields, { order: 1.5 }), "whole number");
  });
});

describe("audio field", () => {
  const fields: Fields = { url: { kind: "audio", label: "Episode" } };
  it("takes an allowed episode address", () => {
    assert.deepEqual(run(fields, { url: SPOTIFY }), []);
  });
  it("refuses a show, another site and non-text, naming the allowed sites", () => {
    has(run(fields, { url: "https://open.spotify.com/show/4rOoJ6Egrf8K2IrywzwOMk" }), "Spotify");
    has(run(fields, { url: "https://example.com/a.mp3" }), "Apple Podcasts");
    has(run(fields, { url: 5 }), "must be");
  });
});

describe("body field", () => {
  const fields: Fields = { body: { kind: "body", label: "Body", maxParts: 200, maxChars: 40000 } };
  const para = (text: unknown) => ({ type: "paragraph", text });
  const body = (parts: unknown, c: Context = ctx) => run(fields, { body: parts }, c);

  it("takes every part type", () => {
    assert.deepEqual(
      body([
        { type: "heading", level: 2, text: "A heading" },
        { type: "heading", level: 3, text: "A smaller heading" },
        para("Plain **bold** text and [[a placeholder]]."),
        para(["See ", { text: "the contact page", href: "/contact" }, " or ", { text: "our site", href: "https://example.com/a" }, "."]),
        { type: "list", style: "bullet", items: ["One", ["Two with ", { text: "a link", href: "/contact" }]] },
        { type: "list", style: "number", items: ["First"] },
        { type: "quote", text: "A quote", source: "Someone" },
        { type: "quote", text: "A quote without a source" },
        { type: "photo", image: { src: "/images/examples/window-light.jpg", alt: "Light through a window" }, caption: "A caption" },
        { type: "photo", image: { src: "/images/examples/window-light.jpg", alt: "Light through a window", focus: "top" } },
      ]),
      [],
    );
  });

  it("refuses a body that is not a list, is empty, or has too many parts", () => {
    has(body("text"), "must be a list");
    has(body([]), "at least one part");
    has(body(Array.from({ length: 201 }, () => para("x"))), "at most 200");
  });

  it("refuses more than 40,000 characters in all", () => {
    const parts = Array.from({ length: 8 }, () => para("a".repeat(5000)));
    assert.deepEqual(body(parts), []);
    has(body([...parts, para("b")]), "40,000");
  });

  it("keeps the thanks page one fixed address after the contact page, reserved and linkable without a section", () => {
    assert.equal(THANKS_PATH, `${CONTACT_PATH}/thanks`);
    assert.ok(REQUIRED_LIVE.includes(CONTACT_PATH));
    assert.ok(RESERVED_PATHS.includes(THANKS_PATH));
    const withPages: Context = { repo, pages: new Map([["/contact", { status: "live", anchors: new Set<string>() }]]) };
    assert.deepEqual(body([para([{ text: "x", href: THANKS_PATH }])], withPages), []);
    has(body([para([{ text: "x", href: `${THANKS_PATH}#top` }])], withPages), "thanks page");
  });

  it("refuses a javascript: link, a data: link and an http: link", () => {
    has(body([para([{ text: "x", href: "javascript:alert(1)" }])]), "javascript");
    has(body([para([{ text: "x", href: "data:text/html,hi" }])]), "data");
    has(body([para([{ text: "x", href: "http://example.com" }])]), "http");
  });

  it("allows <page path>?try-it, judged like the page path, and nothing else after the path", () => {
    const withPages: Context = { repo, pages: new Map([["/", { status: "live", anchors: new Set(["top"]) }], ["/contact", { status: "live", anchors: new Set<string>() }]]) };
    for (const href of ["/?try-it", "/contact?try-it"]) assert.deepEqual(body([para([{ text: "x", href }])], withPages), [], href);
    has(body([para([{ text: "x", href: "/missing?try-it" }])], withPages), "not a page on this site");
    has(body([para([{ text: "x", href: "/contact?try-it#top" }])], withPages), "not a page address");
    for (const href of ["/?try-it=headline", "/contact?try-it=style", "/?try-it=sample"]) assert.deepEqual(body([para([{ text: "x", href }])], withPages), [], href);
    for (const href of ["/?try-it=other", "/?try-it=", "/?try-it=headline&x=1", "/?try-it=headline#top"]) has(body([para([{ text: "x", href }])], withPages), "not a page address");
    has(body([para([{ text: "x", href: "/contact#top?try-it" }])], withPages), "not lowercase");
    has(body([para([{ text: "x", href: "/contact?try-it=1" }])], withPages), "not a page address");
    has(body([para([{ text: "x", href: "/contact?other" }])], withPages), "not a page address");
    has(body([para([{ text: "x", href: "/Contact?try-it" }])], withPages), "not a page address");
  });

  it("refuses a link to an archived page", () => {
    has(body([para([{ text: "x", href: "/old" }])], archivedCtx), "archived");
    assert.deepEqual(body([para([{ text: "x", href: "/contact" }])], archivedCtx), []);
  });

  it("refuses an inline link object with an extra key, a missing key or an empty text", () => {
    has(body([para([{ text: "x", href: "/contact", target: "_blank" }])]), "not a field");
    has(body([para([{ text: "x" }])]), "href");
    has(body([para([{ text: "", href: "/contact" }])]), "empty");
  });

  it("refuses an unknown part type, an unknown key and a bad level or style", () => {
    has(body([{ type: "html", text: "<b>x</b>" }]), "not a body part");
    has(body([{ type: "heading", level: 4, text: "x" }]), "level");
    has(body([{ type: "heading", level: 2, text: "x", id: "a" }]), "not a field");
    has(body([{ type: "list", style: "roman", items: ["x"] }]), "style");
    has(body(["just text"]), "must be an object");
  });

  it("refuses a list with no items or more than 30", () => {
    has(body([{ type: "list", style: "bullet", items: [] }]), "at least 1");
    has(body([{ type: "list", style: "bullet", items: Array.from({ length: 31 }, () => "x") }]), "at most 30");
  });

  it("refuses HTML, markdown links and line breaks in text", () => {
    has(body([para("<script>alert(1)</script>")]), "HTML tag");
    has(body([para("[x](https://example.com)")]), "markdown link");
    has(body([para("two\nlines")]), "control character");
    has(body([{ type: "heading", level: 2, text: "<b>x</b>" }]), "HTML tag");
  });

  it("judges a photo like any image: real alt text and a file under /images/", () => {
    has(body([{ type: "photo", image: { src: "/images/a.jpg", alt: "photo" } }]), "says nothing");
    has(body([{ type: "photo", image: { src: "/x/a.svg", alt: "A real description" } }]), "not an image");
    has(body([{ type: "photo", image: { src: "/images/a.jpg" } }]), "alt");
  });
});

const hero = (onlyOn?: string): AnyBlockDefinition => ({
  type: "latest",
  title: "Latest",
  description: "A list.",
  source: "library",
  fields: { heading: { kind: "text", label: "Heading", max: 40 } },
  buttons: { none: "A test block: it takes no row." },
  variants: [{ name: "a", description: "a" }],
  placement: { position: "any", maxPerPage: 1, rhythm: "section", ...(onlyOn === undefined ? {} : { onlyOn }) },
  motion: { entrance: "default" },
  example: { heading: "x" },
});
const first: AnyBlockDefinition = { ...hero(), type: "first", placement: { position: "first", maxPerPage: 1, rhythm: "hero" } };
const page = (path: string, file: string, type: string) => ({
  file,
  data: { path, title: `t ${path}`, description: `d ${path}`, status: "live", blocks: type === "first" ? [{ type, content: { heading: "x" } }] : [{ type: "first", content: { heading: "x" } }, { type, content: { heading: "x" } }] },
});

describe("placement.onlyOn", () => {
  it("allows the block on its page and refuses it elsewhere", () => {
    const registry = [first, hero("/blog")];
    const files = [page("/", "home.json", "first"), page("/contact", "contact.json", "first"), page("/blog", "blog.json", "latest")];
    assert.deepEqual(validatePages(files, registry, repo), []);
    const bad = validatePages([page("/", "home.json", "latest"), page("/contact", "contact.json", "first")], registry, repo);
    assert.ok(bad.some((p) => p.includes("home.json, block 2 (latest)") && p.includes("/blog")), JSON.stringify(bad));
  });

  it("the registry check refuses an onlyOn that is not a path, and a collection that is not a kind", () => {
    assert.deepEqual(validateRegistry([first, hero("/blog")]), []);
    assert.ok(validateRegistry([first, hero("blog")]).some((p) => p.includes("onlyOn")));
    const bad = { ...hero(), collection: "recipes" } as unknown as AnyBlockDefinition;
    assert.ok(validateRegistry([first, bad]).some((p) => p.includes("collection")));
    assert.deepEqual(validateRegistry([first, { ...hero(), collection: "posts" }]), []);
  });
});

describe("a hidden section", () => {
  const registry = [first, { ...hero(), placement: { position: "any" as const, maxPerPage: 2, rhythm: "section" as const } }];
  const withHidden = (hidden: unknown) => ({
    file: "home.json",
    data: { path: "/", title: "t", description: "d", status: "live", blocks: [{ type: "first", content: { heading: "x" } }, { type: "latest", hidden, content: { heading: "x" } }] },
  });
  const contact = page("/contact", "contact.json", "first");
  it("takes hidden: true, and refuses any other value", () => {
    assert.deepEqual(validatePages([withHidden(true), contact], registry, repo), []);
    assert.ok(validatePages([withHidden("yes"), contact], registry, repo).some((p) => p.includes('"hidden" must be true')));
    assert.ok(validatePages([withHidden(false), contact], registry, repo).some((p) => p.includes('"hidden" must be true')));
  });
});

describe("marks in a block's words", () => {
  const fields: Fields = {
    heading: { kind: "text", label: "Heading", max: 20 },
    line: { kind: "text", label: "Line", max: 20, required: false },
    long: { kind: "text", label: "Long", max: 40, format: "paragraph", required: false },
    price: { kind: "text", label: "Price", max: 10, format: "none", required: false },
    hidden: { kind: "text", label: "Hidden", max: 60, editInPlace: false, required: false },
  };
  const good = { heading: "Hi" };
  const of = (more: Record<string, string>) => run(fields, { ...good, ...more });

  it("takes each preset's own marks", () => {
    assert.deepEqual(of({ heading: "**A** ==b==", line: "**a** *b*", long: "**a** *b* [c](/about)\n- d\n- e\n\nf" }), []);
  });

  it("refuses a mark the field does not allow, in the owner's words", () => {
    has(of({ heading: "*a*" }), "This line can't hold italic words. Use plain words here.");
    has(of({ heading: "[a](/about)" }), "This line can't hold a link. Use plain words here.");
    has(of({ line: "==a==" }), "This line can't hold accent words. Use plain words here.");
    has(of({ line: "a\nb" }), "This line can't hold a new line. Keep it to one line.");
    has(of({ price: "**$5**" }), "This line can't hold bold words. Use plain words here.");
  });

  it("refuses a hostile or half-written address in a link", () => {
    for (const long of ["[a](javascript:alert(1))", "[a](data:text/html,x)", "[a](//evil.example)", "[a](http://example.com)", "[a](https://u:p@example.com)", "[](/about)", "[a](/a b)"]) {
      has(of({ long }), "That link can't be used");
    }
  });

  it("judges a link's address as a button's is, and its words as link text", () => {
    has(run(fields, { ...good, long: "[see this page](/old)" }, archivedCtx), "which is archived");
    has(of({ long: "[click here](/about)" }), "does not say where the link goes");
  });

  it("counts the letters a visitor reads, not the marks or an address", () => {
    assert.deepEqual(of({ heading: "**abcdefghij** ==abcdefgh==" }), []);
    assert.deepEqual(of({ long: `[our price list](https://example.com/${"a".repeat(200)})\n- **x**` }), []);
    has(of({ heading: "**abcdefghijklmnopqrstu**" }), "is 21 characters");
    has(of({ heading: "**  **" }), "is empty");
  });

  it("leaves text that is not words on the page as it is", () => {
    assert.deepEqual(of({ hidden: "/search?q=a*b*c==d==e" }), []);
    has(of({ hidden: "a\nb" }), "control character");
  });
});
