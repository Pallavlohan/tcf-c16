/* C16 CLB5 · big-screen website: a sidebar with every section, a "today at a glance" panel, the NCLC 5 goal
   tracker, keyboard shortcuts, and offline install. Phones keep the bottom tabs: the layout only switches at
   1100 px and wider (css/app.css → "big screens"). Loaded after main.js. */
(function () {
  "use strict";
  var App = window.App, L = App.L, h = App.h;
  var wide = window.matchMedia ? matchMedia("(min-width: 1100px)") : { matches: false };
  function go(p) { if (p === "today" || p === "cards" || p === "journey") App.tab(p); else App.go(p); }

  // ------------------------------------------------------------------ NCLC 5 goal tracker
  // Every line is a real measure next to its own target. No blended "readiness %": that would be made-up precision.
  function recall7() {
    var from = App.isoPlus(-6), n = 0, again = 0;
    Object.keys(App.S.revlog || {}).forEach(function (k) { if (k >= from) { var r = App.S.revlog[k]; n += r.n || 0; again += r.again || 0; } });
    return n >= 20 ? 1 - again / n : null;
  }
  App.goalCard = function () {
    var S = App.S, raw = App.dayRaw(), left = Math.max(0, 140 - Math.max(0, raw - 1)), rows = [];
    function row(l, v, t, s, p, act) { rows.push({ l: l, v: v, t: t, s: s, p: p, act: act }); }
    var best = null;
    Object.keys(S.mocks || {}).forEach(function (k) { var m = S.mocks[k]; if (m && m.score != null && (best == null || m.score > best)) best = m.score; });
    if (best != null) row("Listening · book practice tests", "best " + best + " / 699", "NCLC 5 = 369 or more", best >= 369 ? "ok" : "warn", "mocks");
    var fh = (S.studio && S.studio.r && S.studio.r.full) || [], lf = fh[fh.length - 1];
    if (lf) {
      var g = L.mockGuide(lf.by);
      var lab = L.mockLabel(lf), st = g.k === "margin" || g.k === "line" ? "ok" : g.k === "close" ? "warn" : "bad";
      if (lf.form && !lf.first && st === "ok") st = "warn";   // a repeat can't prove the line: the recordings were heard before
      row("Listening · in-app practice test", lf.score + " / " + lf.total + (lab ? " · " + lab : "") + " · " + g.t, "Aim: A2 ≥ 80 %, B1 ≥ 60 %", st, "radio?full=1&n=39", "Take another");
    } else row("Listening", "No practice test yet", "39 items · 35 min, exam conditions", "none", "radio?full=1&n=39", "Take one");
    var sp = (S.speak || []).filter(function (x) { return x.score != null; }), ls = sp[sp.length - 1];
    if (ls) row("Speaking", ls.score + " / 20 last time", "NCLC 5 = 6 or more", ls.score >= 6 ? "ok" : "warn", "speaklog");
    else row("Speaking", "No score yet", "Score a 12-minute speaking run", "none", "sim", "Start");
    var cs = App.SRS.counts(), rc = recall7();
    row("Cards", (cs.due ? cs.due + " due now" : "Nothing due") + (rc != null ? " · recall " + Math.round(rc * 100) + " %" : ""), "Recall aim ≈ 87 %",
      rc != null ? (rc >= 0.85 ? "ok" : "warn") : (cs.due ? "warn" : "ok"), cs.due ? "review/due" : "cards", cs.due ? "Review" : null);
    if (raw >= 1 && raw <= 140) {
      var d = App.dayN(), n = App.tasks(d).length, gd = App.gatesDone(d);
      row("Today", gd + " / " + n + " tasks done", "Day " + d + " of 140", n && gd >= n ? "ok" : "warn", "today", gd < n ? "Continue" : null);
    }
    return h("div", { class: "card goalcard" },
      h("h2", null, "Goal · NCLC 5"),
      h("p", { class: "small muted", style: { marginTop: "-4px" } }, "Exam " + App.fmt(140, true) + " · " + left + " days left. Each line: your real number, then its target."),
      h("div", { class: "goal" }, rows.map(function (r) {
        return h("button", { class: "goalrow", onclick: function () { go(r.p); } },
          h("i", { class: "gdot " + r.s, "aria-hidden": "true" }),
          h("span", { class: "gl" }, h("b", null, r.l), h("span", { class: "gv" }, r.v),
            h("span", { class: "gt" }, h("span", null, r.t), r.act ? h("span", { class: "gact" }, r.act + " →") : null)));
      })));
  };

  // ------------------------------------------------------------------ sidebar (big screens): brand + every section
  var inner = document.querySelector("#tabs .tab-inner");
  var MORE = [["grammar", "Grammar Lab", "school"], ["story", "Story Studio", "book"], ["radio", "Radio C16", "headphones"],
    ["radio?full=1&n=39", "Practice test", "trophy"], ["walk", "Phrase walk", "walk"], ["settings", "Settings", "settings"]];
  if (inner) {
    inner.insertBefore(h("div", { class: "side-brand more" }, h("b", null, "TCF C16"), h("span", null, "NCLC 5 · 140-day plan")), inner.firstChild);
    inner.appendChild(h("div", { class: "tab-group more", role: "presentation" }, "Studio"));
    MORE.forEach(function (m) {
      inner.appendChild(h("button", { class: "more", "data-path": m[0], "aria-label": m[1], onclick: function () { App.tab(m[0]); } }, App.ic(m[2]), h("span", null, m[1])));
    });
    inner.appendChild(h("div", { class: "kbd-tip more" }, h("kbd", null, "?"), " keyboard shortcuts"));
  }

  // ------------------------------------------------------------------ today at a glance (right-hand panel)
  var side = document.getElementById("side");
  function paintSide() {
    if (!side) return;
    side.innerHTML = "";
    if (!wide.matches || document.body.classList.contains("exam-mode")) return;
    var raw = App.dayRaw(), d = App.dayN();
    if (raw >= 1 && raw <= 140 && !(App.cur && App.cur.name === "today")) {   // Today already shows this at the top
      var n = App.tasks(d).length, g = App.gatesDone(d), ring = App.ring(n ? g / n : 0, g + "/" + n);
      side.appendChild(h("div", { class: "card glance" },
        h("div", { class: "small muted" }, "Day " + d + " · " + App.fmt(d, true)),
        h("h3", null, App.strip(App.day(d).title)),
        h("div", { class: "row", style: { gap: "12px", margin: "8px 0 12px" } }, ring,
          h("div", null, h("b", null, g + " of " + n + " tasks done"), h("div", { class: "small muted" }, "🔥 " + App.streak() + "-day streak"))),
        App.btn("Open today", function () { App.tab("today"); }, "block sm", "today")));
    }
    if (!App.cur || App.cur.name !== "journey") side.appendChild(App.goalCard());   // Journey shows it already
    side.appendChild(h("p", { class: "small muted center" }, "Press ", h("kbd", null, "?"), " for keyboard shortcuts"));
  }
  var basePaint = App.paintTabs;
  App.paintTabs = function () {
    basePaint();
    if (inner) {
      var root = App.rootPath ? App.rootPath() : "", mine = MORE.some(function (m) { return m[0] === root; });
      Array.prototype.forEach.call(inner.querySelectorAll("button"), function (b) {
        if (b.dataset.path) b.classList.toggle("on", b.dataset.path === root);
        else if (mine && wide.matches) b.classList.remove("on");
        if (b.classList.contains("on")) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
      });
    }
    paintSide();
  };
  var baseSave = App.save, sideT = null;   // keep the panel current while you tick things off
  App.save = function () { baseSave.apply(this, arguments); clearTimeout(sideT); sideT = setTimeout(paintSide, 500); };
  if (wide.addEventListener) wide.addEventListener("change", paintSide);
  if (window.MutationObserver) new MutationObserver(paintSide).observe(document.body, { attributes: true, attributeFilter: ["class"] });

  // ------------------------------------------------------------------ keyboard shortcuts
  var GO = [["t", "today", "Today"], ["c", "cards", "Cards"], ["d", "drills", "Drills"], ["s", "speak", "Speak"], ["j", "journey", "Journey"],
    ["g", "grammar", "Grammar Lab"], ["y", "story", "Story Studio"], ["r", "radio", "Radio C16"], ["m", "radio?full=1&n=39", "Practice test"],
    ["w", "walk", "Phrase walk"], [",", "settings", "Settings"]];
  var BUSY = /^(review|radio|nums|pairs|micro|walk|sim|t1|t2|t3)$/;   // screens that use letter keys themselves
  var gAt = 0;
  function busy() {
    var c = App.cur; if (!c) return false;
    if (c.name === "radio") return !!c.q.n;   // the Radio C16 menu is free; a session uses A–D, P, N
    return BUSY.test(c.name);
  }
  function help() {
    function row(keys, what) { return h("div", { class: "kbrow" }, h("span", null, keys.map(function (k) { return h("kbd", null, k); })), h("span", null, what)); }
    App.sheet(h("div", null, h("h2", null, "Keyboard shortcuts"),
      h("h3", null, "Go to (press g, then the letter)"), GO.map(function (x) { return row(["g", x[0]], x[2]); }),
      h("h3", null, "Cards"), row(["Space"], "flip, then Good"), row(["1", "2", "3", "4"], "Again · Hard · Good · Easy"), row(["R"], "replay"),
      h("h3", null, "Listening: Radio C16 and the practice test"), row(["A", "B", "C", "D"], "answer (or 1–4)"), row(["Space"], "play"), row(["Enter"], "start · next item"),
      h("h3", null, "Sound pairs"), row(["←", "→"], "choose (or 1, 2)"), row(["Space"], "replay"), row(["Enter"], "next"),
      h("h3", null, "Anywhere"), row(["?"], "this list"), row(["Esc"], "close a panel"),
      h("p", { class: "small muted" }, "“Go to” keys pause inside a session that uses letters itself (cards, listening, drills, speaking).")));
  }
  App.keysHelp = help;
  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (e.key === "Escape") { if (App.closeSheet()) e.preventDefault(); return; }
    if (document.body.classList.contains("exam-mode")) return;   // the practice mock is exam conditions: no extras
    if (e.key === "?") { e.preventDefault(); help(); return; }
    if (busy()) { gAt = 0; return; }
    var k = (e.key || "").toLowerCase(), hit = null;
    GO.forEach(function (x) { if (x[0] === k) hit = x; });
    if (gAt && Date.now() - gAt < 1500 && hit) { e.preventDefault(); gAt = 0; App.tab(hit[1]); return; }
    gAt = k === "g" ? Date.now() : 0;
  });

  // ------------------------------------------------------------------ offline + install (website only, never inside the Android app)
  if (!App.native && "serviceWorker" in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function (e) { console.warn("Offline copy unavailable:", e && e.message); }); });
  }

  App.paintTabs();
  if (App.cur && App.cur.name === "journey") App.refresh();   // opened straight on Journey: it rendered before the goal card existed
})();
