// Đáp án không đi kèm dữ liệu đề: người học xem câu nào thì xin đúng câu đó, còn chấm bài chỉ trả đúng hay sai.
import { EXAM_NOT_FOUND } from "../constants/exam";
import { examRepository } from "../repositories/exam.repository";
import { userExamRepository } from "../repositories/user-exam.repository";
import { AppError } from "../rules/error";
import type { GradeBody } from "../rules/requests/attempt.request";
import { isMember, type Actor } from "../utils/actor";
import { hasRealAnswers, lettersOf } from "../utils/exam-answers";
import { catalogService } from "./catalog.service";
import { gradeAttempt } from "./grading.service";

/** Câu người xem được biết đáp án: mọi câu (chủ kho, admin), hoặc chỉ vài câu xem thử của đề chưa mở khoá. Còn lại 404. */
async function openQuestions(actor: Actor, examId: string): Promise<(number: number) => boolean> {
  if (actor.isAdmin || (await userExamRepository.has(actor.owner, examId))) return () => true;
  const trial = new Set(isMember(actor.owner) ? await catalogService.trialNumbers(examId) : []);
  if (trial.size === 0) throw AppError.notFound(EXAM_NOT_FOUND);
  return (number) => trial.has(number);
}

export const examAnswerService = {
  /** Đáp án của một câu. `signed`: liên kết app đã phát cho đúng câu này (trang "Câu hay ra"). */
  async reveal(actor: Actor, examId: string, number: number, signed: boolean) {
    // Kiểm quyền và đọc câu song song cho nhanh; chưa qua kiểm quyền thì không trả gì của câu
    const [open, question] = await Promise.all([signed ? null : openQuestions(actor, examId), examRepository.findQuestionForExplain(examId, number)]);
    if (open && !open(number)) throw AppError.notFound(EXAM_NOT_FOUND);
    if (!question) throw AppError.notFound("Không tìm thấy câu hỏi");
    return { number, correct: hasRealAnswers(question.exam.answerSource) ? lettersOf(question.answer) : [] };
  },

  /** Đúng / sai / bỏ qua của từng câu theo các lựa chọn gửi lên. Không lưu gì, không trả chữ cái đáp án. */
  async grade(actor: Actor, examId: string, body: GradeBody) {
    const open = await openQuestions(actor, examId);
    const [exam, all] = await Promise.all([examRepository.findAnswerSource(examId), examRepository.findQuestionsForGrading(examId)]);
    const source = exam?.answerSource ?? "";
    if (source === "PENDING") throw AppError.conflict("Đáp án đang được AI phân tích, vui lòng thử lại sau ít phút");
    const only = body.only && new Set(body.only);
    const questions = all.filter((q) => open(q.number) && (!only || only.has(q.number)));
    const { items } = gradeAttempt(hasRealAnswers(source) ? questions : questions.map((q) => ({ ...q, answer: "" })), body.answers);
    return { items: items.map(({ number, outcome }) => ({ number, outcome })) };
  },
};
