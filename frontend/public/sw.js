// Service worker mínimo de RentaFácil HN.
// Navegación: red primero y, sin conexión, la página offline.
// Solo se cachean assets estáticos del mismo origen; nunca /api ni otros dominios (Supabase, Render).
const CACHE = 'rentafacil-v1'
const PRECACHE = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png'
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    self.caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.caches.keys()
      .then((claves) => Promise.all(
        claves.filter((clave) => clave !== CACHE).map((clave) => self.caches.delete(clave))
      ))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => self.caches.match('/offline.html'))
    )
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      self.caches.match(request).then((enCache) => {
        if (enCache) return enCache
        return fetch(request).then((respuesta) => {
          if (respuesta.ok) {
            const copia = respuesta.clone()
            event.waitUntil(self.caches.open(CACHE).then((cache) => cache.put(request, copia)))
          }
          return respuesta
        })
      })
    )
  }
})
