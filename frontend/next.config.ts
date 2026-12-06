import type { NextConfig } from "next";

const API = "http://localhost:8000/api";

const config: NextConfig = {
  output: "standalone",
  trailingSlash: true, // khớp canonical và sitemap đã được index
  // Redirect mặc định của trailingSlash đẩy cả /api/... (socket.io, POST) sang 308 nên tắt, tự redirect riêng URL trang ở dưới
  skipTrailingSlashRedirect: true,
  reactCompiler: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  agentRules: false, // không để `next dev` tự sinh AGENTS.md
  experimental: { agentUpgrade: false },
  // Quy tắc cache: service worker, manifest và file version luôn hỏi lại; ảnh nhớ 1 tuần
  headers: async () => [
    // Bảo mật: không có CSP (script theme và GTM cần nonce). Khung nhúng chỉ cho cùng nguồn (PreviewDialog dùng iframe của chính site)
    {
      source: "/:path*",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
      ],
    },
    { source: "/:file(sw\\.js|manifest\\.webmanifest|extension-version\\.json)", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    { source: "/:path*/:file([^/]+\\.(?:png|jpg|jpeg|webp|svg|ico))", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
  ],
  redirects: async () => [
    // Đường dẫn cũ phía người dùng (/fetch: tiện ích Chrome); trang đích tự đòi đăng nhập
    { source: "/fetch", destination: "/account/exams/", permanent: false },
    { source: "/account/chapters", destination: "/account/exams/?tab=chapters", permanent: false },
    { source: "/account/pe", destination: "/", permanent: false },
    // Địa chỉ cũ của trang quản trị
    { source: "/admin/settings", destination: "/admin/sepay/", permanent: false },
    { source: "/admin/crawler", destination: "/admin/crawl-jobs/", permanent: false },
    { source: "/admin/fuo-sources", destination: "/admin/exam-upload/", permanent: false },
    { source: "/:page((?!api(?:/|$)|_next/|[.]well-known/)(?:[^/]+/)*[^/.]+(?!/))", destination: "/:page/", permanent: true },
  ],
  // Dev: trình duyệt gọi /api/... rồi Next chuyển sang backend (tránh CORS), kể cả kênh socket.io
  rewrites: async () =>
    process.env.NODE_ENV === "development"
      ? [
          // Luật riêng cho đường dẫn có "/" cuối: socket.io gọi /socket/, mất dấu "/" là backend trả 404
          { source: "/api/:path*/", destination: `${API}/:path*/` },
          { source: "/api/:path*", destination: `${API}/:path*` },
        ]
      : [],
};

export default config;
