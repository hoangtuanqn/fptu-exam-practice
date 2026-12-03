import path from "node:path";

// Danh sách CHO PHÉP của tệp tĩnh công khai dưới /api/v1/files. Thứ gì không nằm ở đây phải đi qua đường có kiểm quyền:
// thêm thư mục mới vào storage thì mặc định không ai tải được.
const PUBLIC_PREFIX = "/avatars/";

/** req.path đã giải mã, đổi \\ thành /, chuẩn hoá ./ ../ // rồi mới so. URL mã hoá lỗi: không công khai. */
export const isPublicStaticPath = (p: string) => publicStaticKey(p) !== null;

/** Khoá trong storage của một đường công khai (để đọc từ R2); null = không công khai. */
export function publicStaticKey(p: string): string | null {
  try {
    const normal = path.posix.normalize(`/${decodeURIComponent(p).replace(/\\/g, "/")}`);
    return normal.startsWith(PUBLIC_PREFIX) ? normal.slice(1) : null;
  } catch {
    return null;
  }
}
