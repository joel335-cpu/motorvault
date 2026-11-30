const CACHE = 'motorvault-v1';
const SHELL = [
  './', './index.html', './style.css', './app.js', './db.js', './model.js', './backup.js',
  './manifest.webmanifest', './assets/garage.webp', './assets/icon-180.png',
  './assets/icon-192.png', './assets/icon-512.png'
];
const navigation = new URL('./index.html', self.location.href).href;
const cachedURLs = new Set(SHELL.map(path => new URL(path,self.location.href).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(path => new Request(path,{cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key=>key.startsWith('motorvault-') && key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate' || cachedURLs.has(request.url)) {
    event.respondWith(caches.open(CACHE)
      .then(cache=>cache.match(request.mode === 'navigate' ? navigation : request))
      .then(response=>response || fetch(request)));
  }
});
