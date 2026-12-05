/* C16 CLB5 · Studio: the in-app books and offline listening.
   Grammar Lab (replaces the workbook) · Story Studio (replaces the story book) · Radio C16 (TCF-format listening bank)
   · Phrase walk (hands-free recall). Every clip is bundled: nothing here needs the internet. */
(function () {
  "use strict";
  var App = window.App, C = App.C, L = App.L, h = App.h, qs = App.qs;
  var G = C.grammar || {}, ST = C.stories || [], RD = C.radio || { items: [], acc: {} };
  var FAST = /[?&]fast=1/.test(location.search);   // browser tests: long tracks at 8×, short waits

  function S() {
    var s = App.S.studio || (App.S.studio = {});
    s.g = s.g || {}; s.s = s.s || {}; s.r = s.r || {}; s.r.seen = s.r.seen || {}; s.r.log = s.r.log || []; s.walk = s.walk || { n: 0 };
    return s;
  }
  function flag(a) { return a === "ca" ? "🇨🇦" : "🇫🇷"; }
  function rowOf(d, rid) { d = +d; if (!d || !rid || !App.day(d)) return null; return App.day(d).rows.filter(function (r) { return r.id === rid; })[0] || null; }
  function sec(title, small) { return h("div", { class: "sec-title" }, title, small ? h("small", null, small) : null); }
  function wait(ms) { return App.sleep(FAST ? Math.min(ms, 60) : ms); }
  // add one of your own cards (deduplicated); every 3rd card in the Canadian voice, as in the card editor
  function addCard(fr, en, hint) {
    fr = String(fr || "").trim(); if (!fr) return false;
    if (App.S.custom.some(function (c) { return c.fr === fr; })) return false;
    var v = App.S.custom.length % 3 === 2 ? "ca" : "fr";
    App.S.custom.push({ id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), u: true, fr: fr, en: en || "", hint: hint || "", v: v, d: App.dayN(), mode: "CORE", created: App.todayISO() });
    App.addXP(3); App.save(); return true;
  }
  function phraseRow(fr, en, file, a) {
    return h("div", { class: "phrase" }, App.playBtn(file, "", "Play"),
      h("div", { class: "grow" }, h("div", { class: "fr", html: fr }), en ? h("div", { class: "en" }, en) : null), h("span", { class: "flag" }, flag(a)));
  }
  function hero(eyebrow, title, meta) {
    return h("div", { class: "hero" }, h("div", { class: "hero-text", style: { paddingRight: 0 } }, h("div", { class: "eyebrow" }, eyebrow), h("h1", null, title), meta ? h("div", { class: "meta" }, meta) : null));
  }
  function segOf(opts, cur, onPick) {
    var seg = h("div", { class: "seg" });
    opts.forEach(function (o) {
      var b = h("button", { class: String(o[0]) === String(cur) ? "on" : "" }, o[1]);
      b.onclick = function () { Array.prototype.forEach.call(seg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); onPick(o[0]); };
      seg.appendChild(b);
    });
    return seg;
  }

  // ------------------------------------------------------------------ long stitched tracks (stories, radio) with line timings
  var tr = new Audio(); tr.preload = "auto";
  var trTok = 0, trRes = null, trIv = null;
  function trDone(ok) { clearInterval(trIv); trIv = null; var r = trRes; trRes = null; if (r) r(ok); }
  App.stopHooks.push(function () { try { if (!tr.paused) tr.pause(); } catch (e) { /* idle */ } trDone(false); });
  // play `file` from `from` s to `to` s (or its end); onTime(t) ~10×/s; resolves true at the end, false if stopped
  function trackPlay(file, from, to, rate, onTime) {
    App.stopAudio();
    var tok = ++trTok;
    return new Promise(function (res) {
      trRes = res;
      App.played.push(file + (from ? "@" + (+from).toFixed(1) : ""));
      if (tr.dataset.f !== file) { tr.src = "audio/" + file; tr.dataset.f = file; }
      tr.muted = false; tr.volume = App.MUTE ? 0 : 1;   // tests: silent (volume 0) but still really decoding and seeking
      function go() {
        if (tok !== trTok || !trRes) return;
        try { tr.currentTime = from || 0; } catch (e) { /* not seekable yet */ }
        tr.defaultPlaybackRate = tr.playbackRate = (rate || 1) * (FAST ? 8 : 1);
        var p = tr.play();
        if (p && p.catch) p.catch(function (e) { if (tok === trTok && (!e || e.name !== "AbortError")) { App.toast("Audio could not play"); trDone(false); } });
        trIv = setInterval(function () {
          if (tok !== trTok) return;
          var t = tr.currentTime;
          if (onTime) onTime(t);
          if (to != null && t >= to) { tr.pause(); trDone(true); }
        }, 100);
      }
      tr.onended = function () { if (tok === trTok) { if (onTime) onTime(tr.duration || 0); trDone(true); } };
      tr.onerror = function () { if (tok === trTok) { App.toast("Audio not found"); trDone(false); } };
      if (tr.readyState >= 1) go(); else tr.addEventListener("loadedmetadata", go, { once: true });
    });
  }
  function times(file) { return (window.TIMINGS || {})[file] || []; }
  App.trackPlay = trackPlay;

  // big play button + progress for one track; o = {rate(), onTime(t), onState(playing)}
  function playerUI(file, o) {
    var tm = times(file), dur = tm.length ? tm[tm.length - 1][1] : 0, pos = 0, playing = false;
    var big = h("button", { class: "bigplay", "aria-label": "Play" }, App.ic("play"));
    var bar = h("div", { style: { width: "0%" } }), clock = h("div", { class: "small muted mono" }, "0:00 / " + App.mmss(dur));
    var awake = false;   // keep the screen on while a story plays (eyes-off listening)
    function set(on) {
      playing = on; big.classList.toggle("playing", on); big.innerHTML = ""; big.appendChild(App.ic(on ? "pause" : "play"));
      if (on !== awake) { awake = on; App.keepAwake(on); }
      if (o.onState) o.onState(on);
    }
    function tick(t) { pos = t; bar.style.width = (dur ? Math.min(100, 100 * t / dur) : 0) + "%"; clock.textContent = App.mmss(t) + " / " + App.mmss(dur); if (o.onTime) o.onTime(t); }
    function play(from, to) {
      set(true);
      return trackPlay(file, from == null ? pos : from, to, o.rate ? o.rate() : 1, tick).then(function (ok) {
        set(false); if (ok && to == null) pos = 0; return ok;
      });
    }
    big.onclick = function () { if (playing) App.stopAudio(); else play(pos >= dur - 0.3 ? 0 : pos); };
    var back = h("button", { class: "chip-btn", onclick: function () { var t = Math.max(0, pos - 5); if (playing) play(t); else tick(t); } }, App.ic("replay"), "5 s");
    var el = h("div", { class: "card center player" }, big, h("div", { class: "progressbar", style: { marginTop: "14px" } }, bar),
      h("div", { class: "row", style: { justifyContent: "space-between" } }, back, clock));
    el.play = play; el.dur = dur; el.isPlaying = function () { return playing; };
    return el;
  }

  // ------------------------------------------------------------------ spoken drill (Grammar Lab lessons + the final audit)
  function runDrill(box, items, onDone, redo) {
    var i = 0, res = [];
    function item() {
      if (i >= items.length) return end();
      var it = items[i], revealed = false;
      var out = h("div"), btns = h("div", { class: "btns" });
      function reveal() {
        if (revealed) return; revealed = true;
        out.appendChild(h("div", { class: "phrase" }, App.playBtn(it.file, "", "Play the model answer"),
          h("div", { class: "grow" }, h("div", { class: "fr" }, it.ans), it.alt ? h("div", { class: "en" }, "also right: " + it.alt) : null),
          h("span", { class: "flag" }, flag(it.v))));
        App.play(it.file);
        btns.innerHTML = "";
        btns.appendChild(App.btn("Not yet", function () { mark(false); }, "ghost", "close"));
        btns.appendChild(App.btn("Right first time", function () { mark(true); }, "", "check"));
      }
      function mark(ok) { res.push({ it: it, ok: ok }); App.sfx(ok ? "ok" : "bad"); App.buzz(ok ? 10 : [20, 40, 20]); i++; item(); }
      function byVoice(e) {
        var b = e.currentTarget; b.disabled = true;
        App.listen("fr-FR").then(function (t) {
          var r = L.compare(it.ans, t), r2 = it.alt ? L.compare(it.alt, t) : null; if (r2 && r2.pct > r.pct) r = r2;
          out.appendChild(h("div", { class: "diff", style: { margin: "8px 0", fontSize: "17px", lineHeight: 1.8 } }, r.marks.map(function (m) { return h("span", { class: m.ok ? "ok" : "no" }, m.w); })));
          out.appendChild(h("p", { class: "small muted" }, "Heard « " + t + " » · " + r.pct + "% of the words"));
          reveal();
        }).catch(function (err) { App.toast("Voice check: " + (err && err.message ? err.message : "not available")); b.disabled = false; });
      }
      if (App.canListen()) btns.appendChild(App.btn("Check by voice", byVoice, "ghost", "mic"));
      btns.appendChild(App.btn("Show answer", reveal, "", "eye"));
      box.innerHTML = "";
      box.appendChild(h("div", { class: "card" },
        h("div", { class: "row small muted" }, h("b", null, "Item " + (i + 1) + " / " + items.length), h("span", { class: "grow" }), it.tag ? h("span", { class: "pill" }, it.tag) : null),
        h("div", { class: "progressbar" }, h("div", { style: { width: (100 * i / items.length) + "%" } })),
        h("div", { class: "examq", style: { textAlign: "left", fontSize: "18px" }, html: it.cue }),
        h("p", { class: "small muted" }, "Say the whole sentence out loud first, then check."), out, btns));
    }
    function end() {
      var right = res.filter(function (x) { return x.ok; }).length, misses = res.filter(function (x) { return !x.ok; });
      box.innerHTML = "";
      box.appendChild(h("div", { class: "card center" },
        h("div", { class: "scoreline" }, right + " / " + items.length), h("p", { class: "muted" }, redo ? "on the redo" : "first-try correct"),
        misses.length ? h("div", { style: { textAlign: "left" } }, misses.map(function (m) {
          return h("div", { class: "phrase" }, App.playBtn(m.it.file, "", "Play"), h("div", { class: "grow" }, h("div", { class: "en", html: m.it.cue }), h("div", { class: "fr" }, m.it.ans)));
        })) : h("p", null, "Clean sweep ✨"),
        h("div", { class: "btns" },
          misses.length ? App.btn("Redo the misses", function () { runDrill(box, misses.map(function (x) { return x.it; }), function () {}, true); }, "ghost", "replay") : null,
          App.btn("Run it again", function () { runDrill(box, App.shuffle(items), function () {}, true); }, "ghost", "shuffle"))));
      if (!misses.length && !redo) App.confetti();
      onDone(right, items.length, res);
    }
    item();
  }

  // ------------------------------------------------------------------ Grammar Lab
  function lessonsInOrder() { return Object.keys(G).sort(function (a, b) { return G[a].d - G[b].d; }); }
  App.route("grammar", "drills", function (scr, args, q) {
    if (q.k && G[q.k]) return lesson(scr, G[q.k], q);
    App.title("Grammar Lab");
    var today = App.dayN(), keys = lessonsInOrder(), st = S().g;
    var done = keys.filter(function (k) { return st[k] && st[k].done; }).length;
    var next = keys.filter(function (k) { return G[k].d >= today; })[0];
    scr.appendChild(hero("Grammar Lab · built in", "Short lessons you hear and say", keys.length + " lessons · " + done + " done · every model sentence in 🇫🇷 and 🇨🇦 voices"));
    scr.appendChild(h("div", { class: "box info small" }, "Replaces the paper workbook: the point in 3 lines, an ear tip, model sentences with audio, 6 spoken drill items, then 3 sentences of your own for tonight's cards. Capped at 15 minutes, like the plan says."));
    if (today > 95 || S().closed) scr.appendChild(h("div", { class: "box warn small" }, "From Day 99: no new grammar. The Grammar Lab is closed for practice and stays here to look things up."));
    if (next) scr.appendChild(h("div", { class: "list" }, App.li("bolt", "Next lesson · Day " + G[next].d, G[next].t, function () { App.go("grammar" + qs({ k: next })); }, "var(--b)")));
    var cats = [];
    keys.forEach(function (k) { if (cats.indexOf(G[k].cat) < 0) cats.push(G[k].cat); });
    cats.forEach(function (cat) {
      scr.appendChild(sec(cat));
      scr.appendChild(h("div", { class: "list" }, keys.filter(function (k) { return G[k].cat === cat; }).map(function (k) {
        var s = st[k] || {}, sub = "Day " + G[k].d + (s.done ? " · ✓ done" : "") + (s.score != null ? " · " + s.score + "/" + s.n : "");
        return App.li(s.done ? "check" : "book", G[k].t, sub, function () { App.go("grammar" + qs({ k: k })); }, s.done ? "var(--ok)" : "var(--b)");
      })));
    });
  });

  function lesson(scr, g, q) {
    var d = +q.d || g.d, rid = q.rid || "", st = S().g[g.k] || (S().g[g.k] = {});
    App.title("Grammar Lab");
    scr.appendChild(h("div", { class: "eyebrow small muted", style: { margin: "6px 2px" } }, "Day " + g.d + " · " + g.cat));
    scr.appendChild(h("h2", { style: { margin: "2px 2px 10px" }, html: g.t }));
    if (g.audit) return audit(scr, g, d, rid, st);
    scr.appendChild(h("div", { class: "card" }, h("h3", { style: { margin: "0 0 6px" } }, "The point"), h("ul", { class: "pts" }, g.pt.map(function (x) { return h("li", { html: x }); }))));
    if (g.ear) scr.appendChild(h("div", { class: "box info small" }, h("b", null, "👂 Ear tip: "), h("span", { html: g.ear })));
    if (g.rec) return recognition(scr, g, d, rid, st);
    scr.appendChild(sec("Hear it", "tap ▶"));
    scr.appendChild(h("div", { class: "card" }, g.hear.map(function (x) { return phraseRow(x[0], x[1], x[2], x[3]); })));
    scr.appendChild(sec("Say it", "6 items · out loud"));
    var status = h("div", { class: "box small" });
    var drill = h("div"); scr.appendChild(drill);
    var first = true;
    runDrill(drill, g.dr.map(function (x) { return { cue: x[0], ans: x[1], alt: x[2], file: x[3], v: x[4] }; }), function (score, n) {
      if (!first) return; first = false;
      st.score = score; st.n = n; st.at = App.todayISO(); App.save();
      if (rid) App.drillToRow(d, rid, score, false);
      check();
    });
    // three sentences of your own
    var mine = st.mine || (st.mine = ["", "", ""]);
    var inputs = [0, 1, 2].map(function (i) {
      var p = g.mine.length ? g.mine[i % g.mine.length] : "your own life";
      var inp = h("input", { class: "input", placeholder: "In French · " + p, value: mine[i] || "", autocapitalize: "sentences" });
      inp.addEventListener("input", function () { mine[i] = inp.value; App.save(); check(); });
      return inp;
    });
    scr.appendChild(sec("Make it yours", "3 sentences → tonight's cards"));
    scr.appendChild(h("div", { class: "card" },
      g.mine.length ? h("p", { class: "small muted", style: { marginTop: 0 } }, "About: " + g.mine.join(" · ")) : null,
      inputs.map(function (inp) { return h("div", { class: "row", style: { gap: "8px", margin: "6px 0" } }, inp, App.iconBtn("vol", "Hear it", function (e) { if (inp.value.trim()) App.say(inp.value.trim(), "fr-FR", e.currentTarget); })); }),
      h("div", { class: "btns" }, App.btn("Save as cards", function () {
        var n = 0; inputs.forEach(function (inp) { if (addCard(inp.value, "", "Grammar Lab · " + App.strip(g.t))) n++; });
        App.toast(n ? n + " card" + (n > 1 ? "s" : "") + " added · they join today's new cards" : "Nothing new to add");
      }, "", "plus"))));
    scr.appendChild(status);
    function check() {
      var filled = mine.filter(function (x) { return x && x.trim().length > 3; }).length, drilled = st.score != null;
      st.done = drilled && filled >= 3; App.save();
      status.className = "box small " + (st.done ? "ok" : "info");
      status.textContent = (drilled ? "✓ Drill " + st.score + "/" + st.n : "☐ Drill (6 items)") + " · " + (filled >= 3 ? "✓" : "☐") + " 3 sentences (" + filled + "/3)" + (st.done ? " · lesson done" + (rid ? ", task passed" : "") : "");
      if (st.done && rid) App.rowResult(d, rid, { gate: true });
    }
    check();
  }

  function recognition(scr, g, d, rid, st) {
    var made = st.made || (st.made = []), count = h("b", null, String(made.length));
    scr.appendChild(sec("Hear and decode", "listen first · then show"));
    scr.appendChild(h("div", { class: "card" }, g.rec.map(function (x, i) {
      var fr = h("div", { class: "fr", style: { filter: "blur(6px)" } }, x[0]), en = h("div", { class: "en", style: { visibility: "hidden" } }, x[1]);
      var show = h("button", { class: "chip-btn" }, "Show");
      show.onclick = function () { fr.style.filter = ""; en.style.visibility = ""; show.remove(); };
      var mk = h("button", { class: "chip-btn" }, made.indexOf(i) >= 0 ? "✓ card" : "+ card");
      mk.onclick = function () {
        if (made.indexOf(i) >= 0) return;
        addCard(x[0], x[1], "recognition: heard form → meaning"); made.push(i); mk.textContent = "✓ card"; count.textContent = made.length; App.save(); upd();
      };
      return h("div", { class: "phrase" }, App.playBtn(x[2], "", "Play"), h("div", { class: "grow" }, fr, en), h("div", { style: { display: "flex", flexDirection: "column", gap: "4px" } }, show, mk));
    })));
    scr.appendChild(h("div", { class: "box small" }, "Recognition only: no conjugation exercises today. Cards made: ", count, " / 4 (heard form → plain meaning)."));
    function upd() { st.done = made.length >= 4; App.save(); if (rid) App.rowResult(d, rid, { w: { 0: made.length }, gate: made.length >= 4 }); }
  }

  function audit(scr, g, d, rid, st) {
    var pool = [];
    g.audit.forEach(function (k) { G[k].dr.forEach(function (x) { pool.push({ cue: x[0], ans: x[1], alt: x[2], file: x[3], v: x[4], tag: G[k].cat, k: k }); }); });
    var items = App.shuffle(pool).slice(0, g.n || 30);
    scr.appendChild(h("div", { class: "box info small" }, items.length + " items drawn at random from " + g.audit.length + " lessons, mixed like the exam mixes them. Answer out loud, check, be honest. Then the Grammar Lab closes for good (it stays here as reference)."));
    var box = h("div"), tallyBox = h("div"); scr.appendChild(box); scr.appendChild(tallyBox);
    var first = true;
    runDrill(box, items, function (score, n, res) {
      if (!first) return; first = false;
      var tally = {};
      res.forEach(function (r) { var t = tally[r.it.tag] || (tally[r.it.tag] = [0, 0]); t[1]++; if (!r.ok) t[0]++; });
      var cats = Object.keys(tally).sort(function (a, b) { return tally[b][0] - tally[a][0]; });
      tallyBox.appendChild(sec("Errors by category", "most first"));
      tallyBox.appendChild(h("div", { class: "card" }, cats.map(function (c) {
        return h("div", { class: "cardline" }, h("div", { class: "grow" }, h("b", null, c)), h("span", { class: "pill " + (tally[c][0] ? "warn" : "ok") }, tally[c][0] + " missed / " + tally[c][1]));
      }), h("div", { class: "btns" }, App.btn("Log the top errors", function () { App.go("errors" + qs({ d: d })); }, "ghost", "warn"))));
      st.score = score; st.n = n; st.tally = tally; st.done = true; S().closed = App.todayISO(); App.save();
      if (rid) App.drillToRow(d, rid, score, true);
    });
  }

  // ------------------------------------------------------------------ Story Studio
  var STORY_DAY = {};
  C.days.forEach(function (D) { D.rows.forEach(function (r) { if (r.tool === "story" && r.p) STORY_DAY[r.p.story + "_" + r.p.sec] = { d: D.d, rid: r.id, mode: r.p.mode }; }); });

  App.route("story", "drills", function (scr, args, q) {
    var s = ST[(+q.n || 0) - 1];
    if (s && (q.smode === "check" || q.smode === "replay")) return storyListen(scr, s, q);
    if (s) return storyScreen(scr, s, q);
    App.title("Story Studio");
    scr.appendChild(hero("Story Studio · built in", "8 stories, 18 parts, real voices", "Multi-voice audio · synced transcript · glossary · 4-pass method · recorded retell"));
    scr.appendChild(h("div", { class: "box info small" }, "Replaces the story book: original stories written for this course (the characters are fictional), voiced with 🇫🇷 and 🇨🇦 voices. Each part plays as one track; the transcript follows the audio line by line."));
    ST.forEach(function (st) {
      scr.appendChild(sec("Story " + st.n + " · " + st.title, st.level + " · " + st.tense));
      scr.appendChild(h("div", { class: "list" }, st.sections.map(function (x) {
        var k = st.n + "_" + x.j, sd = STORY_DAY[k] || {}, ss = S().s[k] || {}, m = ss.marks || [], ok = m.filter(function (v) { return v === 1; }).length;
        var sub = (sd.d ? "Day " + sd.d + " · " : "") + App.mmss(times(x.file).length ? times(x.file)[times(x.file).length - 1][1] : 0) + (m.length ? " · ✓ " + ok + "/" + m.length : "") + (ss.retell ? " · retell " + ss.retell.s + " s" : "");
        return App.li(ss.retell ? "check" : "headphones", x.title, sub, function () { App.go("story" + qs({ n: st.n, sec: x.j })); }, "var(--st)");
      })));
    });
  });

  function storyLines(x) { var out = []; x.paras.forEach(function (p, pi) { p.forEach(function (l) { out.push({ p: pi, sp: l[0], t: l[1], i: out.length }); }); }); return out; }
  function paraTimes(x, tm) {
    var pt = x.paras.map(function () { return [1e9, 0]; });
    storyLines(x).forEach(function (l) { var t = tm[l.i]; if (t) { pt[l.p][0] = Math.min(pt[l.p][0], t[0]); pt[l.p][1] = Math.max(pt[l.p][1], t[1]); } });
    return pt;
  }
  // which line is playing at time t (the line itself or the gap after it)
  function lineAt(tm, t) { var k = -1; for (var i = 0; i < tm.length; i++) { if (tm[i][0] <= t + 0.05) k = i; else break; } return k; }

  // three TCF-style questions after the ears-only pass (options shuffled; the score is kept per part)
  function storyQuiz(x, st) {
    var box = h("div", { class: "card" }), i = 0, ok = 0;
    function head() { return h("div", { class: "row small muted" }, h("b", null, "Comprehension · " + (i + 1) + " / " + x.qs.length), h("span", { class: "grow" }), st.qz ? h("span", { class: "pill" }, "best " + st.qz + "/" + x.qs.length) : null); }
    function intro() {
      box.innerHTML = "";
      App.add(box, [h("h3", { style: { margin: "0 0 6px" } }, "Check · 3 questions"), h("p", { class: "small muted" }, "After one listen, no transcript. Same traps as the exam: numbers, a detail that is true but not the answer, who said it."),
        App.btn("Start the questions", function () { i = 0; ok = 0; ask(); }, "ghost block", "target")]);
    }
    function ask() {
      if (i >= x.qs.length) return end();
      var it = x.qs[i], order = App.shuffle([0, 1, 2, 3]), done = false, fb = h("div");
      box.innerHTML = "";
      var opts = order.map(function (k, pos) {
        var b = h("button", { class: "ropt" }, h("b", null, "ABCD"[pos]), h("span", null, it.o[k]));
        b.onclick = function () {
          if (done) return; done = true;
          var right = k === it.a; if (right) ok++;
          opts.forEach(function (e, ps) { if (order[ps] === it.a) e.classList.add("right"); });
          if (!right) b.classList.add("wrong");
          App.sfx(right ? "ok" : "bad"); App.buzz(right ? 10 : [20, 40, 20]);
          App.add(fb, [h("p", { class: "small", style: { marginTop: "8px" } }, h("b", null, right ? "Right. " : "Not this one. "), it.why),
            App.btn(i + 1 < x.qs.length ? "Next question" : "See score", function () { i++; ask(); }, "block", "next")]);
        };
        return b;
      });
      App.add(box, [head(), h("div", { class: "examq", lang: "fr", style: { textAlign: "left", fontSize: "18px", margin: "8px 0" } }, it.q), h("div", { class: "ropts" }, opts), fb]);
    }
    function end() {
      st.qz = Math.max(st.qz || 0, ok); App.addXP(ok); App.save();
      box.innerHTML = "";
      App.add(box, [h("div", { class: "scoreline center" }, ok + " / " + x.qs.length),
        h("p", { class: "small muted center" }, ok === x.qs.length ? "All right after one listen." : "Replay the part once, then try again: listen for the detail each question asks about."),
        App.btn("Try again", function () { i = 0; ok = 0; ask(); }, "ghost block", "replay")]);
    }
    intro();
    return box;
  }

  function storyScreen(scr, s, q) {
    var j = Math.max(1, Math.min(s.sections.length, +q.sec || 1)), x = s.sections[j - 1], key = s.n + "_" + j;
    var st = S().s[key] || (S().s[key] = {}), sched = STORY_DAY[key] || {};
    var d = +q.d || 0, rid = q.rid || "";
    var af = (q.mode || sched.mode) === "audio-first";
    var tm = times(x.file), lines = storyLines(x), pt = paraTimes(x, tm), rate = 1, lineEls = {}, curK = -1;
    App.title("Story Studio");
    scr.appendChild(hero("Story " + s.n + " · " + s.level + " · " + s.tense, s.title, x.title + " · " + x.words + " words · " + (af ? "audio-first" : "bimodal")));
    if (s.sections.length > 1) scr.appendChild(segOf(s.sections.map(function (y) { return [y.j, "Part " + y.j]; }), j, function (k) { App.go("story" + qs({ n: s.n, sec: k, d: q.d, rid: q.rid, mode: q.mode }), true); }));
    var cast = Object.keys(s.names).filter(function (k) { return s.names[k]; });
    scr.appendChild(h("div", { class: "chips" }, cast.map(function (k) { return h("span", { class: "kv" }, flag(s.acc[k]) + " " + s.names[k]); }), h("span", { class: "kv" }, flag(s.acc.N) + " narrator")));
    function hl(t) {
      var k = lineAt(tm, t); if (k === curK) return;
      if (lineEls[curK]) lineEls[curK].classList.remove("cur");
      curK = k;
      var el = lineEls[k]; if (!el) return;
      el.classList.add("cur");
      var r = el.getBoundingClientRect(), vh = window.innerHeight || 700;
      if (r.top < 70 || r.bottom > vh - 90) el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    var player = playerUI(x.file, { rate: function () { return rate; }, onTime: hl });
    scr.appendChild(player);
    scr.appendChild(h("div", { class: "row", style: { gap: "8px", margin: "4px 0 10px" } }, h("span", { class: "small muted" }, "Speed"),
      segOf([[0.8, "0.8×"], [1, "1.0×"]], 1, function (v) { rate = v; })));
    var tabs = h("div", { class: "seg passes" }), body = h("div");
    var labels = af ? ["1 · Listen", "2 · Tally", "3 · Check", "4 · Retell"] : ["1 · Listen", "2 · Read", "3 · Check", "4 · Retell"];
    labels.forEach(function (lb, i) { tabs.appendChild(h("button", { onclick: function () { show(i + 1); } }, lb)); });
    scr.appendChild(tabs); scr.appendChild(body);

    function transcript(paras, savable) {
      var saved = st.saved || (st.saved = []);
      var wrap = h("div", { class: "card storytx" });
      x.paras.forEach(function (p, pi) {
        if (paras && paras.indexOf(pi) < 0) return;
        var para = h("div", { class: "para" }, h("div", { class: "pn" }, "¶" + (pi + 1)));
        lines.filter(function (l) { return l.p === pi; }).forEach(function (l) {
          var who = s.names[l.sp], txt = h("span", { class: "tx" }, l.t);
          var el = h("div", { class: "ln" + (who ? " dlg" : "") + (saved.indexOf(l.t) >= 0 ? " saved" : "") },
            who ? h("span", { class: "who" }, flag(s.acc[l.sp]) + " " + who) : null, txt,
            h("button", { class: "lp", "aria-label": "Play this line", onclick: function (e) { e.stopPropagation(); var t = tm[l.i]; if (t) player.play(t[0], t[1]); } }, App.ic("play")));
          if (savable) el.onclick = function () {
            var k = saved.indexOf(l.t);
            if (k >= 0) saved.splice(k, 1); else { if (saved.length >= 8) { App.toast("8 saved: that's the cap. Tap one to unsave it."); return; } saved.push(l.t); App.buzz(8); }
            el.classList.toggle("saved", k < 0); App.save(); if (savable.onChange) savable.onChange();
          };
          lineEls[l.i] = el; para.appendChild(el);
        });
        wrap.appendChild(para);
      });
      return wrap;
    }
    function tallyList(withPlay) {
      var marks = st.marks && st.marks.length === x.paras.length ? st.marks : (st.marks = x.paras.map(function () { return null; }));
      var score = h("b"), list = h("div", { class: "card" });
      x.paras.forEach(function (p, pi) {
        var ok = h("button", { class: "chip-btn mk" }, "✓"), no = h("button", { class: "chip-btn mk" }, "✗");
        function paint() { ok.classList.toggle("yes", marks[pi] === 1); no.classList.toggle("no", marks[pi] === 0); }
        ok.onclick = function () { marks[pi] = 1; paint(); upd(); App.buzz(8); };
        no.onclick = function () { marks[pi] = 0; paint(); upd(); App.buzz(8); };
        var len = Math.max(0, Math.round(pt[pi][1] - pt[pi][0]));
        list.appendChild(h("div", { class: "phrase" },
          withPlay ? App.playBtn(function (b) { b.classList.add("playing"); player.play(pt[pi][0], pt[pi][1]).then(function () { b.classList.remove("playing"); }); }, "", "Play paragraph " + (pi + 1)) : null,
          h("div", { class: "grow" }, h("b", null, "Paragraph " + (pi + 1)), h("div", { class: "en" }, p.length + " line" + (p.length > 1 ? "s" : "") + " · " + len + " s")), ok, no));
        paint();
      });
      function upd() {
        st.marks = marks; App.save();
        var y = marks.filter(function (m) { return m === 1; }).length, n = marks.filter(function (m) { return m != null; }).length;
        score.textContent = "✓ " + y + " / " + marks.length + (n < marks.length ? " (" + (marks.length - n) + " to mark)" : y / marks.length >= 0.85 ? " · passed ✓" : " · needs 85%");
        writeRow();
      }
      upd();
      return h("div", null, list, h("div", { class: "box small" }, score));
    }
    function writeRow() {
      if (!d || !rid) return;
      var m = st.marks || [], y = m.filter(function (v) { return v === 1; }).length, w = { 0: y, 1: m.length };
      if (!m.some(function (v) { return v != null; }) && !st.retell) return;   // nothing marked yet: leave the blanks empty
      if (st.retell) { w[2] = st.retell.s; w[3] = st.retell.p; }
      var pass = m.length && m.every(function (v) { return v != null; }) && y / m.length >= 0.85 && st.retell && st.retell.s >= 60 && st.retell.p <= 3;
      App.rowResult(d, rid, { w: w, gate: !!pass });
    }
    var P = {
      listen: function () {
        body.appendChild(h("div", { class: "card" }, h("h3", { style: { margin: "0 0 6px" } }, "Pass 1 · ears only"),
          h("p", { class: "small" }, "Transcript hidden. Play the whole part once at 1.0×, eyes off the screen. Then say the plot in ONE French sentence, out loud."),
          App.btn("Play from the start", function () { player.play(0); }, "block", "play")));
        if (x.qs && x.qs.length) body.appendChild(storyQuiz(x, st));
        var plot = h("div", { class: "box ok small", hidden: !st.p1 }, h("b", null, "The plot: "), x.plot, " ", App.iconBtn("vol", "Hear the plot", function (e) { App.say(x.plot, "fr-FR", e.currentTarget); }));
        body.appendChild(App.btn("I said my sentence · show the plot", function () { st.p1 = true; App.save(); plot.hidden = false; }, "ghost block", "eye"));
        body.appendChild(plot);
        body.appendChild(App.btn(af ? "Next: Pass 2 (tally)" : "Next: Pass 2 (read)", function () { show(2); }, "block", "next"));
      },
      read: function () {
        var cnt = h("b"), savedBox = h("div");
        function paintSaved() {
          var saved = st.saved || [];
          cnt.textContent = saved.length + " / 8 saved";
          savedBox.innerHTML = "";
          if (saved.length) savedBox.appendChild(h("div", { class: "card" }, h("div", { class: "small muted" }, "Your saved phrases: play each, repeat it 3× aloud, then make one sentence about your life with it."), saved.map(function (t) {
            var l = lines.filter(function (y) { return y.t === t; })[0], span = l && tm[l.i];
            return h("div", { class: "phrase" }, span ? App.playBtn(function (b) { b.classList.add("playing"); player.play(span[0], span[1]).then(function () { b.classList.remove("playing"); }); }, "", "Play this phrase") : null, h("div", { class: "grow small" }, "★ " + t));
          }),
            h("div", { class: "btns" }, App.btn("Make them cards", function () { var n = 0; saved.forEach(function (t) { if (addCard(t, "", "Story " + s.n + " · " + x.title)) n++; }); App.toast(n ? n + " card" + (n > 1 ? "s" : "") + " added" : "Already cards"); }, "", "plus"))));
        }
        body.appendChild(h("div", { class: "box info small" }, "Read while you listen; the line being spoken lights up. Tap a line to save it (≤ 8 high-frequency spoken phrases; skip rare adjectives). ▶ replays one line. ", cnt));
        body.appendChild(App.btn("Play with the transcript", function () { player.play(0); }, "block", "play"));
        body.appendChild(transcript(null, { onChange: paintSaved }));
        body.appendChild(savedBox);
        body.appendChild(sec("Glossary", "8 phrases worth keeping"));
        body.appendChild(h("div", { class: "card" }, x.gloss.map(function (gl) {
          var b = h("button", { class: "chip-btn" }, "+ card");
          b.onclick = function () { App.toast(addCard(gl[0], gl[1], "Story " + s.n) ? "Card added" : "Already a card"); b.textContent = "✓"; };
          return h("div", { class: "phrase" }, App.iconBtn("vol", "Hear it", function (e) { App.say(gl[0], "fr-FR", e.currentTarget); }),
            h("div", { class: "grow" }, h("div", { class: "fr" }, gl[0]), h("div", { class: "en" }, gl[1])), b);
        })));
        paintSaved();
        body.appendChild(App.btn("Next: Pass 3 (check)", function () { show(3); }, "block", "next"));
      },
      check: function () {
        body.appendChild(h("div", { class: "box info small" }, "Transcript hidden. Play each paragraph; mark ✓ if you got the main idea, ✗ if not. Pass: ✓ on at least 85% of paragraphs."));
        body.appendChild(tallyList(true));
        shadow();
        body.appendChild(App.btn("Next: Pass 4 (retell)", function () { show(4); }, "block", "next"));
      },
      tally: function () {
        body.appendChild(h("div", { class: "box info small" }, "Audio only, again. As each paragraph plays, mark it ✓ (gist clear) or ✗. The text stays closed until Pass 3."));
        body.appendChild(App.btn("Play from the start", function () { player.play(0); }, "block", "play"));
        body.appendChild(tallyList(true));
        body.appendChild(App.btn("Next: Pass 3 (audit)", function () { show(3); }, "block", "next"));
      },
      audit: function () {
        var bad = (st.marks || []).map(function (m, i) { return m === 0 ? i : -1; }).filter(function (i) { return i >= 0; });
        body.appendChild(h("div", { class: "box info small" }, bad.length ? "Only now, open the text of your ✗ paragraphs. Play each one with its transcript: what did you miss, a word, a number, a linking?" : "No ✗ paragraphs to audit. Mark Pass 2 first, or go straight to the retell."));
        if (bad.length) body.appendChild(transcript(bad, null));
        body.appendChild(App.btn("Next: Pass 4 (retell)", function () { show(4); }, "block", "next"));
      },
      retell: function () {
        var name = d ? App.recName(d, "story") : "S" + s.n + "_" + j + "_retell";
        body.appendChild(h("div", { class: "box info small", html: "Transcript hidden. Retell this part for 60–90 s in the <b>" + App.esc(s.tense) + "</b>. Pass: at least 60 s, at most 3 pauses over 3 s." }));
        body.appendChild(h("div", { class: "card small" }, h("b", null, "Prompts: "), "Qui ? Où ? Quel problème ? Qu'est-ce qui se passe à la fin ?"));
        body.appendChild(App.recUI({ name: name, d: d || App.dayN(), kind: "story", maxSec: 150, onSaved: function (rec) {
          st.retell = { s: Math.round(rec.ms / 1000), p: rec.pauses.count }; App.save(); writeRow();
          var ok = st.retell.s >= 60 && st.retell.p <= 3;
          App.toast("Retell " + st.retell.s + " s · " + st.retell.p + " long pause" + (st.retell.p === 1 ? "" : "s") + (ok ? " · passed ✓" : ""), 3000);
          if (ok) App.confetti();
        } }));
      }
    };
    function shadow() {
      var sp = x.shadow, ls = lines.filter(function (l) { return l.p === sp; }), running = false;
      var clock = h("span", { class: "mono small muted" }, "60 s"), btn = App.btn("Shadow for 60 s", go, "", "replay");
      body.appendChild(sec("Shadow", "paragraph " + (sp + 1) + " · listen, then repeat in the gap"));
      body.appendChild(h("div", null, transcript([sp], null), h("div", { class: "row", style: { gap: "12px", margin: "6px 0 14px" } }, btn, clock)));
      function go() {
        if (running) { running = false; App.stopAudio(); return; }
        running = true; var t0 = Date.now(), k = 0;
        (function next() {
          var left = 60 - (Date.now() - t0) / 1000;
          if (!running || left <= 0 || (FAST && k >= ls.length)) { running = false; clock.textContent = left <= 0 || FAST ? "done ✓" : "stopped"; return; }
          var l = ls[k % ls.length], t = tm[l.i]; k++;
          clock.textContent = Math.ceil(left) + " s · listen";
          player.play(t[0], t[1]).then(function (ok) {
            if (!ok || !running) { running = false; return; }
            clock.textContent = "your turn…";
            return wait((t[1] - t[0]) * 1000 / rate + 700).then(next);
          });
        })();
      }
    }
    function show(p) {
      App.stopAudio(); st.pass = p; App.save();
      Array.prototype.forEach.call(tabs.children, function (b, i) { b.classList.toggle("on", i === p - 1); });
      body.innerHTML = ""; lineEls = {}; curK = -1;
      (af ? [P.listen, P.tally, P.audit, P.retell] : [P.listen, P.read, P.check, P.retell])[p - 1]();
    }
    show(Math.max(1, Math.min(4, +q.pass || st.pass || 1)));
  }

  // audio-only listening across a whole story (proof checks, replays on walks, ear priming)
  function storyListen(scr, s, q) {
    var check = q.smode === "check", d = +q.d || 0, rid = q.rid || "", st = S().s["L" + s.n] || (S().s["L" + s.n] = {});
    App.title("Story " + s.n + " · audio only");
    scr.appendChild(hero("Story Studio · audio only", s.title, check ? "Play from the start at 1.0× · mark each paragraph as it ends" : "Familiar audio: play it through, no text"));
    var paras = [];
    s.sections.forEach(function (x, si) { var pt = paraTimes(x, times(x.file)); x.paras.forEach(function (p, pi) { paras.push({ si: si, pi: pi, t: pt[pi] }); }); });
    var marks = st.marks && st.marks.length === paras.length ? st.marks : (st.marks = paras.map(function () { return null; }));
    var big = h("button", { class: "bigplay", "aria-label": "Play" }, App.ic("play")), now = h("div", { class: "small muted" }, s.sections.length + " parts · " + paras.length + " paragraphs");
    var rows = [], playing = false;
    scr.appendChild(h("div", { class: "card center" }, big, now));
    var awake = false;
    function wake(on) { if (on !== awake) { awake = on; App.keepAwake(on); } }
    App.onLeave(function () { wake(false); });
    function playFrom(si) {
      if (si >= s.sections.length) { playing = false; wake(false); big.classList.remove("playing"); now.textContent = "Finished ✓"; return; }
      playing = true; wake(true); big.classList.add("playing");
      var x = s.sections[si];
      trackPlay(x.file, 0, null, 1, function (t) {
        paras.forEach(function (p, k) { var on = p.si === si && t >= p.t[0] - 0.05 && t <= p.t[1] + 0.9; if (rows[k]) rows[k].classList.toggle("cur", on); if (on) now.textContent = "Part " + (si + 1) + " · paragraph " + (p.pi + 1); });
      }).then(function (ok) { if (ok) playFrom(si + 1); else { playing = false; wake(false); big.classList.remove("playing"); } });
    }
    big.onclick = function () { if (playing) { App.stopAudio(); } else playFrom(0); };
    if (!check) {
      scr.appendChild(h("div", { class: "box info small" }, "Play it through once (the screen stays on while it plays; earphones in, phone in your pocket). Afterwards, say 3 events from memory, out loud."));
      return;
    }
    var score = h("div", { class: "box small" }), list = h("div", { class: "card" });
    paras.forEach(function (p, k) {
      var ok = h("button", { class: "chip-btn mk" }, "✓"), no = h("button", { class: "chip-btn mk" }, "✗");
      function paint() { ok.classList.toggle("yes", marks[k] === 1); no.classList.toggle("no", marks[k] === 0); }
      ok.onclick = function () { marks[k] = 1; paint(); upd(); }; no.onclick = function () { marks[k] = 0; paint(); upd(); };
      var r = h("div", { class: "phrase" }, h("div", { class: "grow" }, h("b", null, "Part " + (p.si + 1) + " · ¶" + (p.pi + 1))), ok, no);
      rows.push(r); list.appendChild(r); paint();
    });
    scr.appendChild(list); scr.appendChild(score);
    function upd() {
      st.marks = marks; App.save();
      var y = marks.filter(function (m) { return m === 1; }).length, n = marks.filter(function (m) { return m != null; }).length;
      score.textContent = "✓ " + y + " / " + marks.length + (n < marks.length ? " · " + (marks.length - n) + " to mark" : y / marks.length >= 0.85 ? " · passed ✓ (85% or more)" : " · needs 85%");
      if (d && rid && n === marks.length) App.rowResult(d, rid, { w: { 0: y, 1: marks.length }, gate: y / marks.length >= 0.85 });
    }
    upd();
  }

  // ------------------------------------------------------------------ Radio C16
  var TRAPS = {
    numbers: ["Numbers & times", "Hold the last number said: corrections, delays and changes come after the first figure."],
    plausible: ["Plausible start", "The option that fits the first sentence is often undone later: wait for the whole message."],
    verbatim: ["Verbatim word", "An option that repeats a word you heard is usually the trap; the right answer paraphrases."],
    irrelevant: ["True but irrelevant", "True in the audio, but not the answer to THIS question: re-read the question word."],
    pivot: ["Late pivot", "mais, finalement, en fait, sauf que: the answer usually comes after the pivot."],
    polarity: ["Polarity flip", "ne… pas (or a lone pas), sans, plus, jamais, aucun: one small word reverses the meaning."],
    stance: ["Speaker's stance", "Opinion questions: listen for the verdict words (je trouve, à mon avis, pas convaincu)."],
    "ear-only": ["Ear-only forms", "chui, y'a, t'as, j'sais pas: spoken forms that never look like the written ones."],
    accent: ["Canadian accent & words", "tsu / dzi sounds and Québec words (dépanneur, fin de semaine, char)."]
  };
  var KINDS = { annonce: "Announcement", message: "Phone message", dialogue: "Dialogue", radio: "Radio", interview: "Interview", "débat": "Debate" };
  var LV = { A2: 0, B1: 1, B2: 2 };
  function hasCA(it) { return it.lines.some(function (l) { return RD.acc[l[0]] === "ca"; }); }
  function todayLvl() { var d = App.dayN(); return d < 48 ? "A2" : d <= 90 ? "B1" : "B1,B2"; }
  function PRACTICE() { return RD.items.filter(function (it) { return !it.form; }); }   // forms A / B are kept for the mock
  function pickItems(o) {
    var lv = String(o.lvl || "A2,B1,B2").split(","), kinds = o.kind ? String(o.kind).split(",") : null, trap = o.trap && o.trap !== "ask" ? o.trap : null, seen = S().r.seen;
    var pool = PRACTICE().filter(function (it) { return lv.indexOf(it.lvl) >= 0 && (!kinds || kinds.indexOf(it.kind) >= 0); });
    function fresh(a) { return App.shuffle(a).sort(function (x, y) { return (seen[x.id] || 0) - (seen[y.id] || 0); }); }
    var out = fresh(pool.filter(function (it) { return !trap || it.trap === trap; })).slice(0, o.n);
    if (out.length < o.n) out = out.concat(fresh(pool.filter(function (it) { return out.indexOf(it) < 0; })).slice(0, o.n - out.length));
    if (o.n > out.length) out = out.concat(fresh(PRACTICE().filter(function (it) { return out.indexOf(it) < 0; })).slice(0, o.n - out.length));
    if (o.ca) {
      var spare = fresh(pool.filter(function (it) { return out.indexOf(it) < 0 && hasCA(it); }));
      while (out.filter(hasCA).length < o.ca && spare.length) {
        var k = -1; for (var i = out.length - 1; i >= 0; i--) if (!hasCA(out[i]) && (!trap || out[i].trap !== trap)) { k = i; break; }
        if (k < 0) break; out[k] = spare.shift();
      }
    }
    return out;
  }
  App.radioPick = pickItems;
  function mixMock() { return [].concat(pickItems({ lvl: "A2", n: 10, ca: 4 }), pickItems({ lvl: "B1", n: 17, ca: 7 }), pickItems({ lvl: "B2", n: 12, ca: 5 })); }

  App.route("radio", "drills", function (scr, args, q) {
    if (q.n) return q.trap === "ask" ? trapPicker(scr, q) : radioSession(scr, q);
    radioHub(scr);
  });

  function radioHub(scr) {
    App.title("Radio C16");
    var seen = S().r.seen, heard = PRACTICE().filter(function (it) { return seen[it.id]; }).length;
    scr.appendChild(hero("Offline listening · TCF format", "Radio C16", PRACTICE().length + " practice items · announcements, messages, dialogues, radio, interviews · 20 voices 🇫🇷 + 🇨🇦 · " + heard + " heard"));
    scr.appendChild(h("div", { class: "box warn small" }, "Written and voiced for this course (computer voices), modelled on the TCF Canada listening format and its distractor types. These are not official items and are not calibrated to the 699 scale: use them for practice and trap training, and use the linked official items for proof gates when you're online."));
    var o = { lvl: todayLvl(), mode: "exam", n: 10, trap: "" };
    scr.appendChild(h("div", { class: "list" }, App.li("bolt", "Today's broadcast", "5 fresh items at your level (" + o.lvl.replace(",", "–") + ") · learn mode", function () { App.go("radio" + qs({ lvl: o.lvl, n: 5, mode: "learn" })); }, "var(--a)")));
    var fh = S().r.full || [], lastF = fh[fh.length - 1], nextF = L.mockPlan(RD.items, S().r.seen).form, lab = L.mockLabel(lastF);
    scr.appendChild(h("div", { class: "list" }, App.li("trophy", "Full practice test", "39 items · A2 → B2 · 35 min · next: " + (nextF === "mix" ? "fresh practice items" : "form " + nextF) + (lastF ? " · last " + lastF.score + "/" + lastF.total + (lab ? " (" + lab + ")" : "") : ""), function () { App.go("radio" + qs({ full: 1, n: 39 })); }, "var(--c)")));
    scr.appendChild(sec("Build a session"));
    var trapSeg = h("div", { class: "chips" });
    function paintTraps() {
      trapSeg.innerHTML = "";
      [["", "All traps"]].concat(Object.keys(TRAPS).map(function (k) { return [k, TRAPS[k][0]]; })).forEach(function (t) {
        trapSeg.appendChild(h("button", { class: "chip-btn" + (o.trap === t[0] ? " on" : ""), onclick: function () { o.trap = t[0]; paintTraps(); } }, t[1]));
      });
    }
    paintTraps();
    scr.appendChild(h("div", { class: "card" },
      h("div", { class: "small muted" }, "Level"), segOf([["A2", "A2"], ["B1", "B1"], ["B2", "B2"], ["A2,B1,B2", "Mix"]], o.lvl === "B1,B2" ? "B1" : o.lvl, function (v) { o.lvl = v; }),
      h("div", { class: "small muted", style: { marginTop: "10px" } }, "Mode"), segOf([["exam", "Exam · single play"], ["learn", "Learn · replay + why"]], o.mode, function (v) { o.mode = v; }),
      h("div", { class: "small muted", style: { marginTop: "10px" } }, "Items"), segOf([[5, "5"], [10, "10"], [20, "20"]], o.n, function (v) { o.n = v; }),
      h("div", { class: "small muted", style: { marginTop: "10px" } }, "Trap focus"), trapSeg,
      h("div", { class: "btns" }, App.btn("Start", function () { App.go("radio" + qs({ lvl: o.lvl, n: o.n, mode: o.mode, trap: o.trap })); }, "", "play"))));
    var log = S().r.log;
    if (log.length) {
      var by = {};
      log.forEach(function (e) { var it = RD.items.filter(function (x) { return x.id === e.id; })[0]; if (!it) return; var t = by[it.trap] || (by[it.trap] = [0, 0]); t[1]++; if (e.ok) t[0]++; });
      scr.appendChild(sec("Your accuracy by trap", log.length + " answers"));
      scr.appendChild(h("div", { class: "card" }, Object.keys(by).sort(function (a, b) { return by[a][0] / by[a][1] - by[b][0] / by[b][1]; }).map(function (k) {
        var pct = Math.round(100 * by[k][0] / by[k][1]);
        return h("div", { class: "cardline" }, h("div", { class: "grow" }, h("b", null, (TRAPS[k] || [k])[0]), h("div", { class: "progressbar", style: { margin: "4px 0 0" } }, h("div", { style: { width: pct + "%" } }))), h("span", { class: "pill " + (pct >= 80 ? "ok" : "warn") }, pct + "% · " + by[k][1]));
      })));
    }
  }

  function trapPicker(scr, q) {
    App.title("Pick your #1 trap");
    var by = {};
    S().r.log.forEach(function (e) { var it = RD.items.filter(function (x) { return x.id === e.id; })[0]; if (it && !e.ok) by[it.trap] = (by[it.trap] || 0) + 1; });
    scr.appendChild(h("div", { class: "box info small" }, "Pick the trap your practice-test miss grids show most. Your Radio C16 misses so far are counted next to each one."));
    scr.appendChild(h("div", { class: "list" }, Object.keys(TRAPS).map(function (k) {
      var n = PRACTICE().filter(function (it) { return it.trap === k; }).length;
      return App.li("target", TRAPS[k][0], TRAPS[k][1] + " · " + n + " items" + (by[k] ? " · you missed " + by[k] : ""), function () { App.go("radio" + qs(Object.assign({}, q, { trap: k })), true); }, "var(--c)");
    })));
  }

  function explain(it) {
    return h("div", { class: "box small", style: { marginTop: "10px" } },
      h("div", { class: "row", style: { gap: "6px", flexWrap: "wrap" } }, h("span", { class: "pill brand" }, "Trap · " + (TRAPS[it.trap] || [it.trap])[0]),
        App.btn("Replay", function () { trackPlay(it.file, 0, null, 1); }, "ghost sm", "replay"), App.btn("0.8×", function () { trackPlay(it.file, 0, null, 0.8); }, "ghost sm")),
      h("div", { class: "rtx" }, it.lines.map(function (l) { return h("p", null, h("span", { class: "flag" }, flag(RD.acc[l[0]])), " ", l[1]); })),
      h("p", null, h("b", null, "Why: "), it.why),
      TRAPS[it.trap] ? h("p", { class: "muted" }, "Rule: " + TRAPS[it.trap][1]) : null);
  }

  function radioSession(scr, q) {
    var n = Math.max(1, +q.n || 10), mode = q.mode === "learn" ? "learn" : "exam", d = +q.d || 0, rid = q.rid || "", R = q.stand ? rowOf(d, rid) : null;
    var full = q.full === "1" || q.full === 1;
    var plan = full ? L.mockPlan(RD.items, S().r.seen, q.form, mixMock) : null;   // held-out form A, then B, then fresh practice items
    var items = full ? plan.items : pickItems({ lvl: q.lvl, kind: q.kind, trap: q.trap, n: n, ca: +q.ca || 0 });
    if (full) mode = "exam";
    if (mode === "exam") items.sort(function (a, b) { return LV[a.lvl] - LV[b.lvl]; });
    App.title(full ? "Full practice test" : "Radio C16 · " + (mode === "exam" ? "exam" : "learn"));
    var i = 0, answers = [], body = h("div"), skimT = null, clockT = null, left = 35 * 60, done = false, cur = null, strip = null;
    if (full) {
      var clk = h("span", { class: "pill mono examclock", role: "timer", "aria-label": "Time left" }, "35:00");
      strip = h("div", { class: "qstrip", "aria-hidden": "true" }, items.map(function (it, k) { return h("span", { title: "Question " + (k + 1) + " · " + it.lvl }); }));
      scr.appendChild(h("div", { class: "box info small examhead" }, h("div", { class: "row", style: { gap: "8px" } }, h("span", { class: "grow" }, "39 items, easy → hard, each played once. 35 min in all, like the real listening test. Original items: a rough guide, not a /699 score."), clk), strip));
    }
    function startClock() {
      clockT = setInterval(function () { left--; clk.textContent = App.mmss(Math.max(0, left)); clk.classList.toggle("low", left <= 300); if (left <= 0) { clearInterval(clockT); App.stopAudio(); App.toast("Time is up"); end(); } }, FAST ? 10 : 1000);
    }
    // exam screen: full width, no menus, answers on the keyboard (A–D or 1–4, Space plays, Enter goes on)
    function examOn(on) { document.body.classList.toggle("exam-mode", !!on); }
    function onKey(e) {
      if (!cur || e.metaKey || e.ctrlKey || e.altKey || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
      var k = (e.key || "").toLowerCase(), pos = "abcd".indexOf(k);
      if ((k === "enter" || k === " ") && e.target && e.target.tagName === "BUTTON") return;   // a focused button handles these itself
      if (pos < 0 && /^[1-4]$/.test(k)) pos = +k - 1;
      if (pos >= 0 && cur.pick) { e.preventDefault(); cur.pick(pos); }
      else if ((k === " " || k === "p") && cur.play) { e.preventDefault(); cur.play(); }
      else if ((k === "enter" || k === "arrowright" || k === "n") && cur.next) { e.preventDefault(); cur.next(); }
    }
    document.addEventListener("keydown", onKey);
    if (q.stand) scr.appendChild(h("div", { class: "box warn small" }, "In-app stand-in for this task's outside set: original TCF-format items, not calibrated to the 699 scale. Online? The task's link is the calibrated option."));
    if (q.trap && TRAPS[q.trap]) scr.appendChild(h("div", { class: "box info small" }, h("b", null, TRAPS[q.trap][0] + ": "), TRAPS[q.trap][1]));
    scr.appendChild(body);
    App.onLeave(function () { clearTimeout(skimT); clearInterval(clockT); examOn(false); document.removeEventListener("keydown", onKey); });
    function item() {
      clearTimeout(skimT);
      if (i >= items.length) return end();
      var it = items[i], order = App.shuffle([0, 1, 2, 3]), chosen = null, played = 0, ca = hasCA(it), counted = false;
      function heard() { if (counted) return; counted = true; S().r.seen[it.id] = (S().r.seen[it.id] || 0) + 1; App.save(); }
      var big = h("button", { class: "bigplay" + (ca ? " ca" : ""), "aria-label": "Play" }, App.ic("play"));
      var status = h("div", { class: "small muted", style: { marginTop: "8px" } });
      var fb = h("div");
      var opts = order.map(function (k, pos) {
        var b = h("button", { class: "ropt" }, h("b", null, "ABCD"[pos]), h("span", null, it.o[k]));
        b.onclick = function () { choose(k, b); };
        return b;
      });
      function play(rate) {
        clearTimeout(skimT);
        if (mode === "exam" && played >= 1) { App.toast("Single play: answer from memory"); return; }
        played++; heard(); big.classList.add("playing"); status.textContent = "Listening…";
        trackPlay(it.file, 0, null, rate || 1).then(function () { big.classList.remove("playing"); status.textContent = chosen != null ? "" : mode === "exam" ? "Choose your answer" : "Replay as often as you like"; });
      }
      big.onclick = function () { if (big.classList.contains("playing")) { App.stopAudio(); return; } play(); };
      cur = { pick: function (pos) { if (opts[pos]) opts[pos].click(); },
        play: function () { if (mode === "exam" && big.classList.contains("playing")) return; big.click(); }, next: null };
      function choose(k, b) {
        if (chosen != null) return; chosen = k;
        var ok = k === it.a;
        answers.push({ it: it, k: k, ok: ok, plays: played });
        heard();
        S().r.log.push({ id: it.id, ok: ok, at: App.todayISO(), m: mode }); if (S().r.log.length > 800) S().r.log.shift();
        App.save();
        b.classList.add("on");
        if (strip && strip.children[i]) strip.children[i].className = "done";
        if (mode === "exam") { App.stopAudio(); App.buzz(10); setTimeout(function () { i++; item(); }, 300); return; }
        opts.forEach(function (e, pos) { if (order[pos] === it.a) e.classList.add("right"); });
        if (!ok) b.classList.add("wrong");
        App.sfx(ok ? "ok" : "bad"); App.buzz(ok ? 10 : [20, 40, 20]);
        fb.appendChild(h("p", { class: "small", style: { marginTop: "10px" } }, ok ? [h("b", null, "Right: "), it.o[it.a]]
          : [h("b", null, "You picked: "), it.o[k], h("br"), h("b", null, "Right answer: "), it.o[it.a]]));
        fb.appendChild(explain(it));
        cur.next = function () { App.stopAudio(); i++; item(); };
        fb.appendChild(App.btn(i + 1 < items.length ? "Next item" : "See results", cur.next, "block", "next"));
      }
      body.innerHTML = "";
      body.appendChild(h("div", { class: "row small muted" }, h("b", null, "Question " + (i + 1) + " / " + items.length), h("span", { class: "grow" }), h("span", { class: "pill" }, it.lvl), h("span", { class: "pill" }, KINDS[it.kind] || it.kind)));
      body.appendChild(h("div", { class: "progressbar" }, h("div", { style: { width: (100 * i / items.length) + "%" } })));
      body.appendChild(h("div", { class: "card center" }, big, status));
      if (strip) Array.prototype.forEach.call(strip.children, function (c, k) { c.classList.toggle("cur", k === i); });
      body.appendChild(h("div", { class: "card" }, h("div", { class: "examq", style: { textAlign: "left", fontSize: "18px" } }, it.q), h("div", { class: "ropts" }, opts),
        h("p", { class: "kbd-hint keys-only" }, "Keys: A–D or 1–4 answer · Space " + (mode === "exam" ? "plays once" : "plays / stops") + (mode === "exam" ? "" : " · Enter next")), fb));
      if (mode === "exam") {
        var left = 3;
        (function skim() { status.textContent = "Read the question… " + left; if (left-- <= 0) { play(); return; } skimT = setTimeout(skim, FAST ? 30 : 1000); })();
      } else status.textContent = "Read the question, then tap ▶";
    }
    function end() {
      if (done) return; done = true; clearInterval(clockT); clearTimeout(skimT); cur = null; examOn(false);
      if (full) document.getElementById("topRight").innerHTML = "";   // the Leave button is for mid-mock only
      var score = answers.filter(function (a) { return a.ok; }).length, total = full ? items.length : answers.length, pct = total ? Math.round(100 * score / total) : 0;
      App.S.drills.push({ kind: "radio", n: total, score: score, d: d || App.dayN(), at: new Date().toISOString() }); if (App.S.drills.length > 400) App.S.drills.shift();
      App.addXP(total); App.save();
      var g = q.g == null || q.g === "" ? null : +q.g, pass = g != null && total > 0 && score / total >= g;
      if (R) {
        var w = {}; if (q.wb === "st") { w[0] = score; w[1] = total; } else if (q.wb === "w1") w[1] = score; else w[0] = score;
        App.rowResult(d, rid, { w: w, gate: pass });
      }
      if (pct >= 80) { App.confetti(); App.sfx("done"); }
      var by = {};
      answers.forEach(function (a) { var t = by[a.it.trap] || (by[a.it.trap] = [0, 0]); t[1]++; if (!a.ok) t[0]++; });
      var worst = Object.keys(by).filter(function (k) { return by[k][0]; }).sort(function (a, b) { return by[b][0] - by[a][0]; })[0];
      body.innerHTML = "";
      body.appendChild(h("div", { class: "card center" },
        h("div", { class: "stars", style: { color: "var(--accent)" } }, pct >= 95 ? "★★★" : pct >= 80 ? "★★☆" : pct >= 60 ? "★☆☆" : "☆☆☆"),
        h("div", { class: "scoreline" }, score + " / " + total), h("p", { class: "muted" }, pct + "% · " + (mode === "exam" ? "single play" : "learn mode") + (R ? (g != null ? (pass ? " · task passed ✓" : " · needs " + Math.ceil(g * total) + "/" + total) : " · score written to the task") : "")),
        worst ? h("p", null, "Most misses: ", h("b", null, TRAPS[worst] ? TRAPS[worst][0] : worst), TRAPS[worst] ? " · " + TRAPS[worst][1] : "") : null,
        h("div", { class: "btns" }, App.btn("New set", function () { App.go("radio" + qs(Object.assign({}, q)), true); }, "ghost", "replay"), App.btn("Done", function () { App.back(); }, ""))));
      if (full) {
        var lv = {}; items.forEach(function (it) { var t = lv[it.lvl] || (lv[it.lvl] = [0, 0]); t[1]++; });
        answers.forEach(function (a) { if (a.ok) lv[a.it.lvl][0]++; });
        var guide = L.mockGuide(lv), hist = S().r.full || (S().r.full = []);
        hist.push({ at: App.todayISO(), d: d || App.dayN(), score: score, total: total, by: lv, k: guide.k, used: 35 * 60 - Math.max(0, left), form: plan.form, first: plan.first, heard: plan.heard }); if (hist.length > 30) hist.shift();
        App.save();
        body.insertBefore(h("div", { class: "card" }, h("h2", null, "By level"),
          ["A2", "B1", "B2"].map(function (l) { var x = lv[l] || [0, 0], pc = x[1] ? Math.round(100 * x[0] / x[1]) : 0;
            return h("div", { class: "cardline" }, h("div", { class: "grow" }, h("b", null, l + " · " + x[0] + "/" + x[1]), h("div", { class: "progressbar", style: { margin: "4px 0 0" } }, h("div", { style: { width: pc + "%" } }))), h("span", { class: "pill" + (pc >= 70 ? " ok" : pc >= 50 ? " warn" : " bad") }, pc + "%")); }),
          h("p", null, h("b", null, "Rough guide: "), guide.t + "."),
          h("p", { class: "small" }, h("span", { class: "pill " + (plan.first ? "ok" : "warn") }, plan.first ? "First try" : "Repeat"), " ",
            (plan.form === "mix" ? "Practice items" : "Form " + plan.form) + (plan.first ? ": none of these recordings was heard before, so this is a fair guide." : ": you had heard " + plan.heard + " of these 39 recordings before, so the score partly measures memory.")),
          h("p", { class: "small muted" }, "Time used " + App.mmss(35 * 60 - Math.max(0, left)) + " of 35:00. These are course-made items, not official: the practice tests from Day 84 give a real score out of 699.")), body.children[1] || null);
      }
      var misses = answers.filter(function (a) { return !a.ok; });
      if (misses.length) {
        body.appendChild(sec("Your misses", "replay · transcript · why"));
        misses.forEach(function (a) {
          body.appendChild(h("details", { class: "card rmiss" }, h("summary", null, h("b", null, a.it.q), h("div", { class: "small muted" }, "You: " + a.it.o[a.k] + " · Right: " + a.it.o[a.it.a])), explain(a.it)));
        });
      }
    }
    if (!items.length) { body.appendChild(h("div", { class: "empty" }, "No items match.")); return; }
    if (!full) { item(); return; }
    function begin() {
      examOn(true); startClock(); item();
      App.topRight(App.iconBtn("close", "Leave the practice test", function () {
        App.confirm("Leave the practice test?", "Your answers so far won't be scored.", "Leave", true).then(function (y) { if (y) App.tab("radio"); });
      }));
    }
    cur = { next: begin };
    body.appendChild(h("div", { class: "card center examintro" },
      h("h2", null, "Full practice test · exam conditions"),
      plan.first ? h("p", { class: "small" }, h("span", { class: "pill ok" }, "First try"), " ", plan.form === "mix" ? "39 practice recordings you haven't heard yet." : "Form " + plan.form + " is never used in practice, so this score is a fair guide.")
        : h("div", { class: "box warn small", style: { textAlign: "left" } }, h("b", null, "Repeat: "), "you have heard " + plan.heard + " of these 39 recordings before, so this score partly measures memory. It will be marked “repeat”." + (plan.fresh.length ? " Form " + plan.fresh[0] + " is still new." : "")),
      h("div", { class: "chips", style: { justifyContent: "center", margin: "0 0 6px" }, role: "group", "aria-label": "Choose the set" },
        plan.forms.map(function (x) { return [x.f, "Form " + x.f + (x.heard ? " · used" : " · new")]; }).concat([["mix", "Practice items"]]).map(function (c) {
          return h("button", { class: "chip-btn" + (plan.form === c[0] ? " on" : ""), "aria-pressed": String(plan.form === c[0]), onclick: function () { App.go("radio" + qs({ full: 1, n: 39, form: c[0] }), true); } }, c[1]);
        })),
      h("ul", { class: "small", style: { textAlign: "left", display: "inline-block", margin: "6px 0 14px" } },
        h("li", null, "39 questions, A2 → B2, 35 minutes on the clock."),
        h("li", null, "Each recording plays once, 3 seconds after the question appears."),
        h("li", null, "Answer by clicking or with the keys A–D (or 1–4). No going back."),
        h("li", null, "Headphones on, notifications off, sit as you will on exam day.")),
      h("div", null, App.btn("Start · 35:00", begin, "", "play")),
      h("p", { class: "kbd-hint keys-only" }, "or press Enter")));
  }

  // ------------------------------------------------------------------ Phrase walk (hands-free recall with the course's own phrases)
  App.route("walk", "drills", function (scr, args, q) {
    App.title("Phrase walk");
    var upto = Math.max(1, Math.min(140, +q.d || App.dayN())), d = +q.d || 0, rid = q.rid || "", R = rowOf(d, rid);
    var pool = C.cards.filter(function (c) { return c.d <= upto; });
    var recent = pool.filter(function (c) { return c.d > upto - 3; });
    var W = S().walk, pause = W.pause || 4, mins = W.min || (R && R.p && R.p.lesson ? 30 : 15);
    scr.appendChild(hero("Hands-free · offline", "Phrase walk", pool.length + " phrases from Days 1–" + upto + " · English cue → you say it → 🇫🇷 → 🇨🇦"));
    scr.appendChild(h("div", { class: "box info small" }, "Anticipation drill with this course's own phrases, made for walks and commutes. Say each answer OUT LOUD before the French plays. Half the cues come from the last 3 days. The screen stays on while it runs."));
    var cue = h("div", { class: "examq" }, "—"), fr = h("div", { class: "big-answer", style: { fontSize: "22px", minHeight: "34px" } }), status = h("div", { class: "small muted" }, "Ready");
    var big = h("button", { class: "bigplay", "aria-label": "Start" }, App.ic("play"));
    var stats = h("div", { class: "small muted" }), miss = App.btn("I missed that one", function () { if (running) { missed++; paint(); App.buzz(15); } }, "ghost block", "close");
    scr.appendChild(h("div", { class: "card center" }, big, status, cue, fr, stats));
    scr.appendChild(miss);
    scr.appendChild(h("div", { class: "card" },
      h("div", { class: "small muted" }, "Thinking time"), segOf([[3, "3 s"], [4, "4 s"], [6, "6 s"]], pause, function (v) { pause = W.pause = v; App.save(); }),
      h("div", { class: "small muted", style: { marginTop: "10px" } }, "Length"), segOf([[10, "10 min"], [15, "15 min"], [30, "30 min"]], mins, function (v) { mins = W.min = v; App.save(); })));
    var running = false, tok = 0, t0 = 0, n = 0, missed = 0, awake = false;
    function paint() { stats.textContent = n + " phrases · " + missed + " missed" + (running ? " · " + App.mmss(Math.max(0, mins * 60 - (Date.now() - t0) / 1000)) + " left" : ""); }
    function pick() { var src = recent.length && Math.random() < 0.5 ? recent : pool; return src[Math.floor(Math.random() * src.length)]; }
    function stop(done) {
      running = false; tok++; App.stopAudio(); big.classList.remove("playing"); big.innerHTML = ""; big.appendChild(App.ic("play"));
      if (awake) { App.keepAwake(false); awake = false; }
      status.textContent = done ? "Walk done ✓" : "Paused";
      if (done) {
        W.n = (W.n || 0) + n; App.S.drills.push({ kind: "walk", n: n, score: n - missed, d: d || App.dayN(), at: new Date().toISOString() }); App.save();
        App.sfx("done"); App.toast("Walk done · " + n + " phrases · " + missed + " missed", 3000);
        if (R && R.p && R.p.lesson) App.rowResult(d, rid, { w: { 0: missed }, gate: missed <= 3 });
      }
      paint();
    }
    function loop(my) {
      if (my !== tok || !running) return;
      if ((Date.now() - t0) / 60000 >= mins || (FAST && n >= 3)) { stop(true); return; }
      var c = pick(); n++; paint();
      cue.textContent = c.en; fr.textContent = ""; status.textContent = "Listen…";
      App.say(c.en.replace(/_{2,}/g, "…").replace(/\s+/g, " "), "en-US").then(function () {
        if (my !== tok) return null; status.textContent = "Your turn: say it in French"; return wait(pause * 1000);
      }).then(function () {
        if (my !== tok) return null; fr.textContent = c.fr; status.textContent = "🇫🇷"; return App.play(App.cardFile(c, "fr"));
      }).then(function () { return my === tok ? wait(600) : null; })
        .then(function () { if (my !== tok) return null; status.textContent = "🇨🇦"; return App.play(App.cardFile(c, "ca")); })
        .then(function () { return my === tok ? wait(1300) : null; })
        .then(function () { loop(my); });
    }
    big.onclick = function () {
      if (running) { stop(false); return; }
      if (!pool.length) { App.toast("No phrases yet"); return; }
      running = true; tok++; if (!t0 || status.textContent === "Walk done ✓") { t0 = Date.now(); n = 0; missed = 0; }
      big.classList.add("playing"); big.innerHTML = ""; big.appendChild(App.ic("pause"));
      if (!awake) { App.keepAwake(true); awake = true; }
      loop(tok);
    };
    App.onLeave(function () { if (running || awake) stop(false); });
    paint();
  });
})();
