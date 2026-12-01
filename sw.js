// Service Worker – cho phép mở phần mềm khi mất mạng và tự nhận phiên bản mới.
// Khi nâng cấp phần mềm: tăng số VERSION bên dưới (và APP_VERSION trong app.js).
// Dữ liệu thu chi nằm trên Firebase nên cập nhật phần mềm KHÔNG làm mất dữ liệu.
const VERSION = 'v1.0.1';
const SHELL = `shell-${VERSION}`;
const RUNTIME = 'runtime-v1';
const FILES = [
  './', 'index.html', 'styles.css?v=1.0.0', 'app.js?v=1.0.0', 'app.js', 'calc.js', 'db.js', 'icons.js', 'firebase-config.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Không can thiệp kết nối dữ liệu Firebase (Firestore/Auth tự xử lý ngoại tuyến)
  if (/googleapis\.com$/.test(url.hostname) && !url.hostname.startsWith('fonts.')) return;
  if (url.hostname.endsWith('firebaseio.com') || url.hostname.includes('identitytoolkit') || url.hostname.includes('securetoken')) return;

  // Thư viện Firebase & phông chữ: có phiên bản cố định → ưu tiên bộ nhớ đệm
  if (url.hostname === 'www.gstatic.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'fonts.googleapis.com') {
    e.respondWith(cacheFirst(req));
    return;
  }

  // Tệp của phần mềm: ưu tiên mạng (luôn lấy bản mới nhất), mất mạng thì dùng bản đã lưu
  if (url.origin === self.location.origin) {
    e.respondWith(networkFirst(req));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(RUNTIME);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req, { cache: 'no-store' });
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req, { ignoreSearch: req.mode === 'navigate' })) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
    if (hit) return hit;
    throw err;
  }
}
