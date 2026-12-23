// The post layer of the demo (a whole post), put in at /*HL_POST*/: the screen is the owner's own (../../layers/post.ts); this keeps the
// post in the tab and answers Tidy it up with a prepared one. Nothing is sent.
// Spliced after the owner's layer of the same name, so a function defined here wins in the demo.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const TRY_IT_POST_SCRIPT = String.raw`  postAskOk = function () { return true; };
  postAskNote = function () { return "Sample. On your own site this uses 2 asks: it turns your notes into a post in your site's voice."; };
  var TRY_POST = {
    title: "Sample: a busy week at the shop",
    summary: "Sample: what is new this week, and when to come by.",
    body: [
      { type: "paragraph", text: "This is a sample post. On your own site it is made from the notes you type, and nothing is added that you did not write." },
      { type: "heading", level: 2, text: "What is new" },
      { type: "list", style: "bullet", items: ["The first thing in your notes", "The second thing in your notes"] },
      { type: "paragraph", text: "**Read it through** and change anything before you save it." }
    ]
  };
  postAskSend = function () { return Promise.resolve({ ok: true, outcome: "done", message: "This is a sample post, not made from your notes.", post: TRY_POST }); };
  /* A body read back from the tab's storage, by the save's rules: known parts, plain words, and links to the site's own pages or an https address. */
  function tryBodyOk(value) {
    var line1 = function (x) {
      return typeof x === "string" || (Array.isArray(x) && x.every(function (p) { return typeof p === "string" || (!!p && typeof p.text === "string" && typeof p.href === "string" && /^(\/[a-z0-9\/#-]*|https:\/\/[^\s]+|mailto:[^\s]+|tel:[^\s]+)$/.test(p.href)); }));
    };
    return Array.isArray(value) && value.length <= 200 && HLPost.bodyProblems(value).length === 0 && value.every(function (p) {
      if (!p || typeof p !== "object") return false;
      if (p.type === "list") return Array.isArray(p.items) && p.items.every(line1);
      if (p.type === "photo") return !!p.image && typeof p.image.src === "string" && /^\/[A-Za-z0-9._\/-]+$/.test(p.image.src);
      return (p.type === "heading" || p.type === "paragraph" || p.type === "quote") && line1(p.text);
    });
  }
  function tryPhotoOk(v) {
    return !!v && typeof v === "object" && typeof v.src === "string" && typeof v.alt === "string" && v.alt.length <= 200 && (/^upload:t\d+$/.test(v.src) || /^\/[A-Za-z0-9._\/-]+$/.test(v.src));
  }
  /* The post screen's one save: the title, the summary, the photo and the body, all or none. */
  function trySavePost(docs, body) {
    var doc = tryDocFor(docs, body.page);
    if (!doc || !doc.body) return tryRefuse("That can't be changed on this page.");
    var bad = HLPost.bodyProblems(body.value);
    if (bad.length > 0) return tryRefuse(bad);
    var was = JSON.stringify(T.edits);
    var post = body.post || {};
    var lines = [["/title", post.title], ["/description", post.description], ["/image", post.image]].filter(function (x) { return x[1] !== undefined; });
    for (var i = 0; i < lines.length; i++) {
      var res = trySaveDoc(docs, { page: body.page, pointer: lines[i][0], value: lines[i][1] });
      if (!res.ok) { T.edits = JSON.parse(was); return res; }
    }
    var now = HLPost.sameBody(body.value, doc.body.value) ? doc.body.value : body.value;
    tryKeep("/body", { value: doc.body.value, row: doc.body.label }, now, body.page);
    return { ok: true, count: tryCount() };
  }
  var tryPostApi = tryApi;
  tryApi = function (method, url, body) {
    var name = String(url).split("?")[0].split("/edit/")[1] || "";
    if (method === "POST" && name === "draft" && body && body.pointer === "/body" && /^item:posts\//.test(String(body.page))) return tryDocs().then(function (docs) { return trySavePost(docs, body); });
    /* A new post's photo is one chosen here, with its few words. */
    if (method === "POST" && name === "layout" && body && (body.action === "add-doc" || body.action === "change-doc") && body.values && body.values.image) {
      var checked = tryCheck({ kind: "image", word: "Photo", altMax: 200, required: false, value: null }, body.values.image);
      if (checked.problems) return Promise.resolve(tryRefuse(checked.problems));
    }
    return tryPostApi(method, url, body);
  };
  var tryPostItems = tryAddedItems;
  tryAddedItems = function () {
    return tryPostItems().map(function (it) {
      if (it.kind === "posts") it.post = { body: T.dx[it.key].added.body, image: T.dx[it.key].added.image || null };
      return it;
    });
  };
  function tryPostName(target) {
    var title = "";
    var e = T.edits[tryEditKey("/title", target)];
    if (e) title = e.value;
    else ((st && st.docs) || []).forEach(function (d) { if (d.key === target) d.fields.forEach(function (f) { if (f.pointer === "/title") title = f.value; }); });
    return title;
  }
  var tryPostRows = tryRows;
  tryRows = function () {
    return tryPostRows().map(function (row) {
      if (/^i:posts\//.test(row.id)) row.text = row.text.replace(/^Added post: /, "New post: ");
      if (/^e:item:posts\//.test(row.id)) {
        var target = row.id.slice(2).split("|")[0];
        if (row.id === "e:" + target + "|/body") row.text = "Post body changed";
        var title = tryPostName(target);
        if (title) row.where = "Your post " + tryQuote(title);
      }
      return row;
    });
  };
  var tryPostLabel = tryLabelFor;
  tryLabelFor = function (name, body, res, before) {
    if (name === "draft" && body && body.pointer === "/body" && body.post) return "your post " + tryQuote(body.post.title || "");
    return tryPostLabel(name, body, res, before);
  };`;
