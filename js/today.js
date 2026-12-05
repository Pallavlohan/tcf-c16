/* C16 CLB5 · Today, Day and Week screens: every task of the 140 days, with in-app tools behind each one. */
(function () {
  "use strict";
  var App = window.App, C = App.C, L = App.L, h = App.h, qs = App.qs;
  var NS = "http://www.w3.org/2000/svg";

  function svgEl(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  // progress ring used by the hero cards
  App.ring = function (pct, label, size) {
    var r = 31, circ = 2 * Math.PI * r, svg = svgEl("svg", { class: "ring", viewBox: "0 0 74 74" });
    if (size) { svg.style.width = size + "px"; svg.style.height = size + "px"; }
    var fg = svgEl("circle", { class: "fg", cx: 37, cy: 37, r: r, "stroke-dasharray": circ.toFixed(1), "stroke-dashoffset": circ.toFixed(1) });
    var tx = svgEl("text", { x: 37, y: 38 });
    svg.appendChild(svgEl("circle", { class: "bg", cx: 37, cy: 37, r: r })); svg.appendChild(fg); svg.appendChild(tx);
    svg.set = function (p, t) { requestAnimationFrame(function () { fg.setAttribute("stroke-dashoffset", (circ * (1 - Math.max(0, Math.min(1, p)))).toFixed(1)); }); tx.textContent = t; };
    svg.set(pct, label);
    return svg;
  };

  // ------------------------------------------------------------------ write-in blanks → inputs
  var BLANK = /<span class="w( l)?"><\/span>/g;
  function inputMode(parts, k) {
    var before = App.strip(parts[k] || ""), after = App.strip(parts[k + 1] || "");
    if (/^(\/|%|=|min\b|s\b|→|times\b)/.test(after)) return "decimal";
    if (/(Score|score|Reps|Minutes|Tally|tally|Caught|Correct|correct|Clean|pauses|Pauses|Dropped|Done|done|Silent|Questions|Lines|taps|Verbs|#|numbers|heard|Partitives|Stems|written|words|ones|Talk|★|STT|Dictation|1st|retry|R\d|→|Rise|S\/P|Scores|\/)\s*$/.test(before)) return "decimal";
    return "text";
  }
  App.writeIns = function (html, values, onInput) {
    var parts = html.split(/<span class="w(?: l)?"><\/span>/), i = 0;
    var out = html.replace(BLANK, function (m, l) { var k = i++; return '<input data-wi="' + k + '"' + (l ? ' class="long"' : "") + ' aria-label="Blank ' + (k + 1) + '" autocomplete="off">'; });
    var el = h("div", { class: "writein", html: out });
    Array.prototype.forEach.call(el.querySelectorAll("input"), function (inp) {
      var k = +inp.dataset.wi; inp.value = values[k] || ""; inp.inputMode = inputMode(parts, k);
      inp.addEventListener("input", function () { onInput(k, inp.value); });
      inp.addEventListener("click", function (e) { e.stopPropagation(); });
    });
    return el;
  };
  App.hasBlanks = function (s) { return /<span class="w/.test(s || ""); };
  // ▶ « … » clips inside step text (former `say` commands) play the bundled recording
  App.wireClips = function (el) {
    Array.prototype.forEach.call(el.querySelectorAll(".sayclip"), function (c) {
      c.setAttribute("role", "button");
      c.addEventListener("click", function (e) { e.stopPropagation(); if (c.classList.contains("playing")) App.stopAudio(); else App.play(c.dataset.f, c); });
    });
  };

  // ------------------------------------------------------------------ which in-app tool sits behind each task
  App.mockKey = function (d) { var n = C.mocks[d]; return n ? String(n) : "D" + d; };
  function lastMockUpTo(d) {
    for (var x = d; x >= 1; x--) if (App.day(x).rows.some(function (r) { return r.tool === "mock"; })) return App.mockKey(x);
    return App.mockKey(d);
  }
  // the story section scheduled on day d (or the latest one before it), optionally for story n
  function storyAt(d, n) {
    for (var x = d; x >= 1; x--) {
      var rows = App.day(x).rows;
      for (var i = rows.length - 1; i >= 0; i--) { var q = rows[i]; if (q.tool === "story" && q.p && (!n || q.p.story === n)) return { n: q.p.story, sec: q.p.sec }; }
    }
    return null;
  }
  function drillLabel(k, code) { var x = ((C.drills || {})[k] || []).filter(function (i) { return i[0] === code; })[0]; return x ? App.strip(x[1]) : code; }
  // "Where it is": one plain line from the task's buttons and links
  function whereLine(r, acts) {
    var main = acts.filter(function (a) { return a.go && !a.alt && !a.solo; })[0], alt = acts.filter(function (a) { return a.alt; })[0],
      solo = acts.filter(function (a) { return a.solo; })[0], memo = acts.some(function (a) { return a.memo; }), links = r.links || [], out = [];
    function b(t) { return "<b>" + App.esc(t) + "</b>"; }
    if (main) out.push("In this app: tap " + b(main.label) + " below.");
    if (links.length) out.push((main ? "Also online: " : "Online: ") + links.map(function (l) { return b(l.l); }).join(", ") + " (link at the bottom)." + (alt ? " No internet? Tap " + b(alt.label) + "." : ""));
    else if (alt) out.push("In this app: tap " + b(alt.label) + " below.");
    if (solo) out.push((r.tool === "mock" ? "No book? Tap " : "No tutor? Tap ") + b(solo.label) + ".");
    if (memo) out.push("Record yourself with the " + b("Record") + " button below; recordings stay in Journey → Recordings.");
    if (!out.length) out.push("No screen needed: just you, out loud (a timer helps).");
    return out.join(" ");
  }
  App.whereLine = whereLine;
  function inlinePhrases(d, mode) {
    var D = App.day(d), box = h("div", { class: "phr-inline" },
      h("div", { class: "small muted" }, mode === "read" ? "Today's phrases. Read them from here; don't play them first." : "Today's phrases (tap ▶ to hear one)"));
    (D.phr || []).forEach(function (p) {
      var c = App.cardById(p.card);
      box.appendChild(h("div", { class: "phrase" }, mode !== "read" && c ? App.playBtn(function (bt) { App.playCard(c, bt, c.v); }, c.v === "ca" ? "ca" : "", "Play") : null,
        h("div", { class: "grow" }, h("div", { class: "fr", lang: "fr" }, App.strip(p.fr)), h("div", { class: "en" }, App.strip(p.en)))));
    });
    return box;
  }
  App.launchers = function (d, r) {
    var p = r.p || {}, base = { d: d, rid: r.id }, out = [];
    function go(label, ic, path, q) { out.push({ label: label, ic: ic, go: path + qs(Object.assign({}, q || {}, base)) }); }
    switch (r.tool) {
      case "cards":
        if (/pre-loaded|ready-made|today's/i.test(r.slot)) go("Play today's cards", "cards", "review/day", { day: d });
        else go("Review due cards", "cards", "review/due");
        break;
      case "cards_new":
        go("Study new cards", "cards", "review/new", { n: p.n });
        if (/[Cc]reate/.test((r.steps || []).join(" "))) go("Add your own card", "plus", "card/add");
        break;
      case "nums": go("Numbers sprint · " + drillLabel("numInfo", p.code), "hash", "nums", { code: p.code, count: p.count, target: p.target }); break;
      case "pairs": go("Sound pairs · " + drillLabel("setInfo", p.code), "ear", "pairs", { code: p.code, count: p.count, target: p.target }); break;
      case "stt": go("Dictation check", "mic", "stt"); break;
      case "retrieve": go("Retrieval chain", "bulb", "retrieve"); break;
      case "micro": go("Micro-dictation (app audio)", "headphones", "micro", { n: p.n }); break;
      case "shadow":
        go("Shadowing studio", "replay", "shadow");
        var sm = /Story (\d)/.exec(p.clip || ""), so = sm && storyAt(d, +sm[1]);
        if (so) out.push({ label: "Shadow it in the Story Studio", ic: "headphones", go: "story" + qs({ n: so.n, sec: so.sec, pass: 3 }) });
        break;
      case "t1": go("Task 1 roulette", "chat", "t1"); break;
      case "t2": go("Task 2 role-play", "chat", "t2"); break;
      case "t3": go("Task 3 builder", "chat", "t3"); break;
      case "sim": go("Full 12-min simulation", "timer", "sim"); break;
      case "f432": go("Shrinking-time drill", "timer", "f432", { durs: (p.durs || [4, 3, 2]).join(",") }); break;
      case "preply": case "preply_prep": case "preply_post": case "preply_hub": go("Preply hub", "school", "preply", { mode: r.tool, k: p.k, script: p.script }); break;
      case "mock": go(p.n ? "Practice test #" + p.n + " · timer + score" : "Timed run + score", "headphones", "mock", { key: App.mockKey(d) }); break;
      case "mock_score": go("Log the practice test score", "trophy", "mock", { key: App.mockKey(d) }); break;
      case "autopsy": go("Miss grid", "list", "autopsy", { key: lastMockUpTo(d) }); break;
      case "gate1": go("Booking decision sheet", "flag", "gate1"); break;
      case "gate2": go("Final decision sheet", "flag", "gate2"); break;
      case "tdates": go("Exam dates worksheet", "today", "tdates"); break;
      case "audit": go("Bi-weekly audit", "gauge", "audit", { w: App.day(d).w }); break;
      case "errors": go("Error log", "warn", "errors"); break;
      case "surgery": go("Questions 15–29 practice", "target", "surgery"); break;
      case "lexicon": go("Canadian lexicon cards", "cards", "lexicon"); break;
      case "traps": go("Trap decoder", "book", "guide/g13"); break;
      case "exam": go("Exam-day checklist", "flag", "exam"); break;
      case "grammar": go("Open the Grammar Lab", "book", "grammar", { k: p.k }); break;
      case "story": go("Open the Story Studio", "headphones", "story", { n: p.story, sec: p.sec, mode: p.mode }); break;
      case "listen": offline(p); break;
    }
    if (p.solo) out.push({ solo: true, ic: "chat", label: p.soloLabel || "Practise alone (no tutor)", go: p.solo + qs(base) });
    if (p.free) out.push({ solo: true, ic: "headphones", label: "In-app practice test", go: "radio" + qs({ full: 1, n: 39 }) });
    // outside-audio rows keep their link and get an offline stand-in (Radio C16, Story Studio audio or the phrase walk)
    function offline(p) {
      var keep = p.stand || p.smode === "check" || p.lesson ? base : { d: d };
      if (p.alt === "radio") out.push({ alt: true, ic: "headphones", label: p.stand ? "In-app set · " + p.n + " items" : "Offline: Radio C16 · " + String(p.lvl).replace(/,/g, "–"),
        go: "radio" + qs(Object.assign({ lvl: p.lvl, n: p.n, mode: p.mode, kind: p.kind, trap: p.trap, ca: p.ca, g: p.g, wb: p.wb, stand: p.stand }, keep)) });
      else if (p.alt === "story") out.push({ alt: true, ic: "headphones", label: p.smode === "check" ? "Story " + p.n + " · audio-only check" : "Offline: Story " + p.n + " audio",
        go: "story" + qs(Object.assign({ n: p.n, smode: p.smode || "replay" }, keep)) });
      else if (p.alt === "walk") out.push({ alt: true, ic: "walk", label: "Offline: phrase walk", go: "walk" + qs(keep) });
    }
    if (r.tool === "practice" && /Circled-phrase/.test(r.slot)) {
      var cs = storyAt(d);
      if (cs) out.push({ label: "Saved phrases · Story " + cs.n, ic: "headphones", go: "story" + qs({ n: cs.n, sec: cs.sec, pass: 2 }) });
    }
    var names = [];
    (r.steps || []).forEach(function (s) { var re = /<b>(D\d{2,3}_[A-Za-z0-9_]+)<\/b>/g, m; while ((m = re.exec(s))) if (names.indexOf(m[1]) < 0) names.push(m[1]); });
    names.slice(0, 2).forEach(function (n) { if (!out.some(function (o) { return o.memo === n; })) out.push({ label: "Record " + n, ic: "mic", memo: n }); });
    return out;
  };

  // ------------------------------------------------------------------ one task row
  function taskEl(d, r, onChange) {
    var st = (App.S.days[d] && App.S.days[d].rows[r.id]) || { s: [], w: [] };
    var tag = App.TAGS[r.tag] || [String(r.tag || "").toUpperCase(), "var(--brand)"];
    var openSet = App.ui.open[d] || (App.ui.open[d] = {});
    var acts = App.launchers(d, r);
    var el = h("div", { class: "task" + (st.gate ? " done" : "") + (openSet[r.id] ? " open" : ""), style: "--tagc:" + tag[1], id: "task-" + r.id });
    var check = h("button", { class: "check" + (st.gate ? " on" : ""), "aria-label": "Mark this task done" }, App.ic("check"));
    var meta = h("div", { class: "task-meta" }, h("span", { class: "tag" }, tag[0]), h("span", { class: "time" }, r.t));
    if (acts.length && acts[0].go && !acts[0].alt) meta.appendChild(h("span", { class: "pill brand", style: { padding: "1px 7px", fontSize: "12px" } }, App.ic("bolt", "tiny-ic"), "in app"));
    else if (acts.some(function (a) { return a.alt; })) meta.appendChild(h("span", { class: "pill", style: { padding: "1px 7px", fontSize: "12px" } }, "offline option"));
    var head = h("div", { class: "task-head" }, check, h("div", { class: "grow" }, h("div", { class: "task-title", html: App.slotTitle(r.slot) }), meta), h("span", { class: "chev" }, App.ic("chev")));
    var gb = h("div", { class: "gatebox" + (st.gate ? " on" : "") }, h("span", { class: "check" + (st.gate ? " on" : ""), style: { width: "26px", height: "26px" } }, App.ic("check")), h("div", { class: "t", html: "<b>Done when:</b> " + (r.gate || "done") }));
    function setGate(on) {
      var s = App.rs(d, r.id); s.gate = on;
      [check, gb.firstChild].forEach(function (c) { c.classList.toggle("on", on); });
      gb.classList.toggle("on", on); el.classList.toggle("done", on);
      if (on) { if (!s.xp) { s.xp = 1; App.addXP(10); } App.buzz(15); App.sfx("ok"); }
      App.save(); if (on) App.checkDayDone(d); if (onChange) onChange(el);
    }
    check.addEventListener("click", function (e) { e.stopPropagation(); setGate(!App.rs(d, r.id).gate); });
    gb.addEventListener("click", function () { setGate(!App.rs(d, r.id).gate); });
    var body = h("div", { class: "task-body", hidden: !openSet[r.id] });
    head.addEventListener("click", function () { openSet[r.id] = !openSet[r.id]; body.hidden = !openSet[r.id]; el.classList.toggle("open", !!openSet[r.id]); });
    body.appendChild(h("div", { class: "where", html: "<b>Where:</b> " + whereLine(r, acts) }));
    if (r.phr) body.appendChild(inlinePhrases(d, r.phr));
    // steps with tick boxes
    body.appendChild(h("div", { class: "lbl" }, "What to do"));
    var ul = h("ul", { class: "steps" });
    (r.steps || []).forEach(function (s, i) {
      var on = !!st.s[i], mc = h("button", { class: "mini-check" + (on ? " on" : ""), "aria-label": "Step done" }, App.ic("check"));
      var li = h("li", { class: on ? "on" : "" }, mc, h("span", { html: s }));
      li.addEventListener("click", function () {
        var x = App.rs(d, r.id); x.s[i] = !x.s[i]; mc.classList.toggle("on", x.s[i]); li.classList.toggle("on", x.s[i]); App.save(); App.buzz(8); if (onChange) onChange(el);
      });
      App.wireClips(li);
      ul.appendChild(li);
    });
    body.appendChild(ul);
    if (r.note) body.appendChild(h("div", { class: "note", html: r.note }));
    if (r.focusText || r.focus) body.appendChild(h("div", { class: "focus-line" }, h("b", null, "Today's focus line for the tutor chat: "), h("span", { html: r.focusText || r.focus })));
    if (r.w && App.hasBlanks(r.w)) body.appendChild(App.writeIns(r.w, st.w || [], function (k, v) { App.rs(d, r.id).w[k] = v; App.save(); if (onChange) onChange(el); }));
    else if (r.w) body.appendChild(h("div", { class: "note", html: r.w }));
    body.appendChild(gb);
    var actions = h("div", { class: "task-actions" });
    acts.forEach(function (a, i) {
      actions.appendChild(App.btn(a.label, function () { if (a.memo) App.memoSheet(a.memo, d); else App.go(a.go); }, i === 0 && a.go && !a.alt ? "" : "ghost", a.ic));
    });
    if (r.hi) {
      var mins = r.hi;
      actions.appendChild(App.btn(mins + "-min timer", function () {
        App.timer.start(mins * 60, App.strip(App.slotTitle(r.slot)).slice(0, 40), { keep: true, onDone: function () { App.toast("Time: " + App.strip(App.slotTitle(r.slot)).slice(0, 50) + " · tick the task if it passed", 4000); } });
        App.toast("Timer started · " + mins + " min");
      }, "ghost", "timer"));
    }
    body.appendChild(actions);
    if (r.links && r.links.length) {
      body.appendChild(h("div", { class: "linkrow" }, r.links.map(function (l) { return h("a", { href: l.u }, l.l + " ↗"); })));
    }
    el.appendChild(head); el.appendChild(body);
    return el;
  }

  // ------------------------------------------------------------------ sections
  var CHIP = { Budget: "Time today", Preply: "Tutor", Breaks: "Focus timer", Mock: "Practice test" };
  var PHASE = { "Core Acquisition": "Building the basics", "TCF Conditioning": "Exam practice", "Final Taper": "Last week: rest and review" };
  function chipsEl(D) {
    return h("div", { class: "chips" }, D.chips.map(function (c) { return h("span", { class: "kv", html: "<b>" + App.esc(CHIP[c[0]] || c[0]) + "</b>" + c[1] }); }));
  }
  function checklist(items, get, set) {
    var ul = h("ul", { class: "steps" });
    items.forEach(function (s, i) {
      var on = !!get(i), mc = h("button", { class: "mini-check" + (on ? " on" : "") }, App.ic("check"));
      var li = h("li", { class: on ? "on" : "" }, mc, h("span", { html: s }));
      li.addEventListener("click", function () { var v = !get(i); set(i, v); mc.classList.toggle("on", v); li.classList.toggle("on", v); App.buzz(8); });
      ul.appendChild(li);
    });
    return ul;
  }
  App.checklist = checklist;
  function emParts(D) {
    var em = D.em || "", items = D.emItems && D.emItems.length ? D.emItems.slice() : null, intro = "", dropped = "";
    var di = em.indexOf("<b>Dropped:</b>");
    if (di >= 0) { dropped = em.slice(di); em = em.slice(0, di); }
    var first = em.indexOf("☐");
    intro = first > 0 ? em.slice(0, first).trim() : "";
    if (!items) items = em.slice(first < 0 ? 0 : first).split("☐").map(function (s) { return s.replace(/\s*·\s*$/, "").replace(/\.\s*$/, "").trim(); }).filter(Boolean);
    return { intro: intro, items: items, dropped: dropped };
  }
  function phrasesCard(d, D) {
    var cards = D.phr.map(function (p) { return { p: p, c: App.cardById(p.card) }; });
    var wrap = h("div", { class: "card", id: "phrases" }), list = h("div");
    var cover = false;
    var bar = h("div", { class: "btns", style: { marginTop: 0, marginBottom: "6px" } },
      App.btn("Play all", function (e) {
        var b = e.currentTarget; var i = 0;
        (function next() { if (i >= cards.length) return; var c = cards[i++].c; App.playCard(c, b).then(function (ok) { if (ok) App.sleep(500).then(next); }); })();
      }, "sm", "play"),
      App.btn("Cover French", function (e) { cover = !cover; list.classList.toggle("cover", cover); e.currentTarget.lastChild.textContent = cover ? "Show French" : "Cover French"; }, "sm ghost", "eye"),
      App.btn("Study as cards", function () { App.go("review/day" + qs({ day: d })); }, "sm ghost", "cards"));
    cards.forEach(function (x) {
      var c = x.c, other = c.v === "ca" ? "fr" : "ca";
      var badge = c.mode === "EAR_ONLY" ? h("span", { class: "pill warn" }, "ear only") : c.mode === "PERSONALIZE" ? h("span", { class: "pill brand" }, "yours") : null;
      list.appendChild(h("div", { class: "phrase" },
        App.playBtn(function (b) { App.playCard(c, b, c.v); }, c.v === "ca" ? "ca" : "", "Play (" + c.v.toUpperCase() + ")"),
        h("div", { class: "grow" }, h("div", { class: "fr" }, x.p.fr, " ", badge), h("div", { class: "en" }, x.p.en), x.p.cue ? h("div", { class: "cue", html: x.p.cue }) : null),
        App.playBtn(function (b) { App.playCard(c, b, other); }, other === "ca" ? "ca" : "", "Play (" + other.toUpperCase() + ")")));
    });
    wrap.appendChild(bar); wrap.appendChild(list);
    return wrap;
  }
  function weekProof(w, W) {
    var ws = App.S.weeks[w] || (App.S.weeks[w] = { proof: [], pw: {} });
    ws.pw = ws.pw || {}; ws.proof = ws.proof || [];
    var box = h("div", { class: "card" }, h("h2", null, "Week " + w + " test"), h("p", { class: "small muted" }, "All must pass. Tick each line when it does."));
    W.proof.forEach(function (p, i) {
      var txt = p.replace(/\s*☐\s*/g, " ").trim(), on = !!ws.proof[i];
      var mc = h("button", { class: "mini-check" + (on ? " on" : "") }, App.ic("check"));
      var row = h("div", { class: "row", style: { alignItems: "flex-start", padding: "8px 0", borderBottom: "1px dashed var(--line)" } }, mc);
      var right = h("div", { class: "grow" });
      if (App.hasBlanks(txt)) right.appendChild(App.writeIns(txt, ws.pw[i] || [], function (k, v) { (ws.pw[i] = ws.pw[i] || [])[k] = v; App.save(); }));
      else right.appendChild(h("div", { html: txt, style: { fontSize: "14.5px" } }));
      row.appendChild(right);
      mc.addEventListener("click", function () { ws.proof[i] = !ws.proof[i]; mc.classList.toggle("on", ws.proof[i]); App.save(); App.buzz(10); if (ws.proof.filter(Boolean).length === W.proof.length) { App.confetti(); App.toast("Week test passed · Week " + w); } });
      box.appendChild(row);
    });
    if (W.adaptive) box.appendChild(App.btn("Adaptive rule for next week", function () { App.go("audit" + qs({ w: w })); }, "ghost sm block", "gauge"));
    return box;
  }
  function extrasEl(d, D) {
    var out = [];
    D.extras.forEach(function (x) {
      if (x === "proof") out.push(weekProof(D.w, App.week(D.w)));
      else if (x === "preply_log") out.push(App.li("school", "Preply session log", "Script, 5 corrections, the coach's #1 fix", function () { App.go("preply" + qs({ d: d })); }, "var(--p)"));
      else if (x === "missgrid") out.push(App.li("list", "Practice-test miss grid", "question number · part · why · trap type", function () { App.go("autopsy" + qs({ d: d, key: lastMockUpTo(d) })); }, "var(--c)"));
      else if (x === "gate1") out.push(App.li("flag", "Booking decision sheet", "HOLD · BOOK NOW · BOOK LATER", function () { App.go("gate1" + qs({ d: d })); }, "var(--bad)"));
      else if (x === "gate2") out.push(App.li("flag", "Final decision sheet", "GO · TRANSFER · CONDITIONAL GO", function () { App.go("gate2" + qs({ d: d })); }, "var(--bad)"));
      else if (x === "audit20") out.push(App.li("gauge", "Speaking audit /20", "Log the tutor's strict score + task levels", function () { App.go("speaklog" + qs({ d: d, add: 1 })); }, "var(--s)"));
      else if (x === "exam") out.push(App.li("flag", "Exam-day checklist", "Tick the night before + the morning of", function () { App.go("exam" + qs({ d: d })); }, "var(--bad)"));
    });
    if (!out.length) return null;
    var lists = out.filter(function (e) { return e.classList.contains("li"); }), cards = out.filter(function (e) { return !e.classList.contains("li"); });
    return h("div", null, h("div", { class: "sec-title" }, "Worksheets"), cards, lists.length ? h("div", { class: "list" }, lists) : null);
  }
  function emCard(d, D) {
    var P = emParts(D), s = App.S.days[d] || {}, got = s.emi || [];
    var card = h("div", { class: "card", id: "emergency", style: { borderLeft: "5px solid var(--accent)" } },
      h("h2", null, "Bad day? The 35-min minimum"),
      h("p", { class: "small muted" }, "Do only these and the streak survives. Never binge to catch up."),
      P.intro ? h("div", { class: "note", html: P.intro }) : null);
    card.appendChild(checklist(P.items, function (i) { return !!((App.S.days[d] || {}).emi || [])[i]; }, function (i, v) {
      var x = App.ds(d); x.emi = x.emi || []; x.emi[i] = v;
      var all = P.items.every(function (_, j) { return x.emi[j]; });
      if (all && !x.em) { x.em = true; App.addXP(20); App.toast("Minimum done · streak kept 🔥"); App.confetti(); }
      else if (!all) x.em = false;
      App.save();
    }));
    if (P.dropped) card.appendChild(h("div", { class: "note", html: P.dropped }));
    void got;
    return card;
  }
  // ------------------------------------------------------------------ 1-page Pre-Flight sheet: read once before the tasks, folds away once they start, prints to 1 page
  function dayStarted(d) {
    var rows = (App.S.days[d] || {}).rows || {}, skip = {};
    App.day(d).rows.forEach(function (r) { if (r.first) skip[r.id] = 1; });   // the cold "before" recording comes before the sheet
    return Object.keys(rows).some(function (k) {
      if (skip[k]) return false;
      var r = rows[k] || {}, w = r.w || {};
      return r.gate || (r.s || []).some(Boolean) || Object.keys(w).some(function (i) { return w[i] != null && String(w[i]).trim() !== ""; });
    });
  }
  function marksEl(marks) { return h("span", { class: "fr", lang: "fr" }, marks.map(function (m) { return m[1] ? h("span", { class: "sl" }, m[0]) : m[0]; })); }
  function sheetEl(P, notes, paper) {
    return h("div", { class: "pf-sheet" },
      h("div", { class: "pf-b" }, h("h4", null, "1 · Today's goal"), h("p", { class: "pf-goal" }, P.goal), P.why ? h("p", { class: "pf-why" }, "Why it matters for C16: " + P.why) : null),
      h("div", { class: "pf-b" }, h("h4", null, "2 · Sound box"), h("p", { class: "pf-key" }, "Grey letters are silent: don't say them."),
        h("ul", { class: "pf-snd" }, P.sounds.map(function (x) { return h("li", null, marksEl(x.marks), x.cue ? h("span", { class: "pf-cue" }, " → " + x.cue) : null); }))),
      h("div", { class: "pf-b" }, h("h4", null, "3 · Phrases to own"),
        h("table", { class: "pf-t" }, h("tbody", null, P.chunks.map(function (c) { return h("tr", null, h("td", null, c.en), h("td", { class: "fr", lang: "fr" }, c.fr)); })))),
      h("div", { class: "pf-b" }, h("h4", null, P.rules.length > 1 ? "4 · Two rules" : "4 · One rule"), h("ul", { class: "pf-rules" }, P.rules.map(function (r) { return h("li", null, r); }))),
      h("div", { class: "pf-b" }, h("h4", null, "5 · Close the notes. Say these in French, aloud"), h("ol", { class: "pf-say" }, P.recall.map(function (r) { return h("li", null, "“" + r + "”"); }))),
      P.terms.length ? h("div", { class: "pf-terms" }, P.terms.map(function (t) { return h("div", null, h("b", null, t.term), ": " + t.text); })) : null,
      notes ? h("div", { class: "pf-b pf-mine" }, h("h4", null, "My notes"), h("p", { class: "pf-notes" }, notes))
        : paper ? h("div", { class: "pf-b pf-mine" }, h("h4", null, "My notes"), [1, 2, 3, 4].map(function () { return h("div", { class: "pf-line" }); })) : null);
  }
  App.printSheet = function (d) {
    var D = App.day(d), lg = (App.S.days[d] || {}).log || {}, old = document.getElementById("psheet");
    if (old) old.remove();
    var note = App.S.set.pfNotes ? String(lg.note || "").trim() : "";
    if (note.length > 600) note = note.slice(0, 600) + "…";
    var page = h("div", { id: "psheet", class: "nogl" },
      h("div", { class: "pf-head" }, h("b", null, "C16 · Today on 1 page · Day " + d + " of 140"), h("span", null, App.strip(D.title) + " · " + L.fmtDate(App.dateOf(d), true))),
      sheetEl(L.preflight(D), note, true));
    document.body.appendChild(page); document.body.classList.add("print-sheet");
    function done() { document.body.classList.remove("print-sheet"); page.remove(); window.removeEventListener("afterprint", done); }
    window.addEventListener("afterprint", done);
    window.print();
  };
  function saveNote(d, src) {   // the sheet's notes box and the Day log's note box are the same note
    var x = App.ds(d); x.log = Object.assign(x.log || {}, { note: src.value }); App.save();
    Array.prototype.forEach.call(document.querySelectorAll("textarea.daynote"), function (t) { if (t !== src && t.getAttribute("data-d") === String(d)) t.value = src.value; });
  }
  function preflightCard(d, D) {
    var unlocked = false, det = h("details", { class: "card preflight", id: "preflight" });
    var first = D.rows.filter(function (r) { return r.first; })[0];
    function firstOpen() { var s = first && App.S.days[d] && App.S.days[d].rows[first.id]; return !!first && !(s && s.gate); }
    det.open = !dayStarted(d) && !firstOpen();
    var state = h("span", { class: "pf-state" });
    function label() {
      state.textContent = firstOpen() ? "Wait: do the first task below before this sheet (your “before” recording, with no practice). Then read it."
        : dayStarted(d) ? "Your tasks have started: work from memory now." : "Read it once (3 min), then start the tasks.";
    }
    label();
    var sum = h("summary", null, h("b", null, "Today on 1 page"), state);
    sum.addEventListener("click", function (e) {
      if (!det.open && firstOpen() && !unlocked) { e.preventDefault(); App.confirm("Do the “before” recording first?", "It should capture how you sound with no practice. Reading the sheet first spoils it.", "Open anyway").then(function (ok) { if (ok) { unlocked = true; det.open = true; } }); return; }
      if (det.open || unlocked || !dayStarted(d)) return;
      e.preventDefault();
      App.confirm("Open the sheet again?", "Today's tasks have started. Try from memory first: peeking now makes the practice weaker.", "Open anyway")
        .then(function (ok) { if (ok) { unlocked = true; det.open = true; } });
    });
    det.appendChild(sum);
    det.appendChild(sheetEl(L.preflight(D), ""));
    var lg = (App.S.days[d] || {}).log || {};
    var ta = h("textarea", { class: "input daynote", rows: 3, "data-d": String(d), placeholder: "My notes for Day " + d + " (same note as the Day log at the bottom)", "aria-label": "My notes for Day " + d });
    ta.value = lg.note || "";
    ta.addEventListener("input", function () { saveNote(d, ta); });
    var inc = h("input", { type: "checkbox", id: "pfinc" }); inc.checked = !!App.S.set.pfNotes;
    inc.addEventListener("change", function () { App.S.set.pfNotes = inc.checked; App.save(); });
    det.appendChild(h("div", { class: "pf-tools" },
      h("label", { class: "field" }, h("span", null, "My notes"), ta),
      App.native ? null : h("div", { class: "row", style: { gap: "10px", flexWrap: "wrap", alignItems: "center" } },
        App.btn("Print / Save 1-page PDF", function () { App.printSheet(d); }, "sm", "download"),
        h("label", { class: "small", for: "pfinc", style: { display: "flex", gap: "6px", alignItems: "center" } }, inc, "Print my notes too"))));
    det.fold = function (anchor) {   // a task changed on this screen: fold once, keeping that task still under the finger
      label();
      if (first && !firstOpen() && !dayStarted(d) && !det.open) { det.open = true; return; }   // "before" recording done: now read the sheet
      if (!det.open || unlocked || !dayStarted(d)) return;
      var v = document.getElementById("view"), y0 = anchor ? anchor.getBoundingClientRect().top : 0;
      det.open = false;
      if (v && anchor) v.scrollTop += anchor.getBoundingClientRect().top - y0;   // 0 where the browser already anchored the scroll
    };
    return det;
  }

  function recallCard(d, D) {
    var s = App.S.days[d] || {};
    var mc = h("button", { class: "mini-check" + (s.recall ? " on" : "") }, App.ic("check"));
    var c = h("div", { class: "card" }, h("h2", null, "Pre-sleep recall (5 min)"),
      h("p", { class: "small" }, "Lights dimmed, no notes: hear the day's phrases in your head, then say them."),
      D.recallExtra ? h("div", { class: "focus-line", html: D.recallExtra }) : null,
      h("div", { class: "row", style: { cursor: "pointer", marginTop: "8px" }, onclick: function () { var x = App.ds(d); x.recall = !x.recall; mc.classList.toggle("on", x.recall); App.save(); App.buzz(10); } }, mc, h("b", null, "Recall done")));
    return c;
  }
  function logCard(d) {
    var s = App.S.days[d] || {}, lg = s.log || {};
    var mins = h("input", { class: "input", type: "number", inputmode: "numeric", placeholder: "minutes", value: lg.mins || "" });
    var note = h("textarea", { class: "input daynote", "data-d": String(d), placeholder: "What worked, what to fix tomorrow…" }); note.value = lg.note || "";
    var seg = h("div", { class: "seg" });
    ["😫", "😕", "🙂", "😀", "🔥"].forEach(function (e, i) {
      var b = h("button", { class: lg.energy === i + 1 ? "on" : "" }, e);
      b.onclick = function () { App.ds(d).log = Object.assign(App.ds(d).log || {}, { energy: i + 1 }); Array.prototype.forEach.call(seg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); App.save(); };
      seg.appendChild(b);
    });
    function upd() { var x = App.ds(d); x.log = Object.assign(x.log || {}, { mins: +mins.value || 0 }); App.save(); }
    mins.addEventListener("input", upd); note.addEventListener("input", function () { saveNote(d, note); });
    return h("div", { class: "card" }, h("h2", null, "Day log"), h("label", { class: "field" }, h("span", null, "Active minutes today"), mins),
      h("label", { class: "field" }, h("span", null, "Energy"), seg), h("label", { class: "field" }, h("span", null, "Note"), note));
  }
  App.pomodoro = function (focus, rest) {
    App.timer.start(focus * 60, "Focus " + focus + " min", { keep: true, onDone: function () {
      App.toast("Break: " + rest + " min, screen off", 4000);
      App.timer.start(rest * 60, "Break " + rest + " min", { keep: true, onDone: function () { App.toast("Break over · next focus block", 4000); } });
    } });
    App.toast("Focus block started · " + focus + " / " + rest);
  };
  function breaksOf(D) {
    var c = D.chips.filter(function (x) { return x[0] === "Breaks"; })[0], m = c && /(\d+)\s*\/\s*(\d+)/.exec(c[1]);
    return m ? [+m[1], +m[2]] : [25, 5];
  }
  App.jumpSheet = function () {
    var cur = App.dayN(), grid = h("div", { class: "heat", style: { marginTop: "6px" } });
    for (var w = 1; w <= 20; w++) {
      grid.appendChild(h("div", { class: "wk" }, "W" + w));
      for (var i = 0; i < 7; i++) {
        (function (d) {
          var st = App.dayStatus(d);
          grid.appendChild(h("button", { class: (st !== "none" ? st : "") + (d === cur && App.dayRaw() >= 1 ? " today" : "") + (d > cur ? " future" : "") + (C.mocks[d] || d === 91 || d === 98 || d === 124 ? " gate" : ""), onclick: function () { App.closeSheet(); App.go("day/" + d); } }, d));
        })((w - 1) * 7 + i + 1);
      }
    }
    App.sheet(h("div", null, h("h2", null, "Jump to a day"),
      h("div", { class: "legend" }, h("span", null, h("i", { style: { background: "var(--ok)" } }), "all done"), h("span", null, h("i", { style: { background: "var(--accent)" } }), "minimum"), h("span", null, h("i", { style: { background: "color-mix(in srgb, var(--ok) 35%, var(--surface2))" } }), "started"), h("span", null, h("i", { style: { background: "var(--bad)", borderRadius: "50%", width: "8px", height: "8px" } }), "decision / practice test")),
      grid,
      h("div", { class: "btns" }, h("button", { class: "btn ghost", onclick: function () { App.closeSheet(); App.go("weeks"); } }, "All 20 weeks"))));
  };

  // ------------------------------------------------------------------ catch-up after missed days + weekly backup (Today only)
  var CU_WHY = { 1: "decision point", 2: "shown once in the course", 3: "speaking run" };
  function catchupCard(d) {
    var S = App.S, cu = S.cu || (S.cu = { skip: {} }), today = App.todayISO();
    if (cu.hide === today) return null;
    var res = L.catchup(App.tasks, function (x, rid) { var s = S.days[x]; return !!(s && s.rows[rid] && s.rows[rid].gate); }, d, cu.skip);
    if (!res.items.length) return null;
    var card = h("div", { class: "card", id: "catchup", style: { borderLeft: "5px solid var(--warn)" } },
      h("h2", null, "Catch up from missed days"),
      h("p", { class: "small muted" }, "Only tasks the plan never brings back. Cards and listening already roll forward. Do at most one a day, after today's tasks: never binge."));
    function refresh() { var n = catchupCard(d); if (n) card.replaceWith(n); else card.remove(); }
    res.items.forEach(function (it) {
      var r = App.tasks(it.d).filter(function (x) { return x.id === it.rid; })[0]; if (!r) return;
      var go = App.launchers(it.d, r).filter(function (a) { return a.go && !a.alt; })[0];
      card.appendChild(h("div", { class: "cardline", style: { flexWrap: "wrap" } },
        h("div", { class: "grow", style: { minWidth: "200px" } }, h("b", { html: App.slotTitle(r.slot) }),
          h("div", { class: "tiny muted" }, "Day " + it.d + " · " + App.fmt(it.d) + " · " + CU_WHY[it.tier])),
        h("div", { class: "row", style: { gap: "6px" } },
          App.btn("Open", function () { App.go(go ? go.go : "day/" + it.d); }, "sm", go ? go.ic : "today"),
          App.btn("Done", function () { App.rowResult(it.d, it.rid, { gate: true }); App.toast("Ticked on Day " + it.d); refresh(); }, "sm ghost", "check"),
          App.btn("Skip", function () { cu.skip[it.d + ":" + it.rid] = 1; App.save(); refresh(); }, "sm ghost"))));
    });
    card.appendChild(h("div", { class: "row small muted", style: { marginTop: "8px", gap: "8px" } },
      h("span", { class: "grow" }, res.more ? "+" + res.more + " more after these" : ""),
      h("button", { class: "chip-btn", onclick: function () { cu.hide = today; App.save(); card.remove(); } }, "Hide for today")));
    return card;
  }
  function backupCard() {
    var S = App.S, today = App.todayISO();
    if (!S.firstUse) { S.firstUse = today; App.save(); }
    if (!L.backupDue(S.lastBackup, S.firstUse, S.bkUntil, today)) return null;
    var ago = L.daysBetween(L.parseISO(S.lastBackup || S.firstUse), App.today());
    var card = h("div", { class: "card", id: "backup-nudge" },
      h("h2", null, "Weekly backup"),
      h("p", { class: "small muted" }, (S.lastBackup ? "Last backup " + ago + " days ago. " : "No backup yet. ") +
        "Your progress lives only on this phone: one small file keeps it if the phone is lost, reset or replaced. Keep a copy off the phone, for example on your computer."),
      h("div", { class: "btns" },
        App.btn("Back up now", function () { App.backupNow(function (ok) { if (ok) card.remove(); }); }, "", "download"),
        App.btn("In 3 days", function () { S.bkUntil = App.isoPlus(3); App.save(); card.remove(); }, "ghost")));
    return card;
  }

  // ------------------------------------------------------------------ the day page
  function renderDay(scr, d, isToday) {
    var D = App.day(d), W = App.week(D.w), raw = App.dayRaw();
    App.title(isToday ? "Today" : "Day " + d);
    App.topRight(h("span", { class: "pill warn", title: "Streak" }, App.ic("fire", "tiny-ic"), String(App.streak())), App.iconBtn("grid", "Jump to a day", App.jumpSheet));
    var ring = App.ring(0, "");
    function updRing() { var n = App.tasks(d).length, g = App.gatesDone(d); ring.set(n ? g / n : 0, g + "/" + n); }
    updRing();
    // one big obvious next step: opens the first unfinished task and scrolls to it
    var startSub = h("span", { class: "sub" });
    var startBtn = h("button", { class: "start-btn", onclick: function () {
      var t = nextTask();
      if (!t) { App.toast("All tasks done today 🎉"); return; }
      if (!t.classList.contains("open")) t.querySelector(".task-head").click();
      t.scrollIntoView({ behavior: "smooth", block: "start" });
    } }, App.ic("play"), h("span", { class: "lbl" }, h("b", null, "Start next task"), startSub));
    function nextTask() { return Array.prototype.filter.call(document.querySelectorAll(".task"), function (e) { return !e.classList.contains("done"); })[0]; }
    function updNext() {
      var t = nextTask(), ttl = t && t.querySelector(".task-title");
      startSub.textContent = t ? (ttl ? ttl.textContent : "") : "All done for today ✓";
      startBtn.classList.toggle("all-done", !t);
      startBtn.firstChild.replaceWith(App.ic(t ? "play" : "check"));
    }
    var nav = h("div", { class: "daynav" },
      d > 1 ? h("button", { class: "chip-btn", onclick: function () { App.go("day/" + (d - 1), true); } }, App.ic("chevl"), "Day " + (d - 1)) : null,
      h("button", { class: "chip-btn", onclick: function () { App.go("week/" + D.w); } }, "Week " + D.w),
      d < 140 ? h("button", { class: "chip-btn", onclick: function () { App.go("day/" + (d + 1), true); } }, "Day " + (d + 1), App.ic("chev")) : null,
      !isToday && raw >= 1 && raw <= 140 && d !== raw ? h("button", { class: "chip-btn", onclick: function () { App.tab("today"); } }, "Today") : null);
    var when = d === raw ? "Today · " : d === raw - 1 ? "Yesterday · " : d === raw + 1 ? "Tomorrow · " : "";
    scr.appendChild(h("div", { class: "hero" },
      h("div", { class: "ring-wrap" }, ring, h("div", { class: "ring-sub" }, "done")),
      h("div", { class: "hero-text" },
        h("div", { class: "eyebrow" }, "Day " + d + " of 140 · Week " + D.w + " · " + (D.type === "O" ? "day-off plan (longer)" : "workday plan (shorter)")),
        h("h1", { html: D.title }),
        h("div", { class: "meta" }, when + L.fmtDate(App.dateOf(d), true) + " · " + (PHASE[D.phaseName] || D.phaseName)),
        h("div", { class: "meta", html: "Level goal: " + D.target + " · " + D.hook })),
      nav, startBtn));
    if (D.goal) scr.appendChild(h("div", { class: "goal-line" }, h("div", { class: "g" }, h("b", null, "Today: "), D.goal.skill), h("div", { class: "small muted" }, "Why it matters for C16: " + D.goal.why)));
    // quick actions
    var due = App.SRS ? App.SRS.counts() : { due: 0, newLeft: 0 };
    var br = breaksOf(D);
    scr.appendChild(h("div", { class: "quick" },
      h("button", { class: "qa" + (due.due + due.newLeft ? " on" : ""), onclick: function () { App.go(due.due ? "review/due" : "review/new"); } }, App.ic("cards"), h("span", { class: "n" }, String(due.due + due.newLeft)), due.due ? "cards to study" : "new cards"),
      h("button", { class: "qa", onclick: function () { App.pomodoro(br[0], br[1]); } }, App.ic("timer"), h("span", { class: "n" }, br[0] + "/" + br[1]), "focus timer"),
      h("button", { class: "qa", onclick: function () { var e = document.getElementById("emergency"); if (e) e.scrollIntoView({ behavior: "smooth" }); } }, App.ic("bolt"), h("span", { class: "n" }, "35 min"), "bad day?")));
    scr.appendChild(h("details", { class: "day-details" }, h("summary", null, "Today's details", h("span", { class: "muted small" }, " · time, cards, tutor")), chipsEl(D)));
    if (isToday) { [catchupCard(d), backupCard()].forEach(function (c) { if (c) scr.appendChild(c); }); }
    // why + probe
    var why = h("div", { class: "box info" }, h("h3", null, "Warm-up question (2 min)"), h("div", { html: D.probe }),
      h("details", { style: { marginTop: "8px" } }, h("summary", { style: { fontWeight: 700, cursor: "pointer" } }, "Why today works"), h("p", { class: "small", html: D.why }), D.tier ? h("p", { class: "tiny muted", html: "Based on: " + D.tier }) : null));
    scr.appendChild(why);
    var pf = preflightCard(d, D);
    scr.appendChild(pf);
    if (D.setup && D.setup.length) {
      var s = App.S.days[d] || {};
      scr.appendChild(h("div", { class: "card" }, h("h2", null, "Before you start"),
        checklist(D.setup, function (i) { return !!(((App.S.days[d] || {}).setup) || [])[i]; }, function (i, v) { var x = App.ds(d); x.setup = x.setup || []; x.setup[i] = v; App.save(); })));
      void s;
    }
    // blocks + tasks
    D.rows.forEach(function (r) {
      if (r.block) scr.appendChild(h("div", { class: "block-title", html: r.block }));
      else scr.appendChild(taskEl(d, r, function (el) { updRing(); pf.fold(el); setTimeout(updNext, 0); }));
    });
    updNext();
    // phrases
    scr.appendChild(h("div", { class: "sec-title" }, "Today's phrases", h("small", null, D.phr.length + " cards · tap ▶ for 🇫🇷 / 🇨🇦")));
    scr.appendChild(phrasesCard(d, D));
    if (D.spot && D.spot.length) scr.appendChild(h("div", { class: "card" }, h("h2", { html: D.spotTitle || "Watch out for these" }), h("ul", { style: { paddingLeft: "18px", margin: 0 } }, D.spot.map(function (x) { return h("li", { html: x, style: { margin: "6px 0", fontSize: "14.5px" } }); }))));
    var ex = extrasEl(d, D); if (ex) scr.appendChild(ex);
    scr.appendChild(recallCard(d, D));
    scr.appendChild(emCard(d, D));
    scr.appendChild(logCard(d));
    scr.appendChild(h("div", { class: "btns" }, d > 1 ? App.btn("Day " + (d - 1), function () { App.go("day/" + (d - 1), true); }, "ghost", "chevl") : null,
      d < 140 ? App.btn("Day " + (d + 1), function () { App.go("day/" + (d + 1), true); }, "ghost") : null));
  }

  function renderPrestart(scr) {
    var raw = App.dayRaw(), n = 1 - raw;
    App.title("Today");
    scr.appendChild(h("div", { class: "hero" }, h("div", { class: "hero-text", style: { paddingRight: 0 } },
      h("div", { class: "eyebrow" }, "Before Day 1"),
      h("h1", null, n === 1 ? "Day 1 starts tomorrow" : "Day 1 starts in " + n + " days"),
      h("div", { class: "meta" }, "Day 1 = " + L.fmtDate(App.dateOf(1), true) + " · exam day (Day 140) = " + L.fmtDate(App.dateOf(140), true)))));
    scr.appendChild(h("div", { class: "list" },
      App.li("settings", "First-time setup (45–60 min)", "Do this once before Day 1", function () { App.go("guide/g5"); }, "var(--accent)"),
      App.li("today", "Preview Day 1", "Sound Before Spelling", function () { App.go("day/1"); }),
      App.li("book", "How to use this course", "Day types, daily time, how a task counts as done", function () { App.go("guide/g0"); }),
      App.li("edit", "Change the Day 1 date", "Settings → Day 1", function () { App.go("settings"); })));
  }
  function renderAfter(scr) {
    App.title("Today");
    scr.appendChild(h("div", { class: "hero" }, h("div", { class: "hero-text", style: { paddingRight: 0 } },
      h("div", { class: "eyebrow" }, "After Day 140"),
      h("h1", null, "The 140 days are done"),
      h("div", { class: "meta" }, "Results arrive about 14 days after the exam. Keep 15 min of French audio daily until then."))));
    scr.appendChild(h("div", { class: "list" },
      App.li("today", "Results + retake dates", "Exam date planner", function () { App.go("tdates"); }),
      App.li("route", "Your journey", "Streak, practice tests, speaking scores", function () { App.tab("journey"); }),
      App.li("today", "Open Day 140", "Exam day", function () { App.go("day/140"); })));
  }

  App.route("today", "today", function (scr) {
    var raw = App.dayRaw();
    if (raw < 1) return renderPrestart(scr);
    if (raw > 140) return renderAfter(scr);
    renderDay(scr, raw, true);
  });
  App.route("day", "today", function (scr, args) {
    var d = Math.min(140, Math.max(1, parseInt(args[0], 10) || 1));
    renderDay(scr, d, false);
  });

  // ------------------------------------------------------------------ week pages
  App.route("week", "today", function (scr, args) {
    var w = Math.min(20, Math.max(1, parseInt(args[0], 10) || 1)), W = App.week(w);
    App.title("Week " + w);
    var days = []; for (var d = (w - 1) * 7 + 1; d <= w * 7; d++) days.push(d);
    var full = days.filter(function (x) { return App.dayStatus(x) === "full" || App.dayStatus(x) === "min"; }).length;
    var ring = App.ring(full / 7, full + "/7");
    scr.appendChild(h("div", { class: "hero" },
      h("div", { class: "ring-wrap" }, ring, h("div", { class: "ring-sub" }, "days")),
      h("div", { class: "hero-text" }, h("div", { class: "eyebrow" }, "Week " + w + " · " + (["", "Building the basics", "Exam practice", "Last week"][W.phase] || "") + " · " + L.fmtDate(App.dateOf(days[0])) + " – " + L.fmtDate(App.dateOf(days[6]))),
        h("h1", { html: W.title }), h("div", { class: "meta" }, "Target " + W.target + " · " + W.hours + " h this week")),
      h("div", { class: "daynav" }, w > 1 ? h("button", { class: "chip-btn", onclick: function () { App.go("week/" + (w - 1), true); } }, App.ic("chevl"), "Week " + (w - 1)) : null,
        w < 20 ? h("button", { class: "chip-btn", onclick: function () { App.go("week/" + (w + 1), true); } }, "Week " + (w + 1), App.ic("chev")) : null)));
    scr.appendChild(h("div", { class: "box info" }, h("h3", null, "Mission"), h("div", { html: W.mission })));
    scr.appendChild(h("div", { class: "chips" },
      [["Hours", W.hoursTxt], ["New cards/day", W.ankiNew], ["Cards so far", W.cumAnki], ["Reviews/day", "~" + W.dueMin + " min"], ["Time split", W.strands], ["Breaks", W.breaks], ["Preply", W.preply]].map(function (c) { return h("span", { class: "kv", html: "<b>" + c[0] + "</b>" + c[1] }); })));
    scr.appendChild(h("div", { class: "sec-title" }, "Day by day"));
    scr.appendChild(h("div", { class: "list" }, W.themes.map(function (t) {
      var st = App.dayStatus(t.d), col = st === "full" ? "var(--ok)" : st === "min" ? "var(--accent)" : st === "part" ? "var(--a)" : "var(--muted)";
      return App.li(st === "full" ? "check" : "today", "Day " + t.d + " · " + (t.t === "O" ? "day off" : "workday") + (t.d === App.dayRaw() ? " · today" : ""), t.x, function () { App.go("day/" + t.d); }, col);
    })));
    scr.appendChild(h("div", { class: "sec-title" }, "Locked weekly components"));
    scr.appendChild(h("div", { class: "card" }, W.comp.map(function (c) { return h("div", { style: { padding: "7px 0", borderBottom: "1px solid var(--line)" } }, h("div", { style: { fontWeight: 800, fontSize: "13.5px", color: "var(--brand)" } }, c[0]), h("div", { class: "small", html: c[1] })); })));
    scr.appendChild(h("div", { class: "sec-title" }, "Week test · Day " + W.proofDay));
    scr.appendChild(weekProof(w, W));
  });
  App.route("weeks", "today", function (scr) {
    App.title("All 20 weeks");
    var cur = App.day(App.dayN()).w;
    scr.appendChild(h("div", { class: "list" }, C.weeks.map(function (W) {
      var days = 0; for (var d = (W.w - 1) * 7 + 1; d <= W.w * 7; d++) if (App.dayStatus(d) === "full" || App.dayStatus(d) === "min") days++;
      return App.li(W.w === cur ? "star" : "today", "Week " + W.w + " · " + W.title, (["", "Building the basics", "Exam practice", "Last week"][W.phase] || "") + " · " + W.target + " · " + days + "/7 days done", function () { App.go("week/" + W.w); }, W.w === cur ? "var(--accent)" : null);
    })));
  });
})();
