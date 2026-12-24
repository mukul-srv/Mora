// Offline shell. shortcut: old hashed assets stay until CACHE is renamed; bump it if storage grows.
const CACHE = 'mora-v1'

// A host may answer a missing asset with index.html; never keep that under an asset's name
const isAsset = response => response.ok && !(response.headers.get('content-type') || '').includes('text/html')

// Caches the shell and every asset it names, following lazy chunks through the scripts.
async function precache(shell) {
  const cache = await caches.open(CACHE)
  const html = await shell.clone().text()
  if (html === await (await cache.match('/'))?.text()) return
  const seen = new Set()
  const queue = [html]
  for (const text of queue) {
    for (const [, name] of text.matchAll(/["'`](?:\.\/|\/?assets\/)([\w.-]+\.(?:js|css|woff2?|png|jpe?g|svg|webp))["'`]/g)) {
      const url = `/assets/${name}`
      if (seen.has(url)) continue
      seen.add(url)
      let response = await cache.match(url)
      if (!response) {
        response = await fetch(url)
        if (!isAsset(response)) continue
        await cache.put(url, response.clone())
      }
      if (/\.(js|css)$/.test(name)) queue.push(await response.text())
    }
  }
  await cache.put('/', shell) // last, so a cached shell always has its assets
}

self.addEventListener('install', event => {
  self.skipWaiting()
  event.waitUntil(fetch('/').then(response => response.ok ? precache(response) : Promise.reject(new Error('shell'))))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(n => n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) event.waitUntil(precache(response.clone()).catch(() => {}))
      return response
    }).catch(async () => (await caches.match('/')) ?? Response.error()))
  } else if (url.pathname.startsWith('/assets/') || request.destination === 'font') {
    event.respondWith(caches.match(request, { ignoreVary: true }).then(hit => hit ?? fetch(request).then(response => {
      if (isAsset(response)) {
        const copy = response.clone()
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)))
      }
      return response
    })))
  }
})
