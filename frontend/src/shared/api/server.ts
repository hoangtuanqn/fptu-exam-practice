import "server-only";
import { notFound } from "next/navigation";
import type { CatalogSubject } from "@/features/exam-store/catalog.api";
import type { SubjectItem } from "@/features/subject/subject.api";
import { SUBJECTS } from "../../../seo.config";

// Gọi thẳng API qua loopback (backend không tính giới hạn tốc độ cho cuộc gọi nội bộ).
// KHÔNG chuyển tiếp header của khách (X-Forwarded-For, cookie, token): HTML của server luôn là bản dành cho khách.
const ORIGIN = (process.env.API_INTERNAL_URL || "http://localhost:8000").replace(/\/+$/, "");

// Vài API công khai đòi mã khách (X-Guest-Id): dùng một mã cố định, nhận đúng dữ liệu của khách mới
const GUEST = { "X-Guest-Id": "web-server-render-guest" };

/** 404 thành trang 404; lỗi khác ném ra để không cache trang rỗng. Dữ liệu cũ vẫn được dùng khi làm mới thất bại. */
export async function serverGet<T>(path: string, opts: { revalidate?: number; timeoutMs?: number } = {}): Promise<T> {
  const { revalidate = 300, timeoutMs = 8000 } = opts;
  const res = await fetch(`${ORIGIN}/api/v1${path}`, { headers: GUEST, next: { revalidate }, signal: AbortSignal.timeout(timeoutMs) });
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`API ${res.status} ${path}`);
  return ((await res.json()) as { data: T }).data;
}

/** Mã môn trên địa chỉ: sai dạng thì 404 luôn, không gọi API (API trả 400). Cùng mẫu với backend. */
export function subjectCodeOr404(raw: string): string {
  if (!/^[A-Za-z]{2,6}\d{3}[A-Za-z]?$/.test(raw)) notFound();
  return raw.toUpperCase();
}

/**
 * Đối chiếu mã với danh sách môn (đã cache) TRƯỚC khi gọi API theo mã: mã bịa thì 404, không tạo thêm cache hay tải cho backend.
 * Mã chỉ có đề (không có bản ghi môn) hoặc chỉ có trong seo.subjects.json vẫn mở được như trước.
 */
export async function findSubject(raw: string) {
  const code = subjectCodeOr404(raw);
  const [rows, catalog] = await Promise.all([serverGet<SubjectItem[]>("/subjects"), serverGet<CatalogSubject[]>("/catalog/subjects")]);
  const row = rows.find((s) => s.code === code);
  const listed = catalog.find((s) => s.code === code);
  const saved = SUBJECTS.find((s) => s.code === code);
  if (!row && !listed && !saved) notFound();
  return { code, hasRow: !!row, exams: listed?.total ?? 0, name: row?.name || listed?.name || saved?.name || code };
}
