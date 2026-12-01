import type { Question, UserAnswers } from "@/features/practice/types.ts";
import { MAX_SCORE } from "@/features/practice/config/scoring";
import { hasAnswer, isRight } from "./question";

export type QuestionStatus = "unanswered" | "answered" | "correct" | "wrong" | "ungraded";

export interface GradeResult {
  total: number; // số câu được chấm (có đáp án trong ans.txt)
  correct: number;
  wrong: number; // đã làm nhưng sai
  skipped: number; // chưa làm
  pointPerQuestion: number; // điểm mỗi câu = 10 / total
  score: number; // điểm = số câu đúng * điểm mỗi câu
  pending: boolean; // còn câu đã làm mà máy chủ chưa chấm xong
}

export function grade(questions: Question[], answers: UserAnswers): GradeResult {
  const gradable = questions.filter(hasAnswer);
  const total = gradable.length;
  const results = gradable.map((q) => isRight(q, answers[q.number]));
  const correct = results.filter(Boolean).length;
  const skipped = gradable.filter((q) => (answers[q.number] ?? []).length === 0).length;
  const pointPerQuestion = total > 0 ? MAX_SCORE / total : 0;

  return {
    total,
    correct,
    skipped,
    wrong: total - correct - skipped,
    pointPerQuestion,
    score: correct * pointPerQuestion,
    pending: results.includes(null),
  };
}

// Thống kê nhanh các câu đã hiện kết quả (chế độ luyện tập)
export function practiceStats(questions: Question[], answers: UserAnswers, checked: Record<number, boolean>) {
  const results = questions.filter((q) => checked[q.number]).map((q) => isRight(q, answers[q.number]));
  const right = results.filter((r) => r === true).length;
  return { right, wrong: results.filter((r) => r === false).length };
}

// revealed = câu đã hiện kết quả (đã nộp bài, hoặc đã xác nhận ở chế độ luyện tập)
export function getStatus(question: Question, selected: string[] = [], revealed: boolean): QuestionStatus {
  if (!revealed) return selected.length > 0 ? "answered" : "unanswered";
  if (!hasAnswer(question)) return "ungraded";
  const right = isRight(question, selected);
  return right === null ? "answered" : right ? "correct" : "wrong";
}
