// Lets the course open without a connection. Pages, code and lessons come from
// the network when there is one, so an update is never held back. Recordings
// don't change once made, so they come from the phone if it has them.
const CACHE = 'harf-bezan-1';
const SHELL = ['./', 'app.js', 'builder.js', 'sentence.js', 'warmup.js', 'style.css', 'favicon.svg', 'manifest.webmanifest',
  'fonts/vazirmatn-900.woff2', 'fonts/barlow-400.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-ext-400.woff2', 'fonts/barlow-ext-600.woff2',
  'lessons/index.json'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL);
  const ids = await (await cache.match('lessons/index.json')).json();
  await cache.addAll(ids.map(id => `lessons/${id}.json`));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('harf-bezan-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (!url.pathname.endsWith('.mp3')) { e.respondWith(fresh(e.request)); return; }
  e.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(url.href);
    if (saved) return part(saved, e.request.headers.get('range'));
    // The long recordings start playing straight away, and are saved alongside.
    if (url.pathname.includes('/audio/listen/')) {
      e.waitUntil(save(url.href).catch(() => {}));
      return fetch(e.request);
    }
    return part(await save(url.href), e.request.headers.get('range'));
  })());
});

const saving = new Map();
function save(href) {
  if (!saving.has(href)) {
    saving.set(href, (async () => {
      const whole = await fetch(href);
      if (whole.ok) await (await caches.open(CACHE)).put(href, whole.clone());
      return whole;
    })().finally(() => saving.delete(href)));
  }
  return saving.get(href).then(r => r.clone());
}

// Phones ask for sound in slices, and Safari won't play a reply that isn't one.
async function part(response, range) {
  const asked = /^bytes=(\d+)-(\d*)$/.exec(range ?? '');
  if (!asked || !response.ok) return response;
  const body = await response.arrayBuffer();
  const from = Number(asked[1]);
  const to = Math.min(asked[2] ? Number(asked[2]) : Infinity, body.byteLength - 1);
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${body.byteLength}` } });
  return new Response(body.slice(from, to + 1), {
    status: 206,
    headers: { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': String(to - from + 1), 'Content-Range': `bytes ${from}-${to}/${body.byteLength}` },
  });
}

async function fresh(request) {
  const cache = await caches.open(CACHE);
  try {
    const now = await fetch(request);
    if (now.ok) await cache.put(request.url, now.clone());
    return now;
  } catch (error) {
    const saved = await cache.match(request.url);
    if (saved) return saved;
    throw error;
  }
}
