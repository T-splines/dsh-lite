const CACHE = 'dsh-lite-v37'
const SHELL = [
  '/lite/',
  '/lite/app.js?v=37',
  '/lite/i18n.js?v=37',
  '/lite/style.css?v=37',
  '/lite/theme.css?v=37',
  '/lite/theme.js?v=37',
  '/lite/question-answers.js?v=37',
  '/lite/manifest.webmanifest',
  '/lite/icon-192.png',
  '/lite/icon-512.png',
  '/lite/favicon.svg',
]

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await Promise.all(SHELL.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' })
      if (!response.ok) throw new Error(`dsh-lite: precache ${url} failed with ${response.status}`)
      await cache.put(url, response)
    }))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const sessionId = event.notification.data?.sessionId
  const target = new URL('/lite/', self.location.origin)
  if (typeof sessionId === 'string' && sessionId.length > 0) target.searchParams.set('session', sessionId)
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).pathname.startsWith('/lite/')) {
        await client.focus()
        if (typeof sessionId === 'string' && sessionId.length > 0) {
          client.postMessage({ type: 'dsh-lite:open-session', sessionId })
        }
        return
      }
    }
    await self.clients.openWindow(target.href)
  })())
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/lite/')))
    return
  }

  event.respondWith(
    caches.match(event.request).then((hit) => {
      if (hit !== undefined) return hit
      return fetch(event.request).then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {})
        }
        return response
      })
    }),
  )
})
