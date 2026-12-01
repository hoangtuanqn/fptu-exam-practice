import { useState } from "react";
import type { AnswerSource, Mode, Outcome, Question, UserAnswers, Violation } from "@/features/practice/types.ts";
import { parseFolder } from "@/features/practice/utils/parseFolder";
import { grade } from "@/features/practice/utils/grade";
import { useStopwatch } from "./useStopwatch";
import { hasAnswer, isMultiple } from "@/features/practice/utils/question";
import { readTimeLimit, saveTimeLimit } from "@/features/practice/utils/timeLimit";

// Đề vừa upload, đang chờ người dùng xác nhận + chọn chế độ
interface PendingExam {
  questions: Question[];
  title: string;
  examId: string | null; // có khi đề lấy từ hệ thống (để ghi lịch sử), null khi mở từ thư mục
  answerSource: AnswerSource | null; // nguồn đáp án của đề hệ thống (null = đề mở từ thư mục)
  total: number; // tổng số ảnh của đề (lớn hơn số câu + tài liệu đã có = đề còn đang được lấy về)
  references: Question[]; // tài liệu tham khảo (trang công thức...): không phải câu hỏi
}

// Đề chưa có đủ đáp án đúng (AI đang giải hoặc giải lỗi): chỉ xem, không làm bài
const isLocked = (source: AnswerSource | null) => source !== null && source !== "AI" && source !== "MANUAL";

// Trạng thái của một lượt làm dở dang cần khôi phục
export interface ResumeState {
  sessionId: string;
  answers: UserAnswers;
  checked: Record<number, boolean>;
  flagged: Record<number, boolean>;
  current: number;
  elapsedSec: number;
  violations?: Violation[]; // các lần rời bài thi đã ghi (server cũ không trả về)
  submitted?: boolean; // lượt đã nộp: mở lại chỉ để xem kết quả, không tạo lượt mới và không lưu lịch sử lần nữa
}

type IncomingQuestion = Pick<Question, "number" | "imageUrl" | "correct" | "graded" | "multiple">;

// Gộp các câu mới về vào danh sách theo số câu (nhận lặp cũng không sao), giữ thứ tự tăng dần
const mergeQuestions = (prev: Question[], incoming: IncomingQuestion[], locked: boolean, skip: Set<number> = new Set()): Question[] => {
  const have = new Set([...prev.map((q) => q.number), ...skip]); // tài liệu tham khảo đã tách ra thì không thêm lại thành câu hỏi
  const fresh = incoming.filter((q) => !have.has(q.number)).map((q) => (locked ? { ...q, answerPending: true } : q));
  return fresh.length === 0 ? prev : [...prev, ...fresh].sort((a, b) => a.number - b.number);
};

// Tách ảnh tài liệu tham khảo khỏi các câu hỏi: tài liệu không có số câu hiển thị, không tính điểm, nằm trong mục "Tài liệu"
const splitReferences = (list: Question[]) => ({ questions: list.filter((q) => !q.isReference), references: list.filter((q) => q.isReference) });

