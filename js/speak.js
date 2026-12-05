/* C16 CLB5 · Speak: the 3 TCF speaking tasks, the 12-min sim, 4-3-2, dictation check, shadowing, frames, Preply hub, retrieval. */
(function () {
  "use strict";
  var App = window.App, C = App.C, L = App.L, h = App.h, qs = App.qs, B = C.banks;
  var T2 = [], T3 = [];
  B.t2.forEach(function (dom, di) { dom.items.forEach(function (x, ii) { T2.push({ di: di, ii: ii, title: dom.title, text: x }); }); });
  B.t3.forEach(function (dom, di) { dom.items.forEach(function (x, ii) { T3.push({ di: di, ii: ii, title: dom.title, text: x }); }); });
  var BOX6 = ["Prix", "Horaires / Dates", "Lieu", "Conditions", "Contenu", "Logistique"];
  var SPINE = [["Stance", 30], ["Reason 1 + example", 90], ["Reason 2 + example", 150], ["Nuance / counter", 210], ["Conclusion", 255]];
  var INTER = B.interrupt || [];

  // ------------------------------------------------------------------ speech recognition (Android recognizer or the browser's)
  var sttSeq = 0, sttWait = {};
  App._sttResult = function (id, text, err) { var f = sttWait[id]; delete sttWait[id]; if (f) f(text, err); };
  App.canListen = function () { return !!((App.NA && App.NA.stt) || window.SpeechRecognition || window.webkitSpeechRecognition); };
  App.listen = function (lang) {
    return new Promise(function (res, rej) {
      if (App.NA && App.NA.stt) { var id = "s" + (++sttSeq); sttWait[id] = function (t, e) { if (e) rej(new Error(e)); else res(t || ""); }; App.NA.stt(id, lang || "fr-FR"); return; }
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { rej(new Error("No speech recognizer")); return; }
      var r = new SR(); r.lang = lang || "fr-FR"; r.interimResults = false; r.maxAlternatives = 1;
      r.onresult = function (e) { res(e.results[0][0].transcript); }; r.onerror = function (e) { rej(new Error(e.error || "error")); };
      r.start();
    });
  };

  // ------------------------------------------------------------------ small shared pieces
  function clockEl(secs) { return h("div", { class: "clock mono center", style: { margin: "6px 0" } }, App.mmss(secs)); }
  function run(secs, label, clock, onDone, onTick) {
    App.timer.start(secs, label, { hidePill: true, onTick: function (left, total) { clock.textContent = App.mmss(Math.ceil(left)); if (onTick) onTick(total - left, left); }, onDone: onDone });
  }
  App.onLeave = App.onLeave; // (documented in core)
  function tuVous(text) { var m = /\((TU|VOUS)\)/.exec(text); return m ? m[1] : null; }
  function cleanPrompt(text) { return text.replace(/\s*\((TU|VOUS)\)\s*/g, " ").trim(); }
  function counter(label, target) {
    var n = 0, v = h("span", { class: "n mono" }, "0");
    var el = h("div", { class: "card center" }, h("div", { class: "small muted" }, label + (target ? " · target " + target : "")),
      h("div", { class: "counter" }, h("button", { onclick: function () { if (n > 0) { n--; v.textContent = n; } } }, "−"), v, h("button", { onclick: function () { n++; v.textContent = n; App.buzz(8); } }, "+")));
    el.get = function () { return n; };
    return el;
  }
  function logSpeak(o) { o.at = new Date().toISOString(); o.d = o.d || App.dayN(); App.S.drills.push(o); App.save(); }
  function dayParam(q) { return Math.max(1, Math.min(140, +q.d || App.dayN())); }

  // ------------------------------------------------------------------ Task 1 · entretien dirigé
  App.route("t1", "speak", function (scr, args, q) {
    var d = dayParam(q); App.title("Task 1 · Entretien dirigé");
    var mode = q.mode || "cards", seg = h("div", { class: "seg" }), body = h("div");
    [["cards", "Follow-up cards"], ["run", "Timed Task 1 run"]].forEach(function (o) {
      var b = h("button", { class: mode === o[0] ? "on" : "" }, o[1]);
      b.onclick = function () { App.timer.stop(true); mode = o[0]; Array.prototype.forEach.call(seg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); draw(); };
      seg.appendChild(b);
    });
    scr.appendChild(h("div", { class: "box info small" }, "Real exam: 2:00, no preparation. Answer in full sentences: identity → work → city → goals. Never recite: rebuild from your pillars each time."));
    scr.appendChild(seg); scr.appendChild(body);
    function qCard(onNext) {
      var k = App.pickFresh("t1", B.t1q.length), item = B.t1q[k], v = Math.random() < 0.5 ? "f" : "c";
      var big = h("button", { class: "bigplay", "aria-label": "Play question" }, App.ic("play"));
      big.onclick = function () { App.play("p/t1_" + item.n + v + ".aac", big); };
      var txt = h("div", { class: "fr", style: { fontSize: "19px", filter: "blur(7px)", cursor: "pointer" }, onclick: function () { txt.style.filter = "none"; } }, item.fr);
      var card = h("div", { class: "fc", style: { minHeight: "230px" } }, h("span", { class: "pill voicetag" }, v === "c" ? "🇨🇦" : "🇫🇷"), big, txt, h("div", { class: "small muted" }, "tap the blurred line to read it"));
      App.play("p/t1_" + item.n + v + ".aac", big);
      return card;
    }
    function draw() {
      body.innerHTML = "";
      if (mode === "cards") {
        var slot = h("div"), clock = clockEl(20), rec = h("div");
        var next = function () {
          slot.innerHTML = ""; slot.appendChild(qCard());
          clock.textContent = "0:20";
        };
        body.appendChild(slot); body.appendChild(clock);
        body.appendChild(h("div", { class: "btns" },
          App.btn("Answer 20 s", function () { run(20, "Task 1 answer", clock, function () { App.toast("Time · next question"); }); }, "", "timer"),
          App.btn("Next question", next, "ghost", "next")));
        body.appendChild(h("div", { class: "sec-title" }, "Record answers (optional)"));
        rec.appendChild(App.recUI({ name: App.recName(d, "t1cards"), d: d, kind: "t1" }));
        body.appendChild(rec);
        next();
      } else {
        var len = 120, cl = clockEl(len), qslot = h("div"), asked = 0, started = false;
        var lenSeg = h("div", { class: "seg" });
        [[90, "90 s (first 14 weeks)"], [120, "2:00 (exam)"]].forEach(function (o) {
          var b = h("button", { class: len === o[0] ? "on" : "" }, o[1]);
          b.onclick = function () { if (started) return; len = o[0]; cl.textContent = App.mmss(len); Array.prototype.forEach.call(lenSeg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); };
          lenSeg.appendChild(b);
        });
        var recw = App.recUI({ name: App.recName(d, "t1run"), d: d, kind: "t1", note: "The run records automatically." });
        var startB = App.btn("Start the run", function () {
          if (started) return; started = true; startB.disabled = true;
          recw.start().then(function () {
            run(len, "Task 1", cl, function () { recw.stop(); App.toast("Task 1 done · " + asked + " questions"); logSpeak({ kind: "t1", n: asked }); if (q.d && q.rid) App.rowResult(q.d, q.rid, { gate: true }); });
            ask();
          });
        }, "", "play");
        function ask() { asked++; qslot.innerHTML = ""; qslot.appendChild(qCard()); }
        body.appendChild(lenSeg); body.appendChild(cl); body.appendChild(qslot);
        body.appendChild(h("div", { class: "btns" }, startB, App.btn("Next question", function () { if (started) ask(); }, "ghost", "next")));
        body.appendChild(recw);
      }
    }
    draw();
    scr.appendChild(h("div", { class: "list" }, App.li("list", "Task 1 frames", "Personal pillars you can rebuild from", function () { App.go("frames" + qs({ g: 0 })); })));
  });

  // ------------------------------------------------------------------ Task 2 · exercice en interaction
  function box6() {
    var g = h("div", { class: "box6" });
    BOX6.forEach(function (b) { g.appendChild(h("label", null, b, h("input", { placeholder: "keywords" }))); });
    return g;
  }
  function t2Scenario(pickIdx) {
    var it = T2[pickIdx], tv = tuVous(it.text);
    return h("div", { class: "card" }, h("div", { class: "row" }, h("span", { class: "pill" }, it.title.replace(/^D\d+ · /, "")), tv ? h("span", { class: "pill " + (tv === "TU" ? "warn" : "brand") }, tv) : null),
      h("p", { style: { fontSize: "17px", fontWeight: 700, margin: "10px 0 4px" } }, cleanPrompt(it.text)),
      h("p", { class: "small muted" }, "You lead. Opener: « Bonjour, j'appelle pour… » · reactions: « Ah d'accord, et… ? » / « Dans ce cas… »"));
  }
  App.route("t2", "speak", function (scr, args, q) {
    var d = dayParam(q); App.title("Task 2 · Interaction");
    var idx = App.pickFresh("t2", T2.length), slot = h("div");
    scr.appendChild(h("div", { class: "box info small" }, "Real exam: 2:00 preparation with scrap paper, then a 3:30 role-play that you lead. Six boxes, keywords only. Target 8–12 questions + ≥ 3 reactive follow-ups."));
    scr.appendChild(slot);
    function draw() {
      slot.innerHTML = "";
      var cl = clockEl(120), phase = h("div", { class: "center small muted" }, "Step 1 · 2:00 preparation");
      var qc = counter("Questions asked", "8–12"), fc = counter("Reactive follow-ups", "≥ 3");
      var recw = App.recUI({ name: App.recName(d, "t2"), d: d, kind: "t2", note: "Recording starts with the role-play." });
      var stage = 0;
      var startB = App.btn("Start 2:00 prep", function () {
        if (stage === 0) {
          stage = 1; startB.lastChild.textContent = "Skip to role-play";
          run(120, "Task 2 prep", cl, roleplay);
        } else if (stage === 1) roleplay();
      }, "", "timer");
      function roleplay() {
        if (stage >= 2) return; stage = 2; startB.disabled = true; phase.textContent = "Step 2 · 3:30 role-play · you lead";
        recw.start().then(function () {
          run(210, "Task 2 role-play", cl, function () {
            recw.stop(); phase.textContent = "Done · " + qc.get() + " questions · " + fc.get() + " follow-ups";
            logSpeak({ kind: "t2", n: qc.get(), fu: qc.get() ? fc.get() : 0 });
            var pass = qc.get() >= 8 && fc.get() >= 3; if (pass) App.confetti();
            if (q.d && q.rid) App.drillToRow(q.d, q.rid, qc.get(), pass);
          });
        });
      }
      slot.appendChild(t2Scenario(idx));
      slot.appendChild(h("div", { class: "card" }, h("h2", null, "1-page plan (6 boxes)"), box6()));
      slot.appendChild(cl); slot.appendChild(phase);
      slot.appendChild(h("div", { class: "btns" }, startB, App.btn("New situation", function () { App.timer.stop(true); idx = App.pickFresh("t2", T2.length); draw(); }, "ghost", "shuffle")));
      slot.appendChild(h("div", { class: "grid2" }, qc, fc));
      slot.appendChild(recw);
    }
    draw();
    scr.appendChild(h("div", { class: "list" }, App.li("list", "Task 2 frames", "Questions, reactions, closing lines", function () { App.go("frames" + qs({ g: 1 })); })));
  });

  // ------------------------------------------------------------------ Task 3 · point de vue
  function t3Card(idx) {
    var it = T3[idx], file = "p/t3_" + it.di + "_" + it.ii + ".aac";
    var big = h("button", { class: "bigplay", "aria-label": "Play the prompt" }, App.ic("play"));
    big.onclick = function () { App.play(file, big); };
    var el = h("div", { class: "fc", style: { minHeight: "220px" } }, h("span", { class: "pill daytag" }, it.title.replace(/^D\d+ · /, "")), big, h("div", { class: "fr", style: { fontSize: "20px" } }, it.text));
    el.play = function () { return App.play(file, big); };
    return el;
  }
  function spineEl() {
    var wrap = h("div", { class: "spine" }), t0 = null;
    SPINE.forEach(function (s) {
      var b = h("button", null, h("span", { class: "grow" }, s[0]), h("span", { class: "small muted mono" }, "≈ " + App.mmss(s[1])));
      b.onclick = function () { if (b.classList.contains("on")) return; b.classList.add("on"); App.buzz(10); if (t0) b.lastChild.textContent = "at " + App.mmss((Date.now() - t0) / 1000); };
      wrap.appendChild(b);
    });
    wrap.begin = function () { t0 = Date.now(); };
    wrap.count = function () { return wrap.querySelectorAll(".on").length; };
    return wrap;
  }
  function interrupter(box) {
    var used = [];
    return function () {
      if (!INTER.length) return;
      var k; do { k = Math.floor(Math.random() * INTER.length); } while (used.indexOf(k) >= 0 && used.length < INTER.length);
      used.push(k); App.play("p/int_" + k + ".aac"); App.buzz([60, 60, 60]);
      box.innerHTML = ""; App.add(box, [h("b", null, "Examiner: « " + INTER[k] + " »"), h("div", { class: "small" }, "Acknowledge → answer in 1–2 sentences → « Pour revenir à mon idée… »")]);
      box.hidden = false; setTimeout(function () { box.hidden = true; }, 14000);
    };
  }
  App.route("t3", "speak", function (scr, args, q) {
    var d = dayParam(q); App.title("Task 3 · Point de vue");
    var idx = App.pickFresh("t3", T3.length), slot = h("div");
    scr.appendChild(h("div", { class: "box info small" }, "Real exam: 4:30, no preparation, the examiner may interrupt. Spine: stance → reason 1 + example → reason 2 + example → nuance → conclusion. Same spine, new content every time."));
    scr.appendChild(slot);
    function draw() {
      slot.innerHTML = "";
      var card = t3Card(idx), cl = clockEl(270), sp = spineEl(), ib = h("div", { class: "box warn", hidden: true });
      var inter = h("button", { class: "tog on", "aria-label": "Examiner interruptions" }), interOn = INTER.length > 0;
      if (!interOn) inter.classList.remove("on");
      inter.onclick = function () { interOn = !interOn; inter.classList.toggle("on", interOn); };
      var recw = App.recUI({ name: App.recName(d, "t3"), d: d, kind: "t3", note: "Recording starts with the clock." });
      var fire = interrupter(ib), hits = [100 + Math.random() * 20, 185 + Math.random() * 20], started = false;
      var startB = App.btn("Start 4:30", function () {
        if (started) return; started = true; startB.disabled = true; sp.begin();
        recw.start().then(function () {
          run(270, "Task 3", cl, function () {
            recw.stop(); var n = sp.count(); logSpeak({ kind: "t3", n: n });
            App.toast("Done · spine " + n + "/5"); if (n === 5) App.confetti();
            if (q.d && q.rid) App.drillToRow(q.d, q.rid, n + "/5", n === 5);
          }, function (el) { if (interOn && hits.length && el >= hits[0]) { hits.shift(); fire(); } });
        });
      }, "", "play");
      slot.appendChild(card); slot.appendChild(cl); slot.appendChild(ib);
      slot.appendChild(h("div", { class: "btns" }, startB, App.btn("New prompt", function () { App.timer.stop(true); idx = App.pickFresh("t3", T3.length); draw(); }, "ghost", "shuffle")));
      if (INTER.length) slot.appendChild(h("div", { class: "card" }, h("div", { class: "switch" }, h("div", null, h("b", null, "Examiner interruptions"), h("div", { class: "small muted" }, "2 random questions during your answer")), inter)));
      slot.appendChild(h("div", { class: "sec-title" }, "Spine · tap each block as you finish it"));
      slot.appendChild(sp); slot.appendChild(recw);
      card.play();
    }
    draw();
    scr.appendChild(h("div", { class: "list" }, App.li("list", "Task 3 frames", "Stance, examples, nuance, conclusion", function () { App.go("frames" + qs({ g: 2 })); })));
  });

  // ------------------------------------------------------------------ full 12-minute simulation
  App.route("sim", "speak", function (scr, args, q) {
    var d = dayParam(q); App.title("12-min simulation");
    var body = h("div"); scr.appendChild(body);
    var t2i = App.pickFresh("t2", T2.length), t3i = App.pickFresh("t3", T3.length), qT2 = 0;
    function intro() {
      body.innerHTML = "";
      body.appendChild(h("div", { class: "card" }, h("h2", null, "Exam conditions"),
        h("ol", { class: "small" }, h("li", null, "Task 1 · 2:00 · questions about you (tap Next for each new question)"), h("li", null, "Task 2 · 2:00 preparation + 3:30 role-play that you lead"), h("li", null, "Task 3 · 4:30 opinion · 2 examiner interruptions")),
        h("p", { class: "small muted" }, "Random prompts. Every task is recorded (" + App.recName(d, "sim_T1") + " …). No pausing: treat it like the real thing."),
        App.btn("Start Task 1", task1, "block", "play")));
    }
    function head(t, sub) { return h("div", { class: "center" }, h("div", { class: "eyebrow muted small" }, sub), h("h2", { style: { margin: "4px 0" } }, t)); }
    function task1() {
      body.innerHTML = "";
      var cl = clockEl(120), slot = h("div"), recw = App.recUI({ name: App.recName(d, "sim_T1"), d: d, kind: "sim" });
      function ask() { var k = App.pickFresh("t1", B.t1q.length), it = B.t1q[k], v = Math.random() < 0.5 ? "f" : "c"; slot.innerHTML = ""; slot.appendChild(h("div", { class: "card center" }, h("div", { class: "fr", style: { fontSize: "18px", fontWeight: 700 } }, it.fr))); App.play("p/t1_" + it.n + v + ".aac"); }
      body.appendChild(head("Task 1 · Entretien dirigé", "1 of 3")); body.appendChild(cl); body.appendChild(slot);
      body.appendChild(h("div", { class: "btns" }, App.btn("Next question", ask, "ghost", "next")));
      body.appendChild(recw);
      recw.start().then(function () { ask(); run(120, "Speaking run · Task 1", cl, function () { recw.stop().then(task2); }); });
    }
    function task2() {
      body.innerHTML = "";
      var cl = clockEl(120), phase = h("div", { class: "center small muted" }, "2:00 preparation"), qc = counter("Questions asked", "8–12"), recw = App.recUI({ name: App.recName(d, "sim_T2"), d: d, kind: "sim" });
      body.appendChild(head("Task 2 · Interaction", "2 of 3")); body.appendChild(t2Scenario(t2i));
      body.appendChild(h("div", { class: "card" }, box6())); body.appendChild(cl); body.appendChild(phase); body.appendChild(qc); body.appendChild(recw);
      run(120, "Speaking run · Task 2 plan", cl, function () {
        phase.textContent = "3:30 role-play · you lead";
        recw.start().then(function () { run(210, "Speaking run · Task 2", cl, function () { qT2 = qc.get(); recw.stop().then(task3); }); });
      });
    }
    function task3() {
      body.innerHTML = "";
      var card = t3Card(t3i), cl = clockEl(270), ib = h("div", { class: "box warn", hidden: true }), sp = spineEl(), recw = App.recUI({ name: App.recName(d, "sim_T3"), d: d, kind: "sim" });
      var fire = interrupter(ib), hits = [100 + Math.random() * 20, 185 + Math.random() * 20];
      body.appendChild(head("Task 3 · Point de vue", "3 of 3")); body.appendChild(card); body.appendChild(cl); body.appendChild(ib); body.appendChild(sp); body.appendChild(recw);
      card.play().then(function () {
        sp.begin();
        recw.start().then(function () { run(270, "Speaking run · Task 3", cl, function () { recw.stop().then(score); }, function (el) { if (hits.length && el >= hits[0]) { hits.shift(); fire(); } }); });
      });
    }
    function score() {
      body.innerHTML = ""; App.sfx("done");
      var lv = ["B1", "B1", "B1"], segs = [1, 2, 3].map(function (t, i) {
        var s = h("div", { class: "seg" });
        ["A2", "B1", "B1+"].forEach(function (x) { var b = h("button", { class: lv[i] === x ? "on" : "" }, x); b.onclick = function () { lv[i] = x; Array.prototype.forEach.call(s.children, function (y) { y.classList.remove("on"); }); b.classList.add("on"); }; s.appendChild(b); });
        return h("label", { class: "field" }, h("span", null, "Task " + t + " level"), s);
      });
      var sc = h("input", { class: "input", type: "number", step: "0.5", min: 0, max: 20, placeholder: "e.g. 6.5", inputmode: "decimal" });
      // criteria checklist (replay each take, tick only what you clearly hear) -> /20 estimate on the TCF scale
      var RUB = [
        ["Task 1", ["Every answer is a full sentence, not one word", "Present + passé composé + a future form all used", "At least 2 reasons or examples (parce que, par exemple)"]],
        ["Task 2", ["Greeting + context in the first 15 s (Bonjour, je vous appelle pour…)", "6 or more real questions (" + qT2 + " counted)", "Polite forms: je voudrais, pourriez-vous, est-ce que…", "Reacted to answers and closed politely"]],
        ["Task 3", ["Clear opinion in the first 30 s", "2 reasons, each with an example", "Connectors: d'abord, ensuite, par contre, donc…", "A nuance or counter-point + a conclusion"]],
        ["Language", ["A listener never has to guess a word (pronunciation)", "Few verb slips (no je mangé / j'ai allé)", "No silence over 3 s in most of each take", "Some B1 words or structures beyond the basics"]]
      ], met = {}, nAll = 0, bandEl = h("p", { class: "small" });
      RUB.forEach(function (g) { nAll += g[1].length; });
      function rubPaint() {
        var m = Object.keys(met).filter(function (k) { return met[k]; }).length, b = L.speakBand(m, nAll);
        bandEl.innerHTML = ""; App.add(bandEl, [h("b", null, m + " / " + nAll + " criteria · estimate " + b.est + " /20 · " + b.label), " · rough self-check, not an official score"]);
        if (!sc.dataset.typed) sc.value = b.est;
      }
      sc.addEventListener("input", function () { sc.dataset.typed = "1"; });
      var rub = h("div", { class: "card" }, h("h2", null, "Criteria check"), h("p", { class: "small muted" }, "Replay each take first. Tick only what you clearly hear."),
        RUB.map(function (g, gi) {
          return h("div", null, h("div", { class: "eyebrow muted small", style: { margin: "10px 0 2px" } }, g[0]), g[1].map(function (t, ti) {
            var k = gi + "." + ti, mc = h("button", { class: "mini-check", "aria-label": t, "aria-pressed": "false" }, App.ic("check"));
            var row = h("div", { class: "step", style: { display: "flex", gap: "10px", alignItems: "flex-start", padding: "6px 0" } }, mc, h("span", null, t));
            row.onclick = function () { met[k] = !met[k]; mc.classList.toggle("on", met[k]); rubPaint(); };
            return row;
          }));
        }), bandEl);
      rubPaint();
      var note = h("textarea", { class: "input", placeholder: "#1 fix for next time" });
      body.appendChild(h("div", { class: "card" }, h("h2", null, "Simulation done · score it"),
        h("p", { class: "small muted" }, "Replay the 3 takes (Speak → My recordings). Be strict: self-scores run high. Tutor scores go in the Speaking log. Task 2: " + qT2 + " questions counted."),
        rub, segs, h("label", { class: "field" }, h("span", null, "Your strict estimate /20"), sc), h("label", { class: "field" }, h("span", null, "Note"), note),
        App.btn("Save simulation", function () {
          App.S.speak.push({ d: d, kind: "sim", src: "self", score: sc.value === "" ? null : +sc.value, lv: lv.slice(), note: note.value, met: Object.keys(met).filter(function (k) { return met[k]; }), at: new Date().toISOString() });
          App.addXP(30); App.save(); App.confetti(); App.toast("Saved to your speaking log");
          if (q.d && q.rid) App.rowResult(q.d, q.rid, { gate: true });
          App.back();
        }, "block", "check")));
    }
    intro();
  });

  // ------------------------------------------------------------------ shrinking-time routine (e.g. 4 → 3 → 2 min)
  App.route("f432", "speak", function (scr, args, q) {
    var d = dayParam(q), durs = String(q.durs || "4,3,2").split(",").map(Number).filter(Boolean);
    App.title("Shrinking time · " + durs.join(" → "));
    var topics = B.t1q.map(function (x) { return x.fr; }).concat(T3.map(function (x) { return x.text; }));
    var topic = topics[Math.floor(Math.random() * topics.length)], round = 0;
    var tEl = h("div", { class: "fr", style: { fontSize: "18px", fontWeight: 700 } }, topic);
    scr.appendChild(h("div", { class: "box info small" }, "Same topic " + durs.length + " times with less time each round: compress, don't drop content. Fewer long pauses each take."));
    scr.appendChild(h("div", { class: "card center" }, h("div", { class: "small muted" }, "Topic"), tEl, App.btn("Another topic", function () { if (round) return; topic = topics[Math.floor(Math.random() * topics.length)]; tEl.textContent = topic; }, "ghost sm", "shuffle")));
    var cl = clockEl(durs[0] * 60), info = h("div", { class: "center small muted" }, "Round 1 of " + durs.length + " · " + durs[0] + " min"), res = h("div", { class: "card", hidden: true });
    var recs = [];
    var recw = App.recUI({ name: App.recName(d, "f432"), d: d, kind: "f432", onSaved: function (r) { recs.push(r); } });
    var go = App.btn("Start round 1", function () {
      if (round >= durs.length || App.rec.on) return;
      var len = durs[round] * 60; go.disabled = true;
      recw.start().then(function () {
        run(len, "Round " + (round + 1), cl, function () {
          recw.stop().then(function (r) {
            round++; go.disabled = round >= durs.length;
            res.hidden = false; res.innerHTML = "";
            App.add(res, [h("h2", null, "Pauses > 3 s per round")].concat(recs.map(function (x, i) { return h("div", { class: "cardline" }, h("b", { class: "grow" }, "Round " + (i + 1) + " · " + durs[i] + " min"), h("span", { class: "pill " + (i && x.pauses.count < recs[i - 1].pauses.count ? "ok" : "") }, x.pauses.count + " pauses")); })));
            if (round < durs.length) { go.lastChild.textContent = "Start round " + (round + 1); info.textContent = "Round " + (round + 1) + " of " + durs.length + " · " + durs[round] + " min"; cl.textContent = App.mmss(durs[round] * 60); }
            else {
              info.textContent = "All rounds done"; App.confetti(); logSpeak({ kind: "f432", n: durs.length });
              if (q.d && q.rid) App.drillToRow(q.d, q.rid, recs.map(function (x) { return x.pauses.count; }).join(" → "), true);
            }
            void r;
          });
        });
      });
    }, "block", "play");
    scr.appendChild(cl); scr.appendChild(info); scr.appendChild(go); scr.appendChild(res); scr.appendChild(recw);
  });

  // ------------------------------------------------------------------ STT dictation check
  App.route("stt", "speak", function (scr, args, q) {
    var d = dayParam(q), row = q.rid ? App.day(d).rows.filter(function (r) { return r.id === q.rid; })[0] : null;
    App.title("Dictation check");
    var src = q.src || "day", items = [];
    function load() {
      if (src === "day") items = App.day(d).phr.map(function (p) { return { fr: p.fr, en: p.en, cue: p.cue, card: App.cardById(p.card) }; });
      else if (src === "recent") items = App.shuffle(C.cards.filter(function (c) { return c.d <= d && c.d > d - 14; })).slice(0, 8).map(function (c) { return { fr: c.fr, en: c.en, cue: c.hint, card: c }; });
      else if (src === "mine") items = App.S.custom.slice(-8).map(function (c) { return { fr: c.fr, en: c.en, cue: c.hint, card: c }; });
    }
    load();
    var focus = row && row.p && row.p.focus ? row.p.focus : "today's phrases";
    scr.appendChild(h("div", { class: "box info small" }, h("b", null, "Say: " + focus + ". "), App.canListen() ? "Tap the mic, speak at normal speed; the phone's French recognizer writes what it understood." : "Use your keyboard's microphone (voice typing set to French) in each box, or type what the phone heard.", " Exact matches count. One retry per miss, using the sound cue."));
    var seg = h("div", { class: "seg" });
    [["day", "Day " + d + " phrases"], ["recent", "Recent cards"], ["mine", "My cards"]].forEach(function (o) {
      var b = h("button", { class: src === o[0] ? "on" : "" }, o[1]);
      b.onclick = function () { src = o[0]; Array.prototype.forEach.call(seg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); load(); draw(); };
      seg.appendChild(b);
    });
    var hide = false, hideB = h("button", { class: "tog" }), list = h("div"), sum = h("div", { class: "card", hidden: true });
    hideB.onclick = function () { hide = !hide; hideB.classList.toggle("on", hide); list.classList.toggle("cover", hide); };
    scr.appendChild(seg);
    scr.appendChild(h("div", { class: "card" }, h("div", { class: "switch" }, h("div", null, h("b", null, "Hide the French"), h("div", { class: "small muted" }, "Say it from the English cue")), hideB)));
    scr.appendChild(list); scr.appendChild(sum);
    var res = [];
    function draw() {
      list.innerHTML = ""; res = items.map(function () { return { first: null, retry: null, miss: [] }; }); sum.hidden = true;
      if (!items.length) { list.appendChild(h("div", { class: "empty" }, "No phrases here yet.")); return; }
      items.forEach(function (it, i) {
        var inp = h("input", { class: "input", placeholder: "What the phone heard…", autocomplete: "off", lang: "fr" });
        var out = h("div"), tries = h("span", { class: "pill" }, "1st try");
        function check() {
          if (!inp.value.trim()) return;
          var r = L.compare(it.fr, inp.value), R = res[i];
          var miss = r.marks.filter(function (m) { return !m.ok; }).map(function (m) { return m.w; });
          if (R.first === null) { R.first = r.exact; R.retry = r.exact; R.miss = miss; tries.textContent = r.exact ? "exact ✓" : "retry once"; tries.className = "pill " + (r.exact ? "ok" : "warn"); }
          else { R.retry = r.exact; if (r.exact) R.miss = []; tries.textContent = r.exact ? "exact on retry ✓" : "still off"; tries.className = "pill " + (r.exact ? "ok" : "bad"); }
          out.innerHTML = ""; out.appendChild(h("div", { class: "diff", style: { marginTop: "6px" } }, r.marks.map(function (m) { return h("span", { class: m.ok ? "ok" : "no" }, m.w); })));
          App.sfx(r.exact ? "ok" : "bad"); inp.value = ""; summary();
        }
        var mic = App.canListen() ? App.btn("", function () {
          mic.classList.add("ok"); App.listen("fr-FR").then(function (t) { mic.classList.remove("ok"); inp.value = t; check(); }).catch(function (e) { mic.classList.remove("ok"); App.toast("Recognizer: " + e.message); });
        }, "sm", "mic") : null;
        inp.addEventListener("keydown", function (e) { if (e.key === "Enter") check(); });
        list.appendChild(h("div", { class: "card" },
          h("div", { class: "row" }, h("b", { class: "grow" }, (i + 1) + ". " + (it.en || "")), tries),
          h("div", { class: "fr", style: { fontWeight: 700, fontSize: "16px", margin: "6px 0" } }, it.fr),
          it.cue ? h("div", { class: "small", style: { color: "var(--brand)" }, html: it.cue }) : null,
          h("div", { class: "row", style: { marginTop: "8px" } }, it.card ? App.playBtn(function (b) { App.playCard(it.card, b); }, "", "Model") : null, h("div", { class: "grow" }, inp), mic, App.btn("Check", check, "sm ghost")),
          out));
      });
    }
    function summary() {
      var done = res.filter(function (r) { return r.first !== null; }).length, n = items.length;
      var first = res.filter(function (r) { return r.first; }).length, retry = res.filter(function (r) { return r.retry; }).length;
      var mis = []; res.forEach(function (r) { r.miss.forEach(function (w) { if (mis.indexOf(w) < 0) mis.push(w); }); });
      sum.hidden = false; sum.innerHTML = "";
      App.add(sum, [h("h2", null, "1st " + first + "/" + n + " · after retry " + retry + "/" + n), mis.length ? h("p", { class: "small" }, "Misheard: " + mis.slice(0, 12).join(", ")) : null]);
      if (done === n && row && q.rid) {
        var tgt = row.p && row.p.target ? +String(row.p.target).split("/")[0] : Math.ceil(n * 0.8), pass = retry >= tgt;
        var w = /1st/.test(row.w || "") ? { 0: first, 1: retry, 2: mis.slice(0, 6).join(", ") } : /STT|Dictation/.test(row.w || "") ? { 0: retry, 1: n } : { 0: retry + "/" + n };
        App.rowResult(d, q.rid, { w: w, gate: pass });
        sum.appendChild(h("p", { class: "small " + (pass ? "" : "muted") }, pass ? "Passed ✓ (marked done on Day " + d + ")" : "Target " + tgt + "/" + n + ": not yet. Re-say the misses with the cue."));
        if (pass) App.confetti();
        logSpeak({ kind: "stt", n: n, score: retry });
      }
    }
    draw();
  });

  // ------------------------------------------------------------------ shadowing studio
  App.route("shadow", "speak", function (scr, args, q) {
    var d = dayParam(q); App.title("Shadowing studio");
    scr.appendChild(h("div", { class: "box info small" }, "Play the model, speak along at a ~0.5 s lag, every syllable moving. Loop ×3 plays it three times with short gaps. Record your take and compare."));
    var dIn = h("input", { class: "input", type: "number", min: 1, max: 140, value: d, style: { width: "90px" } });
    var list = h("div", { class: "card" });
    scr.appendChild(h("div", { class: "row" }, h("span", { class: "small muted" }, "Phrases from Day"), dIn, App.btn("Load", function () { d = Math.min(140, Math.max(1, +dIn.value || 1)); draw(); }, "ghost sm")));
    scr.appendChild(list);
    var mine = {};
    function draw() {
      list.innerHTML = "";
      App.day(d).phr.forEach(function (p, i) {
        var c = App.cardById(p.card), recB = h("button", { class: "play", style: { background: "var(--badSoft)", color: "var(--bad)" }, "aria-label": "Record" }, App.ic("mic"));
        var myB = h("button", { class: "play", hidden: !mine[c.id], "aria-label": "Play my take" }, App.ic("replay"));
        myB.onclick = function () { if (mine[c.id]) App.play(mine[c.id], myB, 1); };
        recB.onclick = function () {
          if (App.rec.on) { App.rec.stop().then(function (r) { recB.classList.remove("playing"); if (r) { if (mine[c.id]) URL.revokeObjectURL(mine[c.id]); mine[c.id] = URL.createObjectURL(r.blob); myB.hidden = false; App.addXP(1); } }); return; }
          App.rec.start().then(function () { recB.classList.add("playing"); App.playCard(c); setTimeout(function () { if (App.rec.on && recB.classList.contains("playing")) recB.click(); }, 7000); }).catch(function (e) { App.toast("Microphone: " + e.message); });
        };
        list.appendChild(h("div", { class: "phrase" },
          App.playBtn(function (b) { App.playCard(c, b); }, c.v === "ca" ? "ca" : "", "Model"),
          h("div", { class: "grow" }, h("div", { class: "fr" }, p.fr), h("div", { class: "en" }, p.en)),
          h("button", { class: "chip-btn", onclick: function (e) { var b = e.currentTarget; App.playSeq([App.cardFile(c, c.v), App.cardFile(c, c.v), App.cardFile(c, c.v)], b, 900); } }, "×3"),
          recB, myB));
        void i;
      });
    }
    App.onLeave(function () { if (App.rec.on) App.rec.cancel(); for (var k in mine) URL.revokeObjectURL(mine[k]); });
    draw();
    var row = q.rid ? App.day(+q.d).rows.filter(function (r) { return r.id === q.rid; })[0] : null;
    var names = [];
    if (row) (row.steps || []).forEach(function (s) { var m = /<b>(D\d{2,3}_[A-Za-z0-9_]+)<\/b>/.exec(s); if (m) names.push(m[1]); });
    scr.appendChild(h("div", { class: "sec-title" }, "Record a full pass (external clip)"));
    scr.appendChild(App.recUI({ name: names[0] || App.recName(d, "shadow"), d: d, kind: "shadow" }));
  });

  // ------------------------------------------------------------------ spoken frames bank
  App.route("frames", "speak", function (scr, args, q) {
    App.title("95 spoken frames");
    var g = +q.g || 0, seg = h("div", { class: "seg", style: { flexWrap: "wrap" } }), body = h("div");
    B.frames.forEach(function (grp, i) {
      var b = h("button", { class: g === i ? "on" : "" }, grp.title.replace(/\s*\(.*$/, "").replace(/^Task (\d).*/, "Task $1").slice(0, 18));
      b.onclick = function () { g = i; Array.prototype.forEach.call(seg.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); draw(); };
      seg.appendChild(b);
    });
    scr.appendChild(seg); scr.appendChild(body);
    function draw() {
      body.innerHTML = "";
      var grp = B.frames[g];
      body.appendChild(h("div", { class: "row", style: { margin: "12px 0 0" } }, h("b", { class: "grow" }, grp.title),
        App.btn("Random drill", function () {
          var it = grp.items[Math.floor(Math.random() * grp.items.length)], big = h("button", { class: "bigplay" }, App.ic("play"));
          big.onclick = function () { App.play("p/fr_" + it.n + ".aac", big); };
          App.sheet(h("div", { class: "center" }, h("p", { class: "small muted" }, "Hear it, then say it aloud with your own details"), big, h("h2", { style: { marginTop: "14px" } }, it.fr), App.btn("Next frame", function () { App.closeSheet(); setTimeout(function () { body.querySelector(".row .btn").click(); }, 50); }, "block")));
          App.play("p/fr_" + it.n + ".aac", big);
        }, "sm", "shuffle")));
      body.appendChild(h("div", { class: "card" }, grp.items.map(function (it) {
        return h("div", { class: "phrase" }, App.playBtn("p/fr_" + it.n + ".aac", "", "Play frame"), h("div", { class: "grow" }, h("div", { class: "fr" }, it.n + ". " + it.fr)));
      })));
    }
    draw();
  });

  // ------------------------------------------------------------------ recordings library
  App.route("recs", "speak", function (scr) {
    App.title("My recordings");
    var box = h("div"); scr.appendChild(box);
    function draw() {
      App.recs.all().then(function (all) {
        box.innerHTML = "";
        if (!all.length) { box.appendChild(h("div", { class: "empty" }, App.ic("mic"), h("p", null, "No recordings yet. Every memo, task run and simulation you record lands here."))); return; }
        all.sort(function (a, b) { return a.created < b.created ? 1 : -1; });
        var total = all.reduce(function (n, r) { return n + r.ms; }, 0);
        box.appendChild(h("p", { class: "small muted" }, all.length + " takes · " + Math.round(total / 60000) + " min of you speaking French"));
        var byDay = {}; all.forEach(function (r) { (byDay[r.d] = byDay[r.d] || []).push(r); });
        Object.keys(byDay).sort(function (a, b) { return b - a; }).forEach(function (dd) {
          box.appendChild(h("div", { class: "sec-title" }, "Day " + dd, h("small", null, App.fmt(+dd))));
          box.appendChild(h("div", { class: "card" }, byDay[dd].map(function (r) { return App.takeRow(r, r.name, draw); })));
        });
        var base = all.filter(function (r) { return /baseline/.test(r.name); })[0];
        if (base) box.insertBefore(h("div", { class: "box ok small" }, "Your Day 1 baseline is saved: play it next to today's recording to hear the progress."), box.children[1]);
      }).catch(function (e) { box.appendChild(h("div", { class: "box warn" }, "Recordings unavailable: " + e.message)); });
    }
    draw();
  });

  // ------------------------------------------------------------------ Preply hub
  App.route("preply", "speak", function (scr, args, q) {
    var d = dayParam(q); App.title("Preply hub");
    var sessions = C.preplyA.map(function (x, i) { return { d: x, k: i + 1, s: "A" }; }).concat(C.preplyB.map(function (x, i) { return { d: x, k: C.preplyA.length + i + 1, s: "B" }; }));
    var done = function (sd) { return App.tasks(sd).some(function (r) { return r.tool === "preply" && App.S.days[sd] && App.S.days[sd].rows[r.id] && App.S.days[sd].rows[r.id].gate; }); };
    var nDone = sessions.filter(function (s) { return done(s.d); }).length, next = sessions.filter(function (s) { return s.d >= App.dayN() && !done(s.d); })[0];
    scr.appendChild(h("div", { class: "hero" }, h("div", { class: "hero-text", style: { paddingRight: 0 } },
      h("div", { class: "eyebrow" }, "Tutor sessions · " + nDone + " of " + sessions.length + " done"),
      h("h1", null, next ? "Next: session " + next.k + " · Day " + next.d : "All sessions done"),
      h("div", { class: "meta" }, next ? L.fmtDate(App.dateOf(next.d), true) + " · Script " + next.s + (next.s === "A" ? " (practice lesson)" : " (strict scored test)") : ""))));
    var script = q.script || (d >= 99 ? "B" : "A");
    var log = App.S.preply[d] || (App.S.preply[d] = { focus: "", corr: ["", "", "", "", ""], fix: "" });
    var focus = h("input", { class: "input", placeholder: "Today's focus line (e.g. Task 3 nuance)", value: log.focus || "" });
    focus.addEventListener("input", function () { log.focus = focus.value; App.save(); });
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "Script " + script + " · paste into the Preply chat"),
      h("div", { class: "guide" }, h("div", { class: "script" }, C.scripts[script])),
      h("label", { class: "field" }, h("span", null, "Focus line"), focus),
      h("div", { class: "btns" }, App.btn("Copy script + focus", function () { App.copy(C.scripts[script] + (log.focus ? "\n\nFocus aujourd'hui : " + log.focus : ""), "Script copied"); }, "", "copy"),
        App.btn(script === "A" ? "Show lesson plan B" : "Show lesson plan A", function () { App.go("preply" + qs({ d: d, script: script === "A" ? "B" : "A" }), true); }, "ghost"))));
    var corr = h("div");
    log.corr.forEach(function (c, i) {
      var inp = h("input", { class: "input", placeholder: "Correction " + (i + 1) + " (French model sentence)", value: c || "" });
      inp.addEventListener("input", function () { log.corr[i] = inp.value; App.save(); });
      corr.appendChild(h("div", { class: "row", style: { margin: "6px 0" } }, h("div", { class: "grow" }, inp),
        App.iconBtn("cards", "Make a card", function () { if (inp.value.trim()) App.go("card/add" + qs({ fr: inp.value.trim() })); }),
        App.iconBtn("warn", "Add to the error log", function () { if (!inp.value.trim()) return; App.S.errors.push({ d: d, text: inp.value.trim(), fix: "", cat: "coach", n: 1, at: App.todayISO() }); App.save(); App.toast("Added to the error log"); })));
    });
    var fix = h("input", { class: "input", placeholder: "The coach's #1 fix", value: log.fix || "" });
    fix.addEventListener("input", function () { log.fix = fix.value; App.save(); });
    scr.appendChild(h("div", { class: "card" }, h("h2", null, "After the session · Day " + d), h("p", { class: "small muted" }, "Copy the 5 corrections. Each one can become a card or an error-log line."), corr,
      h("label", { class: "field" }, h("span", null, "#1 fix"), fix),
      App.btn("Log a strict /20 score", function () { App.go("speaklog" + qs({ d: d, add: 1 })); }, "ghost block", "gauge")));
    scr.appendChild(h("div", { class: "sec-title" }, "All " + sessions.length + " sessions"));
    scr.appendChild(h("div", { class: "card" }, sessions.map(function (s) {
      var ok = done(s.d);
      return h("div", { class: "cardline", style: { cursor: "pointer" }, onclick: function () { App.go("day/" + s.d); } },
        h("span", { class: "pill " + (ok ? "ok" : s.d === App.dayN() ? "warn" : "") }, ok ? "✓" : "#" + s.k),
        h("div", { class: "grow" }, h("b", null, "Day " + s.d + " · Script " + s.s), h("div", { class: "small muted" }, L.fmtDate(App.dateOf(s.d), true))));
    })));
    scr.appendChild(h("div", { class: "list" }, App.li("book", "Tutor playbook", "Two-tier strategy, screening checklist", function () { App.go("guide/g8"); }), App.li("copy", "Copy-paste scripts", "Full Part II scripts", function () { App.go("guide/g9"); })));
  });

  // ------------------------------------------------------------------ retrieval chain (1-3-7-14-28)
  App.route("retrieve", "speak", function (scr, args, q) {
    var d = dayParam(q), D = App.day(d), row = q.rid ? D.rows.filter(function (r) { return r.id === q.rid; })[0] : D.rows.filter(function (r) { return r.tool === "retrieve"; })[0];
    App.title("Retrieval chain · Day " + d);
    scr.appendChild(h("div", { class: "box info small", html: D.retrNote || "From memory first: no notes, no screen. Then reveal to check." }));
    if (!row) { scr.appendChild(h("div", { class: "empty" }, "No retrieval task on this day.")); return; }
    var got = [];
    row.steps.forEach(function (s, i) {
      var days = []; var re = /<b>(?:D|Day )(\d+)<\/b>/g, m; while ((m = re.exec(s))) days.push(+m[1]);
      var reveal = h("div", { hidden: true });
      days.forEach(function (x) {
        var X = App.day(x), hook = (D.retr || []).filter(function (r) { return r.d === x; })[0];
        reveal.appendChild(h("div", { class: "note" }, h("b", null, "Day " + x + ": "), h("span", { html: hook ? hook.hook : X.hook })));
        X.phr.slice(0, 4).forEach(function (p) { var c = App.cardById(p.card); reveal.appendChild(h("div", { class: "phrase" }, App.playBtn(function (b) { App.playCard(c, b); }, "", "Play"), h("div", null, h("div", { class: "fr" }, p.fr), h("div", { class: "en" }, p.en)))); });
      });
      var ok = h("button", { class: "btn sm ok" }, "Got it"), no = h("button", { class: "btn sm ghost" }, "Missed");
      function mark(v) { got[i] = v; ok.classList.toggle("ghost", !v); ok.classList.toggle("ok", v); no.classList.toggle("bad", !v); no.classList.toggle("ghost", v); App.buzz(10); tally(); }
      ok.onclick = function () { mark(true); }; no.onclick = function () { mark(false); };
      scr.appendChild(h("div", { class: "card" }, h("div", { html: s, style: { fontSize: "15px" } }),
        h("div", { class: "btns" }, days.length ? App.btn("Reveal", function () { reveal.hidden = !reveal.hidden; }, "sm ghost", "eye") : null, ok, no), reveal));
    });
    var sum = h("div", { class: "card center", hidden: true }); scr.appendChild(sum);
    function tally() {
      var n = row.steps.length, a = got.filter(function (x) { return x !== undefined; }).length, s = got.filter(Boolean).length;
      if (a < n) return;
      sum.hidden = false; sum.innerHTML = ""; App.add(sum, [h("div", { class: "scoreline" }, s + " / " + n), h("p", { class: "muted" }, s === n ? "Chain held ✓" : "Missed questions come back tomorrow: hear them again tonight.")]);
      if (q.rid) App.drillToRow(d, q.rid, s, s === n);
      if (s === n) App.confetti();
    }
  });

  // ------------------------------------------------------------------ speak hub
  App.route("speak", "speak", function (scr) {
    App.title("Speak");
    var sims = App.S.speak.filter(function (s) { return s.score != null; }), last = sims[sims.length - 1];
    scr.appendChild(h("div", { class: "hero" }, h("div", { class: "hero-text", style: { paddingRight: 0 } },
      h("div", { class: "eyebrow" }, "Speaking · 12 min · 3 tasks · goal ≥ 6/20 (NCLC 5), aim 7–8"),
      h("h1", null, last ? "Last score: " + last.score + "/20 (" + L.nclcSpeaking(last.score) + ")" : "Speak every day, record everything"),
      h("div", { class: "meta" }, "Random prompts with real audio · timers like the exam · every take saved"))));
    scr.appendChild(h("div", { class: "list" },
      App.li("chat", "Task 1 · Entretien dirigé", "2:00 · 20 questions in 🇫🇷 + 🇨🇦 voices", function () { App.go("t1"); }, "var(--s)"),
      App.li("chat", "Task 2 · Interaction", "2:00 prep + 3:30 · 30 situations · 6-box planner", function () { App.go("t2"); }, "var(--p)"),
      App.li("chat", "Task 3 · Point de vue", "4:30 · 35 prompts with audio · spine + interruptions", function () { App.go("t3"); }, "var(--k)"),
      App.li("timer", "Full 12-min simulation", "All 3 tasks back to back, recorded", function () { App.go("sim"); }, "var(--bad)")));
    scr.appendChild(h("div", { class: "list" },
      App.li("timer", "Shrinking time · 4 → 3 → 2", "Same topic, less time, fewer pauses", function () { App.go("f432"); }),
      App.li("mic", "Dictation check", "Is your French understood? Word-by-word diff", function () { App.go("stt"); }),
      App.li("replay", "Shadowing studio", "Model · loop ×3 · record · compare", function () { App.go("shadow"); }),
      App.li("list", "95 spoken frames", "Task 1, 2, 3 building blocks with audio", function () { App.go("frames"); }),
      App.li("bulb", "Retrieval chain", "Today's memory questions (from 1, 3, 7, 14 and 28 days ago)", function () { App.go("retrieve"); })));
    scr.appendChild(h("div", { class: "list" },
      App.li("school", "Preply hub", "Scripts A/B, corrections → cards, all 41 sessions", function () { App.go("preply"); }, "var(--p)"),
      App.li("mic", "My recordings", "Every take, by day · share with your tutor", function () { App.go("recs"); }),
      App.li("gauge", "Speaking scores", "Tutor scores /20 + speaking runs, chart vs NCLC 5 / 6", function () { App.go("speaklog"); })));
  });
})();
