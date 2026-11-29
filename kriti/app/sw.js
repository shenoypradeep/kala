/* Kriti: keeps the app usable offline. Network first, so a new version is picked up whenever there is a connection. */
var CACHE = "kriti-20261130";
var SHELL = ["./", "index.html", "app.css?v=20261130", "app.js?v=20261130", "manifest.json",
  "../../base.css?v=20261129", "../../vs.css?v=20261129", "../../kala.js?v=20261129", "../../assets/logo-128.png"];
self.addEventListener("install", function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(SHELL); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener("fetch", function(e){
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(function(r){
    if (r.ok && new URL(e.request.url).origin === location.origin) {
      var copy = r.clone(); caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
    }
    return r;
  }).catch(function(){ return caches.match(e.request); }));
});
