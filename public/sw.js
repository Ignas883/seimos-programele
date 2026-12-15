// Service worker: įdiegimas į telefoną ir push pranešimai.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { title: 'Šeimos programėlė', body: event.data?.text() } }
  const scope = self.registration.scope
  event.waitUntil(
    self.registration.showNotification(data.title || 'Šeimos programėlė', {
      body: data.body || '',
      tag: data.tag,
      renotify: !!data.tag,
      icon: scope + 'icon-192.png',
      badge: scope + 'icon-192.png',
      data: { url: data.url || scope },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url || self.registration.scope
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const tab = new URL(url, self.registration.scope).searchParams.get('tab')
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
          if (tab) c.postMessage({ type: 'open-tab', tab })
          return c.focus()
        }
      }
      return self.clients.openWindow(url)
    })
  )
})
