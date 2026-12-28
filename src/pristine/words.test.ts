import assert from "node:assert/strict";
import { test } from "node:test";
import { tidyWords, wordsWarnings } from "./words.ts";

const TIDY: [string, string][] = [
  // Already tidy: nothing changes.
  ["Things done well", "Things done well"],
  ["**Bold** words here", "**Bold** words here"],
  ["A **very** good day", "A **very** good day"],
  ["Call [[Phone number]] today", "Call [[Phone number]] today"],
  ["Open (Monday to Friday) only", "Open (Monday to Friday) only"],
  ["First line. Second line.", "First line. Second line."],
  ["", ""],
  ["Sad :( but true", "Sad :( but true"],
  ["1 ) is not a pair", "1 ) is not a pair"],
  // Line breaks and tabs become one space, never joining words.
  ["One\nTwo", "One Two"],
  ["One\r\nTwo", "One Two"],
  ["One\rTwo", "One Two"],
  ["One\n\n\nTwo", "One Two"],
  ["One\tTwo", "One Two"],
  ["One \n Two", "One Two"],
  ["One\u2028Two\u2029Three", "One Two Three"],
  ["One\vTwo\fThree\u0085Four", "One Two Three Four"],
  // Runs of spaces.
  ["One  two", "One two"],
  ["One      two   three", "One two three"],
  // Ends.
  ["  padded  ", "padded"],
  ["\n\nHeadline\n", "Headline"],
  ["\tHeadline\t", "Headline"],
  ["   ", ""],
  // Inside brackets.
  ["Open ( Monday )", "Open (Monday)"],
  ["Open (  Monday to Friday  ) only", "Open (Monday to Friday) only"],
  ["See [ this ] note", "See [this] note"],
  ["A { curly } one", "A {curly} one"],
  ["Nested ( one ( two ) )", "Nested (one (two))"],
  ["[[ Hero headline ]]", "[[Hero headline]]"],
  ["(\nwrapped\n)", "(wrapped)"],
  // The bold marks stay.
  ["**Bold**  and\n**more**", "**Bold** and **more**"],
  ["** spaced **", "** spaced **"],
  ["( **inside** )", "(**inside**)"],
];

test("tidyWords: a table of inputs", () => {
  assert.ok(TIDY.length >= 30);
  for (const [input, expected] of TIDY) assert.equal(tidyWords(input), expected, JSON.stringify(input));
});

test("tidyWords: a tidy value never changes again", () => {
  for (const [input] of TIDY) assert.equal(tidyWords(tidyWords(input)), tidyWords(input), JSON.stringify(input));
});

test("tidyWords leaves a space that does not break a line alone", () => {
  assert.equal(tidyWords("10\u00a0km"), "10\u00a0km");
});

const CAPS = "This is all capitals. It reads as shouting.";
const capsFix = (value: string) => [{ id: "caps", line: CAPS, fix: { label: "Use normal capitals", value } }];

test("all capitals: two words or more, 8 letters or more, no lower-case letter", () => {
  const table: [string, string][] = [
    ["SUMMER SALE NOW", "Summer sale now"],
    ["ABCD EFGH", "Abcd efgh"],
    ["WE ARE OPEN. COME IN! WHY NOT? JOIN US", "We are open. Come in! Why not? Join us"],
    ["**BIG** NEWS TODAY", "**Big** news today"],
    ["NEWS TODAY. **FREE** CAKE", "News today. **Free** cake"],
    ["**SALE TODAY.** COME ALONG", "**Sale today.** Come along"],
    ["OPEN 24 HOURS EVERY DAY", "Open 24 hours every day"],
    ["ÉTÉ À PARIS", "Été à paris"],
    ["SAVE ON [[Price of Thing]] TODAY", "Save on [[Price of Thing]] today"],
  ];
  for (const [input, value] of table) {
    const found = wordsWarnings(input, "Headline").filter((warning) => warning.id === "caps");
    assert.deepEqual(found, capsFix(value), input);
  }
});

test("no capitals warning for short words, one word, lower-case letters or no letters", () => {
  for (const text of ["SALE", "BIG SALE", "ABC DEFG", "CONGRATULATIONS", "Summer SALE NOW", "SUMMER SALE NOw", "12 34 56 78 90", "!!! ??? ... --- ***", "", "[[HERO HEADLINE TEXT]]", "营业时间 欢迎光临"]) {
    assert.deepEqual(wordsWarnings(text, "Headline").filter((warning) => warning.id === "caps"), [], text);
  }
});

test("a placeholder left in names its own words and offers no fix", () => {
  assert.deepEqual(wordsWarnings("[[Hero headline]]", "Headline"), [{ id: "placeholder", line: "This still says [[Hero headline]]." }]);
  assert.deepEqual(wordsWarnings("Call [[Phone]] or [[Email]]", "Button"), [{ id: "placeholder", line: "This still says [[Phone]]." }]);
  assert.deepEqual(wordsWarnings("An [unfinished] note", "Text"), []);
});

