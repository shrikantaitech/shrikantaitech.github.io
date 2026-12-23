const CACHE_NAME = 'shrikantai-dentaldesk-v4';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './sitemap.xml',
  './robots.txt',
  './css/style.css',
  './css/desk.css',
  './assets/icons/desk.svg',
  './assets/clinic.svg',
  './js/aditi-inbox.js',
  './js/clinic-day.js',
  './css/responsive.css',
  './js/app.js',
  './js/utils.js',
  './js/icons.js',
  './js/storage.js',
  './js/recall-engine.js',
  './js/charts.js',
  './js/dashboard.js',
  './js/patients.js',
  './js/appointments.js',
  './js/recall-queue.js',
  './js/treatments.js',
  './js/prescriptions.js',
  './js/billing.js',
  './js/followups.js',
  './js/calendar.js',
  './js/campaigns.js',
  './js/analytics.js',
  './js/settings.js',
  './js/shortcuts.js',
  './js/qr.js',
  './js/dental-chart.js',
  './js/vendor/chart.esm.js',
  './js/vendor/qrcode.esm.js',
  './js/vendor/jsqr.esm.js',
  './assets/icons/radar-icon.svg',
  './assets/og-card.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => Promise.resolve())
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith('shrikantai-dentaldesk-') && key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
