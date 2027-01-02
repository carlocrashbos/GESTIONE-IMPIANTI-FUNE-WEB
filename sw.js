const CACHE_NAME = 'gifu-shell-v8';
const RUNTIME_CACHE = 'gifu-runtime-v1';
const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
const SUPABASE_SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    // Keep the SDK available for the application shell when the device is offline.
    // The application still needs a network connection for authentication and cloud data.
    try {
      const response = await fetch(SUPABASE_SDK, { mode: 'cors', cache: 'no-cache' });
      if (response.ok) await (await caches.open(RUNTIME_CACHE)).put(SUPABASE_SDK, response);
    } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE_NAME && key !== RUNTIME_CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // The only third-party runtime dependency currently used by index.html.
  if (url.origin === 'https://cdn.jsdelivr.net' && url.pathname.startsWith('/npm/@supabase/supabase-js@2')) {
    event.respondWith((async () => {
      const cache = await caches.open(RUNTIME_CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        const cached = await cache.match(request) || await cache.match(SUPABASE_SDK);
        if (cached) return cached;
        return new Response('Libreria Supabase non disponibile offline. Apri l’app una volta con Internet.', {
          status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/index.html') || url.pathname.endsWith('/')) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) (await caches.open(CACHE_NAME)).put(request, response.clone());
        return response;
      } catch (_) {
        return (await caches.match(request)) || (await caches.match('./index.html'));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try { return await fetch(request); }
    catch (_) { return new Response('', { status: 504, statusText: 'Offline' }); }
  })());
});
