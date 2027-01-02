// Change the version when publishing a new offline bundle.
const prefix = 'supper-planner-'
const cacheName = prefix + 'v5'
const files = [
  './', './index.html', './style.css', './app.js', './planner.js', './recipe.js', './discover.js',
  './manifest.webmanifest', './Transfer.scriptable', './update.html', './update.js',
  'assets/icons.svg', 'assets/dm-sans.woff2', 'assets/fraunces.woff2',
  'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png',
  ...['tomato','groceries','basil','pasta','curry','tacos','ramen','salmon','pizza']
    .map(name => 'assets/' + name + '.webp')
]

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await cache.addAll(files.map(path => new Request(path, {cache:'reload'})))
    // Only replace the previous worker once the whole bundle is available.
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    return await cache.match(event.request, {ignoreSearch:true}) || fetch(event.request)
  })())
})
