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

// Mỗi trang dữ liệu phải có sẵn dữ liệu từ server (không chỉ khung chữ cố định)
const DATA = {
  "/": [/href="\/mon\/[a-z0-9]+\//, "latest exams"],
  "/kho-de/": [/<a href="\/mon\/[a-z0-9]+\/"[^>]*title=/, "linked subject tiles"],
  "/kho-de/?subject=PRO192": [/<p class="md-title-small order-last[^"]*" title="[^"]+"/, "exam rows"],
  "/mon/pro192/": [/<p class="md-title-small order-last[^"]*" title="[^"]+"/, "exam rows"],
  "/learn/": [/href="\/learn\/[a-z0-9]+\//, "lesson subjects"],
  "/learn/osg202/": [/Chương (<!-- -->)?1</, "chapters"],
  "/flashcard/": [/\d+ thẻ</, "card counts"],
  "/pro/": [/Nước rút (<!-- -->)?\d+/, "plan"],
};
for (const [path, [pattern, what]] of Object.entries(DATA)) {
  const { html } = await get(path);
  check(path, pattern.test(html.replace(/<script.*?<\/script>/gs, "")), `no server data: ${what}`);
}
// Tên đề của trang 1 và trang 2 có trong HTML, nối nhau bằng liên kết thật (PRO192 có hơn một trang đề)
const NAMES = /<p class="md-title-small order-last[^"]*" title="([^"]+)"/g;
const names = (html) => [...html.matchAll(NAMES)].map((m) => m[1]);
for (const [first, second] of [["/mon/pro192/", "/mon/pro192/?page=2"], ["/kho-de/?subject=PRO192", "/kho-de/?subject=PRO192&page=2"]]) {
  const [one, two] = [await get(first), await get(second)];
  const link = (html, href) => html.replaceAll("&amp;", "&").includes(`href="${href}"`);
  check(first, link(one.html, second), "no link to page 2");
  check(second, link(two.html, first), "no link back to page 1");
  check(second, names(two.html).length > 0 && names(two.html)[0] !== names(one.html)[0], "page 2 exam names not in HTML");
  check(second, /<link rel="canonical" href="[^"]*\/mon\/pro192\/\?page=2"/.test(two.html), "page 2 is not self-canonical");
}
for (const path of ["/mon/pro192/?page=999", "/mon/pro192/?page=abc"]) {
  const { status } = await get(path);
  check(path, status === 404, `status ${status}, want 404`);
}
for (const path of ["/mon/khong-co/", "/mon/zzz999/", "/learn/zzz999/"]) {
  const { status } = await get(path);
  check(path, status === 404, `status ${status}, want 404`);
}
const visible = (html) => html.replace(/<script.*?<\/script>/gs, "");
const home = await get("/");
// Mọi môn có đề trong sitemap đều có liên kết thật trong HTML của /kho-de/ (trang chủ liên kết tới đó): cách ra trang môn trong 2 lượt bấm, không cần JS
const sitemap = (await get("/sitemap.xml")).html;
const monUrls = [...sitemap.matchAll(/<loc>[^<]*?(\/mon\/[^<]+)<\/loc>/g)].map((m) => m[1]);
const khoDe = visible((await get("/kho-de/")).html);
check("/sitemap.xml", monUrls.length > 0, "no /mon/ URLs");
check("/kho-de/", monUrls.every((u) => khoDe.includes(`href="${u}"`)), `subjects in sitemap without a link on /kho-de/: ${monUrls.filter((u) => !khoDe.includes(`href="${u}"`)).slice(0, 5).join(", ")}`);
check("/", /href="\/kho-de\/"/.test(home.html), "home has no link to /kho-de/");
check("/", /property="og:site_name" content="FEPass"/.test(home.html), "og:site_name is not FEPass");
check("/", /"@type":"WebSite","name":"FEPass"/.test(home.html), "WebSite JSON-LD name is not FEPass");
check("/", (home.html.match(/<main[ >]/g) ?? []).length === 1, "need exactly one <main>");
const account = await get("/account/");
check("/account/", /<meta name="robots" content="noindex/.test(account.html), "noindex missing");

// Bài học thử: chữ của bài nằm trong HTML, đi tiếp bằng liên kết thật tới bài khoá đầu tiên; bài khoá không lộ nội dung
const LESSON = /href="(\/learn\/lessons\/[0-9a-f-]{36}\/)"/;
let next = LESSON.exec((await get("/learn/osg202/")).html)?.[1];
check("/learn/osg202/", next, "no link to a free lesson");
let free = 0;
while (next && free < 50) {
  const { status, html } = await get(next);
  check(next, status === 200, `status ${status}`);
  if (/<meta name="robots" content="noindex/.test(html)) {
    check(next, !/<h1|<h3/.test(visible(html)), "locked lesson content in HTML");
    break;
  }
  free++;
  const body = visible(html);
  check(next, /<h1[^>]*>.+?<\/h1>/s.test(body) && /<h3[^>]*>/.test(body) && text(body).length > 800, "free lesson text not in HTML");
  check(next, /<link rel="canonical" href="[^"]*\/learn\/lessons\/[^"]+\/"/.test(html), "canonical missing");
  check(next, html.includes("BreadcrumbList"), "breadcrumb missing");
  next = [...body.matchAll(new RegExp(LESSON, "g"))].map((m) => m[1]).find((href) => href !== next);
}
check("/learn/osg202/", free > 1 && free < 50, `walked ${free} free lessons without reaching a locked one`);
for (const path of ["/learn/lessons/01900000-0000-7000-8000-000000000000/", "/learn/lessons/khong-co/"]) {
  const { status } = await get(path);
  check(path, status === 404, `status ${status}, want 404`);
}

console.log(failed ? `${failed} check(s) failed` : "smoke: all checks passed");
process.exit(failed ? 1 : 0);
