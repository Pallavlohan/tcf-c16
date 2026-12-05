/* C16 CLB5 · Journey: progress map, mocks, speaking scores, errors, gates, T-dates, exam day, guide, links, settings. */
(function () {
  "use strict";
  var App = window.App, C = App.C, L = App.L, h = App.h, qs = App.qs;
  var NS = "http://www.w3.org/2000/svg";
  function sv(tag, a, txt) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; }
  function rowOf(d, rid) { return d && rid && App.day(+d) ? App.day(+d).rows.filter(function (r) { return r.id === rid; })[0] : null; }
  function num(v) { return v === "" || v == null || isNaN(+v) ? null : +v; }
  function input(ph, val, mode, type) { var i = h("input", { class: "input", placeholder: ph || "", type: type || "text", value: val == null ? "" : val }); if (mode) i.inputMode = mode; return i; }
  function field(label, el) { return h("label", { class: "field" }, h("span", null, label), el); }
  function segOf(opts, cur, on) {
    var s = h("div", { class: "seg" });
    opts.forEach(function (o) { var b = h("button", { class: cur === o[0] ? "on" : "" }, o[1]); b.onclick = function () { Array.prototype.forEach.call(s.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); on(o[0]); }; s.appendChild(b); });
    return s;
  }

  // ------------------------------------------------------------------ SVG line chart
  App.chart = function (pts, o) {
    var W = 340, H = 180, P = { l: 34, r: 10, t: 12, b: 24 }, min = o.min, max = o.max;
    var xs = pts.map(function (p) { return p.x; }), x0 = Math.min.apply(null, xs.concat([o.x0 || 1])), x1 = Math.max.apply(null, xs.concat([o.x1 || 140]));
    function X(x) { return P.l + (W - P.l - P.r) * (x - x0) / Math.max(1, x1 - x0); }
    function Y(y) { return H - P.b - (H - P.t - P.b) * (y - min) / (max - min); }
    var svg = sv("svg", { class: "chart", viewBox: "0 0 " + W + " " + H });
    svg.appendChild(sv("line", { class: "axis", x1: P.l, y1: H - P.b, x2: W - P.r, y2: H - P.b }));
    (o.refs || []).forEach(function (r) {
      svg.appendChild(sv("line", { class: "ref", x1: P.l, y1: Y(r.y), x2: W - P.r, y2: Y(r.y), stroke: r.c }));
      svg.appendChild(sv("text", { x: W - P.r, y: Y(r.y) - 3, "text-anchor": "end", fill: r.c }, r.label));
    });
    [min, max].forEach(function (v) { svg.appendChild(sv("text", { x: P.l - 4, y: Y(v) + 3, "text-anchor": "end" }, v)); });
    svg.appendChild(sv("text", { x: P.l, y: H - 6 }, "Day " + x0)); svg.appendChild(sv("text", { x: W - P.r, y: H - 6, "text-anchor": "end" }, "Day " + x1));
    if (pts.length) {
      var d = pts.map(function (p, i) { return (i ? "L" : "M") + X(p.x).toFixed(1) + " " + Y(Math.max(min, Math.min(max, p.y))).toFixed(1); }).join(" ");
      svg.appendChild(sv("path", { class: "line", d: d }));
      pts.forEach(function (p) { svg.appendChild(sv("circle", { class: "dot", cx: X(p.x), cy: Y(Math.max(min, Math.min(max, p.y))), r: 4 })); });
    }
    return svg;
  };

  // ------------------------------------------------------------------ mocks
  function mockRows() {
    var out = [];
    C.days.forEach(function (D) { D.rows.forEach(function (r) { if (r.tool === "mock") out.push({ d: D.d, key: App.mockKey(D.d), n: r.p.n, label: r.p.n ? "Practice test #" + r.p.n : r.p.label, slot: r.slot, row: r, pct: /%/.test(r.w || "") }); }); });
    return out;
  }
  App.mockRows = mockRows;
  App.route("mocks", "journey", function (scr) {
    App.title("Listening practice tests");
    var rows = mockRows(), pts = [];
    rows.forEach(function (m) { var s = App.S.mocks[m.key]; if (s && s.score != null && !m.pct) pts.push({ x: m.d, y: s.score }); });
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Scores /699"),
      App.chart(pts, { min: 250, max: 550, x0: 84, x1: 140, refs: [{ y: 369, label: "NCLC 5 · 369", c: "var(--warn)" }, { y: 398, label: "NCLC 6 · 398", c: "var(--ok)" }] }),
      h("p", { class: "small muted" }, "You need 369 (NCLC 5); the plan aims for 400+. The final decision wants practice tests #12–14 all at 398 or more.")));
    var fh = (App.S.studio && App.S.studio.r && App.S.studio.r.full) || [], lf = fh[fh.length - 1];
    scr.appendChild(h("div", { class: "list" }, App.li("trophy", "Full practice test · in the app", lf ? fh.length + " taken · last " + lf.score + "/" + lf.total + " on Day " + lf.d + (L.mockLabel(lf) ? " · " + L.mockLabel(lf) : "") : "39 items · easy → hard · 35 min · try one around Days 42, 56 and 70", function () { App.go("radio" + qs({ full: 1, n: 39 })); }, "var(--c)")));
    scr.appendChild(h("div", { class: "list" }, rows.map(function (m) {
      var s = App.S.mocks[m.key] || {}, sub = m.pct ? (s.pct != null ? s.pct + "% raw (free items)" : "raw % · not logged") : (s.score != null ? s.score + " /699 · " + L.nclcListening(s.score) + (s.raw != null ? " · raw " + s.raw + "/39" : "") : "not logged");
      return App.li(s.score != null || s.pct != null ? "check" : "headphones", "Day " + m.d + " · " + m.label, sub, function () { App.go("mock" + qs({ key: m.key, d: m.d, rid: m.row.id })); }, s.score != null || s.pct != null ? "var(--ok)" : null);
    })));
  });
  App.route("mock", "journey", function (scr, args, q) {
    var key = q.key || App.mockKey(+q.d || App.dayN()), m = mockRows().filter(function (x) { return x.key === key; })[0];
    if (!m) { scr.appendChild(h("div", { class: "empty" }, "No practice test on this day.")); return; }
    var rid = q.rid && rowOf(q.d, q.rid) && rowOf(q.d, q.rid).tool === "mock_score" ? q.rid : (q.rid || m.row.id), d = +q.d || m.d;
    App.title(m.label);
    var s = App.S.mocks[key] || {};
    scr.appendChild(h("div", { class: "card" }, h("h2", { html: App.slotTitle(m.slot) }), h("ul", { class: "steps" }, m.row.steps.map(function (x) { return h("li", null, h("span", { html: "• " + x })); }))));
    var cl = h("div", { class: "clock mono center" }, "35:00"), started = false;
    var startB = App.btn("Start 35:00", function () {
      if (started) { App.timer.stop(true); started = false; startB.lastChild.textContent = "Start 35:00"; cl.textContent = "35:00"; return; }
      started = true; startB.lastChild.textContent = "Stop";
      App.timer.start(35 * 60, m.label, { hidePill: true, onTick: function (l) { cl.textContent = App.mmss(Math.ceil(l)); }, onDone: function () { App.toast("Time · write the score now", 4000); started = false; startB.lastChild.textContent = "Start 35:00"; } });
    }, "block", "timer");
    scr.appendChild(h("div", { class: "card center" }, h("p", { class: "small muted" }, "Ear priming first: 2 min of familiar French at 1.0×. Then single play, zero pauses, no scrap paper."), cl, startB));
    var f = h("div", { class: "card" }, h("h2", null, "Score"));
    var sc = input(m.pct ? "correct" : "e.g. 405", m.pct ? s.ok : s.score, "numeric"), raw = input(m.pct ? "items" : "e.g. 27", m.pct ? s.of : s.raw, "numeric");
    var out = h("p", { class: "small" });
    function upd() {
      var a = num(sc.value), b = num(raw.value);
      out.textContent = m.pct ? (a != null && b ? Math.round(100 * a / b) + "% raw · free official items give a raw %, not /699" : "") : (a != null ? L.nclcListening(a) + (a >= 398 ? " · on track for the final decision" : a >= 369 ? " · passes NCLC 5, below the 398 buffer" : " · below NCLC 5") : "");
    }
    sc.addEventListener("input", upd); raw.addEventListener("input", upd); upd();
    App.add(f, [field(m.pct ? "Correct answers" : "Scaled score /699", sc), field(m.pct ? "Out of (items)" : "Raw /39", raw), out,
      App.btn("Save score", function () {
        var a = num(sc.value), b = num(raw.value); if (a == null) { App.toast("Enter the score first"); return; }
        var rec = App.S.mocks[key] || (App.S.mocks[key] = { misses: [] });
        rec.d = m.d; rec.at = App.todayISO();
        if (m.pct) { rec.ok = a; rec.of = b; rec.pct = b ? Math.round(100 * a / b) : null; } else { rec.score = a; rec.raw = b; }
        App.addXP(25); App.save(); App.sfx("done");
        var row = rowOf(d, rid);
        if (row) App.rowResult(d, rid, { w: m.pct ? { 0: a, 1: b, 2: rec.pct } : { 0: a, 1: b }, gate: true });
        App.toast("Saved · " + (m.pct ? rec.pct + "%" : a + " /699"));
        App.go("autopsy" + qs({ key: key, d: d }), true);
      }, "block", "check")]);
    scr.appendChild(f);
    scr.appendChild(h("div", { class: "list" }, App.li("list", "Miss grid", "Question number · part · cause · trap", function () { App.go("autopsy" + qs({ key: key, d: d })); }),
      App.li("link", "Where the practice tests come from", "Réussir TCF Canada · TV5Monde · official samples", function () { App.go("links"); })));
  });
  var CAUSES = ["Didn't catch the words", "Paraphrase (same idea, new words)", "True but irrelevant", "Number / date / time", "Canadian accent or word", "Fast speech / linking", "Negation or nuance", "Vocabulary gap", "Ran out of time / guessed"];
  function band(qn) { return qn <= 14 ? "1–14" : qn <= 29 ? "15–29" : "30–39"; }
  App.route("autopsy", "journey", function (scr, args, q) {
    var key = q.key || App.mockKey(+q.d || App.dayN()), m = mockRows().filter(function (x) { return x.key === key; })[0], d = +q.d || (m ? m.d : App.dayN());
    App.title("Autopsy · " + (m ? m.label : key));
    var rec = App.S.mocks[key] || (App.S.mocks[key] = { misses: [], d: m ? m.d : d });
    rec.misses = rec.misses || [];
    var qn = input("Question #", "", "numeric", "number"), cause = h("select", { class: "input" }, CAUSES.map(function (c) { return h("option", null, c); })), note = input("chunk you missed (optional)");
    var list = h("div"), stats = h("div");
    scr.appendChild(h("div", { class: "box info small" }, "Log every miss. Re-play each Q15–29 miss once, audio only, and say the right option as a paraphrase. Pick ≤ 3 chunks for tonight's cards."));
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Add a miss"), h("div", { class: "grid2" }, qn, cause), field("Chunk / note", note),
      App.btn("Add miss", function () {
        var n = num(qn.value); if (!n || n < 1 || n > 39) { App.toast("Question number must be 1–39"); return; }
        rec.misses.push({ q: n, band: band(n), cause: cause.value, note: note.value.trim() }); App.save(); qn.value = ""; note.value = ""; draw(); qn.focus();
      }, "block", "plus")));
    scr.appendChild(stats); scr.appendChild(list);
    function draw() {
      var ms = rec.misses.slice().sort(function (a, b) { return a.q - b.q; }), bands = { "1–14": 0, "15–29": 0, "30–39": 0 }, causes = {};
      ms.forEach(function (x) { bands[x.band]++; causes[x.cause] = (causes[x.cause] || 0) + 1; });
      stats.innerHTML = "";
      stats.appendChild(h("div", { class: "statgrid" }, Object.keys(bands).map(function (b) { return h("div", { class: "stat" }, h("div", { class: "v" }, bands[b]), h("div", { class: "l" }, "misses Q" + b)); }).concat([h("div", { class: "stat" }, h("div", { class: "v" }, ms.length), h("div", { class: "l" }, "total misses"))])));
      var top = Object.keys(causes).sort(function (a, b) { return causes[b] - causes[a]; })[0];
      if (top) stats.appendChild(h("div", { class: "box warn small" }, h("b", null, "#1 cause: "), top + " (" + causes[top] + ")"));
      list.innerHTML = "";
      if (!ms.length) { list.appendChild(h("div", { class: "empty" }, "No misses logged yet.")); }
      else list.appendChild(h("div", { class: "card" }, ms.map(function (x) {
        return h("div", { class: "cardline" }, h("span", { class: "pill " + (x.band === "15–29" ? "warn" : "") }, "Q" + x.q), h("div", { class: "grow" }, h("b", null, x.cause), x.note ? h("div", { class: "small muted" }, x.note) : null),
          x.note ? App.iconBtn("cards", "Make a card", function () { App.go("card/add" + qs({ fr: x.note })); }) : null,
          App.iconBtn("close", "Remove", function () { rec.misses.splice(rec.misses.indexOf(x), 1); App.save(); draw(); }));
      })));
      if (q.rid && rowOf(d, q.rid)) App.rowResult(d, q.rid, { w: { 0: ms.length, 1: bands["15–29"] }, gate: ms.length > 0 });
      else { var ar = App.day(d).rows.filter(function (r) { return r.tool === "autopsy"; })[0]; if (ar && ms.length) App.rowResult(d, ar.id, { w: { 0: ms.length, 1: bands["15–29"] }, gate: true }); }
    }
    draw();
  });
  App.route("surgery", "journey", function (scr, args, q) {
    var d = +q.d || App.dayN(), row = rowOf(d, q.rid);
    App.title("Questions 15–29 practice");
    var all = []; Object.keys(App.S.mocks).forEach(function (k) { (App.S.mocks[k].misses || []).forEach(function (x) { if (x.band === "15–29") all.push({ k: k, x: x }); }); });
    scr.appendChild(h("div", { class: "box info small" }, "Questions 15–29 decide NCLC 5 vs 6. Sound only: name the trap, say the right answer in other words, and keep the phrase."));
    if (row) scr.appendChild(h("div", { class: "card" }, h("h2", { html: App.slotTitle(row.slot) }), h("ul", { class: "steps" }, row.steps.map(function (s) { return h("li", null, h("span", { html: "• " + s })); }))));
    scr.appendChild(h("div", { class: "sec-title" }, "Your Q15–29 misses", h("small", null, all.length + " logged")));
    scr.appendChild(all.length ? h("div", { class: "card" }, all.map(function (o) {
      var m = mockRows().filter(function (r) { return r.key === o.k; })[0];
      return h("div", { class: "cardline" }, h("span", { class: "pill warn" }, "Q" + o.x.q), h("div", { class: "grow" }, h("b", null, o.x.cause), h("div", { class: "small muted" }, (m ? m.label : o.k) + (o.x.note ? " · " + o.x.note : ""))));
    })) : h("div", { class: "empty" }, "First log your wrong answers in a practice test's miss grid."));
    var causes = {}; all.forEach(function (o) { causes[o.x.cause] = (causes[o.x.cause] || 0) + 1; });
    var top = Object.keys(causes).sort(function (a, b) { return causes[b] - causes[a]; })[0];
    if (top) scr.appendChild(h("div", { class: "box warn small" }, h("b", null, "Trap census #1: "), top + " (" + causes[top] + " of " + all.length + ")"));
    scr.appendChild(h("div", { class: "list" }, App.li("book", "Trap decoder", "How the distractors are built", function () { App.go("guide/g13"); }), App.li("headphones", "Micro-dictation", "Tune the ear on fast linked speech", function () { App.go("micro"); })));
    if (row && q.rid) scr.appendChild(App.btn("Done · mark this task done", function () { App.rowResult(d, q.rid, { w: top ? { 0: all.length } : {}, gate: true }); App.toast("Marked done"); App.back(); }, "block", "check"));
  });

  // ------------------------------------------------------------------ speaking scores
  App.route("speaklog", "journey", function (scr, args, q) {
    App.title("Speaking scores");
    var pts = App.S.speak.filter(function (s) { return s.score != null; }).map(function (s) { return { x: s.d, y: s.score }; });
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Strict /20"),
      App.chart(pts, { min: 0, max: 20, refs: [{ y: 6, label: "NCLC 5 · 6", c: "var(--warn)" }, { y: 7, label: "NCLC 6 · 7", c: "var(--ok)" }] }),
      h("p", { class: "small muted" }, "Tutor scores decide the booking and final decisions. Your own scores from speaking runs are shown too (marked self).")));
    scr.appendChild(App.btn("Log a score", function () { addSheet(+q.d || App.dayN()); }, "block", "plus"));
    var list = h("div", { class: "card" });
    App.S.speak.slice().reverse().forEach(function (s) {
      list.appendChild(h("div", { class: "cardline" }, h("span", { class: "pill " + (s.score >= 7 ? "ok" : s.score >= 6 ? "warn" : "bad") }, s.score != null ? s.score + "/20" : "—"),
        h("div", { class: "grow" }, h("b", null, "Day " + s.d + " · " + (s.src === "self" ? "self (speaking run)" : s.src === "fresh" ? "fresh coach" : "tutor")), h("div", { class: "small muted" }, (s.lv ? "T1 " + s.lv[0] + " · T2 " + s.lv[1] + " · T3 " + s.lv[2] : "") + (s.rec ? " · recitation flag" : "") + (s.note ? " · " + s.note : ""))),
        App.iconBtn("close", "Remove", function () { App.confirm("Remove this score?", "", "Remove", true).then(function (y) { if (y) { App.S.speak.splice(App.S.speak.indexOf(s), 1); App.save(); App.refresh(); } }); })));
    });
    if (App.S.speak.length) scr.appendChild(list); else scr.appendChild(h("div", { class: "empty" }, "No scores yet. Your tutor's strict score out of 20 goes here after each scored test lesson."));
    if (q.add) addSheet(+q.d || App.dayN());
  });
  function addSheet(d) {
    var dd = input("day", d, "numeric", "number"), sc = input("e.g. 6.5", "", "decimal"), src = "tutor", lv = ["B1", "B1", "B1"], rec = false, note = input("coach's #1 fix");
    var segs = [0, 1, 2].map(function (i) { return field("Task " + (i + 1) + " level", segOf([["A2", "A2"], ["B1", "B1"], ["B1+", "B1+"]], "B1", function (v) { lv[i] = v; })); });
    var rt = h("button", { class: "tog", onclick: function () { rec = !rec; rt.classList.toggle("on", rec); } });
    App.sheet(h("div", null, h("h2", null, "Log a speaking score"),
      h("div", { class: "grid2" }, field("Day", dd), field("Strict score /20", sc)),
      field("Scored by", segOf([["tutor", "Regular tutor"], ["fresh", "Fresh coach"], ["self", "Self"]], "tutor", function (v) { src = v; })),
      segs, h("div", { class: "switch" }, h("div", null, h("b", null, "Recitation flag"), h("div", { class: "small muted" }, "The coach heard memorised text")), rt),
      field("Note", note),
      App.btn("Save", function () {
        var s = num(sc.value); if (s == null || s < 0 || s > 20) { App.toast("Score must be 0–20"); return; }
        App.S.speak.push({ d: Math.max(1, Math.min(140, +dd.value || d)), kind: "score", src: src, score: s, lv: lv.slice(), rec: rec, note: note.value.trim(), at: new Date().toISOString() });
        App.addXP(15); App.save(); App.closeSheet(); App.toast(s + "/20 · " + L.nclcSpeaking(s)); App.go("speaklog", true);
      }, "block", "check")));
  }

  // ------------------------------------------------------------------ error log
  App.route("errors", "journey", function (scr, args, q) {
    var d = +q.d || App.dayN(), row = rowOf(d, q.rid);
    App.title("Error log");
    var showFixed = false;
    var t = input("The error (what you said / heard)"), fx = input("The fix (correct French)"), cat = "grammar";
    scr.appendChild(h("div", { class: "box info small" }, "Keep 30 items at most, most frequent first. The top 3 are what you practise on bad days and the night before the exam."));
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Add an error"), t, h("div", { style: { height: "8px" } }), fx,
      field("Type", segOf([["grammar", "Grammar"], ["pron", "Sound"], ["vocab", "Word"], ["listen", "Ear"], ["fluency", "Flow"]], cat, function (v) { cat = v; })),
      App.btn("Add", function () {
        if (!t.value.trim()) { App.toast("Describe the error"); return; }
        App.S.errors.push({ d: App.dayN(), text: t.value.trim(), fix: fx.value.trim(), cat: cat, n: 1, at: App.todayISO() }); App.save(); t.value = ""; fx.value = ""; draw();
      }, "block", "plus")));
    var box = h("div"); scr.appendChild(box);
    function draw() {
      box.innerHTML = "";
      var act = App.S.errors.filter(function (e) { return !e.fixed; }).sort(function (a, b) { return b.n - a.n; }), fixed = App.S.errors.filter(function (e) { return e.fixed; });
      box.appendChild(h("div", { class: "sec-title" }, "Active", h("small", null, act.length + " / 30")));
      if (!act.length) box.appendChild(h("div", { class: "empty" }, "No mistakes listed. Add tutor corrections and practice-test misses here."));
      act.forEach(function (e, i) {
        box.appendChild(h("div", { class: "card", style: i < 3 ? { borderLeft: "5px solid var(--bad)" } : null },
          h("div", { class: "row" }, i < 3 ? h("span", { class: "pill bad" }, "TOP " + (i + 1)) : null, h("span", { class: "pill" }, e.cat), h("span", { class: "grow" }), h("span", { class: "pill warn" }, "×" + e.n)),
          h("p", { style: { margin: "8px 0 2px", fontWeight: 700 } }, e.text), e.fix ? h("p", { class: "small", style: { color: "var(--ok)", margin: 0 } }, "→ " + e.fix) : null,
          h("div", { class: "btns" },
            App.btn("Again +1", function () { e.n++; App.save(); draw(); }, "sm ghost", "plus"),
            e.fix ? App.btn("Hear fix", function (ev) { App.say(e.fix, "fr-FR", ev.currentTarget); }, "sm ghost", "vol") : null,
            App.btn("Card", function () { App.go("card/add" + qs({ fr: e.fix || e.text, en: e.fix ? e.text : "" })); }, "sm ghost", "cards"),
            App.btn("Fixed", function () { e.fixed = App.todayISO(); App.save(); App.toast("Archived as fixed"); draw(); }, "sm ok", "check"))));
      });
      if (fixed.length) {
        box.appendChild(App.btn((showFixed ? "Hide" : "Show") + " fixed (" + fixed.length + ")", function () { showFixed = !showFixed; draw(); }, "ghost block"));
        if (showFixed) box.appendChild(h("div", { class: "card" }, fixed.map(function (e) { return h("div", { class: "cardline" }, h("div", { class: "grow" }, h("b", null, e.text), h("div", { class: "small muted" }, "fixed " + e.fixed)), App.btn("Reopen", function () { delete e.fixed; App.save(); draw(); }, "sm ghost")); })));
      }
      if (row && q.rid) {
        var w = /1 /.test(App.strip(row.w || "")) && /2 /.test(App.strip(row.w || "")) ? { 0: (act[0] || {}).text, 1: (act[1] || {}).text, 2: (act[2] || {}).text } : /\/30/.test(row.w || "") ? { 0: act.length } : {};
        App.rowResult(d, q.rid, { w: w, gate: act.length >= 3 });
      }
    }
    draw();
  });

  // ------------------------------------------------------------------ gates
  var G1 = {
    HOLD: ["HOLD $400", "bad", "Don't book yet (or move the date for $100 if you already booked). Spend 14 days fixing the weaker skill, then take this decision again. Never book two exams less than 20 days apart."],
    BOOK_NOW: ["BOOK NOW", "ok", "Log in at the 10:00 AM EST quarterly opening; choose a computer-based exam in the Toronto area ≈ 6–7 weeks out; confirm the live price; one active booking only; screenshot the confirmation. Then fill in the exam date planner."],
    BOOK_LATER: ["BOOK LATER", "warn", "Book a sitting 6–7 weeks out (not sooner) and re-test the weak skill in 14 days."]
  };
  function lastTutor(maxD) { var s = App.S.speak.filter(function (x) { return x.src !== "self" && x.score != null && x.d <= maxD; }); return s.length ? s[s.length - 1].score : null; }
  App.route("gate1", "journey", function (scr, args, q) {
    var d = +q.d || (App.dayN() <= 91 ? 91 : 98), prov = d < 98, row = rowOf(d, q.rid);
    App.title(prov ? "Booking decision · first look" : "Booking decision · confirm");
    var g = App.S.gates.g1[d] || {}, diag = App.S.mocks.D96 || {}, d91 = App.S.mocks.D91 || {};
    var L1 = input("/699", g.L != null ? g.L : (prov ? "" : diag.score), "numeric"), pct = input("raw %", g.pct != null ? g.pct : d91.pct, "numeric"), S1 = input("/20", g.S != null ? g.S : lastTutor(d), "decimal");
    var frz = !!g.freeze, ft = h("button", { class: "tog" + (frz ? " on" : ""), onclick: function () { frz = !frz; ft.classList.toggle("on", frz); calc(); } });
    var out = h("div");
    scr.appendChild(h("div", { class: "box info small" }, prov ? "Day 91 uses free official items: a raw %, not /699, so today's decision is provisional. Day 98 (Diagnostic #1, /699) is binding." : "Day 98: Diagnostic #1 (/699) + the tutor's strict /20. First match wins."));
    scr.appendChild(h("div", { class: "card" },
      field("Listening · Diagnostic /699" + (prov ? " (if you have one)" : ""), L1), prov ? field("Listening · free official items, raw %", pct) : null,
      field("Tutor 12-min speaking run · strict score /20", S1),
      h("div", { class: "switch" }, h("div", null, h("b", null, "Task 3 freeze"), h("div", { class: "small muted" }, "A silence over 10 s in the run · must be No for BOOK NOW")), ft)));
    scr.appendChild(out);
    [L1, pct, S1].forEach(function (i) { i.addEventListener("input", calc); });
    function calc() {
      out.innerHTML = "";
      var l = num(L1.value), s = num(S1.value);
      if (s == null || (l == null && !prov)) { out.appendChild(h("div", { class: "empty" }, "Enter the scores to see the decision.")); return null; }
      var dec;
      if (l != null) dec = L.gate1(l, s, frz);
      else dec = s <= 5 ? "HOLD" : null;
      if (!dec) { out.appendChild(h("div", { class: "box warn" }, h("b", null, "Provisional: no /699 yet. "), "Speaking passes the HOLD line (" + s + " > 5.0). Listening is judged on Day 98 with Diagnostic #1; raw " + (num(pct.value) != null ? pct.value + "%" : "%") + " is a trend check only.")); return "PROVISIONAL"; }
      var G = G1[dec];
      out.appendChild(h("div", { class: "card center" }, h("span", { class: "pill " + G[1], style: { fontSize: "18px", padding: "8px 16px" } }, G[0]),
        h("p", { class: "small", style: { textAlign: "left" } }, G[2]),
        l != null ? h("p", { class: "small muted" }, "L " + l + " (" + L.nclcListening(l) + ") · S " + s + "/20 (" + L.nclcSpeaking(s) + ")" + (frz ? " · freeze" : "")) : null));
      return dec;
    }
    calc();
    scr.appendChild(App.btn("Save decision", function () {
      var dec = calc(); if (!dec) { App.toast("Enter the scores first"); return; }
      App.S.gates.g1[d] = { L: num(L1.value), pct: num(pct.value), S: num(S1.value), freeze: frz, dec: dec, at: App.todayISO() }; App.save();
      if (row) App.rowResult(d, q.rid, { w: { 0: dec.replace("_", " ") }, gate: true });
      App.toast("Saved: " + dec.replace("_", " ")); if (dec === "BOOK_NOW") App.confetti();
      if (dec === "BOOK_NOW" || dec === "BOOK_LATER") App.go("tdates" + qs({ d: d }), true);
    }, "block", "check"));
    scr.appendChild(h("div", { class: "list" }, App.li("book", "Full decision rules", "Deadline worksheet and decision table (Guide)", function () { App.go("guide/g2"); })));
  });
  var G2 = {
    GO: ["GO", "ok", "All 3 practice tests at 398 or more and both speaking runs at 7.0/20 or more: keep your exam date."],
    TRANSFER: ["TRANSFER", "bad", "Move your exam date TODAY at Alliance Française ($100; for computer sessions this is allowed up to 15 days before, so today is the last safe day), then spend 21 days fixing the weaker skill. Exception: if a later date would miss your permit deadline, keep the date and in Week 19 practise only listening questions 15–29."],
    CONDITIONAL_GO: ["CONDITIONAL GO", "warn", "Keep the date; in Week 19 practise only listening questions 15–29."]
  };
  App.route("gate2", "journey", function (scr, args, q) {
    var d = +q.d || 124, row = rowOf(d, q.rid);
    App.title("Final decision · 16 days before");
    var g = App.S.gates.g2 || {};
    function ms(n) { var m = App.S.mocks[String(n)]; return m && m.score != null ? m.score : ""; }
    function sim(dd) { var s = App.S.speak.filter(function (x) { return x.d === dd && x.src !== "self" && x.score != null; }); return s.length ? s[s.length - 1].score : ""; }
    var m = [12, 13, 14].map(function (n, i) { return input("Practice test #" + n, g.m ? g.m[i] : ms(n), "numeric"); });
    var s = [123, 124].map(function (dd, i) { return input("/20", g.s ? g.s[i] : sim(dd), "decimal"); });
    var rec = !!g.rec, rt = h("button", { class: "tog" + (rec ? " on" : ""), onclick: function () { rec = !rec; rt.classList.toggle("on", rec); calc(); } });
    var out = h("div");
    scr.appendChild(h("div", { class: "box info small" }, "Practice tests #12–14 (3 in a row, all new to you) + two strict speaking runs (Day 123 with your tutor, Day 124 with a new tutor). The first rule that matches wins."));
    scr.appendChild(h("div", { class: "card" }, h("div", { class: "grid3" }, m.map(function (x, i) { return field("Practice test #" + (12 + i), x); })),
      h("div", { class: "grid2" }, field("Speaking run Day 123 /20", s[0]), field("Speaking run Day 124 /20", s[1])),
      h("div", { class: "switch" }, h("div", null, h("b", null, "Recitation flag"), h("div", { class: "small muted" }, "Any coach flagged memorised text")), rt)));
    scr.appendChild(out);
    m.concat(s).forEach(function (x) { x.addEventListener("input", calc); });
    function calc() {
      out.innerHTML = "";
      var mv = m.map(function (x) { return num(x.value); }), sv2 = s.map(function (x) { return num(x.value); });
      if (mv.some(function (x) { return x == null; }) || sv2.some(function (x) { return x == null; })) { out.appendChild(h("div", { class: "empty" }, "Enter all 3 practice tests and both speaking runs.")); return null; }
      var dec = L.gate2(mv, sv2, rec), G = G2[dec], mean = Math.round((mv[0] + mv[1] + mv[2]) / 3 * 10) / 10;
      out.appendChild(h("div", { class: "card center" }, h("span", { class: "pill " + G[1], style: { fontSize: "18px", padding: "8px 16px" } }, G[0]), h("p", { class: "small", style: { textAlign: "left" } }, G[2]),
        h("p", { class: "small muted" }, "Mean " + mean + " · lowest " + Math.min.apply(null, mv) + " · speaking runs " + sv2.join(" / "))));
      return dec;
    }
    calc();
    scr.appendChild(App.btn("Save decision", function () {
      var dec = calc(); if (!dec) { App.toast("Enter all the scores first"); return; }
      App.S.gates.g2 = { m: m.map(function (x) { return num(x.value); }), s: s.map(function (x) { return num(x.value); }), rec: rec, dec: dec, at: App.todayISO() }; App.save();
      if (row) App.rowResult(d, q.rid, { w: { 0: dec.replace("_", " ") }, gate: true });
      App.toast("Saved: " + dec.replace("_", " ")); if (dec === "GO") App.confetti();
    }, "block", "check"));
  });
  App.route("tdates", "journey", function (scr, args, q) {
    var d = +q.d || App.dayN(), row = rowOf(d, q.rid);
    App.title("Exam date planner");
    var t1 = input("", App.S.td.T1 || L.iso(App.dateOf(140)), null, "date"), ex = input("", App.S.td.E || "", null, "date"), out = h("div");
    scr.appendChild(h("div", { class: "card" }, field("Exam date", t1), field("Work-permit expiry (optional)", ex)));
    scr.appendChild(out);
    function f(iso) { return iso ? L.fmtDate(L.parseISO(iso), true) : "—"; }
    function calc() {
      out.innerHTML = ""; if (!t1.value) return;
      var r = L.tdates(t1.value, ex.value || null), now = App.todayISO();
      var evs = [["Booking window", f(r.booking[0]) + " → " + f(r.booking[1]), r.booking[0]], ["Day 1 for this exam date", f(r.day1), r.day1], ["16 days before · final decision", f(r.gate2), r.gate2], ["15 days before · dress rehearsal", f(r.rehearsal), r.rehearsal],
        ["Exam day", f(t1.value), t1.value], ["T+14 · results expected", f(r.results), r.results], ["T+20 · earliest legal retake", f(r.retake), r.retake], ["T+28 · retake booked by", f(r.retakeBook), r.retakeBook],
        ["T+42 · retake results", f(r.retakeResults), r.retakeResults], ["T+56 · cushion before permit plans", f(r.cushion), r.cushion]];
      if (r.latestT1) evs.push(["Latest safe exam date for your permit", f(r.latestT1), r.latestT1]);
      var next = evs.filter(function (e) { return e[2] >= now; }).sort(function (a, b) { return a[2] < b[2] ? -1 : 1; })[0];
      out.appendChild(h("div", { class: "card" }, h("div", { class: "timeline" }, evs.map(function (e) { return h("div", { class: "ev" + (e[2] < now ? " past" : e === next ? " next" : "") }, h("b", null, e[0]), h("span", null, e[1])); }))));
      r.warnings.forEach(function (w) { out.appendChild(h("div", { class: "box warn" }, w)); });
      return r;
    }
    t1.addEventListener("change", calc); ex.addEventListener("change", calc); calc();
    scr.appendChild(App.btn("Save dates", function () {
      var r = calc(); if (!r) return;
      App.S.td = { T1: t1.value, E: ex.value || "" }; App.save();
      if (row) App.rowResult(d, q.rid, { w: { 0: f(t1.value), 1: f(r.gate2) }, gate: true });
      App.toast("Saved · exam " + f(t1.value));
    }, "block", "check"));
  });
  var EXAM = ["Physical <b>passport</b>, exact name as registered (no passport = no entry)", "Exam invitation email from Alliance Française (the “convocation”): campus, room, Speaking time", "Route planned with extra travel time: arrive 30 min early", "Water · almonds / banana · light layer (rooms vary)",
    "Headphones + 10–15 min of French audio you know, downloaded (to warm up your ear outside)", "Phone off before check-in · no notes needed (no paper is given for Listening)",
    "Your plan for the day, by heart: give Listening 100% → answer Reading and Writing calmly (they don't count for C16) → reset → Speaking", "After the exam: ask your employer's HR to prepare your C16 job offer in the IRCC Employer Portal (the employer pays a $230 fee)"];
  App.route("exam", "journey", function (scr, args, q) {
    var d = +q.d || App.dayN(), row = rowOf(d, q.rid);
    App.title("Exam day");
    var T1 = App.S.td.T1 ? L.parseISO(App.S.td.T1) : App.dateOf(140), left = L.daysBetween(App.today(), T1);
    scr.appendChild(h("div", { class: "hero" }, h("div", { class: "hero-text", style: { paddingRight: 0 } }, h("div", { class: "eyebrow" }, "Exam day · " + L.fmtDate(T1, true)),
      h("h1", null, left > 0 ? left + " days to go" : left === 0 ? "Today. You're ready." : "Exam done"), h("div", { class: "meta" }, "Listening 100% → Reading and Writing calmly → reset → Speaking"))));
    var ex = App.S.exam.chk || (App.S.exam.chk = []);
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Checklist (night before + morning of)"),
      App.checklist(EXAM, function (i) { return !!ex[i]; }, function (i, v) { ex[i] = v; App.save(); if (EXAM.every(function (_, j) { return ex[j]; })) { App.confetti(); App.toast("All set ✓"); } })));
    var leave = input("e.g. 7:15", App.S.exam.leave || "");
    leave.addEventListener("input", function () { App.S.exam.leave = leave.value; App.save(); if (row) App.rowResult(d, q.rid, { w: { 0: leave.value } }); });
    scr.appendChild(h("div", { class: "card" }, field("Leave home at", leave)));
    scr.appendChild(h("div", { class: "list" }, App.li("bolt", "Exam-day energy plan", "What to do in each break", function () { App.go("guide/g7"); }), App.li("today", "Exam date planner", "Results, retake dates", function () { App.go("tdates"); })));
    if (row) scr.appendChild(App.btn("All checked · mark this task done", function () { App.rowResult(d, q.rid, { w: { 0: leave.value }, gate: true }); App.toast("Marked done"); App.back(); }, "block", "check"));
  });
  App.route("audit", "journey", function (scr, args, q) {
    var d = +q.d || App.dayN(), w = +q.w || App.day(d).w, W = App.week(w), row = rowOf(d, q.rid);
    App.title("Bi-weekly audit · Week " + w);
    var ws = App.S.weeks[w] || (App.S.weeks[w] = { proof: [], pw: {} }), pick = ws.adapt || "";
    var proofOk = (ws.proof || []).filter(Boolean).length;
    scr.appendChild(h("div", { class: "box info small" }, "Week test this week: " + proofOk + "/" + W.proof.length + " passed. Pick the row that matches, then write the one change you'll make."));
    var opts = W.adaptive ? [["acc", "Accelerate", W.adaptive.acc], ["stay", "Stay", W.adaptive.stay], ["rep", "Repair", W.adaptive.rep]] : [["acc", "Accelerate", ""], ["stay", "Stay", ""], ["rep", "Repair", ""]];
    var cards = h("div");
    opts.forEach(function (o) {
      var c = h("button", { class: "opt", style: { textAlign: "left", width: "100%", marginBottom: "8px", padding: "12px" } }, h("b", null, o[1]), h("span", { html: o[2], style: { fontSize: "13.5px" } }));
      if (pick === o[0]) c.classList.add("on");
      c.onclick = function () { pick = o[0]; Array.prototype.forEach.call(cards.children, function (x) { x.classList.remove("on"); }); c.classList.add("on"); };
      cards.appendChild(c);
    });
    scr.appendChild(cards);
    var ch = input("The one change (or your time split / focus for the last weeks)", ws.change || "");
    scr.appendChild(h("div", { class: "card" }, field("Change", ch)));
    scr.appendChild(App.btn("Save audit", function () {
      if (!pick) { App.toast("Pick Accelerate, Stay or Repair"); return; }
      ws.adapt = pick; ws.change = ch.value.trim(); App.save();
      if (row) App.rowResult(d, q.rid, { w: { 0: (pick === "acc" ? "Accelerate" : pick === "stay" ? "Stay" : "Repair") + (ws.change ? ": " + ws.change : "") }, gate: true });
      App.toast("2-week check saved"); App.back();
    }, "block", "check"));
  });

  // ------------------------------------------------------------------ guide + links
  App.route("guide", "journey", function (scr, args) {
    if (args[0]) {
      var g = C.guide.filter(function (x) { return x.id === args[0]; })[0];
      if (!g) { scr.appendChild(h("div", { class: "empty" }, "Section not found.")); return; }
      App.title(g.title.replace(/^[A-Z0-9]+\.\s*/, ""));
      scr.appendChild(h("div", { class: "eyebrow small muted", style: { margin: "6px 2px" } }, g.part));
      if (/All-in-One|Short Stories/.test(g.html)) scr.appendChild(h("div", { class: "box info small" }, "In the app: All-in-One → Grammar Lab · French Short Stories → Story Studio (Drills tab)."));
      scr.appendChild(h("div", { class: "card guide" }, h("h2", { style: { marginTop: 0 } }, g.title), h("div", { html: g.html })));
      var i = C.guide.indexOf(g);
      scr.appendChild(h("div", { class: "btns" }, i > 0 ? App.btn(C.guide[i - 1].title.slice(0, 28) + "…", function () { App.go("guide/" + C.guide[i - 1].id, true); }, "ghost sm", "chevl") : null,
        i < C.guide.length - 1 ? App.btn(C.guide[i + 1].title.slice(0, 28) + "…", function () { App.go("guide/" + C.guide[i + 1].id, true); }, "ghost sm") : null));
      return;
    }
    App.title("Guide");
    scr.appendChild(h("div", { class: "box info small" }, "This is the book's text. In the app, the All-in-One workbook is the Grammar Lab and French Short Stories is the Story Studio (both under Drills); podcasts and official items stay as links on each task, with an offline option."));
    var parts = [];
    C.guide.forEach(function (g) { if (parts.indexOf(g.part) < 0) parts.push(g.part); });
    parts.forEach(function (p) {
      scr.appendChild(h("div", { class: "sec-title" }, p));
      scr.appendChild(h("div", { class: "list" }, C.guide.filter(function (g) { return g.part === p; }).map(function (g) { return App.li("book", g.title, null, function () { App.go("guide/" + g.id); }); })));
    });
  });
  App.route("links", "journey", function (scr) {
    App.title("Resources");
    scr.appendChild(h("div", { class: "box info small" }, "These open outside the app and need internet. Everything else in the app works offline."));
    scr.appendChild(h("div", { class: "sec-title" }, "Built into the app", h("small", null, "offline")));
    scr.appendChild(h("div", { class: "list" },
      App.li("book", "Grammar Lab", "Replaces Complete French All-in-One", function () { App.go("grammar"); }, "var(--b)"),
      App.li("headphones", "Story Studio", "Replaces French Short Stories for Beginners", function () { App.go("story"); }, "var(--st)"),
      App.li("vol", "Radio C16", "Offline TCF-format items when you can't stream (not calibrated)", function () { App.go("radio"); }, "var(--a)"),
      App.li("walk", "Phrase walk", "Your course phrases, hands-free (optional Pimsleur stand-in)", function () { App.go("walk"); }, "var(--ok)")));
    C.links.forEach(function (g) {
      scr.appendChild(h("div", { class: "sec-title" }, g.g));
      if (g.note) scr.appendChild(h("p", { class: "small muted", style: { margin: "0 2px 6px" }, html: g.note }));
      scr.appendChild(h("div", { class: "list" }, g.links.map(function (l) { return App.li("link", l.l, l.u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0], function () { App.open(l.u); }); })));
    });
  });

  // ------------------------------------------------------------------ settings
  App.route("settings", "journey", function (scr) {
    App.title("Settings");
    var S = App.S.set;
    var start = input("", S.start, null, "date");
    start.addEventListener("change", function () { if (!start.value) return; S.start = start.value; App.save(); App.toast("Day 1 = " + L.fmtDate(L.parseISO(S.start), true) + " · exam day " + L.fmtDate(App.dateOf(140), true), 4000); });
    function tog(get, set) { var b = h("button", { class: "tog" + (get() ? " on" : "") }); b.onclick = function () { set(!get()); b.classList.toggle("on", get()); App.save(); }; return b; }
    function timeIn(o, on) { var t = input("", ("0" + o.h).slice(-2) + ":" + ("0" + o.m).slice(-2), null, "time"); t.addEventListener("change", function () { var p = t.value.split(":"); o.h = +p[0]; o.m = +p[1]; App.save(); on(); }); return t; }
    function sync() { if (App.syncReminders) App.syncReminders(); }
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Schedule"), field("Day 1 date", start), h("p", { class: "small muted" }, "Day 140 = " + L.fmtDate(App.dateOf(140), true) + ". Day 1 was set to Dec 1, 2026 in the book.")));
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Reminders"),
      h("div", { class: "switch" }, h("div", null, h("b", null, "Daily study reminder"), h("div", { class: "small muted" }, "Shows today's day title")), tog(function () { return S.remind.on; }, function (v) { S.remind.on = v; sync(); })),
      field("Study reminder time", timeIn(S.remind, sync)),
      h("div", { class: "switch" }, h("div", null, h("b", null, "Pre-sleep recall reminder"), h("div", { class: "small muted" }, "Cards ≥ 60 min before bed, then recall")), tog(function () { return S.recall.on; }, function (v) { S.recall.on = v; sync(); })),
      field("Recall reminder time", timeIn(S.recall, sync)),
      App.native ? null : h("p", { class: "small muted" }, "Reminders work in the Android app.")));
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Audio"),
      field("Playback speed", segOf([[0.8, "0.8×"], [0.9, "0.9×"], [1, "1.0×"], [1.1, "1.1×"]], S.rate, function (v) { S.rate = v; App.save(); })),
      field("Card voice", segOf([["card", "Book's mix"], ["fr", "🇫🇷"], ["ca", "🇨🇦"], ["both", "Both"]], S.voice, function (v) { S.voice = v; App.save(); })),
      field("Sound-pair voices", segOf([["many", "20 voices"], ["two", "2 voices"]], S.hv, function (v) { S.hv = v; App.save(); })),
      h("div", { class: "switch" }, h("div", null, h("b", null, "Sound effects")), tog(function () { return S.sounds; }, function (v) { S.sounds = v; })),
      h("div", { class: "switch" }, h("div", null, h("b", null, "Vibration")), tog(function () { return S.haptics; }, function (v) { S.haptics = v; }))));
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Look"),
      field("Theme", segOf([["auto", "System"], ["light", "Light"], ["dark", "Dark"]], S.theme, function (v) { S.theme = v; App.save(); if (App.applyTheme) App.applyTheme(); })),
      field("Text size", segOf([[1, "Default"], [1.12, "Large"], [1.25, "Larger"]], S.zoom || 1, function (v) { S.zoom = v; App.save(); App.applyZoom(); }))));
    var file = h("input", { type: "file", accept: "application/json,.json", hidden: true });
    file.addEventListener("change", function () {
      var f = file.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var obj = JSON.parse(r.result);
          App.confirm("Restore this backup?", "Your current progress is replaced by the file's (" + Object.keys(obj.days || {}).length + " days, " + Object.keys(obj.cards || {}).length + " cards).", "Restore", true).then(function (y) {
            if (!y) return; App.importState(obj); App.toast("Backup restored"); App.tab("today");
          });
        } catch (e) { App.toast(e.message || "Not a backup file"); }
      };
      r.readAsText(f);
    });
    var lastBk = h("p", { class: "small" });
    function paintLast() { lastBk.textContent = App.S.lastBackup ? "Last backup: " + L.fmtDate(L.parseISO(App.S.lastBackup), true) + " · Today reminds you after 7 days." : "No backup yet · Today reminds you once a week."; }
    paintLast();
    function backup() { App.backupNow(paintLast); }
    if (App.syncCard) scr.appendChild(App.syncCard());
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Your data"),
      h("p", { class: "small muted" }, "Everything stays on this device and, if you turn on sync, your own Mac: no account, no cloud, no tracking. Back up before changing phones. Recordings stay in the app (share takes from Speak → My recordings)."),
      lastBk,
      h("div", { class: "btns" }, App.btn("Back up progress", backup, "", "download"), App.btn("Restore", function () { file.click(); }, "ghost", "upload")), file,
      App.btn("Reset all progress…", function () {
        App.confirm("Reset everything?", "A backup file is saved first. Then ticks, cards, scores and logs go back to zero (recordings stay).", "Back up + reset", true).then(function (y) {
          if (!y) return; backup(); setTimeout(function () { var keep = App.S.set; App.S = App.defaults(); App.S.set = keep; App.saveNow(); App.toast("Progress reset"); App.tab("today"); }, 600);
        });
      }, "ghost block", "del")));
    scr.appendChild(h("div", { class: "card small muted" }, h("b", null, "C16 CLB5 · offline study app"), h("div", null, "140 days · " + C.cards.length + " cards · all audio recorded on-device with macOS voices (" + C.meta.fr + ", " + C.meta.ca + "). Data build " + C.meta.src.slice(0, 8) + "."),
      h("div", null, "Course goal: TCF Canada NCLC 5 (Listening ≥ 369, Speaking ≥ 6/20) for the C16 work permit.")));
  });

  // ------------------------------------------------------------------ journey dashboard
  var MILESTONES = [[1, "Day 1 · start"], [14, "2-week check #1"], [56, "Halfway through the basics"], [84, "Baseline listening run"], [91, "Booking decision · first look"], [92, "Exam booking opens (Alliance Française)"], [96, "Diagnostic #1 (/699)"], [98, "Booking decision · confirm"], [99, "Exam practice starts · practice tests begin"], [123, "Speaking run · your tutor"], [124, "Final decision · 16 days before"], [127, "Final taper"], [140, "Exam day"]];
  App.route("journey", "journey", function (scr) {
    App.title("Journey");
    App.topRight(App.iconBtn("settings", "Settings", function () { App.go("settings"); }));
    var raw = App.dayRaw(), n = App.dayN(), lv = App.level();
    var counted = 0, done = 0; for (var d = 1; d <= Math.min(n, 140); d++) { if (raw < 1) break; counted++; var st = App.dayStatus(d); if (st === "full" || st === "min") done++; }
    var ring = App.ring(counted ? done / counted : 0, counted ? Math.round(100 * done / counted) + "%" : "0%");
    scr.appendChild(h("div", { class: "hero" }, h("div", { class: "ring-wrap" }, ring, h("div", { class: "ring-sub" }, "days kept")),
      h("div", { class: "hero-text" }, h("div", { class: "eyebrow" }, raw < 1 ? "Starts " + App.fmt(1, true) : "Day " + n + " of 140 · Week " + App.day(n).w),
        h("h1", null, raw > 140 ? "All 140 days behind you" : (140 - Math.max(0, raw - 1)) + " days to exam day"),
        h("div", { class: "meta" }, "Level " + lv.lv + " · " + lv.xp + " XP · exam " + App.fmt(140, true)))));
    if (App.goalCard) scr.appendChild(App.goalCard());
    var cs = App.SRS.counts(), best = null;
    Object.keys(App.S.mocks).forEach(function (k) { var s = App.S.mocks[k].score; if (s != null && (best == null || s > best)) best = s; });
    var sp = App.S.speak.filter(function (s) { return s.score != null; }), lastS = sp.length ? sp[sp.length - 1].score : null;
    var recStat = h("div", { class: "v" }, "…");
    App.recs.all().then(function (a) { recStat.textContent = a.length; }).catch(function () { recStat.textContent = "–"; });
    scr.appendChild(h("div", { class: "statgrid" },
      h("div", { class: "stat" }, h("div", { class: "v" }, "🔥 " + App.streak()), h("div", { class: "l" }, "day streak")),
      h("div", { class: "stat" }, h("div", { class: "v" }, cs.intro), h("div", { class: "l" }, "cards started")),
      h("div", { class: "stat", onclick: function () { App.go("mocks"); } }, h("div", { class: "v" }, best != null ? best : "—"), h("div", { class: "l" }, "best practice test /699")),
      h("div", { class: "stat", onclick: function () { App.go("speaklog"); } }, h("div", { class: "v" }, lastS != null ? lastS + "/20" : "—"), h("div", { class: "l" }, "last speaking score")),
      h("div", { class: "stat", onclick: function () { App.go("recs"); } }, recStat, h("div", { class: "l" }, "recordings")),
      h("div", { class: "stat" }, h("div", { class: "v" }, App.S.drills.length), h("div", { class: "l" }, "drill sessions"))));
    // heat map
    var heat = h("div", { class: "heat" });
    for (var w = 1; w <= 20; w++) {
      heat.appendChild(h("div", { class: "wk" }, "W" + w));
      for (var i = 0; i < 7; i++) (function (dd) {
        var s = App.dayStatus(dd);
        heat.appendChild(h("button", { class: (s !== "none" ? s : "") + (dd === raw ? " today" : "") + (dd > raw ? " future" : "") + (C.mocks[dd] || dd === 91 || dd === 98 || dd === 124 ? " gate" : ""), onclick: function () { App.go("day/" + dd); }, "aria-label": "Day " + dd }, dd));
      })((w - 1) * 7 + i + 1);
    }
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "140-day map"), heat,
      h("div", { class: "legend" }, h("span", null, h("i", { style: { background: "var(--ok)" } }), "all done"), h("span", null, h("i", { style: { background: "var(--accent)" } }), "35-min minimum"), h("span", null, h("i", { style: { background: "color-mix(in srgb, var(--ok) 35%, var(--surface2))" } }), "started"), h("span", null, "• decision / practice test"))));
    // milestones
    var nextM = MILESTONES.filter(function (m) { return m[0] >= raw; })[0];
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Milestones"), h("div", { class: "timeline" }, MILESTONES.map(function (m) {
      return h("div", { class: "ev" + (m[0] < raw ? " past" : m === nextM ? " next" : ""), style: { cursor: "pointer" }, onclick: function () { App.go("day/" + m[0]); } }, h("b", null, m[1]), h("span", null, "Day " + m[0] + " · " + App.fmt(m[0], true)));
    }))));
    scr.appendChild(h("div", { class: "list" },
      App.li("headphones", "Listening practice tests", "Scores /699 + chart · miss grids", function () { App.go("mocks"); }, "var(--a)"),
      App.li("gauge", "Speaking scores", "Strict /20 vs NCLC 5 / 6", function () { App.go("speaklog"); }, "var(--s)"),
      App.li("warn", "Error log", App.S.errors.filter(function (e) { return !e.fixed; }).length + " active · top 3 first", function () { App.go("errors"); }, "var(--bad)"),
      App.li("flag", "Booking decision", "Day 91 provisional · Day 98 binding", function () { App.go("gate1"); }),
      App.li("flag", "Final decision", "Day 124 · GO / TRANSFER", function () { App.go("gate2"); }),
      App.li("today", "Exam date planner", "Booking window, results, retake dates", function () { App.go("tdates"); }),
      App.li("trophy", "Exam day", "Checklist + energy plan", function () { App.go("exam"); })));
    scr.appendChild(h("div", { class: "list" },
      App.li("book", "Guide", "Rules, how-tos, scripts, sentence starters, traps, Canadian words", function () { App.go("guide"); }),
      App.li("link", "Resources", "Podcasts, radio, practice tests, booking (online)", function () { App.go("links"); }),
      App.li("list", "All 20 weeks", "Goals, parts of the course, week tests", function () { App.go("weeks"); }),
      App.li("settings", "Settings", "Day 1, reminders, audio, backup", function () { App.go("settings"); })));
  });
})();
