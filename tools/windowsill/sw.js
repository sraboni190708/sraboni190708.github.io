// Keeps Windowsill working without internet. Fresh files first, the saved copy when offline.
const C = 'windowsill-8', F = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/vendor.js', 'js/live.js', 'js/edit.js', 'js/embeds.js', 'js/render.js', 'js/store.js', 'js/repo.js', 'js/github.js', 'js/merge.js', 'js/code.js', 'js/scenes.js', 'js/window.js', 'js/sound.js', 'js/starter.js', 'fonts/averia-serif-libre-latin-400-normal.woff2', 'fonts/averia-serif-libre-latin-700-normal.woff2', 'fonts/averia-serif-libre-latin-400-italic.woff2', 'fonts/averia-serif-libre-latin-700-italic.woff2', 'fonts/nunito-latin-wght-normal.woff2', 'img/icon.svg', 'manifest.webmanifest'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('windowsill-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL(registration.scope).pathname)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
