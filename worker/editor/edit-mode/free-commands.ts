// The free commands of the ask line (docs/superpowers/specs/2026-12-15-ask-from-anywhere-design.md, A4): plain words the editor can
// already do with its own buttons, matched before any AI call so they never use a credit. Pure and import-free: this string is
// spliced into the editor's script (script.ts, at HL_FREE) and the tests run it with `new Function`.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace.

export type FreeCommand = { cmd: "undo" | "redo" | "hide" | "show" | "up" | "down" | "remove" } | { cmd: "page"; path: string };

export const FREE_SCRIPT = String.raw`  /* ---------- free commands: plain words the editor already does, never an AI call (build 11) ---------- */

  /* The words an owner typed or spoke, in one plain shape: lower case, no punctuation, no "please". */
  function freeWords(text) {
    var t = String(text || "").toLowerCase().replace(/[‘’]/g, "'");
    t = t.replace(/[^a-z0-9' ]+/g, " ").replace(/'/g, "").replace(/\s+/g, " ").trim();
    t = t.replace(/^(?:please|pls|kindly)\s+/, "").replace(/\s+(?:please|pls|thanks|thank you)$/, "");
    return t.trim();
  }
  /* A command, or null when the words are for the AI. pages is [{ path, name }]: a page is switched to only by a name this site has. */
  function freeMatch(text, pages) {
    var t = freeWords(text);
    if (t === "") return null;
    if (/^undo(?: that| it| this| the last change| last change| the last one)?$/.test(t)) return { cmd: "undo" };
    if (/^redo(?: that| it| this| the last change| last change| the last one)?$/.test(t)) return { cmd: "redo" };
    if (/^(?:hide|unpublish)(?: this| that| it)?(?: section| item)?$/.test(t)) return { cmd: "hide" };
    if (/^(?:show|unhide)(?: this| that| it)?(?: section| item)?(?: again| back)?$/.test(t) && t !== "show") return { cmd: "show" };
    if (/^move(?: this| that| it)?(?: section| item)? up$/.test(t) || /^move up$/.test(t)) return { cmd: "up" };
    if (/^move(?: this| that| it)?(?: section| item)? down$/.test(t) || /^move down$/.test(t)) return { cmd: "down" };
    if (/^(?:take|remove|delete)(?: out)? (?:this|that|it)(?: section| item)?(?: out)?$/.test(t) || /^(?:take|remove|delete)(?: out)?(?: this| that)? (?:section|item)$/.test(t) || t === "take out") return { cmd: "remove" };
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
