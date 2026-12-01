import { adminNoticeService } from "./admin-notice.service";
import { badgeService } from "./badge.service";
import { examAttemptRepository } from "../repositories/exam-attempt.repository";
import { EXAM_NOT_FOUND, NO_QUESTIONS_MESSAGE } from "../constants/exam";
import { examRepository } from "../repositories/exam.repository";
import { AppError } from "../rules/error";
import type { ListAttemptsQuery, SubmitAttemptBody } from "../rules/requests/attempt.request";
import type { Violation } from "../rules/requests/violation.request";
import { isMember, type Actor } from "../utils/actor";
import { toMeta } from "../utils/pagination";
import { examService } from "./exam.service";
import { gradeAttempt, type GradedQuestion } from "./grading.service";
import { reviewService } from "./review.service";
import { studyService } from "./study.service";
import { topicsOfAttempt } from "./topic-stats.service";

// Lịch sử lưu đủ đáp án lúc chấm; gửi ra ngoài thì bỏ chữ cái, xem câu nào xin câu đó (reveal)
const withoutAnswers = (items: GradedQuestion[]) => items.map((i) => ({ ...i, correct: [] as string[] }));

export const attemptService = {
  // Nhận đáp án người dùng chọn, chấm theo đáp án trong DB rồi lưu lịch sử
  async submit(actor: Actor, examId: string, body: SubmitAttemptBody, perks: { unlimitedReview?: boolean; topicReport?: boolean } = {}) {
    if (!isMember(actor.owner)) throw AppError.unauthorized(); // lịch sử chỉ dành cho thành viên
    await examService.assertAccess(actor, examId);
    // AI chưa phân tích xong thì chưa chấm được: bắt giao diện chờ rồi gửi lại, không ghi điểm sai vào lịch sử
    if ((await examRepository.findAnswerSource(examId))?.answerSource === "PENDING") {
      throw AppError.conflict("Đáp án đang được AI phân tích, vui lòng thử lại sau ít phút");
    }
    const all = await examRepository.findQuestionsForGrading(examId);
    if (all.length === 0) throw new AppError(NO_QUESTIONS_MESSAGE);
    const only = body.only && body.only.length > 0 ? new Set(body.only) : null;
    const questions = only ? all.filter((q) => only.has(q.number)) : all;
    if (questions.length === 0) throw AppError.notFound(EXAM_NOT_FOUND);

    const grade = gradeAttempt(questions, body.answers);
    const attempt = await examAttemptRepository.create({
      userId: actor.owner.userId,
      examId,
      mode: body.mode,
      score: grade.score,
      totalGraded: grade.totalGraded,
      correct: grade.correct,
      wrong: grade.wrong,
      skipped: grade.skipped,
      durationSec: body.durationSec,
      details: grade.items as unknown as object[],
      violations: body.violations ?? [],
    });

    // Sổ câu sai và chuỗi ngày học: việc phụ, lỗi ở đây không được làm mất bài đã nộp
    const userId = actor.owner.userId;
    adminNoticeService.push("attempt.finished", { title: "Nộp bài: {exam}", examId, body: `${grade.correct}/${grade.totalGraded} câu đúng, điểm ${grade.score}`, userId, link: "/admin/attempts" });
    void badgeService.evaluate(userId);
    let review = { added: 0, capped: 0 };
    try {
      review = await reviewService.recordAttempt(userId, examId, grade.items, body.flagged ?? [], !!perks.unlimitedReview);
      if (grade.totalGraded > 0 && grade.correct + grade.wrong >= grade.totalGraded / 2) await studyService.bump(userId, { attempts: 1 });
    } catch (err) {
      console.error("[review] recordAttempt lỗi:", err);
    }
    // Kết quả theo chủ đề của bài vừa nộp (việc phụ: lỗi thì bỏ qua)
    const topics = await topicsOfAttempt(examId, grade.items, !!perks.topicReport).catch(() => ({ topics: [], hidden: 0 }));
    return { ...attempt, details: withoutAnswers(grade.items), review, topics: topics.topics, topicsHidden: topics.hidden };
  },

  async listMine(userId: string, query: ListAttemptsQuery) {
    const { items, total } = await examAttemptRepository.list(userId, query, query.examId);
    return { items, meta: toMeta(query, total) };
  },

  summary: (userId: string, examId: string) => examAttemptRepository.summaryOfExam(userId, examId),

  // Chỉ chủ bài làm được xem (admin cũng không xem bài của người khác)
  async getMine(userId: string, id: string) {
    const attempt = await examAttemptRepository.findOfUser(id, userId);
    if (!attempt) throw AppError.notFound("Không tìm thấy bài làm");
    return { ...attempt, details: withoutAnswers(attempt.details as unknown as GradedQuestion[]), violations: attempt.violations as Violation[] };
  },

  /** Đáp án đúng (lúc chấm) của một câu trong bài của chính người đó. */
  async reveal(userId: string, id: string, number: number) {
    const attempt = await examAttemptRepository.findOfUser(id, userId);
    const item = (attempt?.details as unknown as GradedQuestion[] | undefined)?.find((i) => i.number === number);
    if (!item) throw AppError.notFound("Không tìm thấy bài làm");
    return { number, correct: item.correct };
  },
};
