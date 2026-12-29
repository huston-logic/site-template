import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ALL_MARKS, INLINE_MARKS, isStructured, markProblems, plainText, richBlocks, safeAddress, tokenize, visibleLength, type Token } from "./marks.ts";

const text = (value: string): Token => ({ kind: "text", value });
const all = (value: string) => tokenize(value, ALL_MARKS);
const link = (href: string, ...children: Token[]): Token => ({ kind: "link", href, children });
const noCheck = () => null;

describe("the inline marks", () => {
  it("reads each mark by itself, whatever was read before it, and gives plain words back as they are", () => {
    for (let twice = 0; twice < 2; twice += 1) {
      assert.deepEqual(all("**b**"), [{ kind: "bold", value: "b" }]);
      assert.deepEqual(all("*c*"), [{ kind: "italic", value: "c" }]);
      assert.deepEqual(all("==d=="), [{ kind: "accent", value: "d" }]);
      assert.deepEqual(all("[e](/about)"), [link("/about", text("e"))]);
      assert.deepEqual(all("[[f]]"), [{ kind: "placeholder", value: "[[f]]" }]);
      assert.deepEqual(all("Open at 9, closed (mostly) on Sundays."), [text("Open at 9, closed (mostly) on Sundays.")]);
      assert.deepEqual(all(""), []);
      assert.deepEqual(tokenize("**b** *c*", ["bold"]), [{ kind: "bold", value: "b" }, text(" *c*")]);
    }
  });

  it("reads bold, italic, accent and a link", () => {
    assert.deepEqual(all("a **b** *c* ==d== [e](/about)"), [
      text("a "),
      { kind: "bold", value: "b" },
      text(" "),
      { kind: "italic", value: "c" },
      text(" "),
      { kind: "accent", value: "d" },
      text(" "),
      link("/about", text("e")),
    ]);
  });

  it("allows bold and italic inside a link's words, and brackets", () => {
    assert.deepEqual(all("[**a** and *b* [1]](https://example.com/x_(y))"), [
      link("https://example.com/x_(y)", { kind: "bold", value: "a" }, text(" and "), { kind: "italic", value: "b" }, text(" [1]")),
    ]);
  });

  it("does not nest other marks", () => {
    assert.deepEqual(all("**a *b* c**"), [text("**a "), { kind: "italic", value: "b" }, text(" c**")]);
    assert.deepEqual(all("==a **b**==").filter((token) => token.kind === "accent"), [{ kind: "accent", value: "a **b**" }]);
    assert.deepEqual(all("[==a==](/x)"), [link("/x", text("==a=="))]);
  });

  it("leaves unpaired and unknown marks as words", () => {
    for (const plain of ["a ** b", "**bold", "5*3*2", "2 * 3 * 4", "Terms apply* see *note", "price* and tax*", "a == b == c", "x === y", "==", "[words] (/a)", "[words](/a b)", "[](/a)", "~~gone~~", "__under__", "a * b", "f(*args, **kwargs)"]) {
      assert.deepEqual(all(plain), [text(plain)], plain);
    }
  });

  it("italic and accent may sit inside a word, but not between digits", () => {
    assert.deepEqual(all("un*believ*able"), [text("un"), { kind: "italic", value: "believ" }, text("able")]);
    assert.deepEqual(all("5*x*2"), [text("5"), { kind: "italic", value: "x" }, text("2")]);
  });

  it("a footnote's star after a word and before a comma or full stop opens nothing", () => {
    for (const plain of ["Free quote*, free visit*", "$20*, see note*", "Free quote*. Free visit*", "(terms*) apply*"]) assert.deepEqual(all(plain), [text(plain)], plain);
    assert.deepEqual(all("Free quote*, *free* visit"), [text("Free quote*, "), { kind: "italic", value: "free" }, text(" visit")]);
    assert.deepEqual(markProblems("Free quote*, free visit*", ["bold"], () => null), []);
  });

  it("keeps placeholders, which win over a link", () => {
    assert.deepEqual(all("a [[Name]] b"), [text("a "), { kind: "placeholder", value: "[[Name]]" }, text(" b")]);
    assert.deepEqual(all("[[Name]](/about)"), [{ kind: "placeholder", value: "[[Name]]" }, text("(/about)")]);
    assert.deepEqual(all("[Call [[name]]](/x)"), [text("[Call "), { kind: "placeholder", value: "[[name]]" }, text("](/x)")]);
    assert.deepEqual(all("**a [[x]] b**"), [{ kind: "bold", value: "a [[x]] b" }]);
  });

  it("draws only what is allowed", () => {
    assert.deepEqual(tokenize("**a** *b* ==c== [d](/e)\n- f", ["bold"]), [{ kind: "bold", value: "a" }, text(" *b* ==c== [d](/e)\n- f")]);
    assert.deepEqual(tokenize("**a**", []), [text("**a**")]);
    assert.deepEqual(tokenize("", ALL_MARKS), []);
  });
});

