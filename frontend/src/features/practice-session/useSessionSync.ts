import { useCallback, useEffect, useRef } from "react";
import type { Quiz } from "@/features/practice/hooks/useQuiz";
import { MAX_VIOLATIONS } from "@/features/practice/types";
import { canFullscreen } from "@/features/practice/hooks/useExamGuard";
import { sessionApi, type SessionState } from "./session.api";

const SAVE_DELAY_MS = 1200; // sau lần chọn đáp án cuối thì lưu
const HEARTBEAT_MS = 20_000; // cứ chừng này lại lưu một lần để thời gian làm bài không bị hụt nhiều

// Giữ lượt làm bài trên server khớp với những gì người dùng đang làm:
// tạo lượt mới mỗi lần bắt đầu/làm lại đề của hệ thống, tự lưu đáp án + vị trí + thời gian, và lưu nốt khi đóng/tải lại trang.
// Nhờ vậy tải lại trang vẫn làm tiếp được đúng chỗ cũ.
export function useSessionSync(quiz: Quiz) {
  const { sessionId, setSessionId, examId, answersPending, mode, submitted, session, choosing } = quiz;
  const hasQuiz = quiz.questions.length > 0;

  // Luôn giữ bản mới nhất để các hàm lưu chạy lúc đóng trang không đọc phải giá trị cũ
  const latest = useRef({
    sessionId,
    submitted,
    guarded: false,
    state: null as SessionState | null,
  });
  latest.current = {
    sessionId,
    submitted,
    guarded: mode === "exam" && canFullscreen,
    state: {
      answers: quiz.answers,
      checked: quiz.checked,
      flagged: quiz.flagged,
      current: quiz.current,
      elapsedSec: quiz.elapsed,
      ...(mode === "exam" && { violations: quiz.violations.slice(0, MAX_VIOLATIONS) }),
    } as unknown as SessionState,
  };

  // Dấu của lần lưu thành công gần nhất (không tính thời gian): lần lưu theo thay đổi mà nội dung y hệt thì bỏ qua, đỡ gửi thừa
  const savedSig = useRef<string | null>(null);
  const sigOf = (st: SessionState) => JSON.stringify([st.answers, st.checked, st.flagged, st.current, st.violations]);

  const flush = useCallback((submit = false, keepalive = false, onlyIfChanged = false) => {
    const { sessionId: id, state } = latest.current;
    if (id === null || !state) return Promise.resolve();
    const sig = `${id}:${sigOf(state)}`;
    if (onlyIfChanged && savedSig.current === sig) return Promise.resolve();
    return sessionApi.save(id, state, submit, keepalive).then(
      () => void (savedSig.current = sig),
      () => undefined, // mất mạng thoáng qua: lần lưu sau sẽ bù
    );
  }, []);

  // Tạo lượt mới. Làm lại cùng đề khi lượt cũ chưa nộp thì bỏ lượt cũ đi, tránh kho đầy lượt dở dang.
  const last = useRef<{
    id: string;
    examId: string;
    submitted: boolean;
  } | null>(null);
  const creating = useRef<string | null>(null);
  useEffect(() => {
    if (!hasQuiz || examId === null || answersPending || choosing || sessionId !== null || quiz.trialLocked > 0) return; // chưa chọn chế độ thì chưa tạo lượt; đề xem thử không lưu
    const key = `${session}:${examId}`;
    if (creating.current === key) return; // đang tạo (kể cả khi effect chạy lặp)
    creating.current = key;

    const old = last.current;
    last.current = null;
    if (old && old.examId === examId && !old.submitted) void sessionApi.remove(old.id).catch(() => undefined);

    sessionApi
      .create(examId, mode === "exam" ? "EXAM" : "PRACTICE")
      .then((s) => {
        if (creating.current !== key) return; // đã đổi đề/làm lại trong lúc chờ
        last.current = { id: s.id, examId, submitted: false };
        savedSig.current = `${s.id}:${sigOf(mode === "exam" ? s : { ...s, violations: undefined })}`; // máy chủ đã có đúng lượt trống này: khỏi lưu lại ngay
        setSessionId(s.id);
      })
      .catch(() => {
        if (creating.current === key) creating.current = null; // thử lại ở lần render sau
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasQuiz, examId, answersPending, choosing, sessionId, session, quiz.trialLocked]);

  // Lượt được mở lại từ danh sách làm dở: ghi nhớ để "Làm lại" còn biết bỏ lượt này
  useEffect(() => {
    if (sessionId !== null && examId !== null && last.current?.id !== sessionId) last.current = { id: sessionId, examId, submitted: false };
  }, [sessionId, examId]);

  // Lưu sau mỗi thay đổi (gộp các lần bấm liên tiếp)
  useEffect(() => {
    if (sessionId === null || submitted) return;
    const t = setTimeout(() => void flush(false, false, true), SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [sessionId, submitted, quiz.answers, quiz.checked, quiz.flagged, quiz.current, quiz.violations, flush]);

  useEffect(() => {
    if (sessionId === null || submitted) return;
    // Tab đang ẩn thì không cần nhịp lưu: lúc ẩn đã lưu nốt (visibilitychange bên dưới)
    const t = setInterval(() => document.visibilityState === "visible" && void flush(), HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [sessionId, submitted, flush]);

  // Nộp bài: chốt lượt này lại
  useEffect(() => {
    if (!submitted || sessionId === null) return;
    if (last.current?.id === sessionId) last.current.submitted = true;
    void flush(true);
  }, [submitted, sessionId, flush]);

  // Đóng/tải lại trang hoặc chuyển tab trên điện thoại: lưu nốt bằng request keepalive
  useEffect(() => {
    // Rời trang bắn nhiều sự kiện liền nhau (ẩn tab, pagehide, gỡ trang): cùng một nội dung thì chỉ gửi một lần
    let sent = "";
    const save = () => {
      const { sessionId, state, submitted } = latest.current;
      const body = JSON.stringify([sessionId, state]);
      if (submitted || body === sent) return;
      sent = body;
      void flush(false, true);
    };
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return;
      save();
      // Đang canh toàn màn hình: lưu thêm sau một nhịp, vì lần rời vừa ghi trong chính sự kiện này cần render xong mới có trong bản lưu
      if (latest.current.guarded) setTimeout(save, 0);
    };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onVisibility);
      save();
    };
  }, [flush]);

  return { flush };
}
