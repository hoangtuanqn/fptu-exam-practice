import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, FileText } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { HelpDialog } from "@/features/practice/components/dialogs/HelpDialog";
import { QuizDialogs, type SubmitDialog } from "@/features/practice/components/dialogs/QuizDialogs";
import { QuizWorkspace } from "@/features/practice/components/quiz/QuizWorkspace";
import { useQuiz } from "@/features/practice/hooks/useQuiz";
import { useQuizShortcuts } from "@/features/practice/hooks/useQuizShortcuts";
import type { Question } from "@/features/practice/types";
import { errorMessage } from "@/shared/api/errors";
import { useToast } from "@/shared/context/ToastContext";
import { useApi } from "@/shared/hooks/useApi";
import { Button, buttonClass } from "@/shared/ui/Button";
import { ErrorBox, Loading } from "@/shared/ui/Feedback";
import { Modal, ModalTitle } from "@/shared/ui/Modal";
import { lessonApi, loadAnswers, markDone, questionKey, saveAnswers, type LessonPractice, type PracticeAnswers } from "./lesson.api";

// /learn/lessons/:id/practice: mọi câu của Phần; .../chapter-practice: mọi câu của chương chứa Phần đó
export default function LessonPracticePage({ chapter = false }: { chapter?: boolean }) {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const scope = chapter ? `chapter:${id}` : id;
  const q = useApi(async () => ({ scope, data: await (chapter ? lessonApi.chapterPractice(id) : lessonApi.practice(id)) }), [scope, user?.id, user?.proExpiresAt]);

  return (
    <div className="flex h-[calc(100dvh-var(--bottom-nav-h,0px))] flex-col bg-surface" data-no-bottom-nav>
      {q.error ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : q.data?.scope !== scope ? (
        <Loading label="Đang lấy câu hỏi…" />
      ) : (
        <Viewer key={scope} data={q.data.data} chapter={chapter} />
      )}
    </div>
  );
}

function Viewer({ data, chapter }: { data: LessonPractice; chapter: boolean }) {
  const quiz = useQuiz();
  const toast = useToast();
  const [dialog, setDialog] = useState<SubmitDialog>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const started = useRef(false);
  const total = data.questions.length;
  const lessonPath = chapter ? `/learn/${data.subject.toLowerCase()}` : `/learn/lessons/${data.id}`; // nút thoát

  const scope = chapter ? `chapter:${data.id}` : data.id;
  // Số câu trên màn hình = vị trí trong danh sách (1, 2, 3…)
  const source = (n: number) => data.questions[n - 1]!;
  const answerOf = (n: number) => lessonApi.answer(source(n).lessonId, source(n).number);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const saved = loadAnswers(scope);
    const list: Question[] = data.questions.map((x, i) => ({ number: i + 1, imageUrl: x.imageUrl, correct: [], graded: x.graded, multiple: x.multiple }));
    const answers: Record<number, string[]> = {};
    const checked: Record<number, boolean> = {};
    data.questions.forEach((x, i) => {
      const picked = saved[questionKey(x)];
      if (!picked) return;
      answers[i + 1] = picked;
      if (x.graded) checked[i + 1] = true;
    });
    const firstOpen = list.findIndex((q) => !answers[q.number]);
    quiz.openExam(list, data.title, null, "practice", "MANUAL", total, { sessionId: "", answers, checked, flagged: {}, current: Math.max(0, firstOpen), elapsedSec: 0 });
  });

  // Câu đã chốt: câu được chấm thì đã bấm chọn/xác nhận, câu đang kiểm tra đáp án thì đã chọn
  const finished = (i: number) => (data.questions[i]!.graded ? !!quiz.checked[i + 1] : (quiz.answers[i + 1]?.length ?? 0) > 0);
  const doneCount = quiz.questions.filter((_, i) => finished(i)).length;

  useEffect(() => {
    if (quiz.questions.length === 0) return;
    const answers: PracticeAnswers = {};
    data.questions.forEach((x, i) => {
      if (finished(i)) answers[questionKey(x)] = quiz.answers[i + 1]!;
    });
    saveAnswers(scope, answers);
    if (!chapter && doneCount === total) markDone(data.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ lưu khi lựa chọn đổi
  }, [quiz.answers, quiz.checked, quiz.questions]);

  // Nộp bài: máy chủ không chấm hộ ngoài đề thi, nên xin đáp án các câu chưa có để bảng điểm tính được
  useEffect(() => {
    if (!quiz.submitted) return;
    const missing = quiz.questions.filter((q) => q.graded && q.correct.length === 0);
    void (async () => {
      try {
        for (const q of missing) quiz.applyReveal(q.number, await answerOf(q.number));
      } catch (err) {
        toast.error(errorMessage(err, "Chưa chấm được bài, bạn bấm Làm lại rồi nộp lại nhé"));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy lúc vừa nộp
  }, [quiz.submitted]);

  const requestSubmit = () => {
    setZoomOpen(false);
    setDialog("confirm");
  };
  useQuizShortcuts(quiz, quiz.questions.length > 0 && !dialog && !helpOpen && !listOpen, quiz.submitted ? undefined : requestSubmit);

  const current = data.questions[quiz.current];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-3 py-1.5">
        <p className="md-body-small text-on-surface-variant" aria-live="polite">
          <b className="text-on-surface">{data.title}</b> · đã làm {doneCount}/{total} câu
          {current && !current.graded && " · câu này đang kiểm tra đáp án nên không chấm"}
        </p>
        <div className="flex flex-wrap gap-2">
          {current && current.exams.length > 0 && (
            <Button variant="tonal" size="sm" onClick={() => setListOpen(true)}>
              <FileText size={16} /> Xuất hiện ở {current.exams.length} đề
            </Button>
          )}
          {(quiz.submitted || doneCount === total) && (
            <Link to={data.nextId ? `/learn/lessons/${data.nextId}` : `/learn/${data.subject.toLowerCase()}`} className={buttonClass({ variant: "outlined", size: "sm" })}>
              {data.nextId ? "Phần tiếp theo" : "Về danh sách bài"} <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </div>
      <QuizWorkspace
        quiz={quiz}
        zoomOpen={zoomOpen}
        onZoomChange={setZoomOpen}
        onSubmit={requestSubmit}
        jump
        loadAnswer={answerOf}
        focus={{
          mode: "practice",
          submitted: quiz.submitted,
          submitLocked: false,
          trial: false,
          elapsed: quiz.elapsed,
          timeLimitSec: null,
          referenceCount: 0,
          onShowReferences: () => undefined,
          onHelp: () => setHelpOpen(true),
          onHome: () => true,
          onSubmit: requestSubmit,
          onReset: quiz.reset,
          onShowResult: () => setDialog("result"),
          exitTo: lessonPath,
        }}
      />
      {helpOpen && <HelpDialog mode="practice" onClose={() => setHelpOpen(false)} />}
      <QuizDialogs quiz={quiz} topicSummary={null} dialog={dialog} onDialogChange={setDialog} onCloseZoom={() => setZoomOpen(false)} onCancelChoose={() => undefined} />
      {listOpen && current && (
        <Modal onClose={() => setListOpen(false)}>
          <ModalTitle icon={FileText}>Câu này có trong {current.exams.length} đề</ModalTitle>
          <p className="md-body-small mt-1 text-on-surface-variant">Tính trong {data.examCount} đề FE gần nhất.</p>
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
