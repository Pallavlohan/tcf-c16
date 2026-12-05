/* C16 CLB5 · boot: tabs, theme, reminders, first-run welcome, Android hooks. */
(function () {
  "use strict";
  var App = window.App, C = App.C, L = App.L, h = App.h;
  var TABS = [["today", "Today", "today"], ["cards", "Cards", "cards"], ["drills", "Drills", "ear"], ["speak", "Speak", "mic"], ["journey", "Journey", "route"]];
  var inner = h("div", { class: "tab-inner" });
  TABS.forEach(function (t) {
    inner.appendChild(h("button", { "data-tab": t[0], "aria-label": t[1], onclick: function () {
      App.buzz(8);
      if (App.curTab === t[0] && App.depth() === 1) { document.getElementById("view").scrollTo({ top: 0, behavior: "smooth" }); return; }
      App.tab(t[0]);
    } }, App.ic(t[2]), h("span", null, t[1])));
  });
  document.getElementById("tabs").appendChild(inner);
  App.paintTabs = function () {
    Array.prototype.forEach.call(inner.children, function (b) { b.classList.toggle("on", b.dataset.tab === App.curTab); });
    var cb = inner.querySelector('[data-tab="cards"]'), old = cb.querySelector(".badge-dot"); if (old) old.remove();
    var n = 0; try { n = App.SRS.counts().due; } catch (e) { n = 0; }
    if (n) cb.appendChild(h("span", { class: "badge-dot" }, n > 99 ? "99+" : String(n)));
  };
  var back = document.getElementById("backBtn");
  back.appendChild(App.ic("back")); back.addEventListener("click", function () { App.back(); });

  // theme
  App.applyTheme = function () {
    var t = App.S.set.theme, root = document.documentElement;
    if (t === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", t);
    var dark = t === "dark" || (t === "auto" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", dark ? "#0e1015" : "#f4f5f9");
    if (App.NA && App.NA.setTheme) App.NA.setTheme(dark ? "dark" : "light");
  };
  App.applyTheme();
  // text size (the WebView keeps textZoom at 100 so fixed layouts hold; this scales the whole page evenly)
  App.applyZoom = function () { var z = +App.S.set.zoom || 1; document.documentElement.style.zoom = z === 1 ? "" : z; };
  App.applyZoom();
  // browser test switches (?mute, ?fast=1, ?today=) must never look like a broken app: say so, with a way out
  (function () {
    var fast = /[?&]fast=1/.test(location.search), bits = [];
    if (App.MUTE) bits.push("sound off"); if (fast) bits.push("fast timers"); if (App.TEST_TODAY) bits.push("pretend date " + App.TEST_TODAY);
    if (!bits.length) return;
    var bar = document.createElement("div"), a = document.createElement("a");
    bar.className = "testbar"; bar.setAttribute("role", "status");
    bar.appendChild(document.createTextNode("Test mode: " + bits.join(", ") + ". "));
    a.href = location.pathname + location.hash; a.textContent = App.MUTE ? "Turn sound on" : "Normal mode";
    bar.appendChild(a); document.body.appendChild(bar);
  })();
  if (window.matchMedia) { var mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", App.applyTheme); }

  // reminders (Android alarms; the receiver builds "Day N · title" itself from this schedule)
  App.syncReminders = function () {
    if (!App.NA || !App.NA.setReminder) return;
    var s = App.S.set;
    if (App.NA.setSchedule) App.NA.setSchedule(s.start, JSON.stringify(C.days.map(function (d) { return App.strip(d.title) + " · " + (d.type === "O" ? "O-Day" : "W-Day"); })));
    App.NA.setReminder("study", !!s.remind.on, s.remind.h, s.remind.m);
    App.NA.setReminder("recall", !!s.recall.on, s.recall.h, s.recall.m);
  };

  // re-render Today after midnight / when coming back to the app
  var lastDay = App.dayRaw();
  function resumed() {
    if (App.dayRaw() !== lastDay) { lastDay = App.dayRaw(); if (App.cur && (App.cur.name === "today" || App.cur.name === "cards")) App.refresh(); }
    App.paintTabs();
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) resumed(); });
  window.appResume = resumed;

  function welcome() {
    var s = App.S.set;
    App.sheet(h("div", null,
      h("h2", null, "Bienvenue 👋"),
      h("p", null, "Your 140-day plan to pass the TCF Canada listening and speaking tests for C16. It works offline: every day's tasks, 1,108 audio cards in 🇫🇷 and 🇨🇦 voices, listening practice, and speaking practice with timers and recordings."),
      h("ul", { class: "small" },
        h("li", null, h("b", null, "Today"), ": the day's tasks. Tap a task to see what to do, then tick it when it's done."),
        h("li", null, h("b", null, "Cards"), ": each card comes back just before you'd forget it. Hear → say the meaning → flip → rate."),
        h("li", null, h("b", null, "Drills / Speak"), ": numbers, sound pairs, and practice for the 3 speaking tasks, including a full 12-minute test run."),
        h("li", null, h("b", null, "Journey"), ": your streak, practice-test scores, decisions, the guide and backups.")),
      h("p", { class: "small muted" }, "Day 1 = " + L.fmtDate(App.dateOf(1), true) + " (change in Journey → Settings). The microphone is only used when you tap record."),
      h("div", { class: "btns" },
        App.native ? App.btn("Daily reminder at 7:30", function () { s.remind.on = true; s.onboarded = true; App.save(); App.syncReminders(); App.closeSheet(); App.toast("Reminder on · change it in Settings"); }, "ghost", "bell") : null,
        App.btn("Let's go", function () { s.onboarded = true; App.save(); App.closeSheet(); }, "", "play"))),
      function () { s.onboarded = true; App.save(); });
  }

  // boot
  var start = decodeURIComponent((location.hash || "").replace(/^#\/?/, "")) || "today";
  var r = App.parse(start), R = App.routes[r.name];
  var root = R ? R.tab : "today";
  App.tab(root);
  if (R && start !== root) App.go(start);
  App.syncReminders();
  if (!App.S.set.onboarded && !App.TEST_TODAY) welcome();
  window.App.ready = true;
})();
