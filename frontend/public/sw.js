// Service worker tối giản: cho phép cài web như app và mở lại được khi mạng chập chờn.
// Trang HTML luôn lấy mạng trước (deploy mới thấy ngay), chỉ khi mất mạng mới dùng bản đã lưu.
// File trong /_next/static/ có hash trong tên nên lấy từ cache trước. Không bao giờ cache /api.
const CACHE = "fepass-v3"; // đổi tên để xoá bản cũ có thể đã lưu trang chứa mã

// Trang mang mã dùng một lần: không bao giờ lưu và không phát lại
const TOKEN_PAGES = ["/reset-password", "/verify-email", "/unsubscribe", "/auth/"];
const hasToken = (u) => TOKEN_PAGES.some((p) => u.pathname.startsWith(p)) || /[?&](token|code)=/.test(u.search);

// Mất mạng mà trang chưa được lưu: báo rõ, không hiện nhầm nội dung trang khác
const OFFLINE_HTML = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Không có kết nối</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;font:16px/1.5 system-ui,sans-serif;text-align:center}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;opacity:.75}a,button{font:inherit;padding:10px 20px;border-radius:999px;border:0;background:#4f46e5;color:#fff;text-decoration:none;cursor:pointer}</style></head><body><main><h1>Không có kết nối mạng</h1><p>Trang này chưa được lưu để mở khi ngoại tuyến. Hãy kiểm tra mạng rồi thử lại.</p><button onclick="location.reload()">Thử lại</button></main></body></html>`;
const offline = () => new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api")) return;

  if (req.mode === "navigate") {
    if (hasToken(url)) return; // để trình duyệt tự tải
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone(); // clone ngay, trước khi trang đọc body
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || offline())),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
