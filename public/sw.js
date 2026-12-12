// Merge Conflict service worker: the whole game runs in the browser, so once its files are
// cached it plays without a connection (only the ranking, news and AI colleagues need one).
//
// - Pages: network first, the cached page when offline (so a new deploy shows up at once).
// - /assets/* (Vite names them by content), /voice/* (recorded lines, versioned by ?v=) and the CDN (fonts, Python, versioned URLs): cache
//   first, filled the first time they are used.
// - /api/*: never cached.
const VERSION = 'mc-v1'
const SHELL = ['/', '/favicon.svg', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png']
const CDN = 'https://cdn.jsdelivr.net/'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function cacheFirst(request) {
  const cache = await caches.open(VERSION)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  // Opaque CDN answers (no CORS) are kept too: they are what the page asked for.
  if (res.ok || res.type === 'opaque') cache.put(request, res.clone())
  return res
}

async function networkFirst(request) {
  const cache = await caches.open(VERSION)
  try {
    const res = await fetch(request)
    if (res.ok) cache.put('/', res.clone())
    return res
  } catch {
    return (await cache.match('/')) ?? Response.error()
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const same = url.origin === self.location.origin
  if (same && url.pathname.startsWith('/api/')) return
  // The about page is a page of its own; only the game page is kept for offline play.
  if (request.mode === 'navigate') {
    if (same && (url.pathname === '/' || url.pathname === '/index.html')) event.respondWith(networkFirst(request))
    return
  }
  if (
    (same &&
      (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/voice/') || SHELL.includes(url.pathname))) ||
    request.url.startsWith(CDN)
  )
    event.respondWith(cacheFirst(request))
})
