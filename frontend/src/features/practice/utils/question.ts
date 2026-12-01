import type { Question } from "@/features/practice/types.ts";

// Câu có từ 2 đáp án đúng trở lên -> chọn nhiều
export const isMultiple = (q: Question) => (q.multiple ?? q.correct.length > 1) || !!q.answerPending;

// Câu có đáp án (mới chấm được)
export const hasAnswer = (q: Question) => q.graded ?? q.correct.length > 0;

/** Đúng hay sai theo những gì đã biết: chữ cái đã tải về, hoặc kết quả máy chủ chấm. null = chưa biết. */
export function isRight(q: Question, selected: string[] = []): boolean | null {
  if (q.correct.length > 0) return isCorrect(q, selected);
  if (selected.length === 0) return false;
  return q.outcome ? q.outcome === "correct" : null;
}

// Đúng khi tập đáp án chọn == tập đáp án đúng
export function isCorrect(q: Question, selected: string[] = []): boolean {
  return q.correct.length === selected.length && q.correct.every((c) => selected.includes(c));
}
