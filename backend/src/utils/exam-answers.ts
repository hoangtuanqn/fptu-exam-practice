import type { AnswerSource } from "../repositories/exam.repository";

// "ACD", "a c d", "C A" -> "A C D": cùng một tập đáp án thì cùng một chuỗi (để so với đáp án đang có)
export const normalizeAnswer = (answer: string) => [...new Set(answer.toUpperCase().replace(/[^A-Z]/g, "").split(""))].sort().join(" ");

export const lettersOf = (answer: string) => answer.split(/\s+/).filter(Boolean);

/** Đề đã có đáp án thật (không phải đang chờ AI, AI lỗi hay đáp án tạm). */
export const hasRealAnswers = (source: string) => source === "AI" || source === "MANUAL";

/**
 * Thứ giao diện được biết trước khi người học xem đáp án: câu có đáp án không, chọn một hay chọn nhiều. Không có chữ cái nào.
 * `correct` luôn rỗng, giữ lại để bản web cũ không lỗi khi hai bên chưa phát hành cùng lúc.
 */
export const answerShape = (answer: string) => {
  const count = lettersOf(answer).length;
  return { correct: [] as string[], graded: count > 0, multiple: count > 1 };
};

// Người dùng chỉ thấy lời nhắn chung; lý do kỹ thuật nằm ở báo cáo và log để admin xem
export const failedMessage = (source: string) =>
  source === "FAILED" || source === "DEFAULT" ? "AI chưa phân tích được đáp án của đề này. Đề chỉ xem được cho tới khi có đáp án." : null;

// Trạng thái + dạng câu của đề, dùng chung cho API hỏi đáp án và sự kiện realtime
export const toAnswersPayload = (exam: { answerSource: string; questions: { number: number; answer: string; isReference?: boolean; topic?: string | null }[] }) => ({
  status: exam.answerSource as AnswerSource,
  answerError: failedMessage(exam.answerSource),
  answers: exam.questions.map((q) => ({ number: q.number, ...answerShape(q.answer), topic: q.topic ?? null })),
  // Số câu là tài liệu tham khảo (không phải câu hỏi): giao diện đưa ra khỏi danh sách câu, vào mục "Tài liệu tham khảo"
  references: exam.questions.filter((q) => q.isReference).map((q) => q.number),
});
