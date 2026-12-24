// 只管理本项目路径下、以 PRE 开头的缓存；别的网站（包括同域名下的）一概不碰
const PRE = "sj3|" + new URL("./", self.location).pathname + "|", C = PRE + "e763ef27", AUD = PRE + "audio", ROOT = new URL("./", self.location).href;
self.addEventListener("install", e => { e.waitUntil(caches.open(C).then(c => c.addAll(["./", "./index.html"].map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
async function sweep() {
  for (const k of await caches.keys()) {
    if (k.startsWith(PRE) && k !== C && k !== AUD) await caches.delete(k);
    // V2 用过 andale-xxxxxxxx。只有里面每一条都是本路径的首页，才算是自己的旧缓存
    else if (/^andale-[0-9a-f]{8}$/.test(k)) { const ks = await (await caches.open(k)).keys(); if (ks.length && ks.every(r => r.url === ROOT || r.url === ROOT + "index.html" || r.url === ROOT + "sw.js")) await caches.delete(k); }
  }
}
self.addEventListener("activate", e => { e.waitUntil(sweep().then(() => self.clients.claim())); });
async function audio(req) {
  const hit = await (await caches.open(AUD)).match(req.url.split("?")[0]); if (!hit) return fetch(req);
  const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || ""); if (!rg) return hit; const buf = await hit.arrayBuffer(), n = buf.byteLength; let a = rg[1] === "" ? n - Number(rg[2]) : Number(rg[1]), b = rg[1] !== "" && rg[2] !== "" ? Math.min(Number(rg[2]), n - 1) : n - 1; if (a < 0) a = 0;
  if (a >= n || a > b) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${n}` } });
  return new Response(buf.slice(a, b + 1), { status: 206, headers: { "Content-Type": "audio/mpeg", "Content-Range": `bytes ${a}-${b}/${n}`, "Content-Length": String(b - a + 1), "Accept-Ranges": "bytes" } });
}
self.addEventListener("fetch", e => {
  const r = e.request, u = r.url.split(/[?#]/)[0]; if (r.method !== "GET" || !u.startsWith(ROOT)) return; const rel = u.slice(ROOT.length);
  if (rel.startsWith("audio/")) { e.respondWith(audio(r).catch(() => Response.error())); return; }
  // 词库文件：名字带版本号，存过就不再下载
  if (rel.startsWith("data/")) { e.respondWith(caches.open(C).then(async c => (await c.match(r.url)) || fetch(r).then(x => { if (x.ok) { const k = x.clone(); e.waitUntil(c.put(r.url, k)); } return x; })).catch(() => Response.error())); return; }
  if (rel !== "" && rel !== "index.html") return;
  // 旧版可能在交接时又写回一份，打开网页时再清一次；正在交接的新版不能删
  if (r.mode === "navigate" && self.registration.active && !self.registration.waiting && !self.registration.installing) e.waitUntil(sweep());
  e.respondWith(fetch(r).then(x => { if (x.ok) { const k = x.clone(); e.waitUntil(caches.open(C).then(c => c.put(ROOT + "index.html", k))); } return x; }).catch(async () => (await (await caches.open(C)).match(ROOT + "index.html")) || (await (await caches.open(C)).match(ROOT)) || Response.error()));
});
