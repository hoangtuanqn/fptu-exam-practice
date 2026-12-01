import path from "node:path";

// Danh sách CHO PHÉP của tệp tĩnh công khai dưới /api/v1/files. Thứ gì không nằm ở đây phải đi qua đường có kiểm quyền:
// thêm thư mục mới vào storage thì mặc định không ai tải được.
const PUBLIC_PREFIX = "/avatars/";

/** req.path đã giải mã, đổi \\ thành /, chuẩn hoá ./ ../ // rồi mới so. URL mã hoá lỗi: không công khai. */
export function isPublicStaticPath(p: string): boolean {
  try {
    return path.posix.normalize(`/${decodeURIComponent(p).replace(/\\/g, "/")}`).startsWith(PUBLIC_PREFIX);
  } catch {
    return false;
  }
}
