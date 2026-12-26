const BUILD = "16b9ead600fee2fe";
const FILES = [
    "css/style.css",
    "img/favicon.svg",
    "img/icon-180.png",
    "img/icon-192.png",
    "img/icon-512.png",
    "img/icon-maskable-512.png",
    "./",
    "js/app.js",
    "js/calculator.js",
    "js/calendar.js",
    "js/compare.js",
    "js/device-dialog.js",
    "js/device-list.js",
    "js/device-text.js",
    "js/dialog.js",
    "js/dom.js",
    "js/format.js",
    "js/install.js",
    "js/link.js",
    "js/notice.js",
    "js/period-dialog.js",
    "js/presets.js",
    "js/rows.js",
    "js/rules.js",
    "js/slots.js",
    "js/state.js",
    "js/storage.js",
    "js/tariff-dialog.js",
    "js/tariff-text.js",
    "js/transfer.js",
    "js/validation.js",
    "js/version.js",
    "manifest.webmanifest",
];
const CACHE = `kwh-${BUILD}`;

self.addEventListener("install", (e) => {
    const fresh = FILES.map((f) => new Request(f, { cache: "reload" }));
    e.waitUntil(
        caches
            .open(CACHE)
            .then((c) => c.addAll(fresh))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (e) => {
    const isOld = (key) => key.startsWith("kwh-") && key !== CACHE;
    e.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter(isOld).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (e) => {
    const { request } = e;
    if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
    const key = request.mode === "navigate" ? "./" : request;
    e.respondWith(
        caches
            .open(CACHE)
            .then((c) => c.match(key, { ignoreSearch: true }))
            .then((hit) => hit || fetch(request)),
    );
});
