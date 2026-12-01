// LUẬT CỦA KHO CÂU HỎI (chủ dự án chốt 2026-12-01): kho chỉ nhận đề thi FE trắc nghiệm từ 20 câu.
// Đề đọc / viết / nghe tiếng Anh (các môn dưới đây), đề PE, quiz và đề dưới 20 câu không vào kho.
import { MIN_PLAYABLE_QUESTIONS, isAiSolvable } from "./exam";

export const BANK_EXCLUDED_SUBJECT_PREFIXES = ["ENG", "ENH", "ENM", "ENT", "ENW"];
export const BANK_MIN_QUESTIONS = MIN_PLAYABLE_QUESTIONS;

export const isBankExam = (exam: { kind: string | null; totalQuestions: number; subjectCode: string | null }) => {
  const subject = exam.subjectCode?.toUpperCase() ?? "";
  return !!subject && isAiSolvable(exam) && !BANK_EXCLUDED_SUBJECT_PREFIXES.some((prefix) => subject.startsWith(prefix));
};
