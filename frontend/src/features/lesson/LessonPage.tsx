import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ListChecks } from "lucide-react";
import { useApi } from "@/shared/hooks/useApi";
import { SiteHeader } from "@/shared/layout/SiteHeader";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorBox, Loading } from "@/shared/ui/Feedback";
import { lessonApi, type Lesson } from "./lesson.api";
import { LessonContent } from "./LessonContent";

// /learn/lessons/:id: phần đọc của bài; làm câu ở trang luyện đề
export default function LessonPage() {
  const { id = "" } = useParams();
  const q = useApi(() => lessonApi.lesson(id), [id]);

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {q.error ? <ErrorBox message={q.error} onRetry={q.reload} /> : q.data?.id !== id ? <Loading label="Đang tải bài học…" /> : <Body key={id} lesson={q.data} />}
      </main>
    </div>
  );
}

function Body({ lesson }: { lesson: Lesson }) {
  const outline = `/learn/${lesson.subject.toLowerCase()}`;
  return (
    <>
      <Link to={outline} className={buttonClass({ variant: "text" })}>
        <ArrowLeft size={16} /> Danh sách bài
      </Link>
      <header className="mb-6 mt-2">
        <p className="md-label-large text-on-surface-variant">
          {lesson.subject} · {lesson.chapter ? `Chương ${lesson.chapter}` : "Ngoài chương"} · {lesson.questionCount} câu hỏi
        </p>
        <h1 className="md-headline-large mt-3 text-balance text-on-surface">{lesson.title}</h1>
      </header>
      <LessonContent content={lesson.content} />
      <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-5">
        <Link to={`/learn/lessons/${lesson.id}/practice`} className={buttonClass({ variant: "primary" })}>
          <ListChecks size={16} /> Luyện đề · {lesson.questionCount} câu
        </Link>
        <Link to={lesson.nextId ? `/learn/lessons/${lesson.nextId}` : outline} className={buttonClass({ variant: "outlined" })}>
          {lesson.nextId ? "Phần tiếp theo" : "Về danh sách bài"} <ArrowRight size={16} />
        </Link>
      </div>
    </>
  );
}
