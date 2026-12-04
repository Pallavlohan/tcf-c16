/* C16 CLB5 · progress sync with your own Mac (app/sync_server.py). Same Wi-Fi only: no cloud, no account.
   Every second each device asks the Mac "anything new since revision N?". If yes it merges (L.merge3:
   base = the last copy both sides agreed on) and uploads the result; if the Mac refuses because someone
   else uploaded first, it merges again and retries. Text size stays per device. Recordings stay put. */
(function (root, factory) {
  var node = typeof module === "object" && module.exports;
  var mod = factory(node ? require("./lib.js") : root.L);
  if (node) module.exports = mod; else root.Sync = mod;
})(this, function (L) {
  "use strict";
  function clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  // what travels between devices: everything except per-device settings
  function wire(s) { var w = clone(s); if (w && w.set) delete w.set.zoom; return w; }
  function hasProgress(s) {
    s = s || {};
    function n(o) { return o ? Object.keys(o).length : 0; }
    return !!(n(s.cards) || n(s.days) || n(s.revlog) || (s.xp || 0) > 0 || (s.drills || []).length || (s.speak || []).length || n(s.mocks));
  }
  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function fail(r) { var e = new Error(r.code === 401 ? "wrong pairing code" : "the Mac answered " + r.code); e.code = r.code; return e; }

  // o: { req(method, path, body) -> Promise<{code, data}>, getLocal(), setLocal(state), cfg, saveCfg(), defaults(), device }
  // cfg keeps: rev (Mac revision we last agreed on), base (that agreed copy), pending ({id, state} of an upload in flight)
  function Engine(o) {
    var c = o.cfg;
    function push(state, depth) {
      var id = uid();
      c.pending = { id: id, state: clone(state) }; o.saveCfg();
      return o.req("PUT", "/api/state", { base: c.rev || 0, state: state, id: id, device: o.device }).then(function (r) {
        if (r.code === 200) { c.rev = r.data.rev; c.base = c.pending.state; c.pending = null; o.saveCfg(); return { up: true }; }
        if (r.code === 409) { c.pending = null; return absorb(r.data, depth + 1); }   // someone uploaded first: merge with theirs, retry
        throw fail(r);
      });
    }
    function absorb(snap, depth) {
      if (depth > 4) throw new Error("busy · trying again");
      if (!snap || snap.state == null) { c.rev = snap ? snap.rev : 0; return push(wire(o.getLocal()), depth); }   // the Mac is empty: this copy is the first
      if (c.pending && (snap.ids || []).indexOf(c.pending.id) >= 0) c.base = c.pending.state;   // our upload landed, only the reply got lost
      c.pending = null;
      var local = wire(o.getLocal()), remote = snap.state, merged;
      if (c.base) merged = L.merge3(c.base, local, remote);
      else merged = hasProgress(local) ? L.merge3(wire(o.defaults()), local, remote) : clone(remote);   // first pairing
      var down = L.stable(merged) !== L.stable(local);
      if (down) o.setLocal(merged);            // saved before the new base is, so a crash can never undo the other device's work
      c.rev = snap.rev; c.base = clone(remote); o.saveCfg();
      var res = L.stable(merged) !== L.stable(remote) ? push(merged, depth) : Promise.resolve({});
      return res.then(function (x) { x = x || {}; x.down = x.down || down; x.from = x.from || snap.device; return x; });
    }
    return {
      step: function () {
        var q = c.base && c.rev != null ? "?rev=" + c.rev : "";
        return o.req("GET", "/api/state" + q).then(function (r) {
          if (r.code === 204) {   // nothing new on the Mac: upload ours if it changed
            var local = wire(o.getLocal());
            return L.stable(local) !== L.stable(c.base) ? push(local, 0) : {};
          }
          if (r.code === 200) return absorb(r.data, 0);
          throw fail(r);
        });
      }
    };
  }
  return { Engine: Engine, wire: wire, hasProgress: hasProgress };
});

