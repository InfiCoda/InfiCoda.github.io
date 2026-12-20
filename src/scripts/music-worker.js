// The static Astro endpoint supplies paths and version. No page or API responses are cached.
const { paths, version } = self.playlist;
const prefix = 'coda-bgm-v1-';
const cacheName = prefix + version;
const downloads = new Map();

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
})()));

// Keep the full 200 response for Cache Storage. A simultaneous play can take
// another branch of the stream without waiting for a prefetch to finish.
function load(path) {
  if (downloads.has(path)) return downloads.get(path);
  const job = (async () => {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(path);
    if (hit) return { response: hit, saved: Promise.resolve() };
    const response = await fetch(path, { cache: 'no-cache' });
    if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('audio/')) {
      throw new Error('Invalid audio response');
    }
    return { response, saved: cache.put(path, response.clone()) };
  })();
  downloads.set(path, job);
  const release = () => downloads.delete(path);
  job.then(item => item.saved).then(release, release);
  return job;
}

// A slow worker installation can miss the first direct media request.
// Warm the other tracks first so that the current stream keeps priority.
self.addEventListener('message', event => {
  if (event.data === 'prepare-after-start') {
    event.waitUntil(preparePlaylist(paths[0], true).catch(() => {}));
  }
});

async function preparePlaylist(path, lateStart = false) {
  const first = paths.indexOf(path);
  const connection = self.navigator.connection;
  const conserve = connection?.saveData || /2g/.test(connection?.effectiveType);
  if (conserve && lateStart) return;
  const start = lateStart ? 1 : 0;
  const limit = conserve ? 1 : paths.length;
  for (let i = start; i < start + limit; i++) {
    const item = await load(paths[(first + i) % paths.length]);
    await item.saved;
  }
}

// Media elements use byte ranges, including Safari's initial bytes=0-1 probe.
// Stream the usual first request immediately. Slice only for seeks and probes.
async function serve(request, path) {
  const range = request.headers.get('range');
  const match = range?.match(/^bytes=(\d+)-(\d*)$/);
  if (range && !match) return fetch(request);
  const { response } = await load(path);
  if (!match) return response.clone();
  const size = Number(response.headers.get('content-length'));
  if (!size || response.headers.has('content-encoding')) return fetch(request);
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  let body;
  if (!start && end === size - 1) {
    body = response.clone().body;
  } else if (!start && end < 1024) {
    const reader = response.clone().body.getReader();
    const { value } = await reader.read();
    void reader.cancel();
    if (!value || value.length <= end) return fetch(request);
    body = value.slice(0, end + 1);
  } else {
    body = (await response.clone().blob()).slice(start, end + 1);
  }
  return new Response(body, {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('content-type'),
      'Content-Length': String(end - start + 1),
      'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
      'Accept-Ranges': 'bytes'
    }
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      url.search || !paths.includes(url.pathname)) return;
  event.respondWith(serve(request, url.pathname).catch(() => fetch(request)));
  event.waitUntil(preparePlaylist(url.pathname).catch(() => {}));
});
