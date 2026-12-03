import { Link, useParams } from "react-router-dom";
import { BookOpen, CheckCircle2, Crown } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useApi } from "@/shared/hooks/useApi";
import { Footer } from "@/shared/layout/Footer";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { Empty, ErrorBox, Loading } from "@/shared/ui/Feedback";
import { doneLessons, lessonApi } from "./lesson.api";

// /hoc/:code: các chương và bài của môn. Khách xem được danh sách, đọc bài phải đăng nhập.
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
        <header className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-100 to-amber-50 p-6 text-slate-900 sm:p-8">
          <p className="md-label-large uppercase tracking-[0.2em] text-amber-800">Môn {code}</p>
          <h1 className="md-hero-title mt-2">Hiểu Là Giải</h1>
          <p className="md-body-large mt-2 max-w-md">Mỗi bài vài phút, chỉ dạy đúng thứ đề hỏi. Đọc xong là làm được ngay.</p>
          {all.length > 0 && (
            <>
              <p className="md-label-large mt-5">
                Đã học {learned}/{all.length} bài
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                <div className="h-full rounded-full bg-amber-500" style={{ width: `${(learned / all.length) * 100}%` }} />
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
              <ul className="space-y-2">
                  {chapter.lessons.map((l, i) => (
                    <li key={l.id}>
                      <Link to={l.locked ? "/pro" : `/hoc/${code.toLowerCase()}/${l.id}`} className="flex min-h-16 items-center gap-4 rounded-2xl border border-outline-variant bg-surface-container-lowest px-4 py-3 transition hover:border-primary hover:shadow-sm">
                        <span className={`md-title-small flex size-10 shrink-0 items-center justify-center rounded-full ${done.has(l.id) ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{i + 1}</span>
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
