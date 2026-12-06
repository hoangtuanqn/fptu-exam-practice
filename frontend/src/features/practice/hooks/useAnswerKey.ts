import { useEffect, useRef, useState } from "react";
import { examApi } from "@/features/exam/exam.api";
import { errorMessage } from "@/shared/api/errors";
import { useToast } from "@/shared/context/ToastContext";
import { hasAnswer } from "@/features/practice/utils/question";
import type { Quiz } from "./useQuiz";

const RETRY_MS = 10_000; // chấm bài lỗi: thử lại sau chừng này, tối đa MAX_TRIES lần
const MAX_TRIES = 3;
const REVEAL_WAIT_MS = 5_000; // chờ đáp án một câu tối đa chừng này rồi để câu đó được chấm như thường

/**
 * Đáp án không đi kèm đề. Câu đang xem vừa cần hiện kết quả thì xin đúng đáp án câu đó; các câu khác đã chốt
 * (nộp bài, làm tiếp lượt dở) thì nhờ máy chủ chấm đúng/sai một lần, không lấy chữ cái.
 * `load` thay nguồn đáp án (flashcard); đề mở từ thư mục có sẵn đáp án nên không gọi gì.
 */
export function useAnswerKey(quiz: Quiz, flashcardShown = false, load?: (number: number) => Promise<string[]>) {
  const toast = useToast();
  const { examId, answers } = quiz;
  const question = quiz.questions[quiz.current];
  const source = load ?? (examId === null ? undefined : (n: number) => examApi.revealAnswer(examId, n).then((r) => r.correct));
  const examRef = useRef(examId);
  examRef.current = examId; // đáp án về muộn của đề đã đóng thì bỏ

  // Luyện tập: xin sẵn đáp án câu đang xem và câu kế tiếp để bấm chọn là hiện kết quả ngay, không chờ mạng. Chỉ giữ trong bộ nhớ, giao diện chưa hiện gì.
  // Chế độ Thi và flashcard không xin trước: đáp án chỉ ra khi đã nộp / người học bấm xem.
  const keys = useRef(new Map<string, Promise<string[]>>());
  const keyOf = (n: number) => {
    if (load) return source!(n); // flashcard: không nhớ (cùng examId rỗng cho nhiều môn)
    const id = `${examId}:${n}`;
    let p = keys.current.get(id);
    if (!p) {
      p = source!(n);
      keys.current.set(id, p);
      p.catch(() => keys.current.delete(id)); // lỗi thì không nhớ: lúc bấm sẽ xin lại như cũ
    }
    return p;
  };
  const prefetch = quiz.mode === "practice" && !quiz.choosing && !quiz.submitted && !load && !!source;
  const index = quiz.current;
  useEffect(() => {
    if (!prefetch) return;
    for (const q of quiz.questions.slice(index, index + 2)) {
      if (hasAnswer(q) && q.correct.length === 0 && !quiz.isRevealed(q)) keyOf(q.number).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ khi sang câu khác
  }, [examId, index, prefetch]);

  const wanted = !!question && !!source && (flashcardShown || quiz.isRevealed(question)) && hasAnswer(question) && question.correct.length === 0;
  const number = question?.number;
  // Lần xin đáp án mới nhất của từng câu còn chưa về: đang chờ thì không xin lại, chưa nộp bài thì cũng chưa gửi chấm
  const revealing = useRef(new Map<string, { released: boolean }>());
  const [, setReleased] = useState(0); // thôi chờ một câu (lỗi hoặc quá lâu): vẽ lại để câu đó được chấm bù
  useEffect(() => {
    const asking = `${examId}:${number}`;
    if (!wanted || number === undefined || revealing.current.get(asking)?.released === false) return;
    const request = { released: false };
    revealing.current.set(asking, request);
    const latest = () => revealing.current.get(asking) === request;
    const release = () => {
      request.released = true;
      setReleased((n) => n + 1);
    };
    const timer = window.setTimeout(release, REVEAL_WAIT_MS); // GET không có hạn chờ: request treo không được chặn việc chấm
    keyOf(number)
      .then((correct) => {
        window.clearTimeout(timer);
        if (latest()) revealing.current.delete(asking);
        if (examRef.current === examId) quiz.applyReveal(number, correct);
      })
      .catch((err: unknown) => {
        window.clearTimeout(timer);
        if (!latest()) return; // đã có lần xin mới hơn: lỗi của lần cũ bỏ qua
        release();
        toast.error(errorMessage(err, "Chưa tải được đáp án, bạn chuyển câu rồi quay lại nhé"));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ xin lại khi sang câu khác hoặc câu vừa được chốt
  }, [examId, number, wanted]);

  // Câu đang xem chờ đáp án của chính nó; thôi chờ rồi (lỗi, quá lâu) thì cũng được chấm như câu khác
  const askable = (n: number) => {
    const request = revealing.current.get(`${examId}:${n}`);
    return n === number ? !!request?.released : quiz.submitted || request?.released !== false;
  };
  const ungraded =
    examId === null
      ? []
      : quiz.questions
          .filter((q) => askable(q.number) && quiz.isRevealed(q) && hasAnswer(q) && q.correct.length === 0 && !q.outcome && (answers[q.number]?.length ?? 0) > 0)
          .map((q) => q.number);
  const key = ungraded.join(",");
  const [retry, setRetry] = useState(0);
  const tries = useRef(0);
  const asked = useRef(""); // cùng một yêu cầu chỉ gửi một lần, kể cả khi effect chạy lặp
  useEffect(() => {
    const request = `${examId}:${key}:${retry}`;
    if (!key || examId === null) {
      asked.current = ""; // làm lại rồi nộp lần nữa thì được chấm lại
      return;
    }
    if (asked.current === request) return;
    asked.current = request;
    examApi
      .grade(examId, { answers, only: ungraded })
      .then((r) => {
        tries.current = 0;
        if (examRef.current === examId) quiz.applyOutcomes(r.items);
      })
      .catch((err: unknown) => {
        if (++tries.current < MAX_TRIES) window.setTimeout(() => setRetry((n) => n + 1), RETRY_MS);
        else toast.error(errorMessage(err, "Chưa chấm được bài, bạn tải lại trang để thử lại nhé"));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chấm lại khi có thêm câu cần chấm
  }, [examId, key, retry]);
}
