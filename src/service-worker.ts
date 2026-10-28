import { build, files, version } from '$service-worker';

const CACHE_NAME = `ascend-${version}`;
const PRECACHE_URLS = [...build, ...files];

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
			)
	);
});

self.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') return;
	event.respondWith(caches.match(event.request).then((cached) => cached ?? fetch(event.request)));
});

// Rest alerts sent by the server while the phone is locked or Ascend is in the background.
const worker = self as unknown as ServiceWorkerGlobalScope;

worker.addEventListener('push', (event) => {
	const payload = (event.data?.json() ?? {}) as {
		title?: string;
		body?: string;
		tag?: string;
		url?: string;
	};
	event.waitUntil(
		worker.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
			// The open page chimes on its own; a notification on top would be noise.
			if (clients.some((client) => client.visibilityState === 'visible' && client.focused)) return;
			return worker.registration.showNotification(payload.title ?? 'Ascend', {
				body: payload.body,
				tag: payload.tag ?? 'ascend',
				icon: '/brand/ascend-icon.png',
				badge: '/brand/ascend-icon.png',
				data: { url: payload.url ?? '/' },
				// A new rest alert replaces the last one and should still buzz.
				renotify: true,
				requireInteraction: false
			} as NotificationOptions);
		})
	);
});

worker.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const url = (event.notification.data as { url?: string } | null)?.url ?? '/';
	event.waitUntil(
		worker.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
			const open = clients.find((client) => new URL(client.url).pathname.startsWith(url));
			if (open) return open.focus();
			return worker.clients.openWindow(url);
		})
	);
});
