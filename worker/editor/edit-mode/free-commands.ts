// The free commands of the ask line (docs/superpowers/specs/2026-12-15-ask-from-anywhere-design.md, A4): plain words the editor can
// already do with its own buttons, matched before any AI call so they never use a credit. Pure and import-free: this string is
// spliced into the editor's script (script.ts, at HL_FREE) and the tests run it with `new Function`.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace.

export type FreeCommand =
  | { cmd: "start-over" }
  | { cmd: "visitors" }
  | { cmd: "undo" | "redo" | "hide" | "show" | "up" | "down" | "duplicate" }
  /** A part of the open page, said by its name: `key` is the one part it fits. */
  | { cmd: "hide" | "show"; key: string }
  /** `section`: the owner said "section", so a tapped button is not what they mean. */
  | { cmd: "remove"; section?: true }
  /** `name`: what the button says, in plain words; "" for the one that was tapped. */
  | { cmd: "button-out"; name: string }
  | { cmd: "page"; path: string };

export const FREE_SCRIPT = String.raw`  /* ---------- free commands: plain words the editor already does, never an AI call (build 11) ---------- */

  /* The words an owner typed or spoke, in one plain shape: lower case, no punctuation, no "please". */
  function freeWords(text) {
    var t = String(text || "").toLowerCase().replace(/[‘’]/g, "'");
    t = t.replace(/[^a-z0-9' ]+/g, " ").replace(/'/g, "").replace(/\s+/g, " ").trim();
    t = t.replace(/^(?:please|pls|kindly)\s+/, "").replace(/\s+(?:please|pls|thanks|thank you)$/, "");
    return t.trim();
  }
  /* A part's name and the words said for it, in one shape: no articles, and nothing that only says it is a part of the page. */
  function freePartWords(text) {
    return (" " + freeWords(text) + " ").replace(/ (?:part|section|bit)(?= )(?: of (?:the|this|my|our) page(?= ))?/g, "").replace(/ (?:the|a|an|my|our)(?= )/g, "").trim();
  }
  /* The one part these words name, or null: by its whole name, or by some of its words where they are said of a part (loose). parts is [{ key, hidden, names }]. */
  function freePart(said, parts, hidden, loose) {
    var want = freePartWords(said);
    if (want === "") return null;
    var fits = function (test) { return (parts || []).filter(function (p) { return p.names.some(function (n) { var name = freePartWords(n); return name !== "" && test(name); }); }); };
    var now = function (p) { return p.hidden === hidden; };
    var whole = fits(function (name) { return name === want; });
    var found = whole.length > 0 || !loose ? whole.filter(now) : fits(function (name) { return (" " + name + " ").indexOf(" " + want + " ") >= 0; }).filter(now);
    return found.length === 1 ? found[0].key : null;
  }
  /* A command, or null when the words are for the AI. pages is [{ path, name }]: a page is switched to only by a name this site has. parts are those of the open page. */
  function freeMatch(text, pages, parts) {
    var t = freeWords(text);
    if (t === "") return null;
    /* "Actually undo that", "oh no, can you undo it": what a person says around it is nothing of the command. */
    var bare = t.replace(/^(?:(?:actually|oh|ok|okay|no|nah|hmm|um|uh|wait|sorry|well|just|please|(?:can|could|would) you) )+/, "");
    if (/^(?:undo(?: that| it| this| the last (?:change|thing|one)| last change| what (?:i|you|we) just did)?|take (?:that|it) back)(?: again| now| please)?$/.test(bare)) return { cmd: "undo" };
    if (/^redo(?: that| it| this| the last (?:change|thing|one)| last change)?$/.test(bare)) return { cmd: "redo" };
    /* Said of the conversation, never of the page: a person who means the page says so ("start the page over"), and that is an ask. */
    if (/^(?:(?:can|could|may) (?:we|i|you) |lets |i want to |id like to )?(?:start (?:over|again|fresh)|start (?:this|the|our) (?:conversation|chat) (?:over|again)|(?:start )?(?:a )?new (?:conversation|chat)|clear (?:this|the|our) (?:conversation|chat))$/.test(t)) return { cmd: "start-over" };
    /* The page as visitors will see it: the whole message is that wish, so "preview the new headline" is still an ask. */
    if (/^(?:(?:show me|see|open) (?:a|the) )?preview(?: it| this| (?:the|my|this) (?:page|site|website)| (?:the|my) changes)?$/.test(bare) ||
      /^(?:show(?: me)?|let me see|see|view|look at) (?:it|this|that|(?:the|my|our|this) (?:page|site|website)) (?:as|like|how|the way) (?:a |the |my |our )?(?:visitors?|customers?|people)(?: (?:will|would|do))?(?: sees?(?: it)?)?$/.test(bare) ||
      /^(?:show me|let me see|see) (?:what|how) (?:a |the |my |our )?(?:visitors?|customers?|people) (?:(?:will|would) )?sees?(?: it)?$/.test(bare)) return { cmd: "visitors" };
    if (/^(?:hide|unpublish)(?: this| that| it)?(?: section| item)?$/.test(t)) return { cmd: "hide" };
    if (/^(?:show|unhide)(?: this| that| it)?(?: section| item)?(?: again| back)?$/.test(t) && t !== "show") return { cmd: "show" };
    var byName = /^(?:hide|unpublish) (.+?)(?: for now)?$/.exec(t);
    var hides = byName ? freePart(byName[1], parts, false, / (?:part|section|bit)(?: |$)/.test(t)) : null;
    if (hides !== null) return { cmd: "hide", key: hides };
    byName = /^(?:(?:show|bring) (.+?) (?:again|back)|bring back (.+)|(?:show|unhide) (.+))$/.exec(t);
    var shows = byName ? freePart(byName[1] || byName[2] || byName[3], parts, true, byName[3] === undefined || / (?:part|section|bit)(?: |$)/.test(t)) : null;
    if (shows !== null) return { cmd: "show", key: shows };
    if (/^(?:duplicate|copy)(?: this| that| it)?(?: section| part| item)?$/.test(t)) return { cmd: "duplicate" };
    if (/^move(?: this| that| it)?(?: section| item)? up$/.test(t) || /^move up$/.test(t)) return { cmd: "up" };
    if (/^move(?: this| that| it)?(?: section| item)? down$/.test(t) || /^move down$/.test(t)) return { cmd: "down" };
    if (/^(?:take|remove|delete)(?: out)? (?:this|that|it)(?: section| item)?(?: out)?$/.test(t) || /^(?:take|remove|delete)(?: out)?(?: this| that)? (?:section|item)$/.test(t) || t === "take out") return / section(?: |$)/.test(t) ? { cmd: "remove", section: true } : { cmd: "remove" };
    /* A button by its words ("take away the order a cake button"), or the one that was tapped ("remove this button"). Only a button this page has is ever taken out (freeRun). */
    var out = /^(?:take|remove|delete|drop|get rid of)(?: out| away| off)? (?:(?:this|that|the|my|our)(?: (.+))?|(.+)) button(?: out| away| off| here)?$/.exec(t);
    if (out) return { cmd: "button-out", name: (out[1] || out[2] || "").replace(/^(?:this|that|the) /, "") };
    var m = /^(?:switch to|go to|open|take me to|show me)(?: the)? (.+?)(?: page)?$/.exec(t);
    if (m && pages) {
      var want = freeWords(m[1]);
      for (var i = 0; i < pages.length; i++) {
        var name = freeWords(String(pages[i].name || "").replace(/\s*\(.*\)\s*$/, ""));
        if (name !== "" && name === want) return { cmd: "page", path: pages[i].path };
      }
    }
    return null;
  }
`;
