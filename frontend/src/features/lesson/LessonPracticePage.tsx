import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, FileText, ListChecks } from "lucide-react";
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
import { Modal, ModalActions, ModalTitle } from "@/shared/ui/Modal";
import { lessonApi, loadProgress, markDone, saveProgress, type LessonPractice } from "./lesson.api";

const BATCH = 10;

// /learn/lessons/:id/practice: giao diện làm đề, đưa câu của Phần theo đợt cho tới khi hết
export default function LessonPracticePage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const q = useApi(() => lessonApi.practice(id), [id, user?.id, user?.proExpiresAt]);
  return (
    <div className="flex h-[calc(100dvh-var(--bottom-nav-h,0px))] flex-col bg-surface" data-no-bottom-nav>
      {q.error ? (
        <ErrorBox message={q.error} onRetry={q.reload} />
      ) : q.data?.id !== id ? (
        <Loading label="Đang lấy câu hỏi…" />
      ) : (
        <Viewer key={id} data={q.data} />
      )}
    </div>
  );
}

function Viewer({ data }: { data: LessonPractice }) {
  const quiz = useQuiz();
  const toast = useToast();
  const [dialog, setDialog] = useState<SubmitDialog>(null);
  const [moreAsk, setMoreAsk] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [saved] = useState(() => loadProgress(data.id));
  const [correct, setCorrect] = useState(saved.correct);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const started = useRef(false);
  const total = data.questions.length;
  const lessonPath = `/learn/lessons/${data.id}`;

  // Số câu trên màn hình = vị trí trong danh sách (1, 2, 3…); `number` của máy chủ là số thứ tự trong Phần
  const toQuiz = (from: number, to: number): Question[] => data.questions.slice(from, to).map((x, i) => ({ number: from + i + 1, imageUrl: x.imageUrl, correct: [], graded: x.graded, multiple: x.multiple }));

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const list = toQuiz(0, Math.min(total, Math.max(BATCH, saved.shown)));
    const answers: Record<number, string[]> = {};
    const checked: Record<number, boolean> = {};
    list.forEach((q, i) => {
      const source = data.questions[i]!;
      const picked = saved.answers[source.number];
      if (!picked) return;
      answers[q.number] = picked;
      if (source.graded) checked[q.number] = true;
    });
    const firstOpen = list.findIndex((q) => !answers[q.number]);
    quiz.openExam(list, data.title, null, "practice", "MANUAL", list.length, { sessionId: "", answers, checked, flagged: {}, current: Math.max(0, firstOpen), elapsedSec: 0 });
  });

  // Câu đã chốt: câu được chấm thì đã bấm chọn/xác nhận, câu đang kiểm tra đáp án thì đã chọn
  const finished = (i: number) => (data.questions[i]!.graded ? !!quiz.checked[i + 1] : (quiz.answers[i + 1]?.length ?? 0) > 0);
  const loaded = quiz.questions.length;
  const doneCount = quiz.questions.filter((_, i) => finished(i)).length;

  useEffect(() => {
    if (loaded === 0) return;
    const answers: Record<number, string[]> = {};
    quiz.questions.forEach((_, i) => {
      if (finished(i)) answers[data.questions[i]!.number] = quiz.answers[i + 1]!;
    });
    // Đáp án chỉ về sau khi chốt câu: lúc đó mới biết đúng sai, giữ lại cho lần mở sau
    // Bấm "Làm lại" (không còn lựa chọn nào): quên luôn kết quả đã nhớ
    const restarted = Object.keys(quiz.answers).length === 0 && Object.keys(correct).length > 0;
    const next = restarted ? {} : { ...correct };
    let changed = restarted;
    quiz.questions.forEach((q, i) => {
      const number = data.questions[i]!.number;
      if (restarted || !quiz.checked[q.number] || q.correct.length === 0 || number in next) return;
      const picked = quiz.answers[q.number] ?? [];
      next[number] = picked.length === q.correct.length && picked.every((a) => q.correct.includes(a));
      changed = true;
    });
    if (changed) setCorrect(next);
    saveProgress(data.id, { answers, correct: next, shown: loaded });
    if (loaded === total && doneCount === total) markDone(data.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ lưu khi lựa chọn hoặc đáp án đổi
  }, [quiz.answers, quiz.checked, quiz.questions]);

  // Nộp bài: máy chủ không chấm hộ ngoài đề thi, nên xin đáp án các câu chưa có để bảng điểm tính được
  useEffect(() => {
    if (!quiz.submitted) return;
    const missing = quiz.questions.filter((q) => q.graded && q.correct.length === 0);
    void (async () => {
      try {
        for (const q of missing) quiz.applyReveal(q.number, await lessonApi.answer(data.id, data.questions[q.number - 1]!.number));
      } catch (err) {
        toast.error(errorMessage(err, "Chưa chấm được bài, bạn bấm Làm lại rồi nộp lại nhé"));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy lúc vừa nộp
  }, [quiz.submitted]);

  // Nút "Nộp bài" (và Enter ở câu cuối): còn câu chưa đưa ra thì hỏi luyện tiếp trước
  const requestSubmit = () => {
    setZoomOpen(false);
    if (loaded < total) setMoreAsk(true);
    else setDialog("confirm");
  };
  useQuizShortcuts(quiz, loaded > 0 && !dialog && !moreAsk && !helpOpen && !listOpen, quiz.submitted ? undefined : requestSubmit);

  // Đợt mới: nối câu rồi mới nhảy tới câu đầu của đợt, vì goTo bị chặn theo số câu đang có
  const jumpTo = useRef<number | null>(null);
  useEffect(() => {
    if (jumpTo.current === null || loaded <= jumpTo.current) return;
    quiz.goTo(jumpTo.current);
    jumpTo.current = null;
  });
  const more = () => {
    const to = Math.min(total, loaded + BATCH);
    jumpTo.current = loaded;
    quiz.appendQuestions(toQuiz(loaded, to), to);
    setMoreAsk(false);
  };

  const current = data.questions[quiz.current];
  const graded = data.questions.slice(0, loaded).filter((q) => q.number in correct);
  const right = graded.filter((q) => correct[q.number]).length;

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
        loadAnswer={(n) => lessonApi.answer(data.id, data.questions[n - 1]!.number)}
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
      {moreAsk && (
        <Modal onClose={() => setMoreAsk(false)}>
          <ModalTitle icon={ListChecks}>Luyện tiếp?</ModalTitle>
          <p className="md-body-medium mt-3 text-on-surface-variant">
            {graded.length > 0 && `Bạn đúng ${right}/${graded.length} câu. `}Phần này còn {total - loaded} câu chưa luyện.
          </p>
          <ModalActions>
            <Button
              grow
              onClick={() => {
                setMoreAsk(false);
                setDialog("confirm");
              }}
            >
              Nộp bài luôn
            </Button>
            <Button grow autoFocus variant="primary" onClick={more}>
              Luyện tiếp {Math.min(BATCH, total - loaded)} câu
            </Button>
          </ModalActions>
        </Modal>
      )}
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
