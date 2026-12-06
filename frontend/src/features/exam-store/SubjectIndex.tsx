import { ChevronDown } from "lucide-react";
import type { CatalogSubject } from "./catalog.api";
import { subjectsWithExams } from "./subjectsWithExams";

// Mục lục mọi môn có đề, chia theo kỳ. Dựng ở máy chủ, không cần JS: mỗi môn là một liên kết thật tới /mon/<mã>/ để công cụ tìm kiếm đi hết các môn.
// Dùng <a> thường (không dùng Link) để trình duyệt không nạp trước hàng trăm trang. Nhóm gập lại bằng <details> nhưng liên kết vẫn nằm trong HTML.
export function SubjectIndex({ subjects }: { subjects: CatalogSubject[] }) {
  const withExams = subjectsWithExams(subjects);
  const groups = [...[...new Set(withExams.map((s) => s.semester).filter((n) => n !== null))].sort((a, b) => a! - b!), null]
    .map((semester) => ({ semester, items: withExams.filter((s) => s.semester === semester).sort((a, b) => a.code.localeCompare(b.code)) }))
    .filter((g) => g.items.length > 0);
  if (groups.length === 0) return null;

  return (
    <section id="danh-sach-mon" aria-labelledby="danh-sach-mon-title" className="scroll-mt-20">
      <h2 id="danh-sach-mon-title" className="md-headline-small text-on-surface">
        Danh sách {withExams.length} môn theo kỳ
      </h2>
      <p className="md-body-medium mt-1 text-on-surface-variant">Mở từng kỳ để xem mọi môn có đề thi FE. Bấm vào môn để xem danh sách đề.</p>
      <div className="mt-4 space-y-3">
        {groups.map(({ semester, items }) => (
          <details key={semester ?? "none"} className="group overflow-hidden rounded-m3-md border border-outline-variant bg-surface">
            <summary className="md-state md-title-small flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-on-surface [&::-webkit-details-marker]:hidden">
              <span>
                {semester === null ? "Chưa phân loại" : `Kỳ ${semester}`} <span className="md-body-medium font-normal text-on-surface-variant">· {items.length} môn</span>
              </span>
              <ChevronDown size={18} aria-hidden className="shrink-0 text-on-surface-variant transition-transform group-open:rotate-180" />
            </summary>
            <ul className="grid gap-x-4 border-t border-outline-variant p-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((s) => (
                <li key={s.code}>
                  <a href={`/mon/${encodeURIComponent(s.code.toLowerCase())}/`} draggable={false} className="md-state flex min-h-11 items-center gap-3 rounded-m3-sm px-2 py-1.5 hover:bg-primary-container/30">
                    <span className="md-title-small w-[4.75rem] shrink-0 text-primary">{s.code}</span>
                    <span className="md-body-medium min-w-0 flex-1 text-on-surface [overflow-wrap:anywhere] line-clamp-2">{s.name}</span>
                    <span className="md-body-small shrink-0 text-on-surface-variant">{s.total} đề</span>
                  </a>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}
