const CACHE_NAME = 'rp-studio-shell-v1';
const APP_SHELL = [
    './',
    './index.html',
    './css/styles.css',
    './manifest.json',
    './icons/icon-192.svg',
    './icons/icon-512.svg',
    './js/constants.js',
    './js/state.js',
    './js/utils.js',
    './js/firebase-config.js',
    './js/storage.js',
    './js/renderer.js',
    './js/ai-client.js',
    './js/memory.js',
    './js/app.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL))
            .catch(() => {})
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    // ข้ามโดเมนภายนอกทั้งหมด (Firebase, Google Fonts, Tailwind CDN, Gemini API)
    if (url.origin !== self.location.origin) return;

    // Network-first เพื่อให้ได้อัปเดตล่าสุดจาก GitHub Pages ทันที และใช้แคชเมื่อออฟไลน์
    event.respondWith(
        fetch(req)
            .then((res) => {
                if (res && res.status === 200 && res.type === 'basic') {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
                }
                return res;
            })
            .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
});
