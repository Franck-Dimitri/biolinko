/*
 * Application Biolinko (espace vendeur). Seuls les fichiers publics et figés sont gardés sur le téléphone.
 * Jamais les pages ni les données : soldes, commandes et clients viennent toujours du serveur.
 */
const STATIC = 'biolinko-static-v1';
const OFFLINE = '/offline.html';
const ICON = '/images/pwa/icon-192.png';
const MAX_FILES = 150;

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(STATIC)
            .then((cache) => cache.addAll([OFFLINE, ICON]))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k.startsWith('biolinko-') && k !== STATIC).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

// /build/ : noms versionnés par Vite, un fichier ne change jamais de contenu
const isStatic = (url) => url.origin === self.location.origin && /^\/build\/assets\//.test(url.pathname);

async function fromCache(request) {
    const cache = await caches.open(STATIC);
    const hit = await cache.match(request);
    if (hit) return hit;

    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone());
        // Anciennes versions de l'application : les plus vieux fichiers partent d'abord
        const old = (await cache.keys()).filter((r) => isStatic(new URL(r.url)));
        await Promise.all(old.slice(0, Math.max(0, old.length - MAX_FILES)).map((r) => cache.delete(r)));
    }
    return response;
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
    } else if (isStatic(new URL(request.url))) {
        event.respondWith(fromCache(request));
    } else if (request.url === self.location.origin + ICON) {
        event.respondWith(caches.match(ICON).then((hit) => hit || fetch(request)));
    }
});

/* Notifications : le texte vient du serveur, un toucher ouvre la page concernée dans l'application. */
self.addEventListener('push', (event) => {
    let m = {};
    try { m = event.data?.json() ?? {}; } catch { /* message illisible : texte par défaut */ }
    // Application ouverte : sa cloche se met à jour
    const refresh = self.clients.matchAll({ type: 'window' }).then((list) => list.forEach((c) => c.postMessage('notification')));
    event.waitUntil(refresh.catch(() => {}));
    event.waitUntil(self.registration.showNotification(m.title || 'Biolinko', {
        body: m.body || 'Ouvrez Biolinko pour voir les nouveautés.',
        tag: m.tag,
        icon: ICON,
        badge: '/images/pwa/badge-96.png',
        lang: 'fr',
        data: { url: m.url || '/dashboard' },
    }));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL(event.notification.data?.url || '/dashboard', self.location.origin).href;
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: 'window' });
        const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
        if (!open) return self.clients.openWindow(url);
        await open.focus();
        return open.navigate(url).catch(() => self.clients.openWindow(url));
    })());
});