// ------------------------------------------------------------------ app wiring (browser / Android WebView only)
(function () {
  "use strict";
  if (typeof window === "undefined" || !window.App || !window.Sync) return;
  var App = window.App, L = window.L, h = App.h, NA = App.NA, CK = "c16clb5.sync";
  var cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(CK) || "{}") || {}; } catch (e) { cfg = {}; }
  function saveCfg() { try { localStorage.setItem(CK, JSON.stringify(cfg)); } catch (e) { App.toast("Could not save sync settings"); } }
  var st = App.sync = { cfg: cfg, last: 0, err: "", fails: 0, busy: false, stale: false, pair: null, paints: [] };
  // the online copy (https, e.g. github.io) can't reach a Mac on the home Wi-Fi: it keeps its own progress
  var hosted = !App.native && location.protocol === "https:" && !/^(localhost|127\.0\.0\.1|\[::1\]|[\d.]+|.*\.local)$/.test(location.hostname);
  var canNative = !!(NA && NA.http), canSync = !hosted && (canNative || !App.native);
  var device = App.native ? "phone" : (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? "Mac browser" : "browser");

  // ---- HTTP: fetch in a browser; in the Android app through the native bridge (the app page is https, the Mac is plain http)
  var calls = {}, seq = 0;
  App._httpDone = function (id, code, text) {
    var f = calls[id]; if (!f) return; delete calls[id]; f(code, text);
  };
  function parse(code, text) { var d = null; try { d = text ? JSON.parse(text) : null; } catch (e) { d = null; } return { code: code, data: d }; }
  function req(method, path, body, url, token) {
    url = (url || cfg.url) + path; token = token || cfg.token || "";
    var payload = body ? JSON.stringify(body) : "";
    return new Promise(function (res, rej) {
      var done = false, t = setTimeout(function () { finish(0, ""); }, 8000);
      function finish(code, text) {
        if (done) return; done = true; clearTimeout(t);
        if (!code) rej(new Error("can't reach the Mac")); else res(parse(code, text));
      }
      if (canNative) {
        var id = "h" + (++seq); calls[id] = finish;
        try { NA.http(id, method, url, token, payload); } catch (e) { delete calls[id]; finish(0, ""); }
        return;
      }
      var ctl = window.AbortController ? new AbortController() : null;
      fetch(url, { method: method, headers: { "X-C16-Token": token, "Content-Type": "application/json" }, body: payload || undefined, cache: "no-store", signal: ctl && ctl.signal })
        .then(function (r) { return r.text().then(function (x) { finish(r.status, x); }); })
        .catch(function () { finish(0, ""); });
      setTimeout(function () { if (!done && ctl) ctl.abort(); }, 8000);
    });
  }

  function setLocal(m) {
    var z = App.S.set.zoom;
    L.assignDeep(App.S, m);
    App.S.set.zoom = z == null ? 1 : z;
    App.saveNow();
  }
  var E = window.Sync.Engine({ req: function (m, p, b) { return req(m, p, b); }, getLocal: function () { return App.S; }, setLocal: setLocal,
    cfg: cfg, saveCfg: saveCfg, defaults: App.defaults, device: device });

  // ---- re-draw the open screen only where it can't interrupt anything
  var SAFE = { today: 1, journey: 1, cards: 1, drills: 1, speak: 1, weeks: 1, week: 1, day: 1, mocks: 1, errors: 1, speaklog: 1, tdates: 1, settings: 1 };
  function calm() {
    if (!App.cur || !SAFE[App.cur.name]) return false;
    if (App.timer.on || (App.rec && App.rec.on) || (App.audioBusy && App.audioBusy())) return false;
    var sh = document.getElementById("sheet"); if (sh && !sh.hidden) return false;
    var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    return !document.querySelector(".playing");
  }
  var lastToast = 0;
  function landed(r) {
    if (!r || !r.down) return;
    st.stale = App.cur ? App.cur.path : true;
    if (Date.now() - lastToast > 20000) { lastToast = Date.now(); App.toast("Progress updated from your " + (r.from || "other device")); }
  }
  function paint() { st.paints = st.paints.filter(function (f) { return f(); }); }

  var timer = null;
  function loop() {
    clearTimeout(timer);
    if (st.stale && App.cur && st.stale !== true && st.stale !== App.cur.path) st.stale = false;   // the screen was re-drawn since
    if (st.stale && calm()) { st.stale = false; App.refresh(); }
    if (!cfg.on || !cfg.url || !cfg.token || !canSync || document.hidden || st.busy) { paint(); return; }
    st.busy = true;
    E.step().then(function (r) { st.last = Date.now(); st.err = ""; st.fails = 0; landed(r); },
      function (e) { st.err = e.message || "sync error"; st.fails++; if (e.code === 401) { cfg.on = false; saveCfg(); } })
      .then(function () {
        st.busy = false; paint();
        timer = setTimeout(loop, st.fails ? Math.min(30000, 2000 * st.fails) : 1000);   // away from home: back off to every 30 s
      });
  }
  App.syncNow = function () { st.fails = 0; if (!st.busy) loop(); };
  document.addEventListener("visibilitychange", function () { if (!document.hidden) App.syncNow(); });

  // ---- pairing
  function normUrl(u) {
    u = String(u || "").trim().replace(/\/+$/, "");
    if (!u) return "";
    if (!/^https?:\/\//i.test(u)) u = "http://" + u;
    if (!/:\d+$/.test(u.replace(/^https?:\/\//i, ""))) u += ":8780";
    return u;
  }
  function connect(url, token) {
    url = normUrl(url); token = String(token || "").trim().toLowerCase();
    if (!url || !token) return Promise.reject(new Error("enter the Mac address and the pairing code"));
    return req("GET", "/api/state", null, url, token).then(function (r) {
      if (r.code !== 200) throw fail(r);
      if (cfg.baseFor !== url + "|" + token) { cfg.rev = null; cfg.base = null; cfg.pending = null; cfg.baseFor = url + "|" + token; }   // a different Mac: start fresh
      if (window.Sync.hasProgress(App.S)) try { localStorage.setItem("c16clb5.presync", JSON.stringify(App.S)); } catch (e) { /* full */ }
      cfg.url = url; cfg.token = token; cfg.on = true; saveCfg(); App.syncNow();
    });
  }
  function fail(r) { return new Error(r.code === 401 ? "wrong pairing code" : r.code === 404 ? "that address isn't the C16 sync server" : "the Mac answered " + r.code); }
  // On the Mac itself (page served by sync_server.py) pairing is automatic.
  function askPair() {
    if (App.native || hosted || !/^https?:$/.test(location.protocol)) return Promise.resolve(null);
    return req("GET", "/api/pair", null, location.origin, "-").then(function (r) { st.pair = r.code === 200 ? r.data : null; return st.pair; }, function () { return null; });
  }
  askPair().then(function (p) {
    if (p && p.token && (!cfg.token || cfg.url !== location.origin || cfg.token !== p.token)) {
      var key = location.origin + "|" + p.token;
      if (cfg.baseFor !== key) {
        if (window.Sync.hasProgress(App.S)) try { localStorage.setItem("c16clb5.presync", JSON.stringify(App.S)); } catch (e) { /* full */ }
        cfg.rev = null; cfg.base = null; cfg.pending = null; cfg.baseFor = key;
      }
      cfg.url = location.origin; cfg.token = p.token; cfg.on = true; saveCfg();
    }
    loop();
  });

  // ---- Settings card
  function ago(ms) { var s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? s + " s ago" : Math.round(s / 60) + " min ago"; }
  function statusText() {
    if (hosted) return ["Online copy · progress is saved in this browser only.", ""];
    if (!canSync) return ["Update the app to sync (this version has no sync).", "warn"];
    if (!cfg.token) return st.connErr ? ["Couldn't connect: " + st.connErr + ".", "warn"] : ["Not connected.", ""];
    if (!cfg.on) return ["Paused.", ""];
    if (st.err) return ["Can't sync: " + st.err + ". Same Wi-Fi? Mac awake with “Start C16 Sync” running? Retrying…", "warn"];
    if (!st.last) return ["Connecting…", ""];
    return ["On · synced " + ago(st.last) + (cfg.rev ? " · revision " + cfg.rev : ""), "ok"];
  }
  App.syncCard = function () {
    var line = h("p", { class: "small", role: "status" }), body = h("div");
    function draw() {
      var s = statusText(); line.textContent = s[0]; line.style.color = s[1] ? "var(--" + s[1] + "Ink)" : "";
      return line.isConnected;
    }
    function render() {
      body.innerHTML = "";
      if (hosted) {
        body.appendChild(h("p", { class: "small muted" }, "Live sync with the phone works in the Android app and in the Mac copy (double-click “Start C16 Sync”, then use http://localhost:8780). To bring your progress here: Back up progress on the phone, then Restore here (Your data, below). Back up here before switching back."));
      } else if (st.pair) {   // this Mac
        body.appendChild(h("p", { class: "small muted" }, "This browser syncs with the server on this Mac automatically. To link the Android app: open Journey → Settings → “Sync with your Mac” in the app and enter:"));
        body.appendChild(h("div", { class: "box" },
          h("div", null, h("b", null, "Mac address: "), h("span", { class: "mono" }, (st.pair.urls && st.pair.urls[0]) || "no Wi-Fi address found")),
          (st.pair.urls || []).length > 1 ? h("div", { class: "small muted" }, "Other addresses: " + st.pair.urls.slice(1).join(", ")) : null,
          h("div", null, h("b", null, "Pairing code: "), h("span", { class: "mono" }, st.pair.token))));
      } else if (canSync) {
        var u = h("input", { class: "input", placeholder: "192.168.1.23:8780", value: cfg.url || (/^https?:$/.test(location.protocol) && !App.native ? location.origin : ""), inputmode: "url", autocapitalize: "off", spellcheck: "false" });
        var k = h("input", { class: "input mono", placeholder: "8 letters/numbers", value: cfg.token || "", autocapitalize: "off", spellcheck: "false" });
        body.appendChild(h("p", { class: "small muted" }, "On the Mac, double-click “Start C16 Sync”. It shows the Mac address and pairing code."));
        body.appendChild(h("label", { class: "field" }, h("span", null, "Mac address"), u));
        body.appendChild(h("label", { class: "field" }, h("span", null, "Pairing code"), k));
        body.appendChild(App.btn(cfg.token ? "Reconnect" : "Connect", function () {
          line.textContent = "Connecting…";
          st.connErr = "";
          connect(u.value, k.value).then(function () { App.toast("Connected · syncing every second"); render(); }, function (e) { st.connErr = e.message; draw(); });
        }, "block", "link"));
      }
      if (cfg.token && canSync) {
        var tg = h("button", { class: "tog" + (cfg.on ? " on" : ""), "aria-label": "Sync on / off" });
        tg.onclick = function () { cfg.on = !cfg.on; saveCfg(); tg.classList.toggle("on", cfg.on); if (cfg.on) App.syncNow(); draw(); };
        body.appendChild(h("div", { class: "switch" }, h("div", null, h("b", null, "Sync every second"), h("div", { class: "small muted" }, "While the app is open and on the same Wi-Fi as the Mac")), tg));
        body.appendChild(h("div", { class: "btns" }, App.btn("Sync now", function () { App.syncNow(); }, "ghost sm", "replay"),
          st.pair ? null : App.btn("Forget this Mac", function () { cfg.on = false; cfg.token = ""; saveCfg(); render(); draw(); }, "ghost sm", "close")));
      }
      draw();
    }
    render();
    st.paints.push(draw);
    if (!App.native && !hosted) askPair().then(function () { render(); });
    return h("div", { class: "card" }, h("h2", null, "Sync with your Mac"), line, body,
      h("p", { class: "small muted" }, "Progress only (ticks, cards, scores, logs). Recordings and text size stay on each device. Snapshots are kept on the Mac in sync-data/history."));
  };
})();
