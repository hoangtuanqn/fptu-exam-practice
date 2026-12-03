import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";
import { useApi } from "@/shared/hooks/useApi";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorBox, Loading } from "@/shared/ui/Feedback";
import { lessonApi, markDone, type Lesson } from "./lesson.api";
import { LessonContent } from "./LessonContent";
import { LessonQuestionCard } from "./LessonQuestionCard";

// /hoc/:code/:id: đọc bài rồi làm ngay các câu của bài
export default function LessonPage() {
  const { code = "", id = "" } = useParams();
  const q = useApi(() => lessonApi.lesson(Number(id)), [id]);
  const back = `/hoc/${code}`;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <Link to={back} className={buttonClass({ variant: "text" })}>
          <ArrowLeft size={16} /> Danh sách bài
        </Link>
        {q.error ? <ErrorBox message={q.error} onRetry={q.reload} /> : q.data?.id !== Number(id) ? <Loading label="Đang tải bài học…" /> : <Body key={q.data.id} lesson={q.data} back={back} />}
      </main>
    </div>
  );
}

function Body({ lesson, back }: { lesson: Lesson; back: string }) {
  const [results, setResults] = useState<Record<number, boolean>>({});
  const answered = Object.keys(results).length;
  const total = lesson.questions.length;
  const finished = total > 0 && answered === total;
  useEffect(() => {
    if (finished) markDone(lesson.id);
  }, [finished, lesson.id]);

  return (
    <>
      <header className="mb-6 mt-2">
        <p className="md-label-large flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#ffc61f]/25 px-3 py-1 text-on-surface">{lesson.chapter ? `Chương ${lesson.chapter}` : "Khác"}</span>
          <span className="text-on-surface-variant">{total} câu làm ngay sau khi đọc</span>
        </p>
        <h1 className="md-headline-large mt-3 text-balance text-on-surface">{lesson.title}</h1>
      </header>
      <LessonContent content={lesson.content} />
      <button type="button" onClick={() => document.getElementById("lam-ngay")?.scrollIntoView({ behavior: "smooth" })} className={buttonClass({ variant: "primary", className: "mt-6 w-full justify-center" })}>
        <ArrowDown size={16} /> Làm ngay {total} câu
      </button>

      <section id="lam-ngay" aria-label="Câu hỏi của bài" className="mt-10 scroll-mt-20 space-y-4">
        <div className="sticky top-16 z-10 -mx-4 bg-surface/95 px-4 py-3 backdrop-blur">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="md-title-large text-on-surface">Giờ bạn giải được rồi</h2>
            <span className="md-label-large text-on-surface-variant">
              {answered}/{total}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
            <div className="h-full rounded-full bg-[#ffc61f] transition-[width]" style={{ width: `${total ? (answered / total) * 100 : 0}%` }} />
          </div>
        </div>
        {lesson.questions.map((question, i) => (
          <LessonQuestionCard key={question.id} lessonId={lesson.id} question={question} index={i + 1} onResult={(correct) => setResults((r) => ({ ...r, [question.id]: correct }))} />
        ))}
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3" aria-live="polite">
        <p className="md-title-medium text-on-surface">{finished ? `Đúng ${Object.values(results).filter(Boolean).length}/${total} câu` : `Đã làm ${answered}/${total} câu`}</p>
        <Link to={lesson.nextId ? `${back}/${lesson.nextId}` : back} className={buttonClass({ variant: finished ? "primary" : "outlined" })}>
          {lesson.nextId ? "Bài tiếp theo" : "Về danh sách bài"} <ArrowRight size={16} />
        </Link>
      </div>
    </>
  );
}
