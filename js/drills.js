/* C16 CLB5 · Drills: numbers sprint, sound pairs (20 voices), micro-dictation, Canadian lexicon. All audio is bundled. */
(function () {
  "use strict";
  var App = window.App, C = App.C, L = App.L, h = App.h, qs = App.qs;
  var DR = C.drills;
  var MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

  function deacc(s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function digits(s) { return String(s).replace(/\D/g, ""); }
  // Is the typed answer the number / time / price / date that was played?
  App.numCorrect = function (mode, show, ans) {
    ans = String(ans || "").trim(); if (!ans) return false;
    if (mode === "t") {
      var m = /^(\d{1,2})\s*(?:h|:|\s)\s*(\d{0,2})$/i.exec(ans) || /^(\d{1,2})(\d{2})$/.exec(ans);
      var sm = /^(\d+)h(\d+)$/.exec(show);
      return !!(m && sm && +m[1] === +sm[1] && +(m[2] || 0) === +sm[2]);
    }
    if (mode === "p") {
      var sp = /^([\d]+),(\d{2})/.exec(show), am = /^(\d+)(?:\s*[,.\s]\s*(\d{1,2}))?/.exec(ans.replace(/[€$]/g, "").trim());
      var cents = am && am[2] ? (am[2].length === 1 ? +am[2] * 10 : +am[2]) : 0; // "12,5" = 12,50
      return !!(sp && am && +am[1] === +sp[1] && cents === +sp[2]);
    }
    if (mode === "d") {
      var sd = /^(\d+)(?:er)?\s+(\S+)$/.exec(show), a = deacc(ans), dn = /(\d+)/.exec(a);
      if (!sd || !dn || +dn[1] !== +sd[1]) return false;
      var target = MONTHS.indexOf(deacc(sd[2]));
      var byName = MONTHS.filter(function (mo) { return a.indexOf(mo) >= 0; })[0];
      if (byName) return MONTHS.indexOf(byName) === target;
      var mnum = /\d+\D+(\d{1,2})/.exec(a);
      return !!(mnum && +mnum[1] === target + 1);
    }
    return digits(ans) === digits(show) && digits(ans).length > 0;
  };
  function numInfo(code) { return DR.numInfo.filter(function (x) { return x[0] === code; })[0] || ["mix", "Mix of all", ""]; }
  function setInfo(code) { return DR.setInfo.filter(function (x) { return x[0] === code; })[0] || [code, code, ""]; }
  function stars(pct) { return pct >= 95 ? "★★★" : pct >= 80 ? "★★☆" : pct >= 60 ? "★☆☆" : "☆☆☆"; }
  // write the score into the task's first empty blank and pass its gate if the target is met
  App.drillToRow = function (d, rid, score, pass, extra) {
    d = +d; if (!d || !rid) return;
    var st = App.rs(d, rid), row = App.day(d).rows.filter(function (r) { return r.id === rid; })[0];
    var nBlanks = row && row.w ? (row.w.match(/<span class="w/g) || []).length : 0, w = {};
    if (nBlanks) { var k = 0; while (k < nBlanks - 1 && st.w[k]) k++; w[k] = score; }
    if (extra) for (var e in extra) w[e] = extra[e];
    App.rowResult(d, rid, { w: w, gate: !!pass });
  };
  function logDrill(o) { o.at = new Date().toISOString(); App.S.drills.push(o); if (App.S.drills.length > 400) App.S.drills.shift(); App.save(); }

  // ------------------------------------------------------------------ shared quiz shell
  function results(scr, o) {
    // o: {score, n, target, misses:[{show, ans, file|files}], title, again()}
    var pct = Math.round(100 * o.score / o.n), pass = o.target ? o.score >= o.target : pct >= 80;
    if (pass) { App.confetti(); App.sfx("done"); }
    var tbl = h("table", { class: "res" }, h("tr", null, h("th", null, "Played"), h("th", null, "You"), h("th", null, "")));
    o.misses.forEach(function (m) {
      tbl.appendChild(h("tr", { class: "miss" }, h("td", null, m.show), h("td", null, m.ans || "—"),
        h("td", null, App.playBtn(function (b) { if (m.files) App.playSeq(m.files, b, 400); else App.play(m.file, b); }, "", "Replay"))));
    });
    scr.innerHTML = "";
    scr.appendChild(h("div", { class: "card center" },
      h("div", { class: "stars", style: { color: "var(--accent)" } }, stars(pct)),
      h("div", { class: "scoreline" }, o.score + " / " + o.n),
      h("p", { class: "muted" }, o.target ? (pass ? "Target " + o.target + " met ✓" : "Target " + o.target + " not met yet: replay the misses, then go again.") : pct + "%"),
      h("div", { class: "btns" }, App.btn("Go again", o.again, "", "replay"), App.btn("Done", function () { App.back(); }, "ghost"))));
    if (o.misses.length) scr.appendChild(h("div", { class: "card" }, h("h2", null, "Misses (" + o.misses.length + ")"), o.tip ? h("p", { class: "small muted" }, o.tip) : null, tbl));
    return pass;
  }

  // ------------------------------------------------------------------ numbers sprint
  App.route("nums", "drills", function (scr, args, q) {
    var code = q.code || "z", n = +q.count || 20, target = +q.target || 0, d = q.d, rid = q.rid, info = numInfo(code);
    App.title("Numbers · " + info[1]);
    var i = 0, score = 0, misses = [], cur = null, last = null, answered = false;
    function pick() { var it, tries = 0; do { it = L.pickNumber(DR.nums, code); } while (last && it.show === last && tries++ < 5); last = it.show; return it; }
    var body = h("div"); scr.appendChild(body);
    function intro() {
      body.innerHTML = "";
      body.appendChild(h("div", { class: "card center" },
        h("div", { class: "eyebrow muted small" }, "Numbers sprint · " + code),
        h("h2", null, info[1] + " · " + n + " items"),
        h("p", { class: "muted" }, "Hear it once (replay allowed), type what you heard. Example: " + info[2] + (target ? " · target " + target + "/" + n : "")),
        h("button", { class: "btn block", onclick: item }, App.ic("play"), "Start")));
    }
    function item() {
      if (i >= n) return end();
      answered = false; cur = pick();
      var mode = cur.mode, big = h("button", { class: "bigplay", "aria-label": "Play" }, App.ic("play"));
      big.onclick = function () { App.play(cur.file, big); };
      var inp = h("input", { class: "input", style: { fontSize: "26px", textAlign: "center", fontWeight: 800 }, autocomplete: "off", placeholder: mode === "t" ? "19h45" : mode === "p" ? "12,50" : mode === "d" ? "14 mars" : mode === "ph" ? "45 67 89" : "?" });
      inp.inputMode = mode === "d" ? "text" : "decimal";
      var fb = h("div", { class: "big-answer" }), go = h("button", { class: "btn block" }, "Check");
      body.innerHTML = "";
      body.appendChild(h("div", { class: "progressbar" }, h("div", { style: { width: (100 * i / n) + "%" } })));
      body.appendChild(h("div", { class: "row small muted" }, h("b", null, (i + 1) + " / " + n), h("span", { class: "grow" }), h("span", null, "score " + score)));
      body.appendChild(h("div", { class: "card center" }, big, h("div", { style: { height: "14px" } }), inp, fb, go));
      function check() {
        if (answered) { i++; item(); return; }
        answered = true;
        var ok = App.numCorrect(mode, cur.show, inp.value);
        fb.textContent = cur.show; fb.style.color = ok ? "var(--ok)" : "var(--bad)";
        if (ok) { score++; App.sfx("ok"); App.buzz(10); go.textContent = "Next"; setTimeout(function () { if (answered && fb.isConnected) { i++; item(); } }, 800); }
        else { App.sfx("bad"); App.buzz([30, 40, 30]); misses.push({ show: cur.show, ans: inp.value, file: cur.file }); go.textContent = "Next"; App.play(cur.file); }
      }
      go.onclick = check;
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); check(); } });
      App.play(cur.file, big); setTimeout(function () { inp.focus(); }, 50);
    }
    function end() {
      logDrill({ kind: "nums", code: code, n: n, score: score, d: +d || App.dayN() });
      var pass = results(body, { score: score, n: n, target: target, misses: misses, again: function () { i = 0; score = 0; misses = []; item(); } });
      if (d && rid) App.drillToRow(d, rid, score, pass);
    }
    intro();
  });

  // ------------------------------------------------------------------ sound pairs (high-variability, 20 voices)
  App.route("pairs", "drills", function (scr, args, q) {
    var code = q.code || "yu", n = +q.count || 20, target = +q.target || 0, d = q.d, rid = q.rid, info = setInfo(code);
    var pairs = DR.pairs[code] || DR.pairs.yu, vm = App.S.set.hv === "two" ? "two" : "many";
    App.title("Sound pairs · " + info[1]);
    var i = 0, score = 0, misses = [], cur = null, locked = false;
    var body = h("div"); scr.appendChild(body);
    function fileFor(word, v) { return "h/" + DR.words.indexOf(word) + "_" + v + ".aac"; }
    function intro() {
      body.innerHTML = "";
      body.appendChild(h("div", { class: "card center" },
        h("div", { class: "eyebrow muted small" }, "Sound pairs · set " + code),
        h("h2", null, info[1] + " · " + n + " items"),
        h("p", { class: "muted" }, "e.g. " + info[2] + ". " + (vm === "many" ? "20 different voices (France + Canada)." : "2 voices.") + " Say the word aloud before you tap." + (target ? " Target " + target + "/" + n + "." : "")),
        h("button", { class: "btn block", onclick: item }, App.ic("play"), "Start")));
    }
    function item() {
      if (i >= n) return end();
      locked = false;
      cur = L.pickPair(pairs, DR.words, vm, DR.voices.length);
      var big = h("button", { class: "bigplay", "aria-label": "Play" }, App.ic("play"));
      big.onclick = function () { App.play(cur.file, big); };
      var A = h("button", null, cur.a), B = h("button", null, cur.b), tip = h("div", { class: "small muted center", style: { minHeight: "40px" } }, "Which word did you hear?");
      var next = h("button", { class: "btn block", hidden: true, onclick: function () { i++; item(); } }, "Next");
      body.innerHTML = "";
      body.appendChild(h("div", { class: "progressbar" }, h("div", { style: { width: (100 * i / n) + "%" } })));
      body.appendChild(h("div", { class: "row small muted" }, h("b", null, (i + 1) + " / " + n), h("span", { class: "grow" }), h("span", null, "voice: " + DR.voices[cur.voice]), h("span", null, "· score " + score)));
      body.appendChild(h("div", { class: "card center" }, big));
      body.appendChild(h("div", { class: "pick2" }, A, B));
      body.appendChild(tip); body.appendChild(next);
      function choose(k) {
        if (locked) return; locked = true;
        var ok = k === cur.target, btn = k === 0 ? A : B, right = cur.target === 0 ? A : B;
        right.classList.add("right");
        if (ok) { score++; btn.classList.add("right"); App.sfx("ok"); App.buzz(10); setTimeout(function () { if (locked && A.isConnected) { i++; item(); } }, 650); }
        else {
          btn.classList.add("wrong"); App.sfx("bad"); App.buzz([30, 40, 30]);
          var fa = fileFor(cur.a, cur.voice), fb = fileFor(cur.b, cur.voice);
          misses.push({ show: cur.word, ans: k === 0 ? cur.a : cur.b, files: [fa, fb] });
          tip.innerHTML = ""; App.add(tip, ["Say both 3× with an exaggerated mouth shape: ",
            h("span", { class: "row", style: { justifyContent: "center", marginTop: "6px" } }, App.playBtn(fa, "", cur.a), h("b", null, cur.a), App.playBtn(fb, "", cur.b), h("b", null, cur.b))]);
          next.hidden = false;
        }
      }
      A.onclick = function () { choose(0); }; B.onclick = function () { choose(1); };
      keyFn = function (e) { if (e.key === "ArrowLeft" || e.key === "1") choose(0); else if (e.key === "ArrowRight" || e.key === "2") choose(1); else if (e.key === " " ) { e.preventDefault(); App.play(cur.file, big); } else if (e.key === "Enter" && locked) { i++; item(); } };
      App.play(cur.file, big);
    }
    var keyFn = null; function onKey(e) { if (keyFn) keyFn(e); }
    document.addEventListener("keydown", onKey); App.onLeave(function () { document.removeEventListener("keydown", onKey); });
    function end() {
      keyFn = null;
      logDrill({ kind: "pairs", code: code, n: n, score: score, d: +d || App.dayN() });
      var pass = results(body, { score: score, n: n, target: target, misses: misses, tip: "Replay each pair; say both words 3× before going again.", again: function () { i = 0; score = 0; misses = []; item(); } });
      if (d && rid) App.drillToRow(d, rid, score, pass);
    }
    intro();
  });

  // ------------------------------------------------------------------ micro-dictation on the course audio
  App.route("micro", "drills", function (scr, args, q) {
    var n = +q.n || 4, d = q.d, rid = q.rid, upto = Math.max(1, Math.min(140, +d || App.dayN()));
    App.title("Micro-dictation");
    var pool = C.cards.filter(function (c) { return c.d <= upto && c.d >= Math.max(1, upto - 21) && c.fr.split(" ").length >= 3; });
    if (pool.length < n) pool = C.cards.filter(function (c) { return c.d <= Math.max(upto, 7); });
    var items = App.shuffle(pool).slice(0, n), i = 0, hits = 0, total = 0, plays = 0;
    var body = h("div"); scr.appendChild(body);
    scr.appendChild(h("p", { class: "kbd-hint" }, "Uses this course's own recordings (last 3 weeks of cards). For RFI / podcast clips, use the task's link + the timer."));
    function item() {
      if (i >= items.length) return end();
      var c = items[i], v = Math.random() < 0.35 ? "ca" : "fr"; plays = 0;
      var big = h("button", { class: "bigplay", "aria-label": "Play" }, App.ic("play")), left = h("div", { class: "small muted" }, "3 plays left");
      function play() { if (plays >= 3) { App.toast("3 plays used: write your best guess"); return; } plays++; left.textContent = (3 - plays) + " plays left"; App.play(App.cardFile(c, v), big); }
      big.onclick = play;
      var ta = h("textarea", { class: "input", placeholder: "Write what you hear (sound-spelling is fine)", autocapitalize: "off" }), out = h("div");
      var btn = h("button", { class: "btn block" }, "Check");
      body.innerHTML = "";
      body.appendChild(h("div", { class: "row small muted" }, h("b", null, "Sentence " + (i + 1) + " / " + items.length), h("span", { class: "grow" }), h("span", null, v === "ca" ? "🇨🇦" : "🇫🇷")));
      body.appendChild(h("div", { class: "card center" }, big, left, h("div", { style: { height: "10px" } }), ta, out, btn));
      btn.onclick = function () {
        if (btn.dataset.done) { i++; item(); return; }
        var r = L.compare(c.fr, ta.value); hits += r.hits; total += r.total; btn.dataset.done = 1; btn.textContent = "Next";
        out.innerHTML = "";
        out.appendChild(h("div", { class: "diff", style: { margin: "10px 0", fontSize: "18px", lineHeight: 1.8 } }, r.marks.map(function (m) { return h("span", { class: m.ok ? "ok" : "no" }, m.w); })));
        out.appendChild(h("p", { class: "small" }, c.fr + " · " + (c.en || "") + " · " + r.hits + "/" + r.total));
        if (r.pct >= 80) App.sfx("ok"); else App.sfx("bad");
      };
      play();
    }
    function end() {
      var pct = total ? Math.round(100 * hits / total) : 0, pass = pct >= 80;
      logDrill({ kind: "micro", n: items.length, score: pct, d: +d || App.dayN() });
      if (pass) { App.confetti(); App.sfx("done"); }
      body.innerHTML = "";
      body.appendChild(h("div", { class: "card center" }, h("div", { class: "stars", style: { color: "var(--accent)" } }, stars(pct)), h("div", { class: "scoreline" }, pct + "%"),
        h("p", { class: "muted" }, hits + " of " + total + " words caught · aim: 80% or more"),
        h("div", { class: "btns" }, App.btn("New set", function () { items = App.shuffle(pool).slice(0, n); i = 0; hits = 0; total = 0; item(); }, "", "replay"), App.btn("Done", function () { App.back(); }, "ghost"))));
      if (d && rid) {
        var row = App.day(+d).rows.filter(function (r) { return r.id === rid; })[0], nb = row && row.w ? (row.w.match(/<span class="w/g) || []).length : 0;
        App.rowResult(+d, rid, { w: nb >= 2 ? { 0: hits, 1: total } : { 0: pct + "%" }, gate: pass });
      }
    }
    item();
  });

  // ------------------------------------------------------------------ Canadian French survival lexicon
  App.route("lexicon", "drills", function (scr, args, q) {
    App.title("Canadian lexicon");
    var lex = C.banks.lex, mode = q.quiz ? "quiz" : "list";
    var seg = h("div", { class: "seg" }), body = h("div");
    [["list", "All 22"], ["quiz", "Quiz me"]].forEach(function (o) {
      var b = h("button", { class: mode === o[0] ? "on" : "" }, o[1]);
      b.onclick = function () { mode = o[0]; Array.prototype.forEach.call(seg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); draw(); };
      seg.appendChild(b);
    });
    scr.appendChild(h("div", { class: "box info small" }, "Identify the accent first, then the meaning. The TCF uses both France and Canadian voices."));
    scr.appendChild(seg); scr.appendChild(body);
    function draw() { body.innerHTML = ""; if (mode === "list") list(); else quiz(); }
    function list() {
      var card = h("div", { class: "card" });
      lex.forEach(function (x, i) {
        card.appendChild(h("div", { class: "phrase" },
          h("div", { class: "grow" },
            h("div", { class: "row", style: { gap: "8px" } }, App.playBtn("p/lx_" + i + "c.aac", "ca", "Canadian"), h("div", null, h("div", { class: "fr" }, "🇨🇦 " + x.ca))),
            h("div", { class: "row", style: { gap: "8px", marginTop: "6px" } }, App.playBtn("p/lx_" + i + "f.aac", "", "France"), h("div", null, h("div", { class: "en" }, "🇫🇷 " + x.fr))),
            h("div", { class: "cue", html: x.note, style: { marginTop: "4px" } }))));
      });
      body.appendChild(card);
    }
    function quiz() {
      var order = App.shuffle(lex.map(function (_, i) { return i; })), k = 0, known = 0;
      function one() {
        if (k >= order.length) {
          body.innerHTML = ""; App.confetti();
          body.appendChild(h("div", { class: "card center" }, h("div", { class: "scoreline" }, known + " / " + order.length), h("p", { class: "muted" }, "known on first try"),
            h("div", { class: "btns" }, App.btn("Again", quiz, "", "replay"), App.btn("Done", function () { App.back(); }, "ghost"))));
          if (q.d && q.rid) App.drillToRow(q.d, q.rid, known + "/" + order.length, known >= Math.round(order.length * 0.8));
          return;
        }
        var i = order[k], x = lex[i], big = h("button", { class: "bigplay ca", "aria-label": "Play" }, App.ic("play"));
        big.onclick = function () { App.play("p/lx_" + i + "c.aac", big); };
        var back = h("div", { hidden: true }, h("div", { class: "fr", style: { fontSize: "20px" } }, "🇫🇷 " + x.fr), h("p", { class: "small", html: x.note }), App.playBtn("p/lx_" + i + "f.aac", "", "France"));
        var g = h("div", { class: "grades", hidden: true, style: { gridTemplateColumns: "1fr 1fr" } },
          h("button", { class: "g1", onclick: function () { k++; one(); } }, "Missed it"), h("button", { class: "g3", onclick: function () { known++; k++; one(); } }, "Knew it"));
        var show = h("button", { class: "btn block" }, "Show the France equivalent");
        show.onclick = function () { back.hidden = false; g.hidden = false; show.hidden = true; };
        body.innerHTML = "";
        body.appendChild(h("div", { class: "row small muted" }, h("b", null, (k + 1) + " / " + order.length)));
        body.appendChild(h("div", { class: "fc", style: { minHeight: "260px" } }, big, h("div", { class: "fr" }, "🇨🇦 " + x.ca), h("div", { class: "prompt" }, "What does it mean in France / standard French?"), back));
        body.appendChild(show); body.appendChild(g);
        App.play("p/lx_" + i + "c.aac", big);
      }
      one();
    }
    draw();
  });

  // ------------------------------------------------------------------ drills hub
  App.route("drills", "drills", function (scr) {
    App.title("Drills");
    var recent = App.S.drills.slice(-6).reverse();
    scr.appendChild(h("div", { class: "hero" }, h("div", { class: "hero-text", style: { paddingRight: 0 } },
      h("div", { class: "eyebrow" }, "Ear training · all audio offline"),
      h("h1", null, "Train the ear the TCF tests"),
      h("div", { class: "meta" }, DR.words.length + " pair words × 20 voices · 1,300+ numbers, times, prices, dates · " + App.S.drills.length + " sessions done"))));
    var G = C.grammar || {}, gk = Object.keys(G).sort(function (x, y) { return G[x].d - G[y].d; }), today = App.dayN();
    var gnext = gk.filter(function (k) { return G[k].d >= today; })[0];
    scr.appendChild(h("div", { class: "sec-title" }, "Built in", h("small", null, "no book, no internet needed")));
    scr.appendChild(h("div", { class: "list" },
      App.li("book", "Grammar Lab", gk.length + " lessons with audio · replaces the workbook" + (gnext ? " · next: Day " + G[gnext].d : ""), function () { App.go("grammar"); }, "var(--b)"),
      App.li("headphones", "Story Studio", (C.stories || []).length + " multi-voice stories · synced transcript · 4 passes", function () { App.go("story"); }, "var(--st)"),
      App.li("vol", "Radio C16", ((C.radio || {}).items || []).length + " TCF-format listening items · trap training", function () { App.go("radio"); }, "var(--a)"),
      App.li("walk", "Phrase walk", "Hands-free recall of your phrases · for walks", function () { App.go("walk"); }, "var(--ok)")));
    scr.appendChild(h("div", { class: "sec-title" }, "Numbers sprint", h("small", null, "type what you hear")));
    var g1 = h("div", { class: "opt-grid" });
    DR.numInfo.forEach(function (x) { g1.appendChild(h("button", { class: "opt", onclick: function () { App.go("nums" + qs({ code: x[0], count: 20 })); } }, h("b", null, x[1]), h("span", null, x[2]))); });
    scr.appendChild(h("div", { class: "card" }, g1));
    scr.appendChild(h("div", { class: "sec-title" }, "Sound pairs", h("small", null, "tap the word you heard")));
    var g2 = h("div", { class: "opt-grid" });
    DR.setInfo.forEach(function (x) { g2.appendChild(h("button", { class: "opt", onclick: function () { App.go("pairs" + qs({ code: x[0], count: 20 })); } }, h("b", null, x[1]), h("span", null, x[2]))); });
    var seg = h("div", { class: "seg", style: { marginTop: "10px" } });
    [["many", "20 voices (recommended)"], ["two", "2 voices"]].forEach(function (o) {
      seg.appendChild(h("button", { class: (App.S.set.hv === o[0] ? "on" : ""), onclick: function () { App.S.set.hv = o[0]; App.save(); App.refresh(); } }, o[1]));
    });
    scr.appendChild(h("div", { class: "card" }, g2, seg));
    scr.appendChild(h("div", { class: "sec-title" }, "More listening"));
    scr.appendChild(h("div", { class: "list" },
      App.li("headphones", "Micro-dictation", "4 sentences from the course audio · ≤ 3 plays each", function () { App.go("micro"); }, "var(--a)"),
      App.li("vol", "Canadian lexicon", "22 Quebec traps with both accents", function () { App.go("lexicon"); }, "var(--bad)"),
      App.li("target", "Trap decoder", "How Listening distractors are built", function () { App.go("guide/g13"); }, "var(--c)"),
      App.li("link", "Listening resources", "Podcasts, radio, practice tests (opens outside the app)", function () { App.go("links"); })));
    if (recent.length) {
      scr.appendChild(h("div", { class: "sec-title" }, "Recent"));
      scr.appendChild(h("div", { class: "card" }, recent.map(function (r) {
        var label = r.kind === "nums" ? "Numbers · " + numInfo(r.code)[1] : r.kind === "pairs" ? "Pairs · " + setInfo(r.code)[1] : "Micro-dictation";
        return h("div", { class: "cardline" }, h("div", { class: "grow" }, h("b", null, label), h("div", { class: "small muted" }, "Day " + r.d + " · " + new Date(r.at).toLocaleDateString())), h("span", { class: "pill brand" }, r.kind === "micro" ? r.score + "%" : r.score + "/" + r.n));
      })));
    }
  });
})();
