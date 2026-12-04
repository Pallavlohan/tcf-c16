/* C16 CLB5 · pure logic (no DOM). Loaded by the app and by the Node tests (app/tests). */
(function (root, factory) {
  var lib = factory();
  if (typeof module === "object" && module.exports) module.exports = lib; else root.L = lib;
})(this, function () {
  "use strict";

  // ------------------------------------------------------------------ dates (local calendar days)
  function parseISO(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function daysBetween(a, b) { // whole calendar days from a to b
    var A = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()), B = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((B - A) / 864e5);
  }
  function dayNumber(startISO, today) { return daysBetween(parseISO(startISO), today) + 1; }
  function dateOfDay(startISO, n) { return addDays(parseISO(startISO), n - 1); }
  var WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDate(d, withYear) { return WD[d.getDay()] + " " + MO[d.getMonth()] + " " + d.getDate() + (withYear ? ", " + d.getFullYear() : ""); }

  // ------------------------------------------------------------------ FSRS-4.5 (default weights) with Anki-style learning steps
  var W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
  var DECAY = -0.5, FACTOR = 19 / 81, MAX_IVL = 365;
  function clampD(d) { return Math.min(10, Math.max(1, d)); }
  function retrievability(elapsed, S) { return Math.pow(1 + FACTOR * Math.max(0, elapsed) / S, DECAY); }
  function ivlDays(S, retention) {
    var i = S / FACTOR * (Math.pow(retention, 1 / DECAY) - 1);
    return Math.min(MAX_IVL, Math.max(1, Math.round(i)));
  }
  function initS(g) { return W[g - 1]; }
  function initD(g) { return clampD(W[4] - (g - 3) * W[5]); }
  function nextD(D, g) { return clampD(W[7] * initD(3) + (1 - W[7]) * (D - W[6] * (g - 3))); }
  function sRecall(D, S, R, g) {
    var hard = g === 2 ? W[15] : 1, easy = g === 4 ? W[16] : 1;
    return S * (1 + Math.exp(W[8]) * (11 - D) * Math.pow(S, -W[9]) * (Math.exp(W[10] * (1 - R)) - 1) * hard * easy);
  }
  function sForget(D, S, R) { return Math.min(S, W[11] * Math.pow(D, -W[12]) * (Math.pow(S + 1, W[13]) - 1) * Math.exp(W[14] * (1 - R))); }

  // Card: {st:0 new|1 learning|2 review|3 relearning, step, S, D, due:"YYYY-MM-DD", last, reps, lapses}
  // Returns {card, again:bool (show again this session), ivl:days|0}
  function review(card, g, todayISO, retention) {
    var c = Object.assign({ st: 0, step: 0, reps: 0, lapses: 0 }, card || {});
    var today = parseISO(todayISO);
    c.reps += 1;
    if (c.st === 0) { c.S = initS(g); c.D = initD(g); c.st = 1; c.step = 0; }
    else if (c.st === 2) {
      var R = retrievability(c.last ? daysBetween(parseISO(c.last), today) : 0, c.S);
      if (g === 1) { c.lapses += 1; c.S = sForget(c.D, c.S, R); c.D = nextD(c.D, 1); c.st = 3; c.step = 0; c.last = todayISO; return { card: c, again: true, ivl: 0 }; }
      c.S = sRecall(c.D, c.S, R, g); c.D = nextD(c.D, g);
      var iv = ivlDays(c.S, retention);
      if (g === 2) iv = Math.max(1, Math.min(iv, ivlDays(sRecall(c.D, c.S, R, 3), retention)));
      c.last = todayISO; c.due = iso(addDays(today, iv)); return { card: c, again: false, ivl: iv };
    }
    // learning / relearning steps (same-day): Again → step 0, Hard → stay, Good → next step, Easy → graduate
    if (g === 1) c.step = 0;
    else if (g === 3) c.step += 1;
    var stepsNeeded = c.st === 3 ? 1 : 2;
    if (g === 4 || c.step >= stepsNeeded) {
      if (g === 4 && c.st === 1 && c.reps === 1) c.S = initS(4);
      c.st = 2; c.step = 0; var iv2 = ivlDays(c.S, retention);
      c.last = todayISO; c.due = iso(addDays(today, iv2)); return { card: c, again: false, ivl: iv2 };
    }
    c.last = todayISO;
    return { card: c, again: true, ivl: 0 };
  }
  function previewLabel(card, g, todayISO, retention) {
    var r = review(card, g, todayISO, retention);
    if (r.again) return g === 1 ? "<1 min" : g === 2 ? "~5 min" : "~10 min";
    return r.ivl === 1 ? "1 day" : r.ivl < 31 ? r.ivl + " days" : Math.round(r.ivl / 30) + " mo";
  }

  // New cards allowed today (SOP J): Phase 1 = the week's quota (8 pre-loaded + your own); Days 99–126 = 6 error-mined; 127–140 = 0.
  function newQuota(weekAnkiNew, frozenUntilISO, todayISO) {
    if (frozenUntilISO && todayISO < frozenUntilISO) return 0;
    return weekAnkiNew;
  }

  // ------------------------------------------------------------------ gates (Part I · first match wins)
  function gate1(L, S, freeze) {
    if (L < 330 || S <= 5.0) return "HOLD";
    if (L >= 355 && S >= 6.0 && !freeze) return "BOOK_NOW";
    return "BOOK_LATER";
  }
  function gate2(m, sims, recitation) {
    var mean = (m[0] + m[1] + m[2]) / 3;
    if (m.every(function (x) { return x >= 398; }) && sims[0] >= 7 && sims[1] >= 7 && !recitation) return "GO";
    if (m.some(function (x) { return x < 375; }) || mean < 385 || sims[0] <= 6 || sims[1] <= 6) return "TRANSFER";
    return "CONDITIONAL_GO";
  }
  function nclcListening(x) { return x >= 458 ? "above NCLC 6" : x >= 398 ? "NCLC 6" : x >= 369 ? "NCLC 5" : x >= 331 ? "NCLC 4" : "below NCLC 4"; }
  function nclcSpeaking(x) { return x >= 10 ? "above NCLC 6" : x >= 7 ? "NCLC 6" : x >= 6 ? "NCLC 5" : x >= 4 ? "NCLC 4" : "below NCLC 4"; }

  // Backward deadline worksheet (Part I §2)
  function tdates(T1iso, Eiso) {
    var T1 = parseISO(T1iso), out = {
      booking: [iso(addDays(T1, -60)), iso(addDays(T1, -45))], day1: iso(addDays(T1, -139)), gate2: iso(addDays(T1, -16)),
      rehearsal: iso(addDays(T1, -15)), results: iso(addDays(T1, 14)), retake: iso(addDays(T1, 20)), retakeBook: iso(addDays(T1, 28)),
      retakeResults: iso(addDays(T1, 42)), cushion: iso(addDays(T1, 56)), warnings: []
    };
    if (Eiso) {
      var E = parseISO(Eiso);
      var summer = function (d) { var m = d.getMonth() + 1, dd = d.getDate(); return (m === 7 && dd >= 20) || m === 8 || (m === 9 && dd <= 10); };
      var need = (summer(T1) || summer(addDays(T1, 28))) ? 84 : 56;
      out.latestT1 = iso(addDays(E, -need));
      if (daysBetween(T1, E) < need) out.warnings.push("T1 is less than " + need + " days before your permit expiry: no room for a retake loop.");
    }
    return out;
  }

  // ------------------------------------------------------------------ STT / dictation comparison
  function norm(s) {
    return String(s).toLowerCase().replace(/[’`´]/g, "'").replace(/<[^>]+>/g, " ")
      .replace(/[«»"“”.,!?;:…()\[\]—–\-]/g, " ").replace(/\s+/g, " ").trim();
  }
  function words(s) { var n = norm(s); return n ? n.split(" ") : []; }
  function compare(target, said) {
    var a = words(target), b = words(said), m = a.length, n = b.length, i, j;
    var dp = []; for (i = 0; i <= m; i++) { dp.push(new Array(n + 1).fill(0)); }
    for (i = m - 1; i >= 0; i--) for (j = n - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    var marks = [], x = 0, y = 0;
    while (x < m && y < n) {
      if (a[x] === b[y]) { marks.push({ w: a[x], ok: true }); x++; y++; }
      else if (dp[x + 1][y] >= dp[x][y + 1]) { marks.push({ w: a[x], ok: false }); x++; }
      else y++;
    }
    while (x < m) { marks.push({ w: a[x], ok: false }); x++; }
    return { exact: norm(target) === norm(said), hits: dp[0][0], total: m, marks: marks, pct: m ? Math.round(100 * dp[0][0] / m) : 0 };
  }

  // ------------------------------------------------------------------ pause detection on an RMS envelope (one value per `stepMs`)
  function pauses(levels, stepMs, threshold, minPauseMs) {
    var first = -1, last = -1, i;
    for (i = 0; i < levels.length; i++) if (levels[i] >= threshold) { if (first < 0) first = i; last = i; }
    if (first < 0) return { count: 0, longest: 0, speechMs: 0 };
    var count = 0, run = 0, longest = 0, speech = 0;
    for (i = first; i <= last; i++) {
      if (levels[i] < threshold) { run++; }
      else { if (run * stepMs >= minPauseMs) count++; longest = Math.max(longest, run * stepMs); run = 0; speech++; }
    }
    return { count: count, longest: longest, speechMs: (last - first + 1) * stepMs };
  }

  // ------------------------------------------------------------------ drills
  function rnd(n, rng) { return Math.floor((rng || Math.random)() * n); }
  // bank = COURSE.drills.nums ; returns {show, file}
  function pickNumber(bank, mode, rng) {
    var m = mode === "mix" ? ["n", "h", "t", "p", "y", "ph", "d"][rnd(7, rng)] : mode;
    if (m === "z" || m === "n" || m === "h") {
      var lo = m === "h" ? 70 : 0, hi = m === "z" ? 20 : 99, x = lo + rnd(hi - lo + 1, rng), it = bank.n[x];
      return { mode: m, show: it[0], file: it[1 + rnd(2, rng)] };
    }
    var list = bank[m]; if (!list) throw new Error("Unknown mode " + m);
    var p = list[rnd(list.length, rng)];
    return { mode: m, show: p[0], file: p[1] };
  }
  // pairs = COURSE.drills.pairs[set]; words = COURSE.drills.words; voiceMode "two" | "many"
  function pickPair(pairs, words, voiceMode, nVoices, rng) {
    var p = pairs[rnd(pairs.length, rng)], flip = rnd(2, rng) === 1;
    var a = flip ? p[1] : p[0], b = flip ? p[0] : p[1], target = rnd(2, rng), word = target === 0 ? a : b;
    var v = voiceMode === "many" ? rnd(nVoices, rng) : rnd(2, rng);
    return { a: a, b: b, target: target, word: word, file: "h/" + words.indexOf(word) + "_" + v + ".aac", voice: v };
  }

  // ------------------------------------------------------------------ progress
  // dayState: {rows:{rX:{gate:true}}, em:true, done:"full"|"min"|null}
  function dayStatus(dayState, totalRows) {
    if (!dayState) return "none";
    if (dayState.done) return dayState.done;
    var g = 0, r = dayState.rows || {};
    for (var k in r) if (r[k] && r[k].gate) g++;
    return g === 0 ? "none" : g >= totalRows ? "full" : "part";
  }
  function streak(statusOf, todayN) {
    var s = 0, n = todayN;
    if (statusOf(n) !== "full" && statusOf(n) !== "min") n -= 1; // today still open: count from yesterday
    while (n >= 1 && (statusOf(n) === "full" || statusOf(n) === "min")) { s++; n--; }
    return s;
  }
  function parseRange(t) { var m = /(\d+)(?:\s*[–-]\s*(\d+))?/.exec(t || ""); return m ? [+m[1], +(m[2] || m[1])] : [5, 5]; }

  // ------------------------------------------------------------------ catch-up after missed days (never a backlog)
  // Only tasks the schedule never brings back. Tier 1 = decision points, from any earlier day, but only the latest of
  // each kind (a newer audit replaces an older one, done or not), newest first; tier 2 = one-time lessons, stories,
  // mocks, simulations and tier 3 = speaking runs, from the last `window` days (oldest first, since lessons build on
  // each other). Cards and listening roll forward on their own, so they never count.
  var CATCHUP = { gate1: 1, gate2: 1, tdates: 1, audit: 1, mock_score: 1, exam: 1, grammar: 2, story: 2, mock: 2, sim: 2, t1: 3, t2: 3, t3: 3 };
  function catchup(rowsOf, isDone, todayN, skip, opt) {
    opt = opt || {}; skip = skip || {};
    var win = opt.window || 7, cap = opt.cap || 3, out = [], last = {}, d;
    for (d = 1; d < todayN; d++) (rowsOf(d) || []).forEach(function (r) { if (r && r.id && CATCHUP[r.tool] === 1) last[r.tool] = d; });
    for (d = 1; d < todayN; d++) {
      (rowsOf(d) || []).forEach(function (r) {
        var t = r && r.id ? CATCHUP[r.tool] : 0;
        if (!t || (t === 1 && last[r.tool] !== d) || (t > 1 && todayN - d > win) || skip[d + ":" + r.id] || isDone(d, r.id)) return;
        out.push({ d: d, rid: r.id, tool: r.tool, tier: t });
      });
    }
    out.sort(function (a, b) { return a.tier - b.tier || (a.tier === 1 ? b.d - a.d : a.d - b.d); });
    return { items: out.slice(0, cap), more: Math.max(0, out.length - cap) };
  }
  // Weekly backup nudge: due 7+ days after the last backup (or after first use), unless snoozed until a later date.
  function backupDue(lastISO, firstISO, untilISO, todayISO) {
    var ref = lastISO || firstISO;
    if (!ref || (untilISO && todayISO < untilISO)) return false;
    return daysBetween(parseISO(ref), parseISO(todayISO)) >= 7;
  }

  // Full in-app listening mock: a rough guide from per-level accuracy (original items, not calibrated to /699)
  function mockGuide(by) {
    function p(l) { var x = by && by[l]; return x && x[1] ? x[0] / x[1] : 0; }
    var a2 = p("A2"), b1 = p("B1"), b2 = p("B2");
    if (a2 >= 0.8 && b1 >= 0.7 && b2 >= 0.5) return { k: "margin", t: "Around NCLC 6: above the NCLC 5 line with a buffer" };
    if (a2 >= 0.8 && b1 >= 0.6) return { k: "line", t: "Around the NCLC 5 line: no buffer yet" };
    if (a2 >= 0.7) return { k: "close", t: "Below NCLC 5: B1 items are the gap" };
    return { k: "build", t: "Below NCLC 5: secure A2 items first" };
  }
  // Speaking self-check: share of rubric criteria met -> /20 estimate on the TCF scale (NCLC 5 = 6, NCLC 6 = 7-9)
  function speakBand(met, total) {
    var r = total ? met / total : 0;
    if (r >= 0.85) return { est: 8, label: "NCLC 6 range (7–9)" };
    if (r >= 0.65) return { est: 6, label: "NCLC 5 (6)" };
    if (r >= 0.45) return { est: 4.5, label: "NCLC 4 range (4–5)" };
    return { est: 3, label: "below NCLC 4" };
  }

  // ---- two-device sync. Three-way merge: base = the last state both devices agreed on.
  // Rules: a side that did not change loses to the side that did; cards keep the whole newer record;
  // logs are merged as multisets (both sides' additions kept, deletions applied); same-length lists of
  // plain values merge position by position; counters add both sides' increments; any other clash: this device wins.
  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function stable(x) {
    if (x === undefined) return undefined;
    if (Array.isArray(x)) return "[" + x.map(function (v) { return v === undefined ? "null" : stable(v); }).join(",") + "]";
    if (isObj(x)) return "{" + Object.keys(x).sort().filter(function (k) { return x[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ":" + stable(x[k]); }).join(",") + "}";
    return JSON.stringify(x);
  }
  var SYNC_COUNTER = /^(xp|revlog\.[^.]+\.[^.]+|studio\.r\.seen\.[^.]+|studio\.walk\.n)$/, SYNC_ATOMIC = /^cards\.[^.]+$/;
  function newerCard(l, r) {
    if (!isObj(l)) return r; if (!isObj(r)) return l;
    var a = [l.last || "", l.reps || 0, l.lapses || 0], b = [r.last || "", r.reps || 0, r.lapses || 0];
    for (var i = 0; i < 3; i++) { if (a[i] > b[i]) return l; if (a[i] < b[i]) return r; }
    return l;
  }
  function m3(b, l, r, path) {
    var sl = stable(l), sr = stable(r), sb = stable(b);
    if (sl === sr) return l;
    if (sl === sb) return r;
    if (sr === sb) return l;
    if (SYNC_ATOMIC.test(path)) return newerCard(l, r);
    if (SYNC_COUNTER.test(path) && typeof l === "number" && typeof r === "number") { var b0 = typeof b === "number" ? b : 0; return b0 + (l - b0) + (r - b0); }
    if (isObj(l) && isObj(r)) {
      var bb = isObj(b) ? b : {}, out = {}, keys = Object.keys(r).concat(Object.keys(l).filter(function (k) { return !(k in r); }));
      keys.forEach(function (k) { var v = m3(bb[k], l[k], r[k], path ? path + "." + k : k); if (v !== undefined) out[k] = v; });
      return out;
    }
    if (Array.isArray(l) && Array.isArray(r)) {
      var ba = Array.isArray(b) ? b : [], plain = l.concat(r, ba).every(function (v) { return v === null || typeof v !== "object"; });
      if (plain && l.length === r.length && ba.length === l.length) return l.map(function (v, i) { return m3(ba[i], v, r[i], path + "." + i); });
      var cnt = function (a) { var c = {}; a.forEach(function (v) { var k = stable(v); c[k] = (c[k] || 0) + 1; }); return c; };
      var cb = cnt(ba), cl = cnt(l), drop = {}, k;
      for (k in cb) if ((cl[k] || 0) < cb[k]) drop[k] = cb[k] - (cl[k] || 0);
      var res = r.filter(function (v) { var key = stable(v); if (drop[key]) { drop[key]--; return false; } return true; });
      var add = {}; for (k in cl) if (cl[k] > (cb[k] || 0)) add[k] = cl[k] - (cb[k] || 0);
      l.forEach(function (v) { var key = stable(v); if (add[key]) { add[key]--; res.push(v); } });
      return res;
    }
    return l;
  }
  function merge3(b, l, r) {
    var m = m3(b, l, r, "");
    if (isObj(m) && isObj(l) && isObj(l.set) && isObj(m.set) && "zoom" in l.set && m.set.zoom !== l.set.zoom) {   // text size stays per device
      m = Object.assign({}, m); m.set = Object.assign({}, m.set, { zoom: l.set.zoom });
    }
    return m;
  }
  // make target equal to src in place, keeping nested object identities (open screens hold references)
  function assignDeep(t, s) {
    if (Array.isArray(t) && Array.isArray(s)) {
      s.forEach(function (v, i) { var a = t[i]; if (a && v && typeof a === "object" && typeof v === "object" && Array.isArray(a) === Array.isArray(v)) assignDeep(a, v); else t[i] = v; });
      t.length = s.length; return t;
    }
    Object.keys(t).forEach(function (k) { if (!(k in s)) delete t[k]; });
    Object.keys(s).forEach(function (k) { var a = t[k], v = s[k]; if (a && v && typeof a === "object" && typeof v === "object" && Array.isArray(a) === Array.isArray(v)) assignDeep(a, v); else t[k] = v; });
    return t;
  }

  return {
    parseISO: parseISO, iso: iso, addDays: addDays, daysBetween: daysBetween, dayNumber: dayNumber, dateOfDay: dateOfDay, fmtDate: fmtDate,
    review: review, previewLabel: previewLabel, retrievability: retrievability, ivlDays: ivlDays, newQuota: newQuota,
    gate1: gate1, gate2: gate2, nclcListening: nclcListening, nclcSpeaking: nclcSpeaking, tdates: tdates,
    norm: norm, compare: compare, pauses: pauses, pickNumber: pickNumber, pickPair: pickPair,
    dayStatus: dayStatus, streak: streak, parseRange: parseRange, catchup: catchup, backupDue: backupDue, mockGuide: mockGuide, speakBand: speakBand, merge3: merge3, assignDeep: assignDeep, stable: stable, FSRS_W: W
  };
});
