/* C16 CLB5 · app core: state, DOM helpers, audio, TTS, timer, recorder, sheet, router. Offline, no frameworks. */
(function () {
  "use strict";
  var C = window.COURSE, L = window.L;
  var App = window.App = { C: C, L: L, routes: {}, tools: {}, ui: { open: {} } };
  var Q = new URLSearchParams(location.search);
  App.MUTE = Q.has("mute");                 // browser tests: never play sound
  App.TEST_TODAY = Q.get("today");          // browser tests: pretend today is YYYY-MM-DD
  var NA = window.Android || null;
  App.native = !!NA; App.NA = NA;
  App.played = [];                          // clip log (lets tests check what would have played)
  function $(s, r) { return (r || document).querySelector(s); }
  App.$ = $;

  // ------------------------------------------------------------------ state (localStorage)
  var KEY = "c16clb5.v1";
  function defaults() {
    return {
      v: 1,
      set: { start: C.meta.start, theme: "auto", zoom: 1, ret: 0.87, p2cards: false, rate: 1, voice: "card", hv: "many",
        remind: { on: false, h: 7, m: 30 }, recall: { on: false, h: 21, m: 30 }, haptics: true, sounds: true, onboarded: false },
      days: {}, weeks: {}, cards: {}, custom: [], revlog: {}, drills: [], mocks: {}, speak: [], errors: [],
      gates: { g1: {}, g2: {} }, td: {}, exam: {}, used: { t1: [], t2: [], t3: [] }, breaker: {}, xp: 0, preply: {},
      studio: { g: {}, s: {}, r: { seen: {}, log: [] }, walk: { n: 0 } },
      cu: { skip: {}, hide: null } // catch-up card: skipped "day:row" keys + the date it was hidden
    };
  }
  function load() {
    var d = defaults();
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && s.v === 1 && s.set) {
        for (var k in d) if (!(k in s)) s[k] = d[k];
        for (var j in d.set) if (!(j in s.set)) s.set[j] = d.set[j];
        return s;
      }
    } catch (e) { console.error(e); }
    return d;
  }
  App.S = load();
  var saveT = null;
  App.save = function () { clearTimeout(saveT); saveT = setTimeout(App.saveNow, 250); };
  App.saveNow = function () {
    clearTimeout(saveT);
    try { localStorage.setItem(KEY, JSON.stringify(App.S)); } catch (e) { App.toast("Could not save progress (storage full?)"); }
  };
  document.addEventListener("visibilitychange", function () { if (document.hidden) App.saveNow(); });
  window.addEventListener("pagehide", App.saveNow);
  App.defaults = defaults;
  App.importState = function (obj) {
    if (!obj || obj.v !== 1 || !obj.set || !obj.days) throw new Error("This file is not a C16 CLB5 backup.");
    localStorage.setItem(KEY, JSON.stringify(obj)); App.S = load();
  };

  // ------------------------------------------------------------------ calendar
  App.today = function () { return App.TEST_TODAY ? L.parseISO(App.TEST_TODAY) : new Date(); };
  App.todayISO = function () { return L.iso(App.today()); };
  App.isoPlus = function (n) { return L.iso(L.addDays(App.today(), n)); };
  App.dayRaw = function () { return L.dayNumber(App.S.set.start, App.today()); };
  App.dayN = function () { return Math.min(140, Math.max(1, App.dayRaw())); };
  App.dateOf = function (n) { return L.dateOfDay(App.S.set.start, n); };
  App.fmt = function (n, y) { return L.fmtDate(App.dateOf(n), y); };
  App.day = function (n) { return C.days[n - 1]; };
  App.week = function (w) { return C.weeks[w - 1]; };

  // ------------------------------------------------------------------ progress
  App.ds = function (d) { return App.S.days[d] || (App.S.days[d] = { rows: {} }); };
  App.rs = function (d, rid) { var s = App.ds(d); return s.rows[rid] || (s.rows[rid] = { s: [], w: [] }); };
  App.tasks = function (d) { return App.day(d).rows.filter(function (r) { return r.id; }); };
  App.gatesDone = function (d) {
    var s = App.S.days[d]; if (!s) return 0;
    return App.tasks(d).filter(function (r) { return s.rows[r.id] && s.rows[r.id].gate; }).length;
  };
  App.dayStatus = function (d) {
    var s = App.S.days[d]; if (!s) return "none";
    var n = App.tasks(d).length, g = App.gatesDone(d);
    if (n && g >= n) return "full";
    if (s.em) return "min";
    return g ? "part" : "none";
  };
  App.streak = function () { return App.dayRaw() < 1 ? 0 : L.streak(App.dayStatus, App.dayN()); };
  App.addXP = function (n) { App.S.xp = (App.S.xp || 0) + n; App.save(); };
  App.level = function () {
    var x = App.S.xp || 0, lv = Math.floor(Math.sqrt(x / 40)) + 1, a = 40 * (lv - 1) * (lv - 1), b = 40 * lv * lv;
    return { lv: lv, pct: (x - a) / (b - a), xp: x, next: b };
  };
  // A tool screen reports back to the day task that launched it (?d=&rid=)
  App.rowResult = function (d, rid, res) {
    d = +d; if (!d || !rid || !App.day(d)) return;
    var r = App.rs(d, rid);
    if (res.w) for (var k in res.w) if (res.w[k] != null) r.w[k] = String(res.w[k]);
    if (res.gate && !r.gate) { r.gate = true; App.addXP(10); App.checkDayDone(d); }
    App.save();
  };
  App.checkDayDone = function (d) {
    var s = App.ds(d);
    if (App.dayStatus(d) === "full" && !s.celebrated) {
      s.celebrated = true; App.addXP(50); App.save();
      App.confetti(); App.sfx("done");
      App.toast("Day " + d + " complete · " + App.streak() + "-day streak 🔥", 3500);
    }
  };

  // ------------------------------------------------------------------ DOM helpers
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function h(tag, a) {
    var el = document.createElement(tag), i = 2;
    if (a == null) i = 2;
    else if (typeof a !== "object" || a.nodeType || Array.isArray(a)) i = 1;
    if (i === 2 && a) for (var k in a) {
      var v = a[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k === "text") el.textContent = v;
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "dataset") Object.assign(el.dataset, v);
      else if (k === "value" || k === "checked" || k === "disabled" || k === "selected") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  App.h = h; App.add = add;
  App.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  };
  App.md = function (s) { return String(s || "").replace(/\*([^*]+)\*/g, "<i>$1</i>"); };
  App.strip = function (s) { var d = document.createElement("div"); d.innerHTML = s || ""; return d.textContent.replace(/\s+/g, " ").trim(); };
  App.mmss = function (sec) { sec = Math.max(0, Math.round(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m + ":" + (s < 10 ? "0" : "") + s; };
  App.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  App.shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  App.pad3 = function (n) { return ("00" + n).slice(-3); };
  // pick a random index from n, avoiding the recently used ones stored in S.used[key]
  App.pickFresh = function (key, n, keep) {
    var used = App.S.used[key] || (App.S.used[key] = []), pool = [];
    for (var i = 0; i < n; i++) if (used.indexOf(i) < 0) pool.push(i);
    if (!pool.length) { used.length = 0; for (var j = 0; j < n; j++) pool.push(j); }
    var x = pool[Math.floor(Math.random() * pool.length)];
    used.push(x); while (used.length > (keep || Math.floor(n * 0.7))) used.shift();
    App.save(); return x;
  };

  // Material-style icons (24px paths)
  var ICONS = {
    today: "M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z",
    cards: "M11.99 18.54l-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z",
    ear: "M17 20c-.29 0-.56-.06-.76-.15-.71-.37-1.21-.88-1.71-2.38-.51-1.56-1.47-2.29-2.39-3-.79-.61-1.61-1.24-2.32-2.53C9.29 10.98 9 9.93 9 9c0-2.8 2.2-5 5-5s5 2.2 5 5h2c0-3.93-3.07-7-7-7S7 5.07 7 9c0 1.26.38 2.65 1.07 3.9.91 1.65 1.98 2.48 2.85 3.15.81.62 1.39 1.07 1.71 2.05.6 1.82 1.37 2.84 2.73 3.55.51.23 1.07.35 1.64.35 2.21 0 4-1.79 4-4h-2c0 1.1-.9 2-2 2zM7.64 2.64L6.22 1.22C4.23 3.21 3 5.96 3 9s1.23 5.79 3.22 7.78l1.41-1.41C6.01 13.74 5 11.49 5 9s1.01-4.74 2.64-6.36zM11.5 9c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5-1.12-2.5-2.5-2.5-2.5 1.12-2.5 2.5z",
    mic: "M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z",
    route: "M19 15.18V7c0-2.21-1.79-4-4-4s-4 1.79-4 4v10c0 1.1-.9 2-2 2s-2-.9-2-2V8.82C8.16 8.4 9 7.3 9 6c0-1.66-1.34-3-3-3S3 4.34 3 6c0 1.3.84 2.4 2 2.82V17c0 2.21 1.79 4 4 4s4-1.79 4-4V7c0-1.1.9-2 2-2s2 .9 2 2v8.18c-1.16.41-2 1.51-2 2.82 0 1.66 1.34 3 3 3s3-1.34 3-3c0-1.3-.84-2.4-2-2.82z",
    back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
    play: "M8 5v14l11-7z",
    pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
    stop: "M6 6h12v12H6z",
    check: "M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
    chev: "M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
    chevl: "M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z",
    settings: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z",
    timer: "M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42C16.07 4.74 14.12 4 12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z",
    plus: "M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z",
    minus: "M19 13H5v-2h14v2z",
    close: "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
    fire: "M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z",
    headphones: "M12 1c-4.97 0-9 4.03-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2c0-3.87 3.13-7 7-7s7 3.13 7 7v2h-4v8h3c1.66 0 3-1.34 3-3v-7c0-4.97-4.03-9-9-9z",
    book: "M21 5c-1.11-.35-2.33-.5-3.5-.5-1.95 0-4.05.4-5.5 1.5-1.45-1.1-3.55-1.5-5.5-1.5S2.45 4.9 1 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C3.1 20.45 5.05 20 6.5 20c1.95 0 4.05.4 5.5 1.5 1.35-.85 3.8-1.5 5.5-1.5 1.65 0 3.35.3 4.75 1.05.1.05.15.05.25.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-4.15.65-5.5 1.5V8c1.35-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z",
    link: "M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z",
    replay: "M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z",
    flag: "M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z",
    trophy: "M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z",
    share: "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z",
    search: "M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z",
    edit: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z",
    del: "M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z",
    shuffle: "M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z",
    bulb: "M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z",
    eye: "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z",
    bolt: "M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66.19-.34.05-.08.07-.12C8.48 10.94 10.42 7.54 13 3h1l-1 7h3.5c.49 0 .56.33.47.51l-.07.15C12.96 17.55 11 21 11 21z",
    vol: "M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
    next: "M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z",
    download: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
    upload: "M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z",
    bell: "M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z",
    moon: "M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-2.98 0-5.4-2.42-5.4-5.4 0-1.81.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z",
    school: "M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z",
    grid: "M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z",
    chat: "M21 6h-2v9H6v2c0 .55.45 1 1 1h11l4 4V7c0-.55-.45-1-1-1zm-4 6V3c0-.55-.45-1-1-1H3c-.55 0-1 .45-1 1v14l4-4h10c.55 0 1-.45 1-1z",
    hash: "M20 10V8h-4V4h-2v4h-4V4H8v4H4v2h4v4H4v2h4v4h2v-4h4v4h2v-4h4v-2h-4v-4h4zm-6 4h-4v-4h4v4z",
    warn: "M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z",
    info: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z",
    star: "M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z",
    copy: "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z",
    list: "M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z",
    gauge: "M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zm-9.79 6.84a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z",
    target: "M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10 10-4.49 10-10S17.51 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm3-8c0 1.66-1.34 3-3 3s-3-1.34-3-3 1.34-3 3-3 3 1.34 3 3z",
    walk: "M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7"
  };
  App.ic = function (n, cls) {
    var t = document.createElement("template");
    t.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : "") + '><path d="' + (ICONS[n] || ICONS.info) + '"/></svg>';
    return t.content.firstChild;
  };
  App.iconBtn = function (ic, label, fn) { return h("button", { class: "icon-btn", "aria-label": label, title: label, onclick: fn }, App.ic(ic)); };
  App.btn = function (label, fn, cls, ic) { return h("button", { class: "btn" + (cls ? " " + cls : ""), onclick: fn }, ic ? App.ic(ic) : null, label); };
  App.li = function (ic, title, sub, fn, color) {
    return h("button", { class: "li", onclick: fn },
      h("span", { class: "ic", style: color ? { background: "color-mix(in srgb, " + color + " 16%, transparent)", color: color } : null }, App.ic(ic)),
      h("span", { class: "grow" }, h("div", { class: "t", html: title }), sub ? h("div", { class: "s", html: sub }) : null),
      h("span", { class: "chev" }, App.ic("chev")));
  };
  App.TAGS = { k: ["Cards", "var(--k)"], s: ["Practice", "var(--s)"], a: ["Listen", "var(--a)"], b: ["Grammar", "var(--b)"], st: ["Story", "var(--st)"], p: ["Tutor lesson", "var(--p)"], c: ["Check", "var(--c)"] };
  App.slotTitle = function (s) { return String(s || "").replace(/^(SOLO CHECK|ANKI|AUDIO|BOOK|GRAMMAR|STORY|PREPLY):\s*/, ""); };

  // ------------------------------------------------------------------ feedback: toast, haptics, sound effects, confetti
  var toastT;
  App.toast = function (msg, ms) {
    var t = $("#toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("on"); }, ms || 2200);
  };
  App.buzz = function (p) {
    if (!App.S.set.haptics) return;
    try {
      if (NA && NA.vibrate) NA.vibrate(String(Array.isArray(p) ? p.join(",") : (p || 15)));
      else if (navigator.vibrate) navigator.vibrate(p || 15);
    } catch (e) { /* no haptics */ }
  };
  var actx = null;
  App.sfx = function (kind) {
    if (App.MUTE || !App.S.set.sounds) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var notes = { ok: [[660, 0, .09], [880, .09, .12]], bad: [[196, 0, .2]], done: [[523, 0, .12], [659, .12, .12], [784, .24, .25]] }[kind] || [];
      var t0 = actx.currentTime;
      notes.forEach(function (n) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = kind === "bad" ? "triangle" : "sine"; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t0 + n[1]);
        g.gain.exponentialRampToValueAtTime(0.14, t0 + n[1] + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + n[2]);
        o.connect(g); g.connect(actx.destination); o.start(t0 + n[1]); o.stop(t0 + n[1] + n[2] + 0.03);
      });
    } catch (e) { /* no audio context */ }
  };
  App.confetti = function () {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var c = $("#confetti"), x = c.getContext("2d"), dpr = window.devicePixelRatio || 1;
    var W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
    var cols = ["#1f4e8c", "#f2a93b", "#24946a", "#d24b45", "#7357d1", "#2b74d8", "#c84f8a"], P = [];
    for (var i = 0; i < 150; i++) P.push({ x: W / 2 + (Math.random() - .5) * W * .4, y: H * .4, vx: (Math.random() - .5) * 18 * dpr, vy: (-Math.random() * 20 - 6) * dpr, s: (6 + Math.random() * 6) * dpr, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length] });
    var t0 = performance.now();
    (function f(t) {
      var k = (t - t0) / 1000; x.clearRect(0, 0, W, H);
      P.forEach(function (p) {
        p.vy += 0.65 * dpr; p.x += p.vx; p.y += p.vy; p.vx *= 0.985; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.globalAlpha = Math.max(0, 1 - k / 2.4); x.fillStyle = p.c;
        x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore();
      });
      if (k < 2.4) requestAnimationFrame(f); else x.clearRect(0, 0, W, H);
    })(t0);
  };

  // ------------------------------------------------------------------ device bridge (Android) with web fallbacks
  var awake = 0, wl = null;
  App.keepAwake = function (on) {
    awake = Math.max(0, awake + (on ? 1 : -1));
    var want = awake > 0;
    if (NA && NA.keepAwake) { NA.keepAwake(want); return; }
    try {
      if (want && !wl && navigator.wakeLock) navigator.wakeLock.request("screen").then(function (l) { wl = l; }).catch(function () {});
      if (!want && wl) { wl.release(); wl = null; }
    } catch (e) { /* optional */ }
  };
  App.open = function (url) { if (NA && NA.openUrl) NA.openUrl(url); else window.open(url, "_blank", "noopener"); };
  App.copy = function (text, label) {
    var ok = function () { App.toast((label || "Copied") + " ✓"); App.buzz(10); };
    if (NA && NA.copy) { NA.copy(text); ok(); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function () { App.toast("Copy failed"); });
    else App.toast("Copy not available");
  };
  // cb(ok): on the phone, the system save dialog reports back through App._saved (cancel → false)
  App.saveText = function (name, text, mime, cb) {
    if (NA && NA.saveText) { App._saveCb = cb || null; NA.saveText(name, text, mime || "application/json"); return; }
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: mime || "application/json" })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    if (cb) setTimeout(function () { cb(true); }, 0);
  };
  App._saved = function (ok) { var f = App._saveCb; App._saveCb = null; if (f) f(!!ok); };
  // Full-progress backup file; the weekly reminder on Today counts from S.lastBackup
  App.backupNow = function (after) {
    App.saveNow();
    App.saveText("C16-CLB5-backup-" + App.todayISO() + ".json", JSON.stringify(App.S), "application/json", function (ok) {
      if (ok) { App.S.lastBackup = App.todayISO(); App.S.bkUntil = null; App.saveNow(); }
      if (after) after(ok);
    });
  };
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
    var href = a.getAttribute("href");
    if (/^https?:/i.test(href)) { e.preventDefault(); App.open(href); }
    else if (href.charAt(0) === "#") { e.preventDefault(); if (a.dataset.go) App.go(a.dataset.go); }
  });

  // ------------------------------------------------------------------ audio: one element for every clip + blob takes
  var au = new Audio(); au.preload = "auto";
  var cur = null, ttsCur = null;
  function finish(ok) {
    var c = cur; cur = null; if (!c) return;
    clearTimeout(c.t); if (c.btn) c.btn.classList.remove("playing"); c.res(ok);
  }
  App.play = function (file, btn, rate) {
    App.stopAudio();
    return new Promise(function (res) {
      cur = { btn: btn || null, res: res, t: null };
      if (btn) btn.classList.add("playing");
      App.played.push(file);
      if (App.MUTE) { cur.t = setTimeout(function () { finish(true); }, 300); return; }
      au.onended = function () { finish(true); };
      au.onerror = function () { App.toast("Audio not found"); finish(false); };
      au.src = /^(blob:|data:)/.test(file) ? file : "audio/" + file;
      au.defaultPlaybackRate = au.playbackRate = rate || App.S.set.rate || 1;
      var p = au.play();
      if (p && p.catch) p.catch(function (e) { if (!e || e.name !== "AbortError") finish(false); });
    });
  };
  App.audioBusy = function () { return !!cur || !!ttsCur; };   // sync waits for silence before re-drawing a screen
  App.stopHooks = [];                       // other players (Story Studio, Radio C16 tracks) stop with everything else
  App.stopAudio = function () {
    try { au.pause(); } catch (e) { /* idle */ }
    App.stopHooks.forEach(function (f) { try { f(); } catch (e) { /* idle */ } });
    if (ttsCur) { var t = ttsCur; ttsCur = null; if (NA && NA.ttsStop) NA.ttsStop(); else if (window.speechSynthesis) speechSynthesis.cancel(); t(); }
    finish(false);
  };
  App.playSeq = function (files, btn, gap) {
    var i = 0;
    function next() {
      if (i >= files.length) return Promise.resolve(true);
      return App.play(files[i++], btn).then(function (ok) {
        if (!ok) return false;
        if (btn) btn.classList.add("playing");
        return App.sleep(gap || 300).then(function () { if (btn) btn.classList.remove("playing"); return next(); });
      });
    }
    return next();
  };
  App.playBtn = function (file, cls, label) {
    var b = h("button", { class: "play" + (cls ? " " + cls : ""), "aria-label": label || "Play", title: label || "Play" }, App.ic("play"));
    b.addEventListener("click", function (e) {
      e.stopPropagation();
      if (b.classList.contains("playing")) { App.stopAudio(); return; }
      if (typeof file === "function") file(b); else App.play(file, b);
    });
    return b;
  };
  // Text-to-speech for your own cards (Android engine, or the browser's)
  var ttsSeq = 0, ttsWait = {};
  App._ttsDone = function (id) { var f = ttsWait[id]; delete ttsWait[id]; if (f) f(); };
  App.say = function (text, lang, btn) {
    App.stopAudio();
    return new Promise(function (res) {
      var settled = false;
      function done() { if (settled) return; settled = true; if (ttsCur === done) ttsCur = null; if (btn) btn.classList.remove("playing"); res(true); }
      if (btn) btn.classList.add("playing");
      App.played.push("tts:" + text);
      if (App.MUTE) { setTimeout(done, 300); return; }
      ttsCur = done;
      if (NA && NA.tts) {
        var id = "t" + (++ttsSeq); ttsWait[id] = done;
        NA.tts(id, text, lang || "fr-FR", String(App.S.set.rate || 1));
        setTimeout(function () { if (ttsWait[id]) App._ttsDone(id); }, 20000);
        return;
      }
      if (window.speechSynthesis) {
        var u = new SpeechSynthesisUtterance(text); u.lang = lang || "fr-FR"; u.rate = App.S.set.rate || 1;
        u.onend = done; u.onerror = done; speechSynthesis.cancel(); speechSynthesis.speak(u); return;
      }
      App.toast("No text-to-speech voice on this device"); done();
    });
  };
  // cards: card.v is the voice the book assigned (fr / ca); custom cards (u) use TTS
  App.cardFile = function (card, v) { return "c/" + card.id + (v === "ca" ? "c" : "f") + ".aac"; };
  App.playCard = function (card, btn, only) {
    var pref = App.S.set.voice, first = only || (pref === "fr" || pref === "ca" ? pref : (card.v || "fr"));
    var seq = [first]; if (!only && pref === "both") seq.push(first === "fr" ? "ca" : "fr");
    if (card.u) return App.say(card.fr, first === "ca" ? "fr-CA" : "fr-FR", btn);
    return App.playSeq(seq.map(function (v) { return App.cardFile(card, v); }), btn, 350);
  };

  // ------------------------------------------------------------------ global countdown timer (pill at the top)
  var T = App.timer = { on: false, hidden: false };
  function pill() {
    var p = $("#timerPill"); p.classList.remove("done"); p.innerHTML = "";
    if (!T.on || T.hidden) { p.hidden = true; return; }
    p.hidden = false;
    add(p, [h("span", { class: "lbl" }, T.label), h("span", { class: "t mono" }, App.mmss(Math.ceil(T.left))),
      h("button", { "aria-label": T.paused ? "Resume" : "Pause", onclick: function () { T.pause(); } }, App.ic(T.paused ? "play" : "pause")),
      h("button", { "aria-label": "Stop timer", onclick: function () { T.stop(); } }, App.ic("close"))]);
  }
  function tick() {
    if (!T.on || T.paused) return;
    T.left = Math.max(0, (T.end - Date.now()) / 1000);
    var el = $("#timerPill .t"); if (el) el.textContent = App.mmss(Math.ceil(T.left));
    if (T.onTick) T.onTick(T.left, T.total);
    if (T.left <= 0) { var cb = T.onDone; T.finish(); if (cb) cb(); }
  }
  function alarm(on) {
    if (!NA) return;
    if (on && NA.timerAlarm) NA.timerAlarm(String(Math.round(T.end)), T.label);
    if (!on && NA.cancelTimerAlarm) NA.cancelTimerAlarm();
  }
  T.start = function (secs, label, o) {
    o = o || {};
    if (T.on) T.stop(true);
    T.on = true; T.paused = false; T.total = secs; T.left = secs; T.end = Date.now() + secs * 1000;
    T.label = label || "Timer"; T.onDone = o.onDone || null; T.onTick = o.onTick || null; T.hidden = !!o.hidePill; T.keep = !!o.keep;
    App.keepAwake(true); alarm(true);
    T.iv = setInterval(tick, 250); pill(); tick();
  };
  T.finish = function () {
    clearInterval(T.iv); T.on = false; App.keepAwake(false); alarm(false);
    App.buzz([250, 120, 250, 120, 400]); App.sfx("done");
    var p = $("#timerPill");
    if (!T.hidden) {
      p.innerHTML = ""; p.hidden = false; p.classList.add("done");
      add(p, [h("span", null, "✓ " + T.label + " · time"), h("button", { "aria-label": "Dismiss", onclick: function () { p.hidden = true; } }, App.ic("close"))]);
      setTimeout(function () { if (!T.on) p.hidden = true; }, 8000);
    }
    T.onTick = T.onDone = null;
  };
  T.pause = function () {
    if (!T.on) return;
    if (T.paused) { T.paused = false; T.end = Date.now() + T.left * 1000; alarm(true); }
    else { T.left = Math.max(0, (T.end - Date.now()) / 1000); T.paused = true; alarm(false); }
    pill(); if (T.onTick) T.onTick(T.left, T.total);
  };
  T.stop = function (silent) {
    if (T.on) { clearInterval(T.iv); T.on = false; App.keepAwake(false); alarm(false); }
    T.onTick = T.onDone = null; T.paused = false;
    $("#timerPill").hidden = true;
    if (!silent) App.buzz(10);
  };
  T.detach = function () { T.onTick = null; if (!T.keep) T.onDone = null; T.hidden = false; if (T.on) pill(); };
  T.addTime = function (secs) { if (!T.on) return; T.end += secs * 1000; T.left += secs; T.total += secs; if (!T.paused) alarm(true); tick(); };

  // ------------------------------------------------------------------ recordings: MediaRecorder + RMS envelope + IndexedDB
  var dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (res, rej) {
      var r = indexedDB.open("c16clb5", 1);
      r.onupgradeneeded = function () { var s = r.result.createObjectStore("rec", { keyPath: "id" }); s.createIndex("name", "name"); s.createIndex("d", "d"); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction("rec", mode), out = fn(t.objectStore("rec"));
        t.oncomplete = function () { res(out && "result" in out ? out.result : undefined); };
        t.onerror = function () { rej(t.error); };
      });
    });
  }
  App.recs = {
    put: function (r) { return tx("readwrite", function (s) { s.put(r); }); },
    del: function (id) { return tx("readwrite", function (s) { s.delete(id); }); },
    all: function () { return tx("readonly", function (s) { return s.getAll(); }); },
    byName: function (n) { return tx("readonly", function (s) { return s.index("name").getAll(n); }); }
  };
  var R = App.rec = { on: false, cur: null };
  R.start = function (onLevel) {
    if (R.on) return Promise.reject(new Error("Already recording"));
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error("No microphone access in this view"));
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }).then(function (stream) {
      var mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].filter(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m); })[0] || "";
      var mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [];
      mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      var ctx = new (window.AudioContext || window.webkitAudioContext)(), an = ctx.createAnalyser();
      an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
      var buf = new Float32Array(an.fftSize), levels = [], t0 = Date.now();
      var iv = setInterval(function () {
        an.getFloatTimeDomainData(buf); var s = 0; for (var i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        var rms = Math.sqrt(s / buf.length); levels.push(rms); if (onLevel) onLevel(rms, Date.now() - t0);
      }, 50);
      mr.start(250);
      R.cur = { stream: stream, mr: mr, chunks: chunks, ctx: ctx, iv: iv, levels: levels, t0: t0, mime: mr.mimeType || mime };
      R.on = true; App.keepAwake(true);
    });
  };
  function teardown(c) {
    clearInterval(c.iv); c.stream.getTracks().forEach(function (t) { t.stop(); });
    try { c.ctx.close(); } catch (e) { /* closed */ }
    R.on = false; R.cur = null; App.keepAwake(false);
  }
  R.stop = function () {
    return new Promise(function (res) {
      var c = R.cur; if (!c) { res(null); return; }
      c.mr.onstop = function () {
        teardown(c);
        var blob = new Blob(c.chunks, { type: (c.mime || "audio/webm").split(";")[0] });
        res({ blob: blob, ms: Date.now() - c.t0, levels: c.levels, mime: blob.type });
      };
      c.mr.stop();
    });
  };
  R.cancel = function () { var c = R.cur; if (!c) return; c.mr.onstop = function () { teardown(c); }; try { c.mr.stop(); } catch (e) { teardown(c); } };
  App.pauseStats = function (lv) {
    if (!lv || lv.length < 10) return { count: 0, longest: 0 };
    var s = lv.slice().sort(function (a, b) { return a - b; }), lo = s[Math.floor(s.length * 0.1)], hi = s[Math.floor(s.length * 0.95)];
    var thr = Math.max(0.006, lo + (hi - lo) * 0.18), p = L.pauses(lv, 50, thr, 3000);
    return { count: p.count, longest: Math.round(p.longest / 100) / 10 };
  };
  function ext(m) { return /mp4|aac|m4a/.test(m) ? ".m4a" : /ogg/.test(m) ? ".ogg" : ".webm"; }
  App.shareRec = function (rec) {
    var name = rec.name + ext(rec.mime || "");
    if (NA && NA.shareFile) {
      var fr = new FileReader();
      fr.onload = function () { NA.shareFile(String(fr.result).split(",")[1], name, rec.mime || "audio/webm"); };
      fr.readAsDataURL(rec.blob); return;
    }
    var a = document.createElement("a"); a.href = URL.createObjectURL(rec.blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  App.recName = function (d, tag) { return "D" + App.pad3(d) + "_" + tag; };
  App.takeRow = function (rec, label, onDel) {
    var url = null, b = App.playBtn(function (btn) { if (!url) url = URL.createObjectURL(rec.blob); App.play(url, btn, 1); }, "", "Play take");
    var pz = rec.pauses || { count: 0 };
    return h("div", { class: "take" }, b,
      h("div", { class: "grow" }, h("div", { class: "t", style: { fontWeight: 700 } }, label || rec.name),
        h("div", { class: "small muted" }, App.mmss(rec.ms / 1000) + " · pauses > 3 s: " + pz.count + (pz.longest ? " (longest " + pz.longest + " s)" : "") + " · " + new Date(rec.created).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }))),
      App.iconBtn("share", "Share / save take", function () { App.shareRec(rec); }),
      onDel ? App.iconBtn("del", "Delete take", function () {
        App.confirm("Delete this take?", "<b>" + App.esc(rec.name) + "</b> is removed from the app. This cannot be undone.", "Delete", true).then(function (y) {
          if (y) App.recs.del(rec.id).then(onDel);
        });
      }) : null);
  };
  // Recorder widget used across the app. o = {name, d, kind, maxSec, onSaved(rec), onStart(), note}
  App.recUI = function (o) {
    var bar = h("div"), clock = h("div", { class: "clock small mono" }, "0:00"), info = h("div", { class: "small muted" }, o.note || "Tap the red button to record · tap again to stop");
    var btn = h("button", { class: "recbtn", "aria-label": "Record" }, App.ic("mic")), takes = h("div", { style: { marginTop: "6px" } });
    var wrap = h("div", { class: "rec" }, h("div", { class: "row", style: { justifyContent: "center", gap: "20px" } }, btn, clock), h("div", { class: "meter" }, bar), info, takes);
    var started = 0, iv = null;
    function setBtn(on) { btn.classList.toggle("on", on); btn.innerHTML = ""; btn.appendChild(App.ic(on ? "stop" : "mic")); }
    function start() {
      App.stopAudio();
      return R.start(function (lv) { bar.style.width = Math.min(100, Math.sqrt(lv) * 260) + "%"; }).then(function () {
        setBtn(true); started = Date.now(); info.textContent = "Recording… tap to stop"; App.buzz(20);
        iv = setInterval(function () { var s = (Date.now() - started) / 1000; clock.textContent = App.mmss(s); if (o.maxSec && s >= o.maxSec) stop(); }, 200);
        if (o.onStart) o.onStart();
      }).catch(function (e) { App.toast("Microphone: " + (e && e.message ? e.message : "not available")); });
    }
    function stop() {
      clearInterval(iv);
      return R.stop().then(function (r) {
        setBtn(false); bar.style.width = "0";
        if (!r) return null;
        var pz = App.pauseStats(r.levels), d = o.d || App.dayN();
        var rec = { id: o.name + "_" + Date.now(), name: o.name, d: d, kind: o.kind || "memo", ms: r.ms, created: new Date().toISOString(), blob: r.blob, mime: r.mime, pauses: pz };
        return App.recs.put(rec).then(function () {
          info.textContent = "Saved " + rec.name + " · " + App.mmss(r.ms / 1000) + " · pauses > 3 s: " + pz.count;
          App.addXP(5); App.buzz(15); refresh();
          if (o.onSaved) o.onSaved(rec);
          return rec;
        });
      });
    }
    btn.onclick = function () { if (R.on) stop(); else start(); };
    function refresh() {
      App.recs.byName(o.name).then(function (list) {
        takes.innerHTML = "";
        list.sort(function (a, b) { return a.created < b.created ? -1 : 1; }).forEach(function (r, i) { takes.appendChild(App.takeRow(r, (o.name) + " · take " + (i + 1), refresh)); });
      }).catch(function () { /* no IndexedDB */ });
    }
    refresh();
    App.onLeave(function () { clearInterval(iv); if (R.on) R.cancel(); });
    wrap.start = start; wrap.stop = stop; wrap.refresh = refresh;
    return wrap;
  };

  // ------------------------------------------------------------------ bottom sheet + confirm
  App.sheet = function (content, onClose) {
    var s = $("#sheet"); s.innerHTML = "";
    s.appendChild(h("div", { class: "panel", onclick: function (e) { e.stopPropagation(); } }, h("div", { class: "grab" }), content));
    s.hidden = false; s.onclick = function () { App.closeSheet(); };
    App._sheetClose = onClose || null;
  };
  App.closeSheet = function () {
    var s = $("#sheet"); if (s.hidden) return false;
    s.hidden = true; s.innerHTML = "";
    var f = App._sheetClose; App._sheetClose = null; if (f) f();
    return true;
  };
  App.confirm = function (title, msg, ok, danger) {
    return new Promise(function (res) {
      var answered = false;
      function done(v) { if (answered) return; answered = true; App._sheetClose = null; App.closeSheet(); res(v); }
      App.sheet(h("div", null, h("h2", null, title), msg ? h("p", { class: "muted", html: msg }) : null,
        h("div", { class: "btns" }, h("button", { class: "btn ghost", onclick: function () { done(false); } }, "Cancel"),
          h("button", { class: "btn" + (danger ? " bad" : ""), onclick: function () { done(true); } }, ok || "OK"))), function () { done(false); });
    });
  };
  // Record-a-memo sheet (replaces Voice Memos)
  App.memoSheet = function (name, d, kind) {
    var ui = App.recUI({ name: name, d: d, kind: kind || "memo" });
    App.sheet(h("div", null, h("h2", null, "Record " + name), h("p", { class: "small muted" }, "Saved inside the app (Journey → Recordings). Share any take with the share button."), ui),
      function () { if (R.on) R.cancel(); });
  };

  // ------------------------------------------------------------------ router (in-app back stack, hash mirrors the path)
  var stack = [], leaving = [];
  App.onLeave = function (f) { leaving.push(f); };
  App.route = function (name, tab, fn) { App.routes[name] = { tab: tab, fn: fn }; };
  function parse(p) {
    var q = {}, i = p.indexOf("?"), path = i >= 0 ? p.slice(0, i) : p;
    if (i >= 0) new URLSearchParams(p.slice(i + 1)).forEach(function (v, k) { q[k] = v; });
    var parts = path.split("/").filter(Boolean);
    return { name: parts[0] || "today", args: parts.slice(1), q: q, path: p };
  }
  App.parse = parse;
  App.go = function (p, replace) {
    var v = $("#view");
    if (stack.length) stack[stack.length - 1].y = v.scrollTop;
    if (replace && stack.length) stack[stack.length - 1] = { p: p, y: 0 }; else stack.push({ p: p, y: 0 });
    show(0);
  };
  App.back = function () {
    if (App.closeSheet()) return true;
    if (stack.length > 1) { stack.pop(); show(stack[stack.length - 1].y); return true; }
    if (stack.length && parse(stack[0].p).name !== "today") { App.tab("today"); return true; }
    return false;
  };
  App.tab = function (name) { stack = []; App.go(name); };
  App.refresh = function () { show($("#view").scrollTop); };
  App.depth = function () { return stack.length; };
  App.rootPath = function () { return stack.length ? stack[0].p : ""; };   // the section you came in through (sidebar highlight)
  function show(y) {
    leaving.splice(0).forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
    App.stopAudio(); T.detach(); App.closeSheet();
    var e = stack[stack.length - 1], r = parse(e.p), Rt = App.routes[r.name];
    if (!Rt) { r = parse("today"); Rt = App.routes.today; }
    App.cur = r;
    var v = $("#view"); v.innerHTML = ""; $("#topRight").innerHTML = "";
    App.title("C16 CLB5");
    var scr = h("div", { class: "screen" }); v.appendChild(scr);
    try { Rt.fn(scr, r.args, r.q); }
    catch (err) { console.error(err); scr.appendChild(h("div", { class: "box warn" }, "This screen hit an error: " + err.message)); }
    App.a11y(scr);
    try { App.glossify(scr); } catch (gx) { console.error(gx); }
    $("#backBtn").hidden = stack.length < 2;
    App.curTab = Rt.tab; if (App.paintTabs) App.paintTabs();
    try { history.replaceState(null, "", location.pathname + location.search + "#" + e.p); } catch (x) { /* file: */ }
    requestAnimationFrame(function () { v.scrollTop = y || 0; });
  }
  // accessibility pass after every render: names for icon-only switches/checks, on/off state, French marked as French
  App.a11y = function (root) {
    Array.prototype.forEach.call(root.querySelectorAll("button.tog, button.mini-check, button.check"), function (b) {
      if (!b.getAttribute("aria-label")) {
        var host = b.closest(".switch, .field, .cardline, .step, li, .row"), lab = host && host.querySelector("b, span, .t");
        b.setAttribute("aria-label", b.classList.contains("tog") ? ((lab && lab.textContent.trim()) || "On / off") : "Done");
      }
      b.setAttribute("aria-pressed", b.classList.contains("on"));
    });
    Array.prototype.forEach.call(root.querySelectorAll(".fr:not([lang])"), function (e) { e.setAttribute("lang", "fr"); });
  };
  // tap-to-explain: the first use of each course term on a screen gets a dotted underline; tap / Enter shows a one-line plain note
  var GL_SKIP = "button, a, input, textarea, select, label, summary, code, pre, script, style, svg, [lang=fr], .fr, .gterm, .nogl, [contenteditable]";
  App.glossify = function (root) {
    if (!L.glossFind || !root) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentNode;
      return n.nodeValue && n.nodeValue.length > 2 && p && p.closest && !p.closest(GL_SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    } }), nodes = [], n, seen = {};
    while ((n = w.nextNode()) && nodes.length < 6000) nodes.push(n);
    nodes.forEach(function (tn) {
      var s = tn.nodeValue, hits = L.glossFind(s, seen), last = 0;
      if (!hits.length) return;
      var frag = document.createDocumentFragment();
      hits.forEach(function (g) {
        if (g.i > last) frag.appendChild(document.createTextNode(s.slice(last, g.i)));
        frag.appendChild(h("span", { class: "gterm", tabindex: "0", role: "button", "data-gl": String(g.entry), title: g.text, "aria-label": g.term + ": explain" }, g.term));
        last = g.i + g.len;
      });
      if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
      tn.parentNode.replaceChild(frag, tn);
    });
  };
  function glossShow(el) { var g = L.GLOSS[+el.getAttribute("data-gl")]; if (g) App.toast(el.textContent + ": " + g[1], 7000); }
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest && e.target.closest(".gterm");
    if (el) { e.preventDefault(); e.stopPropagation(); glossShow(el); }
  }, true);
  document.addEventListener("keydown", function (e) {
    var el = e.target && e.target.classList && e.target.classList.contains("gterm") ? e.target : null;
    if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); glossShow(el); }
  }, true);
  if (window.MutationObserver) new MutationObserver(function (ms) {
    ms.forEach(function (m) { var t = m.target; if (t.tagName === "BUTTON" && t.hasAttribute("aria-pressed")) t.setAttribute("aria-pressed", t.classList.contains("on")); });
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class"] });
  App.title = function (t) { $("#topTitle").textContent = t; document.title = t; };
  App.topRight = function () { var r = $("#topRight"); for (var i = 0; i < arguments.length; i++) add(r, arguments[i]); };
  App.qs = function (o) { var u = new URLSearchParams(); for (var k in o) if (o[k] != null && o[k] !== "") u.set(k, o[k]); var s = u.toString(); return s ? "?" + s : ""; };
  window.appBack = function () { try { return App.back(); } catch (e) { return false; } }; // called by the Android back button
})();