export function useQuiz() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [references, setReferences] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<UserAnswers>({});
  const [checked, setChecked] = useState<Record<number, boolean>>({}); // câu đã hiện kết quả (chế độ luyện tập)
  const [submitted, setSubmitted] = useState(false);
  const [current, setCurrent] = useState(0); // vị trí câu đang xem (index)
  const [title, setTitle] = useState(""); // tên thư mục đề
  const [examId, setExamId] = useState<string | null>(null); // đề đang làm có trong hệ thống không
  const [answerSource, setAnswerSource] = useState<AnswerSource | null>(null); // nguồn đáp án; PENDING = AI đang phân tích
  const [total, setTotal] = useState(0); // tổng số câu của đề đang làm
  const answersPending = isLocked(answerSource); // chưa có đáp án: chỉ xem đề
  const [mode, setMode] = useState<Mode>("practice"); // chọn lúc bắt đầu, không đổi giữa chừng
  const [timeLimitMin, setTimeLimitMin] = useState<number | null>(null); // giới hạn thời gian của chế độ Thi (phút); null = không giới hạn
  const [pending, setPending] = useState<PendingExam | null>(null);
  const [notFound, setNotFound] = useState(false); // upload thư mục không có ảnh hợp lệ
  const [flagged, setFlagged] = useState<Record<number, boolean>>({}); // câu đánh dấu cần xem lại
  const [session, setSession] = useState(0); // tăng mỗi lần bắt đầu/làm lại -> đặt lại đồng hồ
  const [sessionId, setSessionId] = useState<string | null>(null); // lượt làm lưu trên server (null = chưa tạo / đề mở từ thư mục)
  const [restoredSubmitted, setRestoredSubmitted] = useState(false); // bài đã nộp được mở lại sau khi tải lại trang
  const [resumedElapsed, setResumedElapsed] = useState(0); // số giây đã làm ở lượt được làm tiếp
  const [violations, setViolations] = useState<Violation[]>([]); // các lần rời khỏi bài thi toàn màn hình (chế độ Thi)
  const [trialLocked, setTrialLocked] = useState(0); // đề xem thử: số câu còn khoá (0 = đề đã mở khoá đủ)
  const [trialAttempts, setTrialAttempts] = useState(0); // đề xem thử: số lượt đã làm đề (đếm thật), 0 = không rõ
  const [choosing, setChoosing] = useState(false); // đề đã mở sẵn phía sau nhưng người dùng chưa chọn chế độ: chưa tính giờ, chưa tạo lượt làm

  // Đồng hồ chỉ chạy khi có đáp án để làm: chờ AI phân tích xong mới bắt đầu tính, dừng khi nộp bài
  const timing = questions.length > 0 && !submitted && !answersPending && !choosing;
  const elapsed = useStopwatch(timing, session, resumedElapsed);

  const slots = questions.length + trialLocked; // đề xem thử: câu khoá cũng là một ô để đi tới (hiện thẻ mời mở khoá)
  const last = slots - 1;

  function clearProgress() {
    setAnswers({});
    setQuestions((prev) => prev.map((q) => (q.outcome ? { ...q, outcome: undefined } : q))); // kết quả chấm gắn với lựa chọn cũ
    setChecked({});
    setFlagged({});
    setViolations([]);
    setSubmitted(false);
    setCurrent(0);
    setSessionId(null);
    setRestoredSubmitted(false);
    setResumedElapsed(0);
    setSession((s) => s + 1);
  }

  function toggleFlag(number: number) {
    setFlagged((prev) => ({ ...prev, [number]: !prev[number] }));
  }

  // Bước 1: đọc thư mục, chưa vào làm bài -> chờ xác nhận
  async function loadFolder(files: File[], folderName: string) {
    const parsed = await parseFolder(files);
    if (parsed.length === 0) {
      setNotFound(true);
      return;
    }
    setNotFound(false);
    setPending({ questions: parsed, title: folderName, examId: null, answerSource: null, total: parsed.length, references: [] });
  }

  // Đề đã có sẵn câu hỏi (mở từ Kho đề): cũng chờ xác nhận như đề mở từ thư mục
  function loadExam(examQuestions: Question[], examTitle: string, id: string, source: AnswerSource = "AI", examTotal = examQuestions.length) {
    setNotFound(false);
    const split = splitReferences(examQuestions);
    setPending({
      questions: isLocked(source) ? split.questions.map((x) => ({ ...x, answerPending: true })) : split.questions,
      references: split.references,
      title: examTitle,
      examId: id,
      answerSource: source,
      total: examTotal,
    });
  }

  // Mở thẳng vào làm bài, bỏ qua bước xác nhận (khi liên kết đã nói rõ chế độ, ví dụ /exam/12?mode=exam)
  function openExam(
    examQuestions: Question[],
    examTitle: string,
    id: string | null,
    chosenMode: Mode,
    source: AnswerSource = "AI",
    examTotal = examQuestions.length,
    resume?: ResumeState, // có thì làm tiếp lượt dở dang thay vì bắt đầu mới
  ) {
    setNotFound(false);
    setPending(null);
    const split = splitReferences(examQuestions);
    setQuestions(isLocked(source) ? split.questions.map((x) => ({ ...x, answerPending: true })) : split.questions);
    setReferences(split.references);
    setTitle(examTitle);
    setExamId(id);
    setAnswerSource(source);
    setTotal(examTotal);
    setMode(chosenMode);
    // Làm tiếp lượt thi dở: giữ đúng giới hạn thời gian đã chọn lúc bắt đầu; mở mới thì không có giới hạn
    const limit = chosenMode === "exam" && resume ? readTimeLimit(id) : null;
    if (!resume) saveTimeLimit(id, null);
    setTimeLimitMin(limit);
    clearProgress();
    if (resume) {
      setAnswers(resume.answers);
      setChecked(resume.checked);
      setFlagged(resume.flagged);
      setViolations(resume.violations ?? []);
      setCurrent(Math.max(0, Math.min(resume.current, split.questions.length - 1)));
      setResumedElapsed(resume.elapsedSec);
      setSessionId(resume.sessionId);
      if (resume.submitted) {
        setSubmitted(true);
        setRestoredSubmitted(true);
      }
    }
  }

  // Mở đề ngay (màn hình làm bài hiện phía sau), chờ người dùng chọn chế độ ở hộp thoại; chưa chọn thì không tính giờ
  function openForChoice(examQuestions: Question[], examTitle: string, id: string, source: AnswerSource = "AI", examTotal = examQuestions.length) {
    openExam(examQuestions, examTitle, id, "practice", source, examTotal);
    setChoosing(true);
  }

  // Người dùng chọn chế độ cho đề đã mở sẵn: từ lúc này mới tính giờ và tạo lượt làm
  function chooseMode(chosenMode: Mode, limitMin: number | null = null) {
    const limit = chosenMode === "exam" ? limitMin : null;
    setMode(chosenMode);
    setTimeLimitMin(limit);
    saveTimeLimit(examId, limit);
    setChoosing(false);
  }

  // Bước 2: người dùng xác nhận và chọn chế độ
  function startExam(chosenMode: Mode, limitMin: number | null = null) {
    if (!pending) return;
    setQuestions(pending.questions);
    setReferences(pending.references);
    setTitle(pending.title);
    setExamId(pending.examId);
    setAnswerSource(pending.answerSource);
    setTotal(pending.total);
    setMode(chosenMode);
    const limit = chosenMode === "exam" ? limitMin : null;
    setTimeLimitMin(limit);
    saveTimeLimit(pending.examId, limit);
    clearProgress();
    setPending(null);
  }

  // Vừa mở khoá đề đang xem thử: có đủ câu ngay trong lượt làm hiện tại (giữ đáp án, chế độ, giờ); các ô khoá thành câu thật
  function unlockTrial(all: Question[], examTotal: number) {
    if (submitted) clearProgress(); // đã nộp bài thử thì bắt đầu lại với đủ câu
    const split = splitReferences(all);
    setQuestions((prev) => {
      const have = new Map(prev.map((q) => [q.number, q]));
      return split.questions.map((q) => have.get(q.number) ?? q);
    });
    setReferences(split.references);
    setTotal(examTotal);
    setTrialLocked(0);
  }

  // Đề đang được lấy về: có thêm câu mới thì thêm vào cuối (cả đề đang làm lẫn đề đang chờ chọn chế độ)
  function appendQuestions(incoming: IncomingQuestion[], examTotal: number) {
    const known = new Set(references.map((r) => r.number));
    setQuestions((prev) => mergeQuestions(prev, incoming, isLocked(answerSource), known));
    setPending((p) =>
      p ? { ...p, questions: mergeQuestions(p.questions, incoming, isLocked(p.answerSource), new Set(p.references.map((r) => r.number))), total: examTotal } : p,
    );
    setTotal(examTotal);
  }

  // Lấy đề thất bại giữa chừng: đề bị gỡ, thoát khỏi màn hình làm bài
  function closeExam() {
    setChoosing(false);
    setPending(null);
    setQuestions([]);
    setReferences([]);
    setTitle("");
    setExamId(null);
    setAnswerSource(null);
    setTotal(0);
    setTimeLimitMin(null);
    setTrialLocked(0);
    clearProgress();
  }

  // AI phân tích xong: gắn đáp án đúng vào các câu đang làm (không đụng tới đáp án người dùng đã chọn)
  // `referenceNumbers`: các câu AI cho là tài liệu tham khảo (trang công thức...): chuyển sang mục "Tài liệu", bỏ khỏi danh sách câu
  function applyAnswers(list: { number: number; correct?: string[]; graded?: boolean; multiple?: boolean; topic?: string | null }[], source: AnswerSource, referenceNumbers: number[] = []) {
    const byNumber = new Map(list.map((a) => [a.number, a]));
    const topicOf = new Map(list.map((a) => [a.number, a.topic]));
    const refSet = new Set(referenceNumbers);
    if (refSet.size > 0) {
      const moved = questions.filter((qn) => refSet.has(qn.number)).map((qn) => ({ ...qn, isReference: true, answerPending: false }));
      if (moved.length > 0) setReferences((prev) => [...prev.filter((r) => !refSet.has(r.number)), ...moved].sort((a, b) => a.number - b.number));
      const rest = questions.length - moved.length;
      setCurrent((c) => Math.max(0, Math.min(c, rest - 1))); // đang xem đúng tài liệu đó thì lùi về câu cuối
      const omit = <T,>(rec: Record<number, T>) => Object.fromEntries(Object.entries(rec).filter(([k]) => !refSet.has(Number(k)))) as Record<number, T>;
      setAnswers(omit); // đã lỡ chọn đáp án cho tài liệu lúc AI chưa xong thì bỏ đi, không tính vào số câu đã làm
      setChecked(omit);
      setFlagged(omit);
    }
    setQuestions((prev) =>
      prev
        .filter((qn) => !refSet.has(qn.number))
        .map((qn) => {
          const a = byNumber.get(qn.number);
          return { ...qn, correct: a?.correct?.length ? a.correct : qn.correct, graded: a?.graded ?? qn.graded, multiple: a?.multiple ?? qn.multiple, topic: topicOf.get(qn.number) ?? qn.topic, answerPending: false };
        }),
    );
    setAnswerSource(source);
  }

  // Đáp án của một câu vừa xin về
  function applyReveal(number: number, correct: string[]) {
    setQuestions((prev) => prev.map((qn) => (qn.number === number ? { ...qn, correct, graded: correct.length > 0 } : qn)));
  }

  // Kết quả đúng/sai máy chủ chấm
  function applyOutcomes(items: { number: number; outcome: Outcome }[]) {
    const outcomeOf = new Map(items.map((i) => [i.number, i.outcome]));
    setQuestions((prev) => prev.map((qn) => (outcomeOf.has(qn.number) ? { ...qn, outcome: outcomeOf.get(qn.number) } : qn)));
  }

  // Chủ đề vừa được gắn nền: chỉ cập nhật chủ đề, không đụng đáp án hay bài đang làm
  function applyTopics(list: { number: number; topic: string }[]) {
    const topicOf = new Map(list.map((t) => [t.number, t.topic]));
    setQuestions((prev) => prev.map((qn) => (topicOf.has(qn.number) ? { ...qn, topic: topicOf.get(qn.number) } : qn)));
  }

  // AI giải lỗi (đề vẫn chỉ xem được)
  function markFailed() {
    setAnswerSource("FAILED");
  }

  // Người dùng bấm "Thử lại": quay về trạng thái chờ AI
  function waitForAnswers() {
    setAnswerSource("PENDING");
  }

  function cancelPending() {
    pending?.questions.forEach((q) => URL.revokeObjectURL(q.imageUrl));
    setPending(null);
  }

  function goTo(index: number) {
    setCurrent(Math.max(0, Math.min(index, last)));
  }

  // Câu đã hiện đáp án đúng/sai chưa?
  function isRevealed(question: Question) {
    return submitted || !!checked[question.number];
  }

  function choose(question: Question, option: string) {
    const { number } = question;
    if (isRevealed(question) || answersPending) return; // đã có kết quả, hoặc AI chưa xong đáp án: chỉ xem đề

    setAnswers((prev) => {
      const selected = prev[number] ?? [];
      const next = isMultiple(question)
        ? selected.includes(option)
          ? selected.filter((o) => o !== option)
          : [...selected, option]
        : [option];
      return { ...prev, [number]: next };
    });
    // Luyện tập, câu chọn một đáp án: chọn là chốt và hiện kết quả ngay, không cần bấm "Xác nhận"
    if (mode === "practice" && hasAnswer(question) && !isMultiple(question)) setChecked((prev) => ({ ...prev, [number]: true }));
  }

  // Luyện tập, câu chọn nhiều đáp án: chọn xong phải bấm "Xác nhận" mới chốt và hiện kết quả
  // (trong lúc chưa xác nhận vẫn đổi đáp án thoải mái)
  function canCheck(question: Question) {
    return (
      mode === "practice" &&
      hasAnswer(question) &&
      !isRevealed(question) &&
      (answers[question.number] ?? []).length > 0
    );
  }

  function check(question: Question) {
    if (canCheck(question)) setChecked((prev) => ({ ...prev, [question.number]: true }));
  }

  return {
    applyTopics,
    applyReveal,
    applyOutcomes,
    questions,
    answers,
    checked,
    submitted,
    current,
    title,
    examId,
    session,
    answersPending,
    answerSource,
    total,
    references,
    loadingMore: examId !== null && total > questions.length + references.length,
    pendingLoadingMore: pending !== null && pending.total > pending.questions.length + pending.references.length,
    pendingExamId: pending?.examId ?? null,
    appendQuestions,
    closeExam,
    trialLocked,
    slots,
    trialAttempts,
    setTrialAttempts,
    setTrialLocked,
    unlockTrial,
    applyAnswers,
    markFailed,
    waitForAnswers,
    mode,
    pending,
    choosing,
    openForChoice,
    chooseMode,
    notFound,
    flagged,
    violations,
    addViolation: (at: number) => setViolations((prev) => [...prev, { at, sec: 0 }]),
    endViolation: (index: number, sec: number) => setViolations((prev) => prev.map((v, i) => (i === index ? { ...v, sec } : v))),
    elapsed,
    timeLimitSec: timeLimitMin ? timeLimitMin * 60 : null,
    timing,
    sessionId,
    restoredSubmitted,
    setSessionId,
    toggleFlag,
    answeredCount: Object.values(answers).filter((a) => a.length > 0).length,
    result: submitted ? grade(questions, answers) : null,
    loadFolder,
    loadExam,
    openExam,
    startExam,
    cancelPending,
    dismissNotFound: () => setNotFound(false),
    choose,
    check,
    canCheck,
    isRevealed,
    goTo,
    next: () => goTo(current + 1),
    prev: () => goTo(current - 1),
    submit: () => setSubmitted(true),
    reset: clearProgress, // làm lại cùng đề, cùng chế độ
  };
}

export type Quiz = ReturnType<typeof useQuiz>;
