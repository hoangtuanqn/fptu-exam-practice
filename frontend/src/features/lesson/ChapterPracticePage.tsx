import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FileText } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { Header } from "@/features/practice/components/Header";
import { QuizWorkspace } from "@/features/practice/components/quiz/QuizWorkspace";
import { useQuiz } from "@/features/practice/hooks/useQuiz";
import type { Question } from "@/features/practice/types";
import { useApi } from "@/shared/hooks/useApi";
import { useUrlState } from "@/shared/hooks/useUrlState";
import { Button } from "@/shared/ui/Button";
import { ErrorBox, Loading } from "@/shared/ui/Feedback";
import { Modal, ModalTitle } from "@/shared/ui/Modal";
import { lessonApi, type ChapterPractice } from "./lesson.api";

// /hoc/:code/luyen/:chapter: giao diện làm đề (chế độ luyện tập) với mọi câu của chương trong các đề gần nhất
export default function ChapterPracticePage() {
  const { code = "", chapter = "" } = useParams();
  const { user } = useAuth();
  const q = useApi(() => lessonApi.practice(code, Number(chapter)), [code, chapter, user?.id, user?.proExpiresAt]);

  return (
    <div className="flex h-[calc(100dvh-var(--bottom-nav-h,0px))] flex-col bg-surface" data-no-bottom-nav>
      {q.data ? <Viewer key={`${code}:${chapter}`} data={q.data} /> : q.error ? <ErrorBox message={q.error} onRetry={q.reload} /> : <Loading label="Đang gom câu hỏi của chương…" />}
    </div>
  );
}

// shortcut: lựa chọn không lưu lại khi tải lại trang (chỉ nhớ câu đang đứng qua ?q=); cần lưu tiến độ thì thêm sau
function Viewer({ data }: { data: ChapterPractice }) {
  const quiz = useQuiz();
  const [url, setUrl] = useUrlState({ q: "1" });
  const [zoomOpen, setZoomOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const started = useRef(false);
  const synced = useRef(false);
  const title = `${data.subject} · ${data.title}`;
  const back = `/hoc/${data.subject.toLowerCase()}`;

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const list: Question[] = data.questions.map((x, i) => ({ number: i + 1, imageUrl: x.imageUrl, correct: [], graded: x.graded, multiple: x.multiple }));
    quiz.openExam(list, title, null, "practice", "MANUAL", list.length);
  });
  useEffect(() => {
    if (synced.current || quiz.slots === 0) return;
    synced.current = true;
    quiz.goTo((Math.floor(Number(url.q)) || 1) - 1);
  });
  useEffect(() => {
    if (synced.current) setUrl({ q: String(quiz.current + 1) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz.current]);

  const current = data.questions[quiz.current];

  return (
    <>
      <Header
        title={title}
        mode="practice"
        loaded
        submitted={false}
        elapsed={0}
        timing={false}
        onHome={() => true}
        onSubmit={() => undefined}
        onReset={() => undefined}
        onShowResult={() => undefined}
        reviewBackTo={back}
        backLabel="Danh sách bài"
      />
      {current && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-3 py-1.5">
          <p className="md-body-small text-on-surface-variant">
            {data.questions.length} câu từ {data.examCount} đề gần nhất · câu hay lặp đứng trước
          </p>
          <Button variant="tonal" onClick={() => setListOpen(true)}>
            <FileText size={16} /> Xuất hiện ở {current.exams.length} đề
          </Button>
        </div>
      )}
      <QuizWorkspace quiz={quiz} zoomOpen={zoomOpen} onZoomChange={setZoomOpen} onSubmit={() => undefined} jump loadAnswer={(n) => lessonApi.practiceAnswer(data.questions[n - 1]!.id)} />
      {listOpen && current && (
        <Modal onClose={() => setListOpen(false)}>
          <ModalTitle icon={FileText}>Câu này có trong {current.exams.length} đề</ModalTitle>
          <ul className="mt-3 max-h-[60vh] divide-y divide-outline-variant overflow-y-auto">
            {current.exams.map((e) => (
              <li key={e.id}>
                <Link to={`/exam/${e.id}/preview?target=${e.number}`} className="flex items-center justify-between gap-3 px-1 py-3 hover:bg-surface-container">
                  <span className="md-body-medium text-on-surface">{e.title}</span>
                  <span className="md-label-large shrink-0 text-primary">Câu {e.number}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}
