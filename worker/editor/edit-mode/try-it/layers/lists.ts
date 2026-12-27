// The lists layer of the demo (adding and handling items on the page), put in at /*HL_LISTS*/: what a new item, a review and a changed item
// answer from the tab's memory. The screens are the owner's own (../../layers/lists.ts); try-it/script.ts calls these.
// Spliced after the owner's layer of the same name, so a function defined here wins in the demo.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const TRY_IT_LISTS_SCRIPT = String.raw`  /* Whether this demo site lets an owner add a review: the sample page's own file says so. */
  function tryReviews(page) {
    return !!(page && page.site && page.site.can && page.site.can.reviews === true);
  }
  /* A section's collection as the owner sees it: a review can be added only where the site allows it. */
  function tryCollection(page, c) {
    if (c.kind !== "testimonials" || !tryReviews(page) || !window.HLItems) return c;
    var out = Object.assign({}, c, { canAdd: true, fields: window.HLItems.reviewForm.fields });
    delete out.why;
    return out;
  }
  /* An item added in this tab gets its form's new answers: the Worker's own rule keeps what the form does not ask for. */
  function tryChangeDoc(key, body, may, answer) {
    var H = window.HLItems;
    var kind = key.split("/")[0];
    var here = T.dx[key];
    if (!here || !here.added) return tryRefuse("That one is already on your site. Tap its words to change them.");
    var made = H.changedItem(kind, here.added, body.values, may);
    if (!made.ok) return tryRefuse(made.problems);
    var vouched = ["quote", "name"].every(function (k) { return made.item[k] === here.added[k]; });
    if (kind === "testimonials" && !vouched && body.consent !== true) return tryRefuse(H.consentWhy);
    T.dx[key] = { added: made.item };
    return answer(key, H.words[kind]);
  }
  /* The items added in this tab, each with the answers that fill its form again. */
  function tryAddedItems() {
    var H = window.HLItems;
    if (!H) return [];
    return Object.keys(T.dx).filter(function (k) { return T.dx[k].added; }).map(function (k) {
      var kind = k.split("/")[0];
      var item = T.dx[k].added;
      return { key: k, kind: kind, word: H.words[kind], name: item.name || item.title || k.split("/")[1], values: H.formValuesOf(kind, item) };
    });
  }
  /* A whole new item as the visitor filled it in: each line by the demo's own check, and its photos. */
  function tryNewItem(page, list, id, place, content) {
    var out = [];
    var known = [];
    page.blocks.forEach(function (b) { if (b.index === list.block) known = b.fields; });
    var problem = "";
    (list.fields || []).forEach(function (f) {
      if (problem) return;
      var v = content[f.name];
      var given = !(v === undefined || v === null || (typeof v === "string" && v.trim() === ""));
      if (!given) {
        if (f.kind === "image" && (f.required || list.needsPhoto)) problem = "Choose a photo first.";
        else if (f.required) problem = f.kind === "date" ? window.HLItems.pickDay : "This line can't be empty.";
        return;
      }
      /* The same place in an item the page has gives the line its name and its limits. */
      var like = null;
      known.forEach(function (k) { var m = ITEM_F.exec(k.pointer); if (m && m[1] === list.pointer && m[3] === "/" + f.name) like = k; });
      var field = Object.assign({ label: f.word, word: f.word, max: f.max, min: 1, format: f.format, altMax: BOOT.altMax }, like || {}, { kind: f.kind, required: f.required, pointer: list.pointer + "/@" + id + "/" + f.name });
      field.row = like && like.row ? like.row.replace(/ \d+(?=,|$)/, " " + place) : list.itemWord + " " + place + ", " + tryLower(f.word);
      var checked = tryCheck(Object.assign({}, field, { value: null }), v);
      if (checked.problems) { problem = checked.problems[0]; return; }
      field.value = checked.value;
      out.push(field);
    });
    return problem ? { problem: problem } : { fields: out };
  }
  /* What a published item asks for beyond its limits: the owner's tick for a review's words, and an event's end saved with its day. Answers a refusal, or "". */
  function tryDocRule(doc, field, body, value) {
    var H = window.HLItems;
    var page = String(body.page);
    var now = T.edits[tryEditKey(body.pointer, page)];
    if (/^item:testimonials\//.test(page) && /^\/(quote|name)$/.test(body.pointer) && body.consent !== true && value !== (now ? now.value : field.value)) return H.consentWhy;
    if (!/^item:events\//.test(page) || body.pointer !== "/start") return "";
    var end = null;
    doc.fields.forEach(function (f) { if (f.pointer === "/end") end = f; });
    if (!end) return "";
    var key = tryEditKey("/end", page);
    var moved = end.value ? HLWhen.movedEnd(field.value, value, end.value) : null;
    var own = T.edits[key];
    var ends = body.end !== undefined ? body.end : own ? own.value : moved;
    if (ends !== null) {
      var checked = tryCheck(end, ends);
      if (checked.problems) return checked.problems[0];
      if (ends < value) return H.endTooSoon;
    }
    if (body.end === undefined) return "";
    delete T.edits[key];
    /* An end that only moves along with the day is no change of its own. */
    if (ends !== moved) T.edits[key] = { page: page, pointer: "/end", value: ends, before: end.value, label: changeName(end) };
    return "";
  }`;
