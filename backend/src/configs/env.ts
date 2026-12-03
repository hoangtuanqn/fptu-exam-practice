import "dotenv/config";
import path from "node:path";
import { z } from "zod";

// Kiểm tra biến môi trường ngay khi khởi động để lỗi cấu hình lộ ra sớm
const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(8000),
  CLIENT_URL: z.string().default("http://localhost:5173"),
  // Địa chỉ công khai của API khi web ở domain khác (vd https://api.fepass.top). Để trống khi dev: ảnh dùng đường dẫn tương đối
  API_URL: z
    .string()
    .default("")
    .transform((v) => v.replace(/\/+$/, "")),
  // Số lớp reverse proxy phía trước (Nginx = 1) để lấy đúng IP người dùng cho giới hạn tốc độ. Dev để 0
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // "true": ảnh đề trả cho người xem được chèn mã mờ của họ (truy ra ai làm lộ). Mặc định tắt
  IMAGE_WATERMARK: z.string().default("false").transform((v) => v === "true"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET cần ít nhất 32 ký tự"),
  // Access token sống ngắn (có refresh token đổi lấy cái mới); lộ token cũng chỉ dùng được trong chừng này thời gian
  JWT_EXPIRES_IN: z.string().default("15m"),
  // Phiên đăng nhập (refresh token) sống chừng này ngày kể từ lần dùng gần nhất; không dùng quá lâu thì phải đăng nhập lại
  REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).default(30),
  // Gửi email (quên mật khẩu). Không cấu hình thì server vẫn chạy, chỉ không gửi được thư
  SMTP_HOST: z.string().default("smtp.gmail.com"),
  SMTP_PORT: z.coerce.number().default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(), // ví dụ: "MST Software <no-reply@domain.com>", mặc định dùng SMTP_USER
  PASSWORD_RESET_EXPIRES_MIN: z.coerce.number().default(30),
  // Anthropic (Claude): khóa mặc định khi admin chưa nhập trong trang quản trị
  ANTHROPIC_API_KEY: z.string().optional(),
  // OpenAI: chỉ dùng tạo embedding (chatbot hỗ trợ và tìm kiếm syllabus); admin có thể nhập ở trang quản trị thay cho biến này
  OPENAI_API_KEY: z.string().optional(),
  // Đăng nhập Google: OAuth client ID (Google Cloud Console > APIs & Services > Credentials). Bỏ trống thì ẩn nút đăng nhập Google.
  GOOGLE_CLIENT_ID: z.string().optional(),
  // Đăng nhập GitHub: OAuth App (GitHub > Settings > Developer settings > OAuth Apps). Callback URL = <CLIENT_URL>/auth/github/callback.
  // Thiếu một trong hai thì ẩn nút đăng nhập GitHub.
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  // Cloudflare Turnstile (captcha): khoá bí mật. Bỏ trống thì tắt captcha (dev)
  TURNSTILE_SECRET_KEY: z.string().optional(),
  STORAGE_DIR: z.string().default("storage"), // nơi lưu ảnh đề đã crawl
  // Cloudflare R2: đủ cả bốn thì tệp lưu trên R2 thay cho STORAGE_DIR; thiếu một vài biến thì không khởi động
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  // Tệp PDF tạm của Phân tích slide (riêng tư, không phục vụ công khai). Bỏ trống = private/materials trong thư mục chạy server
  MATERIAL_TEMP_DIR: z.string().optional(),
  ADMIN_EMAIL: z.string().default("admin@example.com"),
  ADMIN_PASSWORD: z.string().default("Admin@123456"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Biến môi trường không hợp lệ:");
  for (const issue of parsed.error.issues) console.error(` - ${issue.path.join(".")}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";

const { R2_ACCOUNT_ID: accountId, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET: bucket } = env;
export const r2 = accountId && accessKeyId && secretAccessKey && bucket ? { accountId, accessKeyId, secretAccessKey, bucket } : null;
if (!r2 && (accountId || accessKeyId || secretAccessKey || bucket)) {
  console.error("Biến môi trường không hợp lệ:");
  console.error(" - Cần đủ R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (hoặc bỏ trống cả bốn)");
  process.exit(1);
}

// Thư mục lưu ảnh, tính từ nơi chạy server
export const storageDir = path.resolve(env.STORAGE_DIR);

// Thư mục tệp PDF tạm của Phân tích slide: không bao giờ nằm trong storageDir (thư mục đó được phục vụ công khai ở /api/v1/files)
export const materialTempDir = path.resolve(env.MATERIAL_TEMP_DIR || path.join("private", "materials"));
// Tệp tạm của lượt tải đề chạy nền: thư mục con của materialTempDir nên cũng không bao giờ được phục vụ công khai
export const examUploadTempDir = path.join(materialTempDir, "exam-uploads");
const rel = path.relative(storageDir, materialTempDir);
if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
  console.error("Biến môi trường không hợp lệ:");
  console.error(" - MATERIAL_TEMP_DIR không được nằm trong STORAGE_DIR (thư mục công khai)");
  process.exit(1);
}
