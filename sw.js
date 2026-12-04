/* C16 CLB5 · offline support for the website (the Android app never registers this).
   Pages, code and course data: network first, so you get the newest version whenever you're online,
   and the saved copy when you're not. Audio: saved the first time it plays, then served from here
   (with seeking). The Mac sync API (/api/) always goes straight to the network. */
var SHELL = "c16-shell-v1", AUDIO = "c16-audio-v1";
var CORE = ["./", "index.html", "css/app.css", "js/lib.js", "data/course.js", "data/timings.js", "js/core.js", "js/today.js",
  "js/cards.js", "js/drills.js", "js/speak.js", "js/journey.js", "js/studio.js", "js/sync.js", "js/main.js", "js/desk.js",
  "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

function bare(url) { return url.origin + url.pathname; }   // one cache entry per file, whatever the ?query

self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.indexOf("/api/") >= 0) return;
  if (url.pathname.indexOf("/audio/") >= 0) { e.respondWith(audio(req, url)); return; }
  e.respondWith(fetch(req).then(function (res) {
    if (res.status === 200) { var copy = res.clone(); caches.open(SHELL).then(function (c) { c.put(bare(url), copy); }); }
    return res;
  }).catch(function () {
    return caches.match(bare(url)).then(function (hit) {
      return hit || (req.mode === "navigate" ? caches.match(new URL("./", self.registration.scope).href) : Response.error());
    });
  }));
});

function audio(req, url) {
  var key = bare(url);
  return caches.open(AUDIO).then(function (c) {
    return c.match(key).then(function (hit) {
      if (hit) return hit;
      return fetch(key).then(function (res) { if (res.status === 200) c.put(key, res.clone()); return res; });
    });
  }).then(function (res) { return ranged(req, res); }).catch(function () { return fetch(req); });
}

// the audio element asks for byte ranges; answer them from the whole saved file
function ranged(req, res) {
  var range = req.headers.get("range");
  if (!range || res.status !== 200) return res;
  return res.arrayBuffer().then(function (buf) {
    var size = buf.byteLength, m = /bytes=(\d*)-(\d*)/.exec(range) || [], start, end;
    if (m[1]) { start = +m[1]; end = m[2] ? +m[2] : size - 1; } else if (m[2]) { start = Math.max(0, size - +m[2]); end = size - 1; } else { start = 0; end = size - 1; }
    end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    return new Response(buf.slice(start, end + 1), { status: 206, headers: {
      "Content-Type": res.headers.get("Content-Type") || "audio/mp4", "Content-Range": "bytes " + start + "-" + end + "/" + size,
      "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" } });
  });
}
