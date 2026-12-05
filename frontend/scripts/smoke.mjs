// Kiểm tra khói trang công khai render ở server: node scripts/smoke.mjs http://localhost:3000 (cần backend đang chạy)
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
let failed = 0;
const check = (path, ok, what) => {
  if (ok) return;
  failed++;
  console.error(`FAIL ${path}: ${what}`);
};
const get = async (path) => {
  const res = await fetch(base + path, { signal: AbortSignal.timeout(30000) });
  return { status: res.status, html: await res.text() };
};
const text = (html) => html.replace(/<!--.*?-->/gs, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
// Dấu hiệu chỉ có ở người đã đăng nhập
const PERSONAL = /Đã mở khoá|đã mở khoá đến|Đăng xuất|Bạn đang là Pro|Chào <|Đã làm \d|Học tiếp/;

const PAGES = {
  "/": "Bạn đang ôn môn nào?",
  "/features/": "Mọi thứ bạn cần để ôn thi FE",
  "/kho-de/": "Kho đề thi FE của mọi môn",
  "/mon/pro192/": "Đề thi FE PRO192",
  "/learn/": "Học thuộc một cách thông minh",
  "/learn/osg202/": "Bí Kíp FE",
  "/flashcard/": "Flashcard FE của từng môn",
  "/pro/": "Học thả ga",
  "/changelog/": "Có gì mới",
  "/chinh-sach/": "Chính sách",
  "/dieu-khoan/": "Điều khoản sử dụng",
  "/bao-mat/": "Chính sách bảo mật",
  "/thanh-toan-hoan-tien/": "Thanh toán và hoàn tiền",
};

for (const [path, h1] of Object.entries(PAGES)) {
  const { status, html } = await get(path);
  check(path, status === 200, `status ${status}`);
  check(path, (html.match(/<title>/g) ?? []).length === 1, "need exactly one <title>");
  const head = html.slice(0, html.indexOf("</head>"));
  check(path, /<link rel="canonical" href="[^"]*\/"/.test(head), "canonical ending in / missing from <head>");
  const headings = [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/gs)].map((m) => text(m[1]));
  check(path, headings.some((h) => h.includes(h1)), `h1 "${h1}" not in HTML (found: ${headings.join(" | ") || "none"})`);
  check(path, !PERSONAL.test(html.replace(/<script.*?<\/script>/gs, "")), "per-user text in signed-out HTML");
}

const subject = await get("/mon/pro192/");
check("/mon/pro192/", /<p class="md-title-small order-last[^"]*" title="[^"]+"/.test(subject.html), "no exam title in HTML");
for (const path of ["/mon/khong-co/", "/mon/zzz999/"]) {
  const { status } = await get(path);
  check(path, status === 404, `status ${status}, want 404`);
}
const account = await get("/account/");
check("/account/", /<meta name="robots" content="noindex/.test(account.html), "noindex missing");

console.log(failed ? `${failed} check(s) failed` : "smoke: all checks passed");
process.exit(failed ? 1 : 0);
