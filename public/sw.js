/**
 * The smallest service worker that does two useful things and no harmful ones.
 *
 * It exists mostly so a phone will offer to install this: Chrome will not show
 * the install prompt for a page with no service worker, and installing is the
 * point of putting a QR code on a table.
 *
 * It is deliberately **network first**. A game talks to a server over a socket,
 * so stale code is worse than a slow load: a cached client from last week could
 * speak a protocol this week's server does not. The cache is only ever a
 * fallback for when the network is not there — which is exactly the state a
 * phone is in when somebody opens the app to practise solo on the bus.
 */
const CACHE = 'sociovia-v1';

/**
 * Just enough to open the app and join a table.
 *
 * Deliberately not core/: those ~80 KB are the rules engine, which only solo
 * practice and a hosting phone need. Pushing them at every phone that walks
 * into the bar is the thing this is trying to avoid. The fetch handler below
 * caches them the first time somebody actually practises.
 */
const SHELL = [
  '/',
  '/css/style.css',
  '/js/app.js',
  '/js/net.js',
  '/js/party.js',
  '/js/side.js',
  '/js/find.js',
  '/js/feedback.js',
  '/js/gizmos.js',
  '/js/motion.js',
  '/shared/protocol.js',
  '/shared/looks.js',
  '/favicon.svg',
];

self.addEventListener('install', (event) => {
  // A missing file must not fail the whole install, so each is added alone.
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(SHELL.map((path) => cache.add(path).catch(() => {})))),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Only this origin, only plain reads. Anything else goes straight to the
  // network — a WebSocket upgrade or a /discover probe must never be answered
  // from a cache.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (/\/(?:discover|tables|ws)$/.test(new URL(request.url).pathname)) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(request).then((hit) => hit ?? caches.match('/'))),
  );
});
