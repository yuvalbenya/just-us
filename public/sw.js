/* Just Us service worker – app shell caching, offline page, Web Push.
   Never caches Supabase/API responses, so no couple data is stored in Cache Storage. */
const SHELL = 'justus-shell-v1'
const RUNTIME = 'justus-runtime-v1'
const SHELL_URLS = ['/', '/offline.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/badge-72.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_URLS)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, RUNTIME].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return          // Supabase, fonts etc. – straight to network
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/.netlify/')) return

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put('/', copy)); return res })
        .catch(async () => (await caches.match('/')) || (await caches.match('/offline.html'))),
    )
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(RUNTIME).then((c) => c.put(req, copy)) }
        return res
      })),
    )
  }
})

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'LOGOUT') {
    e.waitUntil(caches.delete(RUNTIME))
    self.registration.getNotifications().then((ns) => ns.forEach((n) => n.close()))
  }
})

self.addEventListener('push', (e) => {
  let data = {}
  try { data = e.data ? e.data.json() : {} } catch { data = { title: 'Just Us', body: e.data && e.data.text() } }
  const title = data.title || 'Just Us'
  const opts = {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    dir: 'rtl',
    lang: 'he',
    data: { url: data.url || '/' },
    vibrate: [80, 40, 80],
  }
  e.waitUntil(Promise.all([
    self.registration.showNotification(title, opts),
    typeof data.badge === 'number' && self.navigator && self.navigator.setAppBadge ? self.navigator.setAppBadge(data.badge).catch(() => {}) : null,
  ]))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const target = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin) {
        await c.focus()
        if ('navigate' in c) return c.navigate(target)
        return
      }
    }
    return self.clients.openWindow(target)
  })())
})
