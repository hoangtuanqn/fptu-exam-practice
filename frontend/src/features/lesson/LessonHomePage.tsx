import { Link } from "react-router-dom";
import { BookOpen, ListChecks, Target, Timer } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useApi } from "@/shared/hooks/useApi";
import { Footer } from "@/shared/layout/Footer";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { buttonClass } from "@/shared/ui/Button";
import { Empty, ErrorBox, Loading } from "@/shared/ui/Feedback";
import { formatCredit, formatDate } from "@/shared/utils/formatters";
import { lessonApi } from "./lesson.api";

const POINTS = [
  { icon: Target, title: "Đề hỏi gì, học cái đó", text: "Kiến thức soạn theo chính câu hỏi trong đề. Không lan man, không nhồi phần thừa." },
  { icon: BookOpen, title: "Thuộc mà vẫn hiểu", text: "Giải thích vì sao, chỉ rõ bẫy hay gặp. Nhớ được lâu vì bạn thật sự hiểu." },
  { icon: ListChecks, title: "Học xong làm ngay", text: "Mỗi phần có luyện đề riêng, biết luôn câu đó từng ra ở đề nào." },
];

// /learn: giới thiệu Bí Kíp FE và các môn đã có bài
export default function LessonHomePage() {
  const { user } = useAuth();
  const q = useApi(() => lessonApi.subjects(), [user?.id]);

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-10 px-4 py-10">
        <header className="text-center">
          <p className="md-label-large text-primary">Bí Kíp FE</p>
          <h1 className="md-headline-large mt-2 text-balance text-on-surface">Học thuộc một cách thông minh</h1>
          <p className="md-body-large mx-auto mt-3 max-w-xl text-on-surface-variant">
            Đừng cày cả cuốn giáo trình. FEPass gom đúng kiến thức đề thi hỏi, giảng cho bạn hiểu rồi cho làm ngay chính những câu đó.
          </p>
          {q.data && (
            <p className="md-title-medium mt-5 flex flex-wrap items-center justify-center gap-2 text-on-surface">
              <Timer size={18} className="text-primary" /> {formatCredit(q.data.price)} một môn, dùng {q.data.days} ngày. Học thử chương 1 miễn phí.
            </p>
          )}
        </header>

        <section className="grid gap-4 sm:grid-cols-3" aria-label="Bạn nhận được gì">
          {POINTS.map((p) => (
            <div key={p.title} className="rounded-m3-md border border-outline-variant p-4">
              <p.icon size={20} className="text-primary" />
              <h2 className="md-title-small mt-2 text-on-surface">{p.title}</h2>
              <p className="md-body-small mt-1 text-on-surface-variant">{p.text}</p>
            </div>
          ))}
        </section>

        <section aria-label="Các môn">
          <h2 className="md-title-large mb-3 text-on-surface">Chọn môn của bạn</h2>
          {q.error ? (
            <ErrorBox message={q.error} onRetry={q.reload} />
          ) : !q.data ? (
            <Loading />
          ) : q.data.subjects.length === 0 ? (
            <Empty icon={BookOpen} title="Sắp có">
              Bài học đang được soạn, bạn quay lại sau nhé.
            </Empty>
          ) : (
            <ul className="divide-y divide-outline-variant border-y border-outline-variant">
              {q.data.subjects.map((s) => (
                <li key={s.code} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <span className="min-w-0">
                    <span className="md-title-medium block text-on-surface">
                      {s.code}: {s.name}
                    </span>
                    <span className="md-body-small text-on-surface-variant">
                      {s.lessons} phần{s.expiresAt && ` · đã mở khoá đến ${formatDate(s.expiresAt)}`}
                    </span>
                  </span>
                  <Link to={`/learn/${s.code.toLowerCase()}`} className={buttonClass({ variant: "tonal" })}>
                    {s.expiresAt ? "Học tiếp" : "Học thử"}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
