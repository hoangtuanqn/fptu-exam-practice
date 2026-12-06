import { BookOpen } from "lucide-react";
import { useLocation, useSearchParams } from "@/shared/router";
import { pageHref } from "@/shared/router/navState";
import { useAuth } from "@/features/auth/AuthContext";
import { useViewerApi } from "@/features/auth/useViewerApi";
import { Empty, ErrorBox } from "@/shared/ui/Feedback";
import { QueryBoundary } from "@/shared/ui/QueryBoundary";
import { Pagination } from "@/shared/ui/Table";
import { formatCredit } from "@/shared/utils/formatters";
import { examOpenPath } from "@/features/exam/types";
import { ExamRow } from "./ExamRow";
import { catalogApi, type CatalogItem, type CatalogPage } from "./catalog.api";
import { isPro } from "@/shared/utils/pro";
import { ExamFilterBar, useExamListQuery } from "./ExamFilterBar";

// Danh sách đề của một môn cho khách xem (trang Kho đề công khai và trang từng môn), không có khung ngoài: nơi dùng tự bọc Card.
// Chỉ có thông tin mô tả: tên, kỳ, ngày, số câu.
// Bấm mở đề: khách đi đăng ký rồi quay lại Kho đề của môn này; thành viên vào thẳng Kho đề trong tài khoản (có xác nhận phí như cũ).
export function PublicExamList({ code, pageSize, initial }: { code: string; pageSize?: number; initial?: CatalogPage }) {
  const { user } = useAuth();
  const query = useExamListQuery();
  const { url, setUrl, page } = query;
  const { pathname } = useLocation();
  const [search] = useSearchParams(); // useLocation().search rỗng lúc server dựng trang
  const hrefFor = (p: number) => {
    const params = new URLSearchParams(search);
    if (p > 1) params.set("page", String(p));
    else params.delete("page");
    const next = params.toString();
    return pageHref(pathname) + (next && `?${next}`);
  };
  const list = useViewerApi(() => catalogApi.exams(code, { q: url.q, term: url.term, kind: url.kind, page, limit: pageSize }), [code, url.q, url.term, url.kind, page, pageSize], url.q || url.term || url.kind || initial?.meta.page !== page ? undefined : initial); // server chỉ lấy danh sách chưa lọc, đúng trang trên địa chỉ
  const target = `/kho-de?subject=${encodeURIComponent(code)}`;
  // Đã có trong kho: vào làm; thành viên chưa có: xem thử vài câu đầu hoặc trang khoá, rồi mới trả phí; khách: đăng ký rồi quay lại đây
  const linkOf = (e: CatalogItem) =>
    e.status === "owned" ? { to: examOpenPath({ id: e.examId!, kind: e.kind, totalQuestions: e.questions }) } : user ? { to: `/exam/${e.examId}` } : { to: "/register", state: { from: target } };
  const fee = (e: CatalogItem) => (e.status === "owned" || isPro(user) || !list.data ? 0 : e.kind === "PE" ? (list.data.pePrice ?? list.data.price) : list.data.price);

  return (
    <div>
      <div className="space-y-3 border-b border-outline-variant px-5 py-4">
        <ExamFilterBar query={query} terms={list.data?.terms} loading={list.loading} />
      </div>
      {/* Thành viên: giấu bản khách (link đăng ký, phí mở) đến khi có dữ liệu của chính họ */}
      {list.stale && list.failed ? (
        <ErrorBox message={list.failed} onRetry={list.reload} />
      ) : (
      <div className={list.stale ? "invisible" : undefined}>
      <QueryBoundary query={list}>
        {(res) => {
          // Chỉ hiện đề đã có trong hệ thống (máy chủ cũ còn trả mục chưa có đề)
          const data = { ...res, items: res.items.filter((e) => !!e.examId) };
          return data.items.length === 0 ? (
            <Empty icon={BookOpen} title={data.total > 0 ? "Không có đề nào khớp" : "Chưa có đề nào của môn này"}>
              {data.total > 0 ? "Thử bỏ bộ lọc hoặc đổi từ khoá." : "Môn này chưa có đề, bạn quay lại sau nhé."}
            </Empty>
          ) : (
            <>
              <ul className="divide-y divide-outline-variant">
                {data.items.map((e) => (
                  <ExamRow key={e.examId} item={e} known={!!user} {...linkOf(e)} hint={fee(e) > 0 ? formatCredit(fee(e)) : undefined} />
                ))}
              </ul>
              <Pagination meta={data.meta} onPage={(p) => setUrl({ page: String(p) })} hrefFor={hrefFor} />
            </>
          );
        }}
      </QueryBoundary>
      </div>
      )}
    </div>
  );
}
