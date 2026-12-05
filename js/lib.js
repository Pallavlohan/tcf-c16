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
  // Practice mock: which 39 recordings, and is the score a fair first try? Two held-out forms (A, B: 10 A2 + 17 B1 +
  // 12 B2 each, never used in practice) are used in turn; after that, fresh practice items. A score counts as a first
  // try only when none of the 39 recordings was heard before.
  var MOCK_SHAPE = { A2: 10, B1: 17, B2: 12 }, LV_ORDER = { A2: 0, B1: 1, B2: 2 };
  function mockForms(items) {
    var out = {};
    ["A", "B"].forEach(function (f) {
      var its = items.filter(function (it) { return it.form === f; }), n = {};
      its.forEach(function (it) { n[it.lvl] = (n[it.lvl] || 0) + 1; });
      if (its.length === 39 && Object.keys(MOCK_SHAPE).every(function (l) { return n[l] === MOCK_SHAPE[l]; })) out[f] = its;
    });
    return out;
  }
  // want: "A" | "B" | "mix" | undefined (= the first form not heard yet, else fresh practice items); mix() returns 39 practice items
  function mockPlan(items, seen, want, mix) {
    seen = seen || {};
    var forms = mockForms(items);
    function heard(its) { return its.filter(function (it) { return seen[it.id]; }).length; }
    var fresh = Object.keys(forms).filter(function (f) { return !heard(forms[f]); });
    var form = want === "mix" ? "mix" : forms[want] ? want : fresh[0] || "mix";
    var its = form === "mix" ? (mix ? mix() : []) : forms[form].slice();
    its.sort(function (a, b) { return LV_ORDER[a.lvl] - LV_ORDER[b.lvl]; });   // stable: a form keeps its own order inside a level
    var hd = heard(its);
    return { form: form, items: its, heard: hd, first: its.length > 0 && hd === 0, fresh: fresh,
      forms: Object.keys(forms).map(function (f) { return { f: f, heard: heard(forms[f]) }; }) };
  }
  // "form A, first try" · "form B, repeat" · "practice items, first try" · "" for mocks taken before forms existed
  function mockLabel(m) {
    if (!m || !m.form) return "";
    return (m.form === "mix" ? "practice items" : "form " + m.form) + ", " + (m.first ? "first try" : "repeat");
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

  // ------------------------------------------------------------------ plain-English notes for the course's own terms (tap to explain)
  // [pattern (case-insensitive, whole words), a short explanation a tired beginner reads in 5 seconds]
  var GLOSS = [
    ["passé composé", "the 'did' past for finished actions: j'ai parlé = I spoke."],
    ["imparfait", "the 'was doing / used to' past for scenes and habits: je parlais = I was speaking."],
    ["plus-que-parfait", "the 'had done' past: j'avais parlé = I had spoken. You only need to recognise it."],
    ["futur proche", "the 'going to' future: je vais parler = I'm going to speak."],
    ["futur simple", "the 'will' future: je parlerai = I will speak."],
    ["conditionnel|conditional stems?|conditional", "the 'would' form: je parlerais = I would speak."],
    ["gérondif", "en + -ant: en marchant = while walking, by walking."],
    ["impératif|imperative", "the command form: Écoutez ! = Listen!"],
    ["partitives?", "du, de la, des = 'some': je bois du café = I drink (some) coffee."],
    ["liaisons?", "a silent last letter is said because the next word starts with a vowel: vous‿avez = voo-zah-vay."],
    ["enchaînement", "a word's last sound runs into the next word: il‿habite = ee-la-beet."],
    ["nasal vowels?|nasals?", "a vowel said through the nose with no n sound at the end: an, in, on (vent, vin, vont)."],
    ["unaspirated", "said without a puff of air, like Hindi प त क."],
    ["dental", "the tongue touches the back of the top teeth, like Hindi त द."],
    ["retroflex", "the tongue curled back, like Hindi ट ड. French never does this."],
    ["affrication|affricated", "in Quebec French, t and d before i or u become ts and dz: tu → tsu, dire → dzire."],
    ["pronominal verbs?|pronominals?", "a verb with an extra me / te / se: je me lève = I get up."],
    ["relative pronouns?", "qui, que, où: words that join two sentences: la ville où j'habite."],
    ["object pronouns?", "le, la, les, lui, leur replace a noun: je le vois = I see him (or it)."],
    ["past participles?|participles?", "the verb form after avoir or être: parlé, fini, venu."],
    ["infinitives?", "the dictionary form of a verb: parler, finir, prendre."],
    ["auxiliar(?:y|ies)", "the helper verb in the past: avoir or être (j'ai parlé, je suis venu)."],
    ["shadowing", "play a recording and speak along with it, a split second behind, copying the rhythm."],
    ["retrieval", "recalling from memory without looking: the strongest way to make words stick."],
    ["spaced (?:repetition|refreshers?|reviews?)", "reviewing at growing gaps (1, 3, 7, 14, 28 days), just before you would forget."],
    ["interleav(?:ing|ed)", "mixing different kinds of practice in one session instead of one kind at a time."],
    ["comprehensible input", "audio you mostly understand: the main fuel for listening progress."],
    ["chunks?", "a group of words learned as one piece: je voudrais…, est-ce que je peux… ?"],
    ["connectors?", "linking words: d'abord, ensuite, parce que, mais, donc."],
    ["stance", "your position on the topic: for, against, or 'it depends'."],
    ["paraphrases?|paraphrased", "the same meaning in different words. TCF answers usually paraphrase what you heard."],
    ["distractors?", "a wrong option written to look right, often using words you heard."],
    ["single[- ]play", "the audio plays once only, as in the real TCF Listening test."],
    ["register(?=[^.]{0,30}\\b(?:tu|vous)\\b)", "how formal you are: vous (formal) or tu (friends)."],
    ["intonation", "the rise and fall of your voice: a rising voice turns a sentence into a question."],
    ["minimal pairs?", "two words that differ by one sound only: tu / tout."],
    ["brouillon", "the scrap paper you get in Task 2's 2-minute preparation: keywords only."],
    ["autopsy", "going through a mock's mistakes one by one to find each cause."],
    ["proof gate", "the end-of-week check you pass before moving on."],
    ["O-Days?", "off day: the longer plan. W-Day = workday: the shorter plan."],
    ["W-Days?", "workday: the shorter plan. O-Day = off day: the longer plan."],
    ["NCLC", "Canada's language benchmark scale. C16 needs NCLC 5 in Listening and Speaking."],
    ["CEFR", "the A1 → C2 level scale: A = beginner, B = intermediate, C = advanced."],
    ["[ABC][0-2](?:\\.[1-3])?", "a language level: A = beginner, B = intermediate, C = advanced (A0 = before A1)."],
    ["mocks?", "a full practice test under exam conditions."],
    ["4–3–2", "say the same thing in 4, then 3, then 2 minutes: more speed, no new words."],
    ["Task 1", "Speaking part 1: a 2-minute guided interview about you, no preparation."],
    ["Task 2", "Speaking part 2: 2 minutes of preparation, then a 3 min 30 role-play where you ask the questions."],
    ["Task 3", "Speaking part 3: 4 min 30 giving and defending an opinion, no preparation."],
    ["FSRS", "the card scheduler: each card comes back just before you would forget it."],
    ["HVPT", "sound-pair training with many different voices, so your ear learns the sound, not one speaker."],
    ["STT", "speech-to-text: the phone types what you said, so you can check how clear you were."],
    ["IPA", "phonetic symbols. The app writes sounds as plain spellings instead (ou, u, an, in, on)."],
    ["TIER [123]", "how strong the research is: 1 = strong evidence, 2 = study evidence, 3 = coach's rule."]
  ];
  var glossRe = new RegExp(GLOSS.map(function (g) { return "(?<![\\wÀ-ÿ])(" + g[0] + ")(?![\\wÀ-ÿ])"; }).join("|"), "gi");
  // glossary terms in a text, the first occurrence of each entry only (seen carries over between calls): [{i, len, entry, term, text}]
  function glossFind(text, seen) {
    var out = [], m; seen = seen || {}; glossRe.lastIndex = 0;
    while ((m = glossRe.exec(text))) {
      var g = 1; while (g < m.length && m[g] === undefined) g++;
      var k = g - 1;
      if (!seen[k]) { seen[k] = 1; out.push({ i: m.index, len: m[0].length, entry: k, term: m[0], text: GLOSS[k][1] }); }
    }
    return out;
  }

  // ------------------------------------------------------------------ silent letters (Pre-Flight sound box)
  // Marks the letters of a French phrase that are NOT pronounced. Conservative by design: before a vowel a final consonant
  // may be linked (liaison), so only the letters that stay silent there are marked; words whose last letter is said, or
  // varies, are listed in SAID and never marked.
  var SAID = {};
  ("bus plus fils os ours mars hélas jadis tennis autobus virus campus bonus terminus maïs cassis express stress " +
   "sinus atlas oasis iris bis huit sept net jet set internet test ouest brut dot chut rapt scout basket foot short flirt sprint toast " +
   "transit kit but août soit sud stand david madrid index fax lynx relax max gaz quiz jazz stop cap top slip handicap ketchup clip cricket podcast " +
   "jeep bip week end weekend club concept direct correct exact contact impact intact strict tact compact district ok " +
   "chef neuf cinq mœurs albatros rhinocéros cosmos pathos ananas couscous cactus prospectus " +
   "hamster fier hier cher mer fer hiver super amer ver enfer cancer laser poker leader scooter starter master revolver " +
   "bulldozer cocker interviewer boxer joker manager designer chat").split(" ").forEach(function (w) { SAID[w] = 1; });
  var MONO_E = { je: 1, me: 1, te: 1, se: 1, le: 1, de: 1, ce: 1, ne: 1, que: 1 };
  var SILENT_C = { blanc: 1, franc: 1, tabac: 1, estomac: 1, porc: 1, banc: 1, flanc: 1, caoutchouc: 1, croc: 1, escroc: 1, accroc: 1 };
  var SILENT_G = { long: 1, sang: 1, rang: 1, "étang": 1, poing: 1, coing: 1, hareng: 1 };
  var SILENT_L = { gentil: 1, outil: 1, fusil: 1, sourcil: 1, persil: 1 };
  var WHOLE = { respect: 2, aspect: 2, prompt: 2, monsieur: 1, messieurs: 2, clef: 1, plomb: 1, gentils: 2 };
  var ERS_SAID = { vers: 1, divers: 1, univers: 1, travers: 1, envers: 1, revers: 1, pervers: 1, tiers: 1 };   // -ers words that keep the r   // silent letters at the end
  var NO_H = /^(haut|hauts|haute|hautes|héros|hockey|hollande|honte|hasard|hall|handicap|hamburger|haricots?|huit|hache|haine|homard|hors|housse|hâte)$/;
  var ENT_VERB = {};  // -ent verbs (ils parlent): the whole "ent" is silent; any other -ent word keeps its "en" sound
  ("aiment arrivent attendent changent commencent comprennent connaissent décident demandent deviennent disent doivent dorment " +
   "écoutent entendent habitent jouent laissent lisent mangent mettent montent parlent partent passent paient payent " +
   "pensent peuvent prennent préfèrent regardent rentrent restent reviennent savent sentent servent sortent tiennent travaillent " +
   "trouvent vendent viennent vivent veulent aident cherchent coûtent posent répondent finissent choisissent apprennent " +
   "appellent achètent essaient envoient suivent oublient utilisent existent manquent ferment ouvrent offrent marchent montrent " +
   "pratiquent proposent racontent remplissent réussissent visitent votent étudient vérifient expliquent organisent fonctionnent " +
   "occupent inscrivent amènent emmènent souhaitent permettent promettent reçoivent boivent croient voient courent " +
   "conduisent construisent produisent traduisent écrivent décrivent attirent augmentent baissent diminuent dépendent descendent " +
   "perdent gagnent coupent tombent pleurent rient sourient emportent isolent rapprochent rassurent").split(" ").forEach(function (w) { ENT_VERB[w] = 1; });
  var VOW = /^[aeiouyàâäéèêëîïôöùûüœæh]/i, HASV = /[aeiouyàâäéèêëîïôöùûüœ]/i;
  // silent ranges [[from, to), …] inside one word; next = the following word ("" at a pause), hyph = joined by "-"
  function silentRanges(w, next, prev, first, hyph) {
    var lw = w.toLowerCase(), n = lw.length, R = [];
    if (!first && /^[A-ZÀ-Ý]/.test(w)) return R;                                  // a name mid-sentence: leave it alone
    if (/\d/.test(w) || !HASV.test(lw) || /^(mme|mlle|mm)$/.test(lw)) return R;
    if (/^h/.test(lw) && n > 1) R.push([0, 1]); else if (/^(th|rh)/.test(lw)) R.push([1, 2]);   // h is never said
    var before = !!next && VOW.test(next) && !NO_H.test(next.toLowerCase());
    var nx = (next || "").toLowerCase();
    function end(k) { if (k < n) R.push([k, n]); }
    if (lw === "tous") { if (/^(les|mes|tes|ses|ces|nos|vos|leurs|deux|trois|ceux|celles?)$/.test(nx)) end(n - 1); return R; }   // tous les jours / l'affaire de tous
    if (lw === "sens") { if (/^(je|j|tu|me|te|ne)$/.test(prev)) end(n - 1); return R; }                                             // je me sens / à mon sens
    if (SAID[lw] || (lw === "fait" && prev === "en") || (lw === "est" && /^(l|nord|sud)$/.test(prev))) return R;
    var sing = lw.slice(0, -1);
    if (WHOLE[lw]) end(n - WHOLE[lw]);
    else if (/s$/.test(lw) && SAID[sing] && !/[sxz]$/.test(sing)) { if (!before) end(n - 1); }                                  // tests, clubs, chefs
    else if (/ers$/.test(lw) && n > 4 && !ERS_SAID[lw]) R.push([n - 2, before ? n - 1 : n]);                                   // métiers, loyers
    else if (lw === "six" || lw === "dix") { if (next && !before && !hyph) end(n - 1); }
    else if (lw === "vingt") { if (prev === "quatre" || !hyph) R.push([n - 2, before ? n - 1 : n]); else R.push([n - 2, n - 1]); }
    else if (lw === "et") end(n - 1);
    else if (ENT_VERB[lw] || /aient$/.test(lw)) R.push([n - 3, before ? n - 1 : n]);
    else if (SILENT_L[lw]) end(n - 1);
    else if (SILENT_C[lw] || SILENT_G[lw]) { if (!before) end(n - 1); }
    else if (/er$/.test(lw) && n > 3) { if (!(before && /^(premier|dernier|léger)$/.test(lw))) end(n - 1); }
    else if (/[stdxzp]$/.test(lw)) {
      var k = n;
      while (k > 0 && /[stdxzp]/.test(lw[k - 1])) k--;
      if (k > 0 && lw[k - 1] === "g" && lw[k] === "t") k--;                      // doigt, vingts
      if (k === n - 1 && lw[n - 1] === "s" && lw[n - 2] === "e" && n > 3 && !/^(les|des|mes|tes|ses|ces)$/.test(lw)) k--;   // bonnes, parles
      if (k > 0 && k < n) R.push([k, before ? n - 1 : n]);
    } else if (/e$/.test(lw) && n > 1 && !MONO_E[lw]) end(n - 1);               // bonne, une, journée
    return R.filter(function (r) { return r[1] > r[0]; });
  }
  // → [[text, silent?], …] covering the whole phrase in order
  function silent(phrase) {
    var s = String(phrase || ""), re = /[A-Za-zÀ-ÖØ-öø-ÿœŒæÆ]+/g, m, words = [], out = [], last = 0;
    while ((m = re.exec(s))) words.push({ i: m.index, w: m[0] });
    function put(t, sil) { if (!t) return; if (out.length && out[out.length - 1][1] === sil) out[out.length - 1][0] += t; else out.push([t, sil]); }
    words.forEach(function (x, j) {
      var gap = j + 1 < words.length ? s.slice(x.i + x.w.length, words[j + 1].i) : "";
      var pause = j + 1 >= words.length || /[.,;:!?…()«»"“”—–\/]/.test(gap);
      var prev = j ? words[j - 1].w.toLowerCase() : "", first = j === 0 || /[.!?…]\s*$/.test(s.slice(0, x.i));
      var R = silentRanges(x.w, pause ? "" : words[j + 1].w, prev, first, gap === "-");
      put(s.slice(last, x.i), false);
      var p = 0;
      R.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (r) { put(x.w.slice(p, r[0]), false); put(x.w.slice(r[0], r[1]), true); p = r[1]; });
      put(x.w.slice(p), false);
      last = x.i + x.w.length;
    });
    put(s.slice(last), false);
    return out;
  }

  // ------------------------------------------------------------------ the day's 1-page Pre-Flight sheet (5 blocks, plain text)
  function plain(x) {
    return String(x == null ? "" : x).replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
  }
  function preflight(D) {
    var phr = (D.phr || []).map(function (p) { return { fr: plain(p.fr), en: plain(p.en), cue: plain(p.cue) }; }), n = phr.length;
    // sound box: the 4 phrases with the most silent letters, in course order
    var scored = phr.map(function (p, i) { var m = silent(p.fr); return { i: i, p: p, marks: m, n: m.filter(function (x) { return x[1]; }).reduce(function (a, x) { return a + x[0].length; }, 0) }; });
    var top = scored.slice().sort(function (a, b) { return b.n - a.n || a.i - b.i; }).slice(0, 4).sort(function (a, b) { return a.i - b.i; });
    var picks = []; if (n) [0, Math.floor((n - 1) / 2), n - 1].forEach(function (i) { if (picks.indexOf(i) < 0) picks.push(i); });
    var P = {
      goal: D.goal ? plain(D.goal.skill) : plain(D.title), why: D.goal ? plain(D.goal.why) : "",
      sounds: top.map(function (x) { return { fr: x.p.fr, marks: x.marks, cue: x.p.cue }; }),
      chunks: phr.slice(0, 8).map(function (p) { return { en: p.en, fr: p.fr }; }),
      rules: (D.spot || []).slice(0, 2).map(plain),
      recall: picks.map(function (i) { return phr[i].en; })
    };
    // the course terms used on the sheet, explained in one line each (paper has no tap-to-explain)
    P.terms = glossFind([P.goal, P.why].concat(P.rules, P.sounds.map(function (x) { return x.cue; })).join(" \n "), {})
      .slice(0, 3).map(function (g) { return { term: g.term, text: g.text }; });
    return P;
  }

  return {
    GLOSS: GLOSS, glossFind: glossFind, silent: silent, preflight: preflight, plain: plain,
    parseISO: parseISO, iso: iso, addDays: addDays, daysBetween: daysBetween, dayNumber: dayNumber, dateOfDay: dateOfDay, fmtDate: fmtDate,
    review: review, previewLabel: previewLabel, retrievability: retrievability, ivlDays: ivlDays, newQuota: newQuota,
    gate1: gate1, gate2: gate2, nclcListening: nclcListening, nclcSpeaking: nclcSpeaking, tdates: tdates,
    norm: norm, compare: compare, pauses: pauses, pickNumber: pickNumber, pickPair: pickPair,
    dayStatus: dayStatus, streak: streak, parseRange: parseRange, catchup: catchup, backupDue: backupDue, mockGuide: mockGuide, mockForms: mockForms, mockPlan: mockPlan, mockLabel: mockLabel, speakBand: speakBand, merge3: merge3, assignDeep: assignDeep, stable: stable, FSRS_W: W
  };
});
