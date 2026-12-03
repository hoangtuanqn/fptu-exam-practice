import { Link, useParams } from "react-router-dom";
import { BookOpen, CheckCircle2, Crown } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useApi } from "@/shared/hooks/useApi";
import { Footer } from "@/shared/layout/Footer";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { Card } from "@/shared/ui/Card";
import { Empty, ErrorBox, Loading } from "@/shared/ui/Feedback";
import { doneLessons, lessonApi } from "./lesson.api";

// /hoc/:code: các chương và bài của môn. Khách xem được danh sách, đọc bài phải đăng nhập.
export default function LessonOutlinePage() {
  const code = (useParams().code ?? "").toUpperCase();
  const { user } = useAuth();
  const q = useApi(() => lessonApi.outline(code), [code, user?.id, user?.proExpiresAt]);
  const done = doneLessons();

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8">
        <header>
          <p className="md-label-large text-primary">Môn {code}</p>
          <h1 className="md-headline-large mt-1 text-on-surface">Hiểu Là Giải</h1>
          <p className="md-body-large mt-2 text-on-surface-variant">Mỗi bài vài phút, chỉ dạy đúng thứ đề hỏi, đọc xong làm ngay.</p>
        </header>
        {q.error ? (
          <ErrorBox message={q.error} onRetry={q.reload} />
        ) : !q.data ? (
          <Loading />
        ) : q.data.chapters.length === 0 ? (
          <Empty icon={BookOpen} title={`Môn ${code} chưa có bài học`}>
            Bạn quay lại sau nhé.
          </Empty>
        ) : (
          q.data.chapters.map((chapter) => (
            <section key={chapter.number} aria-label={chapter.title}>
              <h2 className="md-title-large mb-3 text-on-surface">
                {chapter.number ? `Chương ${chapter.number}: ` : ""}
                {chapter.title}
              </h2>
              <Card>
                <ul className="divide-y divide-outline-variant">
                  {chapter.lessons.map((l, i) => (
                    <li key={l.id}>
                      <Link to={l.locked ? "/pro" : `/hoc/${code.toLowerCase()}/${l.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-surface-container">
                        <span className="md-label-large w-6 shrink-0 text-on-surface-variant">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="md-title-small block text-on-surface">{l.title}</span>
                          <span className="md-body-small text-on-surface-variant">
                            {l.questionCount} câu{l.draft && " · bản nháp"}
                          </span>
                        </span>
                        {l.locked ? (
                          <span className="md-label-medium flex shrink-0 items-center gap-1 text-on-surface-variant">
                            <Crown size={16} className="text-[#f0a800]" /> PRO
                          </span>
                        ) : (
                          done.has(l.id) && <CheckCircle2 size={18} className="shrink-0 text-emerald-600" aria-label="Đã học" />
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))
        )}
      </main>
      <Footer />
    </div>
  );
}
