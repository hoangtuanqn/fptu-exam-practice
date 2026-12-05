import type { CatalogPage } from "./catalog.api";

export type ListQuery = Record<string, string | string[] | undefined>;

/**
 * Trang danh sách đề mà server dựng sẵn theo địa chỉ. Chỉ gọi trang N sau khi đối chiếu với tổng số trang của trang 1
 * (đã cache): số rác không tạo thêm cache hay tải cho backend. null: ?page không hợp lệ.
 * Đang lọc (q, term, kind) thì trình duyệt tự tải, server chỉ đưa trang 1 như trang không lọc.
 */
export async function loadExamPage(query: ListQuery, get: (page: number) => Promise<CatalogPage>): Promise<{ page: number; exams: CatalogPage } | null> {
  const first = await get(1);
  const raw = query.page;
  if (query.q || query.term || query.kind || raw === undefined) return { page: 1, exams: first };
  const page = typeof raw === "string" && /^[1-9]\d*$/.test(raw) ? Number(raw) : 0;
  if (!page || page > first.meta.totalPages) return null;
  return { page, exams: page === 1 ? first : await get(page) };
}
