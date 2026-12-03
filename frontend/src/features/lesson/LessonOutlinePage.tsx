import { Link, useParams } from "react-router-dom";
import { BookOpen, CheckCircle2, Crown, ListChecks } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useApi } from "@/shared/hooks/useApi";
import { Footer } from "@/shared/layout/Footer";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { buttonClass } from "@/shared/ui/Button";
import { Empty, ErrorBox, Loading } from "@/shared/ui/Feedback";
import { doneLessons, lessonApi } from "./lesson.api";

// /learn/:code: các chương và bài của môn. Khách xem được danh sách, đọc bài phải đăng nhập.
export default function LessonOutlinePage() {
  const code = (useParams().code ?? "").toUpperCase();
  const { user } = useAuth();
  const q = useApi(() => lessonApi.outline(code), [code, user?.id, user?.proExpiresAt]);
  const done = doneLessons();
  const all = q.data?.chapters.flatMap((c) => c.lessons) ?? [];
  const learned = all.filter((l) => done.has(l.id)).length;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8">
        <header className="border-b border-outline-variant pb-5">
          <p className="md-label-large text-on-surface-variant">Môn {code}</p>
          <h1 className="md-headline-large mt-1 text-on-surface">Hiểu Là Giải</h1>
          <p className="md-body-large mt-2 text-on-surface-variant">Mỗi bài vài phút, chỉ dạy đúng thứ đề hỏi. Đọc xong là làm được ngay.</p>
          {all.length > 0 && (
            <>
              <p className="md-label-large mt-5">
                Đã học {learned}/{all.length} bài
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(learned / all.length) * 100}%` }} />
              </div>
            </>
          )}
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
              <p className="md-label-large text-primary">{chapter.number ? `Chương ${chapter.number}` : "Ngoài chương"}</p>
              <h2 className="md-title-large mb-3 text-on-surface">{chapter.title}</h2>
              <Link
                to={chapter.lessons[0]!.locked ? "/pro" : `/learn/lessons/${chapter.lessons[0]!.id}/chapter-practice`}
                className={buttonClass({ variant: "tonal", className: "mb-3" })}
              >
                {chapter.lessons[0]!.locked ? <Crown size={16} className="text-[#f0a800]" /> : <ListChecks size={16} />} Luyện cả chương · {chapter.lessons.reduce((sum, l) => sum + l.questionCount, 0)} câu
              </Link>
              <ul className="divide-y divide-outline-variant border-y border-outline-variant">
                  {chapter.lessons.map((l, i) => (
                    <li key={l.id}>
                      <Link to={l.locked ? "/pro" : `/learn/lessons/${l.id}`} className="flex min-h-14 items-center gap-4 px-2 py-3 hover:bg-surface-container">
                        <span className="md-label-large w-8 shrink-0 text-on-surface-variant">
                          {chapter.number}.{i + 1}
                        </span>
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
            </section>
          ))
        )}
      </main>
      <Footer />
    </div>
  );
}
