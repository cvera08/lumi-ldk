/* Lumi LDK - offline copy of the game.
   Registered as sw.js?v=BUILD, so each build has its own worker and its own
   cache. A build is saved completely or not at all: if the download breaks
   halfway, the install fails and the previous build keeps working.
   Stars and settings live in localStorage; nothing here touches them. */
'use strict';

var PREFIX = 'lumi-ldk-';
var BUILD = (String(self.location.search).match(/[?&]v=(\d+)/) || [])[1];
var CACHE = PREFIX + BUILD;

/* The page itself is the list of files to save. */
function filesIn(html) {
  var files = [];
  html.replace(/(?:src|href)="([^"#]+)"/g, function (_, file) {
    if (!/^[a-z]+:|^\/\//i.test(file) && files.indexOf(file) < 0) files.push(file);
  });
  return files;
}

function download(file) {
  return fetch(new Request(file, { cache: 'reload' })).then(function (r) {
    if (!r.ok) throw new Error(file + ' ' + r.status);
    return r;
  });
}

function save() {
  return download('index.html').then(function (page) {
    return page.clone().text().then(function (html) {
      /* The server may still be handing out another build: do not mix them. */
      if (html.indexOf('content.js?v=' + BUILD + '"') < 0) throw new Error('not build ' + BUILD);
      var files = filesIn(html);
      return Promise.all(files.map(download)).then(function (responses) {
        return caches.open(CACHE).then(function (cache) {
          return Promise.all(files.map(function (f, i) { return cache.put(f, responses[i]); }))
            .then(function () { return cache.put('index.html', page); });
        });
      });
    });
  });
}

/* Keep this build and the one before it, for a page that is still open. */
function tidy() {
  return caches.keys().then(function (keys) {
    var old = keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; })
      .sort(function (a, b) { return Number(b.slice(PREFIX.length)) - Number(a.slice(PREFIX.length)); });
    return Promise.all(old.slice(1).map(function (k) { return caches.delete(k); }));
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(save().then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(tidy().then(function () { return self.clients.claim(); }));
});

/* The phone may erase the copy when it runs out of space: the page asks for it again. */
self.addEventListener('message', function (e) {
  if (e.data !== 'save' || !e.ports[0]) return;
  e.waitUntil(save().then(function () { e.ports[0].postMessage(true); },
    function () { e.ports[0].postMessage(false); }));
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  var home = new URL('./', self.location.href);
  if (e.request.method !== 'GET' || url.origin !== home.origin) return;
  if (url.searchParams.has('check')) return; /* "is there a newer build?" must ask the network */

  if (e.request.mode === 'navigate') {
    if (url.pathname !== home.pathname && url.pathname !== home.pathname + 'index.html') return;
    e.respondWith(caches.open(CACHE)
      .then(function (cache) { return cache.match('index.html'); })
      .then(function (hit) { return hit || fetch(e.request); }));
    return;
  }
  /* Assets carry ?v=BUILD, so an exact match is always the right build. */
  e.respondWith(caches.match(e.request).then(function (hit) { return hit || fetch(e.request); }));
});
