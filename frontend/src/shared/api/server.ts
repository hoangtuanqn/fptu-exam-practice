import "server-only";
import { notFound } from "next/navigation";

// Gọi thẳng API qua loopback (backend không tính giới hạn tốc độ cho cuộc gọi nội bộ).
// KHÔNG chuyển tiếp header của khách (X-Forwarded-For, cookie, token): HTML của server luôn là bản dành cho khách.
const ORIGIN = (process.env.API_INTERNAL_URL || "http://localhost:8000").replace(/\/+$/, "");

// Vài API công khai đòi mã khách (X-Guest-Id): dùng một mã cố định, nhận đúng dữ liệu của khách mới
const GUEST = { "X-Guest-Id": "web-server-render-guest" };

/** 404 thành trang 404; lỗi khác ném ra để không cache trang rỗng. Dữ liệu cũ vẫn được dùng khi làm mới thất bại. */
export async function serverGet<T>(path: string): Promise<T> {
  const res = await fetch(`${ORIGIN}/api/v1${path}`, { headers: GUEST, next: { revalidate: 300 }, signal: AbortSignal.timeout(8000) });
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`API ${res.status} ${path}`);
  return ((await res.json()) as { data: T }).data;
}

/** Mã môn trên địa chỉ: sai dạng thì 404 luôn, không gọi API (API trả 400). Cùng mẫu với backend. */
export function subjectCodeOr404(raw: string): string {
  if (!/^[A-Za-z]{2,6}\d{3}[A-Za-z]?$/.test(raw)) notFound();
  return raw.toUpperCase();
}
