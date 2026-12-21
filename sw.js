/* Execution Check v1.0 — service worker
   Page: network first, saved copy when offline. App files and libraries: saved copy (their address changes with the version).
   Database, AI and anything else: never touched. Rings the phone for alerts, also when the app is closed. */
'use strict';
var V = '1.0.3', CACHE = 'ec-' + V, q = '?v=' + V;
var SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/vmm-logo.png']
  .concat(['theme', 'base', 'layout'].map(function (x) { return 'css/' + x + '.css' + q; }))
  .concat('config core icons ui photo consent login store store-ui forms am am-ui hosupport ai alerts broadcast snap admin builder builder-ui mailers stores submissions dashboard dashboard-ui adoption push wire'.split(' ').map(function (x) { return 'js/' + x + '.js' + q; }));
var LIBS = ['cdnjs.cloudflare.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () { }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return /^(ec|ecp)-/.test(k) && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request; if (r.method !== 'GET') return;
  var u = new URL(r.url), own = u.origin === self.location.origin;
  if (own && r.mode === 'navigate') {
    if (u.href.split(/[?#]/)[0].replace(/index\.html$/, '') !== self.registration.scope) return;
    e.respondWith(fetch(r).then(function (x) { if (x.ok) { var cp = x.clone(); caches.open(CACHE).then(function (c) { c.put('./', cp); }); } return x; }).catch(function () { return caches.open(CACHE).then(function (c) { return c.match('./'); }).then(function (h) { return h || Response.error(); }); }));
    return;
  }
  if (!own && (LIBS.indexOf(u.hostname) < 0 || (u.hostname === 'www.gstatic.com' && u.pathname.indexOf('/firebasejs/') !== 0))) return;
  if (own && !/\.(js|css|png|webmanifest)$/.test(u.pathname)) return;
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(r).then(function (h) { return h || fetch(r).then(function (x) { if (x.ok || x.type === 'opaque') c.put(r, x.clone()); return x; }); }); }));
});
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data.json(); d = d.data || d; } catch (x) { }
  e.waitUntil(self.registration.showNotification(d.title || 'Execution Check', {
    body: d.body || '', tag: 'ec-' + (d.id || 'alert'), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', requireInteraction: !!d.urgent,
    vibrate: d.urgent ? [400, 200, 400, 200, 400] : [200], data: { open: d.subjectId || '' }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close(); var d = e.notification.data || {}, id = d.open || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    var mine = l.filter(function (c) { return c.url.split(/[?#]/)[0].replace(/index\.html$/, '') === self.registration.scope && 'focus' in c; })[0];
    if (mine) { if (id) mine.postMessage({ open: id }); return mine.focus(); }
    return self.clients.openWindow('./' + (id ? '?open=' + encodeURIComponent(id) : ''));
  }));
});
