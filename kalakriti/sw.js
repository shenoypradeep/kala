/* The app moved to /kriti/app/. This retires the old offline copy kept by phones that installed it at /kalakriti/:
   it clears the old caches, unregisters itself, and reloads open pages so they reach the forwarding page. */
self.addEventListener("install", function(){ self.skipWaiting(); });
self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return /^(kalakriti|kriti)-/.test(k); }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.registration.unregister(); })
    .then(function(){ return self.clients.matchAll({ type: "window" }); })
    .then(function(cs){ cs.forEach(function(c){ c.navigate(c.url); }); }));
});
