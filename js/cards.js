/* C16 CLB5 · Cards: FSRS spaced repetition over the 1,108 audio-first cards + your own cards. */
(function () {
  "use strict";
  var App = window.App, C = App.C, L = App.L, h = App.h, qs = App.qs;
  var byId = {}; C.cards.forEach(function (c) { byId[c.id] = c; });
  App.cardById = function (id) {
    if (byId[id]) return byId[id];
    for (var i = 0; i < App.S.custom.length; i++) if (App.S.custom[i].id === id) return App.S.custom[i];
    return null;
  };

  // ------------------------------------------------------------------ scheduler (SOP J)
  var SRS = App.SRS = {};
  SRS.retention = function () { var b = App.S.breaker || {}; return b.retUntil && App.todayISO() < b.retUntil ? 0.85 : App.S.set.ret; };
  SRS.frozen = function () { var b = App.S.breaker || {}; return !!(b.freezeUntil && App.todayISO() < b.freezeUntil); };
  SRS.pool = function () {
    var n = App.dayN(), out = [];
    if (App.dayRaw() < 1) return out;
    C.cards.forEach(function (c) { if (c.d <= n && (c.d <= 98 || App.S.set.p2cards)) out.push(c); });
    return out;
  };
  SRS.isDue = function (st, t) { return !!st && !st.susp && (st.st === 1 || st.st === 3 || (st.st === 2 && st.due <= t)); };
  SRS.dueList = function () {
    var t = App.todayISO(), out = [];
    for (var id in App.S.cards) if (SRS.isDue(App.S.cards[id], t) && App.cardById(id)) out.push(id);
    out.sort(function (a, b) {
      var A = App.S.cards[a], B = App.S.cards[b], la = A.st === 2 ? 1 : 0, lb = B.st === 2 ? 1 : 0;
      if (la !== lb) return la - lb;
      return (A.due || "") < (B.due || "") ? -1 : (A.due || "") > (B.due || "") ? 1 : 0;
    });
    return out;
  };
  SRS.newLimit = function () { if (SRS.frozen() || App.dayRaw() < 1) return 0; return App.week(App.day(App.dayN()).w).ankiNew; };
  SRS.newList = function () {
    var out = [];
    App.S.custom.forEach(function (c) { if (!App.S.cards[c.id]) out.push(c.id); });
    SRS.pool().forEach(function (c) { if (!App.S.cards[c.id]) out.push(c.id); });
    return out;
  };
  SRS.log = function () { return App.S.revlog[App.todayISO()] || { n: 0, newN: 0, again: 0, ms: 0 }; };
  SRS.newLeft = function () { return Math.max(0, SRS.newLimit() - (SRS.log().newN || 0)); };
  SRS.counts = function () {
    var due = SRS.dueList(), nl = SRS.newList();
    return { due: due.length, learning: due.filter(function (id) { return App.S.cards[id].st !== 2; }).length,
      newLeft: Math.min(SRS.newLeft(), nl.length), backlog: nl.length, intro: Object.keys(App.S.cards).length };
  };
  SRS.grade = function (id, g, ms) {
    var t = App.todayISO(), prev = App.S.cards[id], isNew = !prev;
    var r = L.review(prev || null, g, t, SRS.retention());
    App.S.cards[id] = r.card;
    var lg = App.S.revlog[t] || (App.S.revlog[t] = { n: 0, newN: 0, again: 0, ms: 0 });
    lg.n++; if (isNew) lg.newN++; if (g === 1) lg.again++; lg.ms += Math.min(ms || 0, 60000);
    App.S.xp = (App.S.xp || 0) + (isNew ? 3 : 2);
    var b = App.S.breaker || (App.S.breaker = {});
    if (lg.ms > 20 * 60000 && !(b.retUntil && t < b.retUntil)) {
      b.retUntil = App.isoPlus(2); b.freezeUntil = App.isoPlus(2);
      App.toast("Reviews passed 20 min today → retention 0.85 + New = 0 for 48 h (circuit breaker)", 5000);
    }
    App.save();
    return r;
  };
  SRS.checkDue = function () {
    var b = App.S.breaker || (App.S.breaker = {}), n = SRS.dueList().length;
    if (n > 100 && !SRS.frozen()) { b.freezeUntil = App.isoPlus(2); App.save(); App.toast("More than 100 due → new cards frozen for 48 h (circuit breaker)", 5000); }
    return n;
  };
  function forecast(days) {
    var t = App.today(), out = [];
    for (var i = 0; i < days; i++) out.push(0);
    for (var id in App.S.cards) {
      var c = App.S.cards[id]; if (c.susp) continue;
      var k = c.st === 2 ? L.daysBetween(t, L.parseISO(c.due)) : 0;
      if (k < 0) k = 0; if (k < days) out[k]++;
    }
    return out;
  }
  function stateLine(st) {
    if (!st) return "New · not studied yet";
    if (st.susp) return "Suspended";
    if (st.st === 1) return "Learning (step " + (st.step + 1) + ")";
    if (st.st === 3) return "Relearning";
    return "Review · next " + L.fmtDate(L.parseISO(st.due), true) + " · memory ~" + Math.max(1, Math.round(st.S || 0)) + " days · seen " + st.reps + "× · forgotten " + st.lapses + "×";
  }
  function flag(c) { return c.v === "ca" ? "🇨🇦 CA" : "🇫🇷 FR"; }

  // ------------------------------------------------------------------ review session (due · new · day cram)
  function session(scr, mode, q) {
    var d = +q.d || 0, rid = q.rid || "", cram = mode === "day";
    var queue = [];
    if (mode === "due") { SRS.checkDue(); queue = SRS.dueList(); }
    else if (mode === "new") { var lim = SRS.newLeft(); if (q.n) lim = Math.min(lim || 0, +q.n) || lim; queue = SRS.newList().slice(0, lim); }
    else if (cram) { var dd = +q.day || App.dayN(); queue = App.day(dd).phr.map(function (p) { return p.card; }); }
    else if (mode === "all") { SRS.checkDue(); queue = SRS.dueList().concat(SRS.newList().slice(0, SRS.newLeft())); }
    App.title(cram ? "Day " + (+q.day || App.dayN()) + " cards" : mode === "new" ? "New cards" : "Review");
    var total = queue.length, done = 0, again = 0, t0 = Date.now(), cardT = 0, flipped = false, curId = null;
    var wrap = h("div", { class: "fc-wrap" }), top = h("div", { class: "row small muted" }), pb = h("div", { class: "progressbar" }, h("div", { style: { width: "0%" } }));
    var stage = h("div", { class: "fc" }), under = h("div");
    wrap.appendChild(top); wrap.appendChild(pb); wrap.appendChild(stage); wrap.appendChild(under);
    scr.appendChild(wrap);
    if (cram) scr.appendChild(h("p", { class: "kbd-hint" }, "Practice mode: this does not change your review schedule."));
    if (!App.native) scr.appendChild(h("p", { class: "kbd-hint keys-only" }, "Keys: space = show / Good · 1–4 = grade · R = replay"));
    function status() {
      var learning = queue.filter(function (id) { var s = App.S.cards[id]; return s && s.st !== 2; }).length;
      top.innerHTML = "";
      App.add(top, [h("b", null, queue.length + " left"), h("span", null, "· " + done + " done"), learning && !cram ? h("span", { class: "pill warn" }, learning + " learning") : null, h("span", { class: "grow" }), h("span", { class: "mono" }, App.mmss((Date.now() - t0) / 1000))]);
      pb.firstChild.style.width = (total ? Math.min(100, 100 * done / (done + queue.length)) : 100) + "%";
    }
    var clockIv = setInterval(status, 1000); App.onLeave(function () { clearInterval(clockIv); document.removeEventListener("keydown", onKey); });
    function front() {
      flipped = false; curId = queue[0]; cardT = Date.now(); stage.innerHTML = ""; under.innerHTML = "";
      var c = App.cardById(curId); if (!c) { queue.shift(); return next(); }
      var big = h("button", { class: "bigplay", "aria-label": "Play the card" }, App.ic("play"));
      big.onclick = function () { App.playCard(c, big); };
      App.add(stage, [
        h("span", { class: "pill daytag" }, c.u ? "your card" : "Day " + c.d),
        h("span", { class: "pill voicetag" }, flag(c)),
        c.mode === "EAR_ONLY" ? h("div", { class: "earbadge" }, "EAR ONLY · recognise, don't produce") : null,
        c.mode === "PERSONALIZE" ? h("div", { class: "persobadge" }, "Your own details") : null,
        big,
        h("div", { class: "prompt" }, "Listen once · say the English meaning + shadow the French aloud, then flip."),
        h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap", justifyContent: "center" } },
          h("button", { class: "chip-btn", onclick: function (e) { App.play(App.cardFile(c, c.v), e.currentTarget, 0.8); }, hidden: !!c.u }, App.ic("replay"), "slow 0.8×"),
          h("button", { class: "chip-btn", onclick: function (e) { App.playCard(c, e.currentTarget, c.v === "ca" ? "fr" : "ca"); } }, App.ic("vol"), c.v === "ca" ? "🇫🇷 accent" : "🇨🇦 accent"))]);
      under.appendChild(h("button", { class: "btn block", style: { marginTop: "12px" }, onclick: back }, "Show answer"));
      status();
      App.playCard(c, big);
    }
    function back() {
      if (flipped || !curId) return;
      flipped = true; App.stopAudio();
      var c = App.cardById(curId), st = App.S.cards[curId];
      stage.innerHTML = ""; under.innerHTML = "";
      App.add(stage, [
        h("span", { class: "pill daytag" }, c.u ? "your card" : "Day " + c.d),
        h("span", { class: "pill voicetag" }, flag(c)),
        h("div", { class: "fr" }, c.fr), h("div", { class: "en" }, c.en || ""),
        c.hint ? h("div", { class: "hint", html: c.hint }) : null,
        c.mode === "EAR_ONLY" ? h("div", { class: "earbadge" }, "Recognise only") : null,
        h("div", { class: "row", style: { gap: "10px", justifyContent: "center", marginTop: "6px" } },
          App.playBtn(function (b) { App.playCard(c, b, "fr"); }, "", "French voice"), App.playBtn(function (b) { App.playCard(c, b, "ca"); }, "ca", "Canadian voice"))]);
      var g = h("div", { class: "grades" });
      var labels = [["Again", "g1"], ["Hard", "g2"], ["Good", "g3"], ["Easy", "g4"]];
      if (cram) {
        g.style.gridTemplateColumns = "1fr 1fr";
        g.appendChild(h("button", { class: "g1", onclick: function () { grade(1); } }, "Again", h("small", null, "see it again")));
        g.appendChild(h("button", { class: "g3", onclick: function () { grade(3); } }, "Got it", h("small", null, "next")));
      } else labels.forEach(function (lb, i) {
        var preview = L.previewLabel(st || null, i + 1, App.todayISO(), SRS.retention());
        g.appendChild(h("button", { class: lb[1], onclick: function () { grade(i + 1); } }, lb[0], h("small", null, preview)));
      });
      under.appendChild(g);
    }
    function grade(gr) {
      if (!flipped) return;
      var id = queue.shift(), ms = Date.now() - cardT;
      App.buzz(gr === 1 ? [30, 40, 30] : 12);
      if (cram) { if (gr === 1) { queue.splice(Math.min(queue.length, 3), 0, id); again++; } else done++; }
      else {
        var r = SRS.grade(id, gr, ms);
        if (gr === 1) again++;
        if (r.again) queue.splice(Math.min(queue.length, gr === 1 ? 3 : gr === 2 ? 5 : 8), 0, id); else done++;
      }
      next();
    }
    function next() { if (queue.length) front(); else finish(); }
    function finish() {
      clearInterval(clockIv);
      var mins = Math.max(1, Math.round((Date.now() - t0) / 60000)), cnt = SRS.counts();
      stage.innerHTML = ""; under.innerHTML = ""; pb.firstChild.style.width = "100%"; top.innerHTML = "";
      var cleared = mode === "due" ? cnt.due === 0 : mode === "new" ? cnt.newLeft === 0 : true;
      if (total && cleared) { App.confetti(); App.sfx("done"); }
      App.add(stage, [h("div", { class: "scoreline" }, total ? "✓" : "—"),
        h("h2", null, total ? (cram ? "Practice round done" : "Session complete") : (mode === "new" ? "No new cards right now" : "Nothing due")),
        h("p", { class: "muted" }, total ? done + " cards · " + again + " × Again · " + mins + " min" :
          (mode === "new" ? (SRS.frozen() ? "New cards are frozen by the circuit breaker." : "Today's new-card limit is reached or no cards are unlocked yet.") : "Come back tomorrow, or study new cards.")),
        !cram ? h("p", { class: "small" }, "Due now: " + cnt.due + " · new left today: " + cnt.newLeft) : null]);
      if (d && rid && !cram) {
        var row = App.day(d).rows.filter(function (r) { return r.id === rid; })[0], res = {};
        if (row && /Minutes|min\b/.test(row.w || "") && total) res.w = { 0: mins };
        if (cleared && total) res.gate = true;
        App.rowResult(d, rid, res);
      }
      var b = h("div", { class: "btns" });
      if (!cram && cnt.newLeft && mode !== "new") b.appendChild(App.btn("Study " + cnt.newLeft + " new", function () { App.go("review/new" + qs({ d: d, rid: rid }), true); }));
      if (!cram && cnt.due && mode === "new") b.appendChild(App.btn("Review " + cnt.due + " due", function () { App.go("review/due" + qs({ d: d, rid: rid }), true); }));
      b.appendChild(App.btn(d ? "Back to Day " + d : "Done", function () { App.back(); }, "ghost"));
      under.appendChild(b);
    }
    function onKey(e) {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!flipped) back(); else grade(3); }
      else if (/^[1-4]$/.test(e.key) && flipped) grade(+e.key);
      else if ((e.key === "r" || e.key === "R") && curId) App.playCard(App.cardById(curId));
    }
    document.addEventListener("keydown", onKey);
    if (!total) finish(); else front();
  }
  App.route("review", "cards", function (scr, args, q) { session(scr, args[0] || "due", q); });

  // ------------------------------------------------------------------ cards home
  App.route("cards", "cards", function (scr) {
    App.title("Cards");
    SRS.checkDue();
    var cnt = SRS.counts(), lg = SRS.log(), t = App.todayISO(), b = App.S.breaker || {};
    App.topRight(App.iconBtn("search", "Browse cards", function () { App.go("browse"); }), App.iconBtn("plus", "Add a card", function () { App.go("card/add"); }));
    var ring = App.ring(0, String(cnt.due));
    ring.set(cnt.due ? 0.02 : 1, String(cnt.due));
    scr.appendChild(h("div", { class: "hero" },
      h("div", { class: "ring-wrap" }, ring, h("div", { class: "ring-sub" }, "due")),
      h("div", { class: "hero-text" }, h("div", { class: "eyebrow" }, "Cards · aim to remember " + Math.round(SRS.retention() * 100) + "%"),
        h("h1", null, cnt.due ? cnt.due + " to review" : "All caught up"),
        h("div", { class: "meta" }, cnt.newLeft + " new left today · " + cnt.learning + " learning · " + (lg.n || 0) + " reviewed today (" + Math.round((lg.ms || 0) / 60000) + " min)")),
      h("div", { class: "daynav" },
        h("button", { class: "chip-btn", onclick: function () { App.go("review/due"); } }, App.ic("play"), "Review"),
        h("button", { class: "chip-btn", onclick: function () { App.go("review/new"); } }, App.ic("plus"), "New (" + cnt.newLeft + ")"))));
    if (b.freezeUntil && t < b.freezeUntil) scr.appendChild(h("div", { class: "box warn" }, h("b", null, "Circuit breaker on until " + L.fmtDate(L.parseISO(b.freezeUntil)) + ". "), b.retUntil && t < b.retUntil ? "Retention 0.85 and New = 0." : "New cards frozen; clear due reviews first."));
    if (App.dayRaw() < 1) scr.appendChild(h("div", { class: "box info" }, "Cards unlock on Day 1 (" + L.fmtDate(App.dateOf(1), true) + "). Preview them from any day page → Study as cards."));
    scr.appendChild(h("div", { class: "box info small" }, h("b", null, "How to study a card: "), "hear it once → say the English meaning and shadow the French aloud → flip → rate honestly. Learn → sleep → retrieve: new cards ≥ 60 min before bed."));
    // forecast
    var fc = forecast(14), mx = Math.max.apply(null, fc.concat([1]));
    var bars = h("div", { style: { display: "flex", alignItems: "flex-end", gap: "3px", height: "90px", marginTop: "8px" } });
    fc.forEach(function (n, i) {
      bars.appendChild(h("div", { style: { flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" } },
        h("span", { class: "tiny muted" }, n || ""),
        h("div", { style: { width: "100%", height: Math.max(3, 64 * n / mx) + "px", borderRadius: "5px", background: i === 0 ? "var(--accent)" : "var(--brand2)" } }),
        h("span", { class: "tiny muted", style: { whiteSpace: "nowrap" } }, i === 0 ? "now" : i % 2 ? "" : "+" + i)));
    });
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Next 14 days"), bars));
    var mature = 0; for (var id in App.S.cards) if (App.S.cards[id].st === 2 && App.S.cards[id].S >= 21) mature++;
    var poolN = SRS.pool().length + App.S.custom.length;
    scr.appendChild(h("div", { class: "statgrid" },
      h("div", { class: "stat" }, h("div", { class: "v" }, cnt.intro), h("div", { class: "l" }, "cards started (of " + poolN + " unlocked)")),
      h("div", { class: "stat" }, h("div", { class: "v" }, mature), h("div", { class: "l" }, "mature (≥ 21-day memory)")),
      h("div", { class: "stat" }, h("div", { class: "v" }, App.S.custom.length), h("div", { class: "l" }, "your own cards")),
      h("div", { class: "stat" }, h("div", { class: "v" }, cnt.backlog), h("div", { class: "l" }, "unlocked, not started"))));
    scr.appendChild(h("div", { class: "list" },
      App.li("search", "Browse all cards", "Search French or English · play both accents", function () { App.go("browse"); }),
      App.li("plus", "Add your own card", "Tutor corrections, practice-test phrases, your answers", function () { App.go("card/add"); }, "var(--ok)"),
      App.li("today", "Practise a day's cards", "Cram mode · schedule unchanged", function () {
        var inp = h("input", { class: "input", type: "number", min: 1, max: 140, value: App.dayN() });
        App.sheet(h("div", null, h("h2", null, "Which day?"), inp, h("div", { class: "btns" }, App.btn("Practise", function () { var x = Math.min(140, Math.max(1, +inp.value || 1)); App.closeSheet(); App.go("review/day" + qs({ day: x })); }))));
      }),
      App.li("vol", "Canadian lexicon", "22 traps · 🇨🇦 vs 🇫🇷 audio", function () { App.go("lexicon"); }, "var(--bad)")));
    // options
    var seg = h("div", { class: "seg" });
    [["card", "Book's mix"], ["fr", "🇫🇷 only"], ["ca", "🇨🇦 only"], ["both", "Both"]].forEach(function (o) {
      seg.appendChild(h("button", { class: App.S.set.voice === o[0] ? "on" : "", onclick: function () { App.S.set.voice = o[0]; App.save(); App.refresh(); } }, o[1]));
    });
    var tog = h("button", { class: "tog" + (App.S.set.p2cards ? " on" : ""), "aria-label": "Exam-phase key phrase cards", onclick: function () { App.S.set.p2cards = !App.S.set.p2cards; App.save(); App.refresh(); } });
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Card options"),
      h("div", { class: "field" }, h("span", null, "Card voice (the book's mix = every 3rd card Canadian)"), seg),
      h("div", { class: "switch" }, h("div", null, h("b", null, "Exam-phase key phrase cards"), h("div", { class: "small muted" }, "Off by default: Days 99–126 new cards are error-mined (your own). Turn on to also unlock the pre-made Day 99+ cards.")), tog)));
  });

  // ------------------------------------------------------------------ browse + detail
  function detail(c) {
    var st = App.S.cards[c.id];
    var box = h("div", null,
      h("div", { class: "row" }, h("span", { class: "pill" }, c.u ? "your card" : "Day " + c.d), h("span", { class: "pill" }, flag(c)), c.mode !== "CORE" && c.mode ? h("span", { class: "pill warn" }, c.mode.replace("_", " ").toLowerCase()) : null),
      h("h2", { style: { marginTop: "10px" } }, c.fr), h("p", null, c.en || ""), c.hint ? h("p", { class: "small muted", html: c.hint }) : null,
      h("div", { class: "row" }, App.playBtn(function (b) { App.playCard(c, b, "fr"); }, "", "French"), h("span", { class: "small" }, "🇫🇷"), App.playBtn(function (b) { App.playCard(c, b, "ca"); }, "ca", "Canadian"), h("span", { class: "small" }, "🇨🇦")),
      h("p", { class: "small muted" }, stateLine(st)));
    var btns = h("div", { class: "btns" });
    if (st) btns.appendChild(App.btn(st.susp ? "Unsuspend" : "Suspend", function () { st.susp = !st.susp; App.save(); App.closeSheet(); App.toast(st.susp ? "Suspended" : "Back in reviews"); }, "ghost sm"));
    if (st) btns.appendChild(App.btn("Reset progress", function () {
      App.confirm("Reset this card?", "It goes back to New. Its review history is cleared.", "Reset", true).then(function (y) { if (y) { delete App.S.cards[c.id]; App.save(); App.toast("Card reset"); } });
    }, "ghost sm"));
    if (c.u) {
      btns.appendChild(App.btn("Edit", function () { App.closeSheet(); App.go("card/edit/" + c.id); }, "ghost sm", "edit"));
    }
    box.appendChild(btns);
    App.sheet(box);
  }
  App.cardDetail = detail;
  App.route("browse", "cards", function (scr, args, q) {
    App.title("Browse cards");
    var input = h("input", { class: "input", type: "search", placeholder: "Search French or English…", value: q.q || "" });
    var filt = q.f || "all", seg = h("div", { class: "seg", style: { marginTop: "8px" } }), list = h("div", { class: "card" }), more = h("div");
    [["all", "All"], ["started", "Started"], ["due", "Due"], ["mine", "Mine"], ["ear", "Ear"]].forEach(function (o) {
      var b = h("button", { class: filt === o[0] ? "on" : "" }, o[1]);
      b.onclick = function () { filt = o[0]; Array.prototype.forEach.call(seg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); draw(); };
      seg.appendChild(b);
    });
    scr.appendChild(h("div", { class: "search" }, input, seg));
    scr.appendChild(list); scr.appendChild(more);
    var shown = 80, t = App.todayISO();
    function match() {
      var s = L.norm(input.value);
      var all = App.S.custom.concat(C.cards);
      return all.filter(function (c) {
        var st = App.S.cards[c.id];
        if (filt === "started" && !st) return false;
        if (filt === "due" && !SRS.isDue(st, t)) return false;
        if (filt === "mine" && !c.u) return false;
        if (filt === "ear" && c.mode !== "EAR_ONLY") return false;
        return !s || L.norm(c.fr + " " + (c.en || "")).indexOf(s) >= 0;
      });
    }
    function draw() {
      var m = match(); list.innerHTML = ""; more.innerHTML = "";
      if (!m.length) { list.appendChild(h("div", { class: "empty" }, "No cards match.")); return; }
      m.slice(0, shown).forEach(function (c) {
        var st = App.S.cards[c.id];
        list.appendChild(h("div", { class: "cardline", onclick: function () { detail(c); } },
          App.playBtn(function (b) { App.playCard(c, b); }, c.v === "ca" ? "ca" : "", "Play"),
          h("div", { class: "grow" }, h("div", { style: { fontWeight: 700 } }, c.fr), h("div", { class: "small muted" }, (c.en || "") + " · " + (c.u ? "mine" : "Day " + c.d))),
          st ? h("span", { class: "pill " + (SRS.isDue(st, t) ? "warn" : "ok") }, SRS.isDue(st, t) ? "due" : st.st === 2 ? L.fmtDate(L.parseISO(st.due)) : "learning") : h("span", { class: "pill" }, "new")));
      });
      if (m.length > shown) more.appendChild(App.btn("Show more (" + (m.length - shown) + ")", function () { shown += 150; draw(); }, "ghost block"));
      more.appendChild(h("p", { class: "kbd-hint" }, m.length + " cards"));
    }
    var deb; input.addEventListener("input", function () { clearTimeout(deb); deb = setTimeout(function () { shown = 80; draw(); }, 150); });
    draw();
  });

  // ------------------------------------------------------------------ add / edit your own card
  function editor(scr, c, q) {
    var isNew = !c;
    c = c || { fr: q.fr || "", en: q.en || "", hint: q.hint || "", v: "fr" };
    App.title(isNew ? "Add a card" : "Edit card");
    var fr = h("textarea", { class: "input", placeholder: "French (what you'll hear)" }); fr.value = c.fr;
    var en = h("input", { class: "input", placeholder: "English meaning", value: c.en || "" });
    var hint = h("input", { class: "input", placeholder: "Sound hint (optional)", value: c.hint || "" });
    var v = c.v || "fr", seg = h("div", { class: "seg" });
    [["fr", "🇫🇷 France voice"], ["ca", "🇨🇦 Canadian voice"]].forEach(function (o) {
      var b = h("button", { class: v === o[0] ? "on" : "" }, o[1]);
      b.onclick = function () { v = o[0]; Array.prototype.forEach.call(seg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); };
      seg.appendChild(b);
    });
    var cnt = App.S.custom.length;
    scr.appendChild(h("div", { class: "box info small" }, "Front = audio only (the phone's French voice reads it). Back = French + English. Make every 3rd card Canadian. Ideas: tutor corrections, phrases from practice tests, your own answers."));
    scr.appendChild(h("div", { class: "card" },
      h("label", { class: "field" }, h("span", null, "French"), fr),
      h("label", { class: "field" }, h("span", null, "English"), en),
      h("label", { class: "field" }, h("span", null, "Hint"), hint),
      h("div", { class: "field" }, h("span", null, "Voice" + (isNew && cnt % 3 === 2 ? " (this one: Canadian)" : "")), seg),
      h("div", { class: "btns" },
        App.btn("Hear it", function (e) { if (fr.value.trim()) App.say(fr.value.trim(), v === "ca" ? "fr-CA" : "fr-FR", e.currentTarget); }, "ghost", "vol"),
        App.btn(isNew ? "Save card" : "Save changes", function () {
          var f = fr.value.trim(); if (!f) { App.toast("Type the French first"); return; }
          if (isNew) {
            App.S.custom.push({ id: "u" + Date.now().toString(36), u: true, fr: f, en: en.value.trim(), hint: hint.value.trim(), v: v, d: App.dayN(), mode: "CORE", created: App.todayISO() });
            App.addXP(3); App.save(); App.toast("Card added · it joins today's new cards");
            fr.value = ""; en.value = ""; hint.value = ""; fr.focus();
          } else {
            c.fr = f; c.en = en.value.trim(); c.hint = hint.value.trim(); c.v = v; App.save(); App.toast("Saved"); App.back();
          }
        }, "", "check"))));
    if (!isNew) scr.appendChild(App.btn("Delete this card", function () {
      App.confirm("Delete this card?", "<b>" + App.esc(c.fr) + "</b> and its review history are removed. This cannot be undone.", "Delete", true).then(function (y) {
        if (!y) return; App.S.custom = App.S.custom.filter(function (x) { return x.id !== c.id; }); delete App.S.cards[c.id]; App.save(); App.back();
      });
    }, "ghost block", "del"));
    if (isNew && cnt % 3 === 2) { v = "ca"; seg.children[1].click(); }
  }
  App.route("card", "cards", function (scr, args, q) {
    if (args[0] === "edit") { var c = App.cardById(args[1]); if (c && c.u) return editor(scr, c, q); }
    editor(scr, null, q);
  });
})();
