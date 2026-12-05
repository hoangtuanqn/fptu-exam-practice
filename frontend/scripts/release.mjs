// Đóng gói web Next.js (bản standalone) để đưa lên máy chủ:  npm run release   (hoặc bấm đúp release.cmd ở thư mục gốc)
//   1. `npm run build` (kiểm tra SEO + next build + kiểm tra phiên bản tiện ích)
//   2. Gom .next/standalone, .next/static và public vào <repo>/release/web (chạy bằng `node server.js`)
// Cách đưa lên máy chủ: deploy/README.md mục 6. Bản chạy thật nên build trên Linux.
// Bắt buộc có NEXT_PUBLIC_API_URL và NEXT_PUBLIC_SITE_URL (biến môi trường hoặc file .env), thiếu thì dừng.
import nextEnv from "@next/env";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const frontend = path.resolve(import.meta.dirname, "..");
const root = path.resolve(frontend, "..");
const publicDir = path.join(frontend, "public");
const standalone = path.join(frontend, ".next", "standalone");
const out = path.join(root, "release", "web");

const step = (msg) => console.log(`\n\x1b[36m==> ${msg}\x1b[0m`);
const warn = (msg) => console.log(`\x1b[33m!!  ${msg}\x1b[0m`);
const fail = (msg) => {
  console.error(`\x1b[31mLỗi: ${msg}\x1b[0m`);
  process.exit(1);
};
// verbatimSymlinks: giữ liên kết tương đối, không đổi thành đường dẫn tuyệt đối trỏ về máy build
const copy = (from, to) => fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true });

// --- 0. Phiên bản tiện ích: file version công khai phải khớp manifest, nếu không người dùng sẽ không được báo cập nhật
const manifest = JSON.parse(fs.readFileSync(path.join(root, "chrome-extension", "manifest.json"), "utf8"));
const published = JSON.parse(fs.readFileSync(path.join(publicDir, "extension-version.json"), "utf8"));
if (manifest.version !== published.version) warn(`Phiên bản tiện ích không khớp: manifest ${manifest.version}, extension-version.json ${published.version}`);

// Đọc .env đúng như `next build` sẽ đọc. Chỉ báo tên biến còn thiếu, không bao giờ in giá trị.
nextEnv.loadEnvConfig(frontend, false, { info: () => {}, error: console.error });
// Biến tên cũ VITE_X không còn được đọc: build sẽ lặng lẽ mất cấu hình (captcha, GTM...)
const legacy = Object.keys(process.env).filter((name) => name.startsWith("VITE_") && process.env[`NEXT_PUBLIC_${name.slice(5)}`] === undefined);
if (legacy.length) fail(`còn biến tên cũ chưa chuyển sang NEXT_PUBLIC_*: ${legacy.join(", ")} (đổi tiền tố VITE_ thành NEXT_PUBLIC_ trong file .env hoặc biến môi trường).`);
const unset = ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_SITE_URL"].filter((name) => !process.env[name]?.trim());
if (unset.length) fail(`chưa đặt ${unset.join(", ")} (xem frontend/.env.example và deploy/README.md mục 6.2).`);

// --- 1. Build
step("Build frontend");
fs.rmSync(out, { recursive: true, force: true }); // build hỏng thì không để lại bản cũ cho người ta upload nhầm
try {
  execSync("npm run build", { cwd: frontend, stdio: "inherit" });
} catch {
  fail("build thất bại, xem lỗi ở trên.");
}

// --- 2. Gom bản chạy
step("Gom bản standalone vào release/web");
// Next đặt server.js trong thư mục con (standalone/frontend) khi nó coi thư mục cha là gốc dự án: kéo lên cho phẳng
const nested = path.join(standalone, path.basename(frontend));
const isNested = !fs.existsSync(path.join(standalone, "server.js"));
if (isNested && !fs.existsSync(path.join(nested, "server.js"))) fail('không thấy server.js trong .next/standalone (next.config phải có output: "standalone").');
copy(standalone, out);
if (isNested) {
  const sub = path.join(out, path.basename(frontend));
  copy(sub, out);
  fs.rmSync(sub, { recursive: true, force: true });
}
// Không mang file .env của máy build lên máy chủ (biến NEXT_PUBLIC_* đã nằm trong bản build, API_INTERNAL_URL do PM2 đặt)
for (const f of fs.readdirSync(out)) if (f.startsWith(".env")) fs.rmSync(path.join(out, f));
copy(path.join(frontend, ".next", "static"), path.join(out, ".next", "static"));
copy(publicDir, path.join(out, "public"));

// --- 3. Kiểm tra các file bắt buộc (đặc biệt file xác minh Google do bạn thêm tay)
step("Kiểm tra nội dung gói");
const required = ["server.js", ".next/static", ...["llms.txt", "sw.js", "extension-version.json", "og-cover.jpg"].map((f) => `public/${f}`)];
const google = fs.readdirSync(path.join(out, "public")).filter((f) => /^google[\w-]+\.html$/.test(f));
const missing = required.filter((f) => !fs.existsSync(path.join(out, f)));
if (!google.length) missing.push("public/google*.html (file xác minh Google)");
// Gói hỏng thì xoá đi để không ai upload nhầm
const reject = (msg) => {
  fs.rmSync(out, { recursive: true, force: true });
  fail(msg);
};
if (missing.length) reject(`thiếu file bắt buộc: ${missing.join(", ")}. Kiểm tra frontend/public rồi chạy lại.`);
// Website không được chứa file zip/exe công khai (Google sẽ gắn cảnh báo "tệp tải xuống không phổ biến"). Tiện ích chỉ tải qua API sau khi đăng nhập.
const risky = fs.readdirSync(out, { recursive: true }).map(String).filter((f) => /\.(zip|exe|msi|apk|crx|dmg)$/i.test(f));
if (risky.length) reject(`gói có file tải xuống: ${risky.join(", ")}`);
console.log("   ✔ đủ file bắt buộc, không có file tải xuống");
if (process.platform !== "linux") warn("Bản build không phải trên Linux: có thể không chạy được trên máy chủ, xem deploy/README.md mục 6.2.");

console.log(`\n\x1b[32mXong.\x1b[0m Thư mục để đưa lên máy chủ: ${out}`);
console.log("Các bước tiếp theo: deploy/README.md mục 6.2; sau đó Purge Everything ở Cloudflare.");
