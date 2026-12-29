// Keeps the app working without internet. Change VERSION with every release: phones then fetch the whole new
// version in the background and switch to it the next time the app is opened, never mixing old and new files.
const VERSION = '12';
const SHELL = `reps-app-${VERSION}`;
const LARGE = 'reps-tracking-1'; // change only when the files in vendor/ or models/ change
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icon.png', 'icon-512.png', 'figure.bin', 'muscles.png', 'thumbs.webp',
  'account.js', 'app.js', 'art.js', 'backup.js', 'body-map.js', 'body.js', 'body-picture.js', 'bodyart.js', 'browse.js', 'camera.js', 'card.js', 'charts.js', 'coach.js', 'counter.js',
  'dialog.js', 'dom.js', 'done.js', 'insights.js', 'plates.js', 'repbar.js', 'rest.js', 'edit.js', 'exercise.js', 'export.js', 'figure-camera.js', 'figure.js', 'follow.js', 'gear.js',
  'friends.js', 'friends-data.js', 'gesture.js', 'go.js', 'hold.js', 'join.js', 'library.js', 'library-more.js', 'people.js', 'plans-page.js', 'progress.js', 'progress-data.js', 'setlog.js', 'workouts.js', 'log.js', 'motions.js', 'movements.js', 'overlay.js', 'placement.js', 'player.js', 'pose.js',
  'prefs.js', 'record.js', 'review.js', 'server.js', 'settings.js', 'setup.js', 'share.js', 'social.js', 'speed.js', 'store.js', 'templates.js',
  'voice.js',
  'vendor/mediabunny.min.mjs', 'vendor/vision_bundle.mjs', 'vendor/vision_wasm_internal.js',
];
const isLarge = path => path.endsWith('.wasm') || path.endsWith('.task');
const PICTURES = 'reps-drawings-1'; // change only when files in img/ change
const isPicture = path => path.includes('/img/');

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('reps-') && ![SHELL, LARGE, PICTURES].includes(name)) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(isLarge(url.pathname) ? LARGE : isPicture(url.pathname) ? PICTURES : SHELL);
    const saved = await cache.match(event.request, { ignoreSearch: true });
    if (saved) return saved;
    const response = await fetch(event.request);
    // The tracking engine, models and drawings are kept once they've been needed, not before.
    // Storing happens alongside, so the page sees its progress and never waits for it.
    if (response.status === 200 && (isLarge(url.pathname) || isPicture(url.pathname))) event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));
    return response;
  })());
});
