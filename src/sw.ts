/// <reference lib="webworker" />
/**
 * Service worker (Workbox, injectManifest).
 *
 * Page loads (navigations) go to the network first, so an online visitor always gets the current release
 * from Hosting: /app/** gets the app shell, website paths their prerendered page, /admin its shell. The cache is
 * only the offline fallback (the last copy of that page, else the precached shell). It never answers /app with
 * the website shell from an older build.
 *
 * Updates: a new worker activates at once (skipWaiting + clients.claim) and deletes every cache that does not
 * belong to this build, so devices that still run an older worker move to the new release on the next load.
 * Open tabs are told a new version is ready (src/app/UpdatePrompt.tsx shows "Refresh"); no hard refresh needed.
 * Never caches API, auth or Firestore traffic: Firestore keeps its own offline cache.
 */
import { cleanupOutdatedCaches, getCacheKeyForURL, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute, setCatchHandler } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

const PAGES = 'pages-v3';
const RUNTIME = new Set([PAGES, 'fonts', 'images']);

// True when this worker replaces an older one (an update). A first install never reloads anything.
let replacing = false;
self.addEventListener('install', () => {
  replacing = !!self.registration.active;
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Delete caches from older builds (old page caches, old Workbox runtime caches); keep this build's precache.
      const precache = (await caches.keys()).filter((k) => k.startsWith('workbox-precache'));
      for (const key of await caches.keys()) if (!RUNTIME.has(key) && !precache.includes(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
  // After activation (not inside waitUntil: a reload must be served by this worker once it is active).
  // Tabs running this code answer FITME_ACK and show "Refresh". Tabs still running an older release cannot answer;
  // they are reloaded so they move to the current release without a hard refresh.
  if (!replacing) return;
  void (async () => {
    await new Promise((r) => setTimeout(r, 300));
    const tabs = await self.clients.matchAll({ type: 'window' });
    for (const c of tabs) c.postMessage({ type: 'FITME_UPDATED' });
    await new Promise((r) => setTimeout(r, 1500));
    for (const c of tabs) if (!acked.has(c.id)) await c.navigate(c.url).catch(() => undefined);
  })();
});

const acked = new Set<string>();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Navigations: network first (current release), cached copy only when offline. Firebase reserved paths
// (/__/auth/handler etc.), the APK redirect and files go straight to the network.
const pages = new NetworkFirst({
  cacheName: PAGES,
  networkTimeoutSeconds: 5,
  plugins: [new CacheableResponsePlugin({ statuses: [200] }), new ExpirationPlugin({ maxEntries: 40, maxAgeSeconds: 30 * 24 * 3600 })],
});
registerRoute(
  new NavigationRoute(
    async (options) => {
      try {
        return await pages.handle(options);
      } catch {
        // Offline and never visited: the precached shell (main.tsx picks the member app or the website by path).
        const key = getCacheKeyForURL('/');
        return (key && (await caches.match(key))) || (await matchPrecache('/offline')) || Response.error();
      }
    },
    { denylist: [/^\/__\//, /^\/download\/android/, /\/[^/?]+\.[a-z0-9]+$/i] },
  ),
);

const sameOrigin = (url: URL) => url.origin === self.location.origin;

registerRoute(
  ({ request, url }) => sameOrigin(url) && request.destination === 'font',
  new CacheFirst({ cacheName: 'fonts', plugins: [new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 365 * 24 * 3600 })] }),
);
registerRoute(
  ({ request, url }) => sameOrigin(url) && request.destination === 'image',
  new StaleWhileRevalidate({ cacheName: 'images', plugins: [new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 30 * 24 * 3600 })] }),
);

setCatchHandler(async ({ request }) => {
  if (request.destination === 'document') return (await matchPrecache('/offline')) ?? Response.error();
  return Response.error();
});

// Kept for pages from older builds that still send it.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
  if (event.data?.type === 'FITME_ACK' && event.source && 'id' in event.source) acked.add((event.source as Client).id);
});

// Server messages through Firebase Cloud Messaging (src/data/push.ts registers this worker). FCM's web payload
// carries { notification: { title, body }, data }; shown with the FitMe icon, opening data.route when tapped.
self.addEventListener('push', (event) => {
  let msg: { notification?: { title?: string; body?: string }; data?: Record<string, string> } = {};
  try {
    msg = event.data?.json() ?? {};
  } catch {
    return;
  }
  const n = msg.notification ?? {};
  if (!n.title && !n.body) return;
  event.waitUntil(self.registration.showNotification(n.title || 'FitMe', { body: n.body ?? '', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { route: msg.data?.route ?? '/app/' } }));
});

// Taps on notifications (server messages and reminders the open app shows, src/data/reminders.ts). Buttons
// (Add water, Done) are handed to an open FitMe tab, which saves them; otherwise the route opens.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification.data ?? {}) as { route?: string; extra?: Record<string, string> };
  const route = data.route?.startsWith('/') ? data.route : '/app/';
  event.waitUntil(
    (async () => {
      const tabs = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) as WindowClient[];
      const tab = tabs.find((c) => new URL(c.url).pathname.startsWith('/app'));
      if (event.action && tab) {
        tab.postMessage({ type: 'FITME_NOTIFICATION_ACTION', action: event.action, extra: data.extra ?? {}, at: Date.now() });
        return;
      }
      if (tab) {
        await tab.focus();
        tab.postMessage({ type: 'FITME_NAVIGATE', route });
        return;
      }
      await self.clients.openWindow(route.startsWith('/app') ? route : `/app${route}`);
    })(),
  );
});