test("a price that is zero", () => {
  const line = "This price is still the example's. Type the real one.";
  for (const text of ["$00", "$0", "$0.00", "from $00", "From $0.00", "  $00  ", "**$00**", "$00 each", "from $00 per person", "\u20ac0", "0 \u20ac", "$000"]) assert.deepEqual(wordsWarnings(text, "Price"), [{ id: "zero-price", line }], text);
  for (const text of ["$10", "$100", "$0.50", "from $25", "Save $00 and more", "$0 down, then $40 a month", "$0 delivery", "00", "0 left", "Free"]) assert.deepEqual(wordsWarnings(text, "Price"), [], text);
});

test("quiet words warn of nothing", () => {
  assert.deepEqual(wordsWarnings("Things done well", "Headline"), []);
});

const fixOf = (text: string, keep: string[] = []): string | undefined => wordsWarnings(text, "Headline", keep).find((warning) => warning.id === "caps")?.fix?.value;

test("each line of a long text, a list's too, starts with a capital", () => {
  assert.equal(fixOf("- FREE QUOTES\n- FAST WORK\n\nCALL TODAY"), "- Free quotes\n- Fast work\n\nCall today");
  assert.equal(fixOf("OPEN DAILY.\n**COME IN** TODAY"), "Open daily.\n**Come in** today");
});

test("the fix keeps I as I, and leaves i.e. alone", () => {
  const table: [string, string][] = [
    ["WHAT I DO AND HOW I HELP", "What I do and how I help"],
    ["WHAT I DO FOR YOU", "What I do for you"],
    ["HERE I'M HAPPY, I'VE SAID I'LL HELP AND I'D STAY", "Here I'm happy, I've said I'll help and I'd stay"],
    ["SURE I’M OPEN LATE", "Sure I’m open late"],
    ["AM I OPEN? YES, SO AM I.", "Am I open? Yes, so am I."],
    ["ONE THING, I.E. BREAD", "One thing, i.e. bread"],
    ["ME AND **I** AGREE", "Me and **I** agree"],
    ["TIPI AND SKI TRIPS IN HAWAI'I", "Tipi and ski trips in hawai'i"],
  ];
  for (const [input, value] of table) assert.equal(fixOf(input), value, input);
});

test("the fix keeps the business's own name as the site writes it", () => {
  const table: [string, string[], string][] = [
    ["FRESH BREAD AT ACME TODAY", ["Acme"], "Fresh bread at Acme today"],
    ["ACME POTTERY IS OPEN", ["Acme Pottery"], "Acme Pottery is open"],
    ["COME SEE ACME POTTERY. ACME POTTERY LOVES YOU", ["Acme Pottery"], "Come see Acme Pottery. Acme Pottery loves you"],
    ["ebay SELLERS WELCOME", ["eBay"], ""],
    ["EBAY SELLERS WELCOME", ["eBay"], "eBay sellers welcome"],
    ["ANNA'S SHOP SELLS BANANAS", ["Ann"], "Anna's shop sells bananas"],
    ["VISIT ANN'S SHOP TODAY", ["Ann"], "Visit Ann's shop today"],
    ["SHOP AT A+B (LEEDS) TODAY", ["A+B (Leeds)"], "Shop at A+B (Leeds) today"],
    ["SHOP AT [[ACME]] TODAY NOW", ["Acme"], "Shop at [[ACME]] today now"],
    ["OPEN ALL DAY LONG", ["[[CLIENT_NAME]]", ""], "Open all day long"],
  ];
  for (const [input, keep, value] of table) assert.equal(fixOf(input, keep), value === "" ? undefined : value, input);
});

test("a name the site itself writes in capitals is not shouting", () => {
  assert.deepEqual(wordsWarnings("ACME POTTERY", "Headline", ["ACME POTTERY"]), []);
});

test("the capitals fix leaves a number's own letters alone: no capital straight after a digit", () => {
  for (const [typed, fixed] of [["1ST CHOICE PLUMBING", "1st choice plumbing"], ["24 HOUR EMERGENCY SERVICE", "24 hour emergency service"], ["OPEN LATE. 7 DAYS A WEEK", "Open late. 7 days a week"], ["(2ND FLOOR) RING THE BELL", "(2nd floor) ring the bell"]]) {
    assert.equal(wordsWarnings(typed, "Headline")[0]?.fix?.value, fixed);
  }
});

test("a long text keeps its new lines and list, each line tidied, with no more than one empty line", () => {
  assert.equal(tidyWords("\n  One  two \r\n- a  b\n\n\n\nThree\t\n", true), "One two\n- a b\n\nThree");
  assert.equal(tidyWords("One\nTwo"), "One Two");
});