describe("addresses", () => {
  const good = ["/", "/about", "/services/a#b", "/files/x.pdf", "https://example.com", "HTTPS://example.com/a?b=c#d", "mailto:a@example.com", "tel:+1(555)010-0199", "@booking", "/?try-it"];
  const bad = [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,x",
    "vbscript:x",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "http://example.com",
    "https://",
    "https://user:pass@example.com",
    "https://example.com\\@evil.example",
    "https:evil.example",
    "about",
    "#x",
    "/a\u0000b",
    "/a b",
    "ftp://example.com",
    "mailto:a",
    "tel:ab",
    `/${"a".repeat(300)}`,
  ];
  it("allows the shapes a button's link allows", () => {
    for (const href of good) assert.equal(safeAddress(href), true, href);
  });
  it("refuses a script, data, protocol-relative, insecure or malformed address", () => {
    for (const href of bad) assert.equal(safeAddress(href), false, href);
  });
  it("draws a link with a hostile address as plain words", () => {
    for (const href of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "/\\evil.example", "http://example.com"]) {
      const written = `[click](${href})`;
      assert.deepEqual(all(written), [text(written)], written);
    }
  });
});

describe("long text: new lines and lists", () => {
  it("reads new lines and a run of dash lines as one list", () => {
    assert.deepEqual(all("One\nTwo\n- **a**\n- b\nThree"), [
      text("One"),
      { kind: "break" },
      text("Two"),
      { kind: "list", items: [[{ kind: "bold", value: "a" }], [text("b")]] },
      text("Three"),
    ]);
  });

  it("splits into paragraphs and lists", () => {
    const blocks = richBlocks(all("a\nb\n\nc\n- d\n- e\n\nf"));
    assert.deepEqual(blocks, [
      { kind: "p", tokens: [text("a"), { kind: "break" }, text("b")] },
      { kind: "p", tokens: [text("c")] },
      { kind: "list", items: [[text("d")], [text("e")]] },
      { kind: "p", tokens: [text("f")] },
    ]);
  });

  it("is structured only with a list or a blank line", () => {
    assert.equal(isStructured("a\nb"), false);
    assert.equal(isStructured("a - b"), false);
    assert.equal(isStructured("a\n\nb"), true);
    assert.equal(isStructured("- a"), true);
    assert.equal(isStructured("-5 degrees"), false);
  });
});

describe("what a visitor reads", () => {
  it("is the words without the marks or a link's address", () => {
    assert.equal(plainText("**a** *b* ==c== [**d** e](https://example.com/long) [[x]]\n- f\n- g"), "a b c d e [[x]]\nf\ng");
    assert.equal(plainText("5*3*2 a ** b"), "5*3*2 a ** b");
    assert.equal(plainText("- a", INLINE_MARKS), "- a");
  });
  it("is what a limit counts", () => {
    assert.equal(visibleLength("**ab** [cd](https://example.com/very/long/address)"), 5);
    assert.equal(visibleLength("- ab\n- cd"), 5);
    assert.equal(visibleLength("**ab**", []), 6);
  });
  it("round trips plain words", () => {
    for (const words of ["Plain words.", "A price: $5 - $10", "[[Placeholder]]"]) assert.equal(plainText(words), words);
    assert.equal(plainText(plainText("**a** *b*")), "a b");
  });
});

describe("what a field refuses", () => {
  const problems = (value: string, allowed: Parameters<typeof markProblems>[1]) => markProblems(value, allowed, noCheck);
  it("says each mark the field does not allow, in the owner's words", () => {
    assert.deepEqual(problems("**a**", []), ["This line can't hold bold words. Use plain words here."]);
    assert.deepEqual(problems("*a*", ["bold"]), ["This line can't hold italic words. Use plain words here."]);
    assert.deepEqual(problems("==a==", ["bold", "italic"]), ["This line can't hold accent words. Use plain words here."]);
    assert.deepEqual(problems("[a](/b)", ["bold", "italic"]), ["This line can't hold a link. Use plain words here."]);
    assert.deepEqual(problems("a\nb", ["bold", "italic"]), ["This line can't hold a new line. Keep it to one line."]);
    assert.deepEqual(problems("- a", ["bold"]), []);
  });
  it("accepts what is allowed, with a list in a long text", () => {
    assert.deepEqual(problems("**a** *b* [c](/d)\n- [**e**](/f)", ["bold", "italic", "link", "list", "newline"]), []);
    assert.deepEqual(problems("**a** ==b==", ["bold", "accent"]), []);
  });
  it("finds a mark inside a link's words", () => {
    assert.deepEqual(problems("[**a**](/b)", ["link"]), ["This line can't hold bold words. Use plain words here."]);
  });
  it("refuses a link it cannot use, hostile or half written", () => {
    for (const value of ["[a](javascript:alert(1))", "[a](data:text/html,x)", "[a](//evil.example)", "[a](/b c)", "[](/b)", "**[a](javascript:x)**", "*[a](data:x)*"]) {
      assert.equal(markProblems(value, ALL_MARKS, noCheck).some((line) => line.startsWith("That link can't be used")), true, value);
    }
  });
  it("adds what the site's own link check says", () => {
    assert.deepEqual(markProblems("[a](/gone)", ["link"], () => "points to /gone, which is not a page on this site"), ['That link can\'t be used: "/gone" points to /gone, which is not a page on this site.']);
  });
});
