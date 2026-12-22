/* Release-pinned offline shell; bump CACHE whenever game files change. */
const PREFIX = 'loc-map-';
const CACHE = PREFIX + 'v44-elimination-stats1';
const ROOT = self.registration.scope;
const PATHS = ['index.html', 'maps.html', 'generator.js', 'generator.js?v=angular-coasts1', 'game.js', 'game.js?v=turn-order1', 'economy.js', 'economy.js?v=turn-order1', 'conquest.js', 'conquest.js?v=medium-chance1', 'ai-strategies.js', 'ai-player.js', 'ui.js', 'ui.js?v=elimination-stats1', 'map-render.js', 'map-render.js?v=angular-coasts1', 'map-icons.js', 'map-icons.js?v=restored-sprites1', 'tap-action.js', 'tap-action.js?v=tight-hits1', 'pixel-panel.js', 'pixel-panel.js?v=player-color1', 'postgame.js', 'postgame.js?v=elimination-stats1', 'campaign-log.js', 'manifest.webmanifest', 'icon.svg', 'apple-touch-icon-gold.png', 'icon-gold-192.png', 'icon-gold-512.png', 'title-art.webp', 'pwa.js'];
const URLS = PATHS.map(path => new URL(path, ROOT).href);
const REQUIRED = new Set(URLS);
const HOME = new URL('index.html', ROOT).href;
const MAPS = new URL('maps.html', ROOT).href;
let filling = null;
async function fillCache() {
  if (filling)return filling;
  filling = (async() => {
    const cache = await caches.open(CACHE);
    const missing = (await Promise.all(URLS.map(async url => (await cache.match(url)) ? null: url))).filter(Boolean);
    if (missing.length)await cache.addAll(missing.map(url => new Request(url, {cache: 'reload'})));
    return cache;
  })();
  try {
    return await filling;
  } finally {
    filling = null;
  }
}
self.addEventListener('install', event => {
  // A fully downloaded update waits until the existing app has been closed.
  event.waitUntil(fillCache());
});
self.addEventListener('activate', event => {
  event.waitUntil((async() => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET')return;
  const url = new URL(request.url), root = new URL(ROOT);
  if (url.origin !== root.origin || !url.href.startsWith(ROOT))return;
  const isHome = request.mode === 'navigate' && (url.pathname === root.pathname || url.pathname === new URL(HOME).pathname);
  const isMaps = request.mode === 'navigate' && url.pathname === new URL(MAPS).pathname;
  const key = isHome ? HOME: isMaps ? MAPS: url.href;
  if (!REQUIRED.has(key))return;
  event.respondWith((async() => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(key);
    if (saved)return saved;
    const response = await fetch(new Request(key, {cache: 'reload'}));
    if (response.ok)await cache.put(key, response.clone());
    return response;
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'LOC_OFFLINE_STATUS' || !event.ports[0])return;
  event.waitUntil((async() => {
    try {
      await fillCache();
      event.ports[0].postMessage({ready: true, version: CACHE, count: URLS.length});
    }
    catch (error) {
      event.ports[0].postMessage({ready: false, reason: String(error)});
    }
  })());
});
