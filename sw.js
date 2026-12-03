// Lets TimeForge open without internet and install to a home screen.
// After you change index.html, change VERSION below (tf-site-v2, v3...) so phones get the new copy.
const VERSION = "tf-site-v1";
const CORE = ["./", "index.html", "manifest.webmanifest", "privacy.html",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
// React and the fonts live on other servers. Save them during install, because the page
// already requested them before this service worker took over, so they would otherwise
// be missing the first time someone opens TimeForge with no internet.
const OFFSITE = [
  "https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js",
  "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Manrope:wght@400;500;600;700;800&family=Inter:wght@400;600;800&family=Outfit:wght@400;600;800&family=Syne:wght@400;600;800&family=Plus+Jakarta+Sans:wght@400;600;800&family=Playfair+Display:wght@400;700&family=DM+Mono:wght@400;500&display=swap"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    await c.addAll(CORE);
    await Promise.all(OFFSITE.map(u => c.add(u).catch(() => {})));
    // The font stylesheet names the actual font files; save those too so an offline
    // TimeForge looks the same as an online one.
    try {
      const sheet = OFFSITE.find(u => u.indexOf("fonts.googleapis.com") >= 0);
      if (sheet) {
        const css = await (await fetch(sheet)).text();
        const files = (css.match(/https:\/\/fonts\.gstatic\.com[^)'"]+/g) || []).slice(0, 40);
        await Promise.all(files.map(u => c.add(u).catch(() => {})));
      }
    } catch (e) {}
  }).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // Your own files: try the network first so updates arrive, fall back to the saved copy.
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then(r =>
      r || (req.mode === "navigate" ? caches.match("index.html") : undefined))));
    return;
  }

  // React and fonts: use the saved copy, refresh it quietly in the background.
  if (/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
    e.respondWith(caches.open(VERSION).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(res => { c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});
