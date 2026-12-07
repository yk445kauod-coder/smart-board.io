const CACHE = 'smartboard-shell-v8';
const APP_SHELL = ['/', '/index.html', '/modern.html', '/legacy.html', '/smartboard-logo.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const assets = new Set();
    for (const page of ['/index.html', '/modern.html']) {
      const response = await fetch(page);
      const copy = response.clone();
      const html = await response.text();
      for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) assets.add(match[1]);
      await cache.put(page, copy);
    }
    // Add each asset independently: one flaky request must not abort the whole install.
    for (const url of new Set([...APP_SHELL, ...assets])) {
      await cache.add(url).catch(() => undefined);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const copy = response.clone();
          const key = url.pathname === '/modern.html' ? '/modern.html' : '/index.html';
          caches.open(CACHE).then(cache => cache.put(key, copy));
          return response;
        })
        .catch(async () => {
          const shell = url.pathname === '/modern.html' ? '/modern.html'
            : url.pathname === '/legacy.html' ? '/legacy.html' : '/index.html';
          return (await caches.match(shell, { ignoreVary: true }))
            ?? caches.match('/index.html', { ignoreVary: true });
        })
    );
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(event.request, { ignoreVary: true });
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy));
    }
    return response;
  })());
});

self.addEventListener('push', event => {
  let data = { title: 'SmartBoard AI', body: 'لديك تحديث جديد.', url: '/', tag: 'smartboard' };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'SmartBoard AI', {
      body: data.body || '',
      icon: data.icon || '/smartboard-logo.png',
      badge: '/smartboard-logo.png',
      tag: data.tag || 'smartboard',
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = event.notification.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      const existing = clients.find(client => new URL(client.url).pathname === new URL(target, self.location.origin).pathname);
      if (existing) return existing.focus();
      return self.clients.openWindow(target);
    })
  );
});
