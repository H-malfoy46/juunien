/* 十二宴 電波がなくても遊べるようにする仕組み（Service Worker）
   ・ネットにつながる時は、いつも最新を取りに行き、取れた物をスマホに保存し直す
   ・つながらない時だけ、保存しておいた物を使う
   更新を出したら VERSION を1つ上げる（古い保存を消すため） */
const VERSION = 'juunien-v13';
const FILES = [
  './', 'index.html', 'rules.html', 'style.css', 'common.js', 'art.js', 'engine.js', 'sound.js', 'record.js', 'ui.js',
  'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('juunien-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    // ブラウザの一時保存（GitHub は10分持たせる）を使わず、毎回サイトに「変わったか」を確かめる
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })
      // 同じ住所の別サイトの保存は見ない（自分の保存だけから探す）
      .catch(() => caches.open(VERSION).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || c.match('./'))))
  );
});
