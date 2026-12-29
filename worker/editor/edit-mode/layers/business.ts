// The Business screens (build 12, first-time owners): a short list of what a business has, each opening a short form with its
// own boxes and one Save. Added after the hours layer at the same marker (index.ts), whose helpers it uses (hrShow, hrPost,
// hrRefuse, hrHold). A business detail tapped in the header or footer opens its form. Runs inside the editor's own function;
// the demo answers the same draft calls from the tab. Same rules as script.ts: plain ES2020, no backticks or dollar-brace,
// nodes only through createElement and textContent.
export const BUSINESS_SCRIPT = String.raw`  /* ---------- Business: short screens with one Save each (build 12) ---------- */

  var BIZ_TITLES = { contact: "Phone, email and address", social: "Social media links", areas: HLWords.AREAS, sound: "How your site sounds" };
  var bizN = 0;

  function businessView(ctx) {
    if (!st || !st.business) {
      showView({ id: "business", title: "Business", nodes: [el("p", "snote", "Business details can't be changed here.")] });
      return;
    }
    var host = el("div", "");
    var row = function (label, key, run) {
      addAct(host, label, function () {
        sh.tile = key;
        run(function () { sh.keepFocus = key; businessView(ctx); });
      }, "", key);
    };
    row("Hours", "hours", function (up) { hoursView({ up: up }); });
    row("Announcement", "announcement", function (up) { noticeView({ up: up }); });
    Object.keys(BIZ_TITLES).forEach(function (kind) {
      row(BIZ_TITLES[kind], kind, function (up) { bizView(ctx, kind, { up: up }); });
    });
    var key = sh.keepFocus;
    sh.keepFocus = "";
    showView({ id: "business", title: "Business", nodes: [host], focus: key ? host.querySelector('[data-act="' + key + '"]') : null });
  }

  /* One box with its name above, its hint, and its count once it is nearly full. */
  function bizBox(host, label, value, max, type, hint, counted) {
    var id = "hl-biz-" + (++bizN);
    var input = el(type === "area" ? "textarea" : "input", "");
    input.id = id;
    if (type === "area") input.setAttribute("rows", "3");
    else input.setAttribute("type", type);
    input.setAttribute("maxlength", String(max));
    input.value = value;
    var lab = el("label", "fld", label);
    lab.setAttribute("for", id);
    host.appendChild(lab);
    if (hint) {
      var h = el("p", "help", hint);
      h.id = id + "-h";
      setToken(input, h.id, true);
      host.appendChild(h);
    }
    host.appendChild(input);
    var count = el("p", "help");
    count.id = id + "-n";
    var paint = function () {
      count.hidden = !counted && input.value.length < max * 0.8;
      count.textContent = input.value.length + " of " + max;
      setToken(input, count.id, !count.hidden);
    };
    input.addEventListener("input", paint);
    paint();
    host.appendChild(count);
    return input;
  }

  /* The fields of one screen. Each is one draft edit: what it holds now, and where a refusal is said. */
  function bizFields(kind, host) {
    var biz = st.business;
    var F = biz.facts;
    var fields = [];
    var one = function (page, pointer, input) {
      var f = { page: page, pointer: pointer, inputs: [input], read: function () { return input.value.trim(); }, show: function () {}, at: function () { return input; } };
      fields.push(f);
      return f;
    };
    if (kind === "contact") {
      var names = { name: "Name", phone: "phone", email: "email" };
      /* Social links have a screen of their own, so this one does not speak of them. */
      var every = (biz.every || []).filter(function (k) { return k !== "social"; }).map(function (k) { return names[k] || k; });
      var said = every.length > 1 ? every.slice(0, -1).join(", ") + " and " + every[every.length - 1] : every[0];
      host.appendChild(el("p", "snote", every.length ? cap(said) + " show on every page. A change there changes them all." : EVERY_LINE));
      one(HOURS_OF, "/name", bizBox(host, "Business name", F.name, FACT_MAX.name, "text"));
      one(HOURS_OF, "/phone", bizBox(host, "Phone", F.phone, FACT_MAX.phone, "tel"));
      one(HOURS_OF, "/email", bizBox(host, "Email", F.email, FACT_MAX.email, "email"));
      var lines = [0, 1, 2, 3].map(function (i) { return bizBox(host, "Address line " + (i + 1), F.address[i] || "", FACT_MAX.address, "text"); });
      fields.push({
        page: HOURS_OF,
        pointer: "/address",
        inputs: lines,
        read: function () { return lines.map(function (n) { return n.value.trim(); }).filter(function (v) { return v !== ""; }); },
        show: function () {},
        at: function (why) { var m = /line (\d)/.exec(why); return lines[m ? parseInt(m[1], 10) - 1 : 0] || lines[0]; }
      });
    } else if (kind === "social") {
      host.appendChild(el("p", "help", "Social links show in the footer once you publish."));
      var have = {};
      F.social.forEach(function (s) { have[s.network] = s.url; });
      var nets = biz.networks || [];
      var boxes = nets.map(function (net) {
        var input = bizBox(host, net.label, have[net.id] || "", FACT_MAX.social, "url");
        input.setAttribute("placeholder", "https://");
        input.setAttribute("autocapitalize", "off");
        input.setAttribute("data-network", net.id);
        return input;
      });
      var read = function () {
        var out = [];
        nets.forEach(function (net, i) {
          var v = HLAddress.tidyAddress(boxes[i].value);
          if (v) out.push({ network: net.id, url: v });
        });
        return out;
      };
      fields.push({
        page: HOURS_OF,
        pointer: "/social",
        inputs: boxes,
        read: read,
        /* What was saved is what the box shows. */
        show: function () { boxes.forEach(function (n) { n.value = HLAddress.tidyAddress(n.value); }); },
        at: function (why) {
          for (var i = 0; i < nets.length; i++) if (why.indexOf(" " + nets[i].label + " ") >= 0) return boxes[i];
          return boxes.filter(function (n) { return n.value.trim() !== ""; })[0] || boxes[0];
        }
      });
    } else if (kind === "areas") {
      one(HOURS_OF, "/serviceArea", bizBox(host, HLWords.AREAS, F.serviceArea, FACT_MAX.serviceArea, "text"));
    } else {
      host.appendChild(el("p", "snote", "Suggestions will sound like this."));
      (biz.voiceFields || []).forEach(function (vf) {
        one("settings:voice", "/" + vf.key, bizBox(host, vf.label, biz.voice[vf.key] || "", vf.max, vf.key === "speaks" || vf.key === "example" ? "area" : "text", vf.hint, true));
      });
    }
    fields.forEach(function (f) { f.base = JSON.stringify(f.read()); });
    return fields;
  }

  /* o.up: where Back goes; o.focus: the field to start on; o.network: the social link to start on. */
  function bizView(ctx, kind, o) {
    if (!st || !st.business) { businessView(ctx); return; }
    var host = el("div", "");
    var fields = bizFields(kind, host);
    var inputs = [];
    fields.forEach(function (f) { inputs = inputs.concat(f.inputs); });
    var err = hrErr("hl-biz-err");
    var bar = el("div", "savebar");
    var said = el("p", "");
    var onGoogle = googleLink();
    onGoogle.hidden = true;
    var changed = function () { return fields.filter(function (f) { return JSON.stringify(f.read()) !== f.base; }); };
    var keep = function (next, asked) {
      if (hrWaits(save, err)) return;
      var leaving = hrLeaving();
      var bad = null;
      hrClear(err, inputs);
      savedSay(said, "");
      var todo = changed();
      if (todo.length === 0) {
        if (asked) { savedSay(said, "Nothing to save."); announce("Nothing to save."); }
        else next();
        return;
      }
      var step = function () {
        var f = todo.shift();
        if (!f && bad) { hrRefuse(err, bad.input, bad.text); return; }
        if (!f) {
          savedSay(said, NOT_YET);
          announce(NOT_YET + " " + SAVED_NEXT);
          if (next) next();
          else { save.focus({ preventScroll: true }); showNear(save); }
          return;
        }
        var value = f.read();
        hrPost(save, "draft", { page: f.page, pointer: f.pointer, value: value }, err, function () {
          f.base = JSON.stringify(value);
          f.show();
          if (f.pointer === "/phone" || f.pointer === "/address") onGoogle.hidden = false;
          step();
        }, function (why) {
          if (!bad) bad = { input: f.at(why), text: why };
          /* On the way out the others are saved beside the one that cannot be. */
          if (leaving && !isLostWords(why)) step();
          else hrRefuse(err, bad.input, bad.text);
        });
      };
      step();
    };
    var save = button("Save", "primary", function () { keep(null, true); });
    save.setAttribute("data-act", "save");
    [save, said, onGoogle, err].forEach(function (n) { bar.appendChild(n); });
    /* The way on to the social links, which every page also shows; what was typed is saved first. */
    if (kind === "contact") {
      var way = el("div", "quietrow");
      var on = button(BIZ_TITLES.social, "quietbtn", function () {
        if (!hrWaits(save, err)) hrLeave(function () { bizView(ctx, "social", { up: function () { bizView(ctx, "contact", { up: o.up }); } }); });
      });
      on.setAttribute("data-act", "social");
      way.appendChild(on);
      host.appendChild(way);
    }
    var focus = inputs[0];
    fields.forEach(function (f) { if (f.pointer === o.focus) focus = f.inputs[0]; });
    inputs.forEach(function (n) { if (o.network && n.getAttribute("data-network") === o.network) focus = n; });
    hrShow({ id: "biz-" + kind, title: BIZ_TITLES[kind], nodes: [host, bar], focus: focus }, o, err);
    hrHold(function () { return changed().length > 0; }, function (next) { keep(next, false); });
    if (focus !== inputs[0]) showNear(focus);
  }

  /* ---------- a business detail where every page shows it: the header and the footer ---------- */

  function bizTapped(t) {
    var box = t && t.closest ? t.closest('[data-hl-doc="settings:business"]') : null;
    var main = document.querySelector("main");
    if (!box || !st || !st.business || (main && main.contains(box))) return null;
    var link = t.closest("a[href]");
    var social = link ? st.business.facts.social.filter(function (s) { return s.url === link.getAttribute("href"); })[0] : null;
    var mark = t.closest("[data-hl-f]") || (link ? link.querySelector("[data-hl-f]") : null);
    var pointer = mark ? String(mark.getAttribute("data-hl-f")) : "";
    var kind = social ? "social" : /^\/(phone|email|address(\/\d+)?)$/.test(pointer) ? "contact" : "";
    if (!kind) return null;
    var at = link || mark;
    return { node: at, mark: at, kind: "biz", biz: kind, network: social ? social.network : "", pointer: pointer.indexOf("/address") === 0 ? "/address" : pointer, slot: null, heading: BIZ_TITLES[kind], note: "", sectionKey: null, sectionName: "", href: "", alts: null };
  }
  var bizBaseCtx = ctxFor;
  ctxFor = function (t) {
    return bizTapped(t) || bizBaseCtx(t);
  };
  /* In Edit mode a detail in the header or footer never follows its link: a tap, Enter or Space opens its screen. */
  var bizOpen = function (e) {
    var t = e.target;
    if (dead || !st || session || !bizTapped(t)) return false;
    e.preventDefault();
    e.stopPropagation();
    openThing(ctxFor(t));
    return true;
  };
  var bizBaseTap = onTap;
  onTap = function (e) {
    if (!bizOpen(e)) bizBaseTap(e);
  };
  /* A link ignores Space by itself (the page would scroll); the words inside it have their own key handler. */
  document.addEventListener("keydown", function (e) {
    if (e.key === " " && !sh.open && e.target && e.target.tagName === "A") bizOpen(e);
  }, true);
  var bizBaseMain = renderMain;
  renderMain = function () {
    var ctx = sh.ctx;
    if (!ctx || ctx.kind !== "biz") { bizBaseMain(); return; }
    leaveView();
    sh.base = "main";
    sh.view = "main";
    sh.mainId = "biz-" + ctx.biz;
    bizView(ctx, ctx.biz, { focus: ctx.pointer, network: ctx.network });
  };
`;
