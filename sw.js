// Przy KAŻDEJ zmianie plików aplikacji podnieś numer wersji, wtedy telefon pobierze nową.
// Service worker rusza tylko pliki aplikacji, nigdy danych (te są w IndexedDB).
const WERSJA = 'drinki-v1';
const PLIKI = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'js/app.js', 'js/baza.js', 'js/logika.js',
  'js/przepisy.js', 'js/skladniki.js', 'js/szklo.js', 'icons/ikona-192.png', 'icons/ikona-512.png', 'icons/ikona-maska-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(WERSJA).then((c) => c.addAll(PLIKI.map((p) => new Request(p, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((k) => Promise.all(k.filter((n) => n.startsWith('drinki-') && n !== WERSJA).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'aktualizuj') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const szukaj = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(WERSJA).then((c) => c.match(szukaj, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
