// Truy vấn của lệnh chuyển đề sang kho: dòng chờ chuyển và lịch sử viết bằng chữ cái của đề.
import type { Prisma } from "@prisma/client";
import type { Db } from "./wallet.repository";

const inQuestions = (examId: string, numbers: number[]) => ({ examId, questionNumber: { in: numbers } });

export const questionBankCutoverRepository = {
  unappliedLogs: (db: Db) => db.bankMergeLog.findMany({ where: { appliedAt: null }, select: { examQuestionId: true, bankQuestionId: true, letterMap: true, oldImagePath: true, imageMd5: true } }),
  linkedRows: (db: Db) => db.examQuestion.findMany({ where: { bankQuestionId: { not: null } }, orderBy: { id: "asc" }, select: { id: true, examId: true, imagePath: true, bankQuestionId: true, exam: { select: { subjectCode: true, kind: true, totalQuestions: true } } } }),
  rows: (db: Db, ids: number[]) => db.examQuestion.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" }, select: { id: true, examId: true, number: true, answer: true, topic: true, bankQuestionId: true } }),
  banks: (db: Db, ids: number[]) => db.bankQuestion.findMany({ where: { id: { in: ids } }, select: { id: true, subjectCode: true, imagePath: true, imageHash: true, answer: true, status: true, topic: true, options: true } }),
  updateRow: (db: Db, id: number, data: Prisma.ExamQuestionUpdateInput) => db.examQuestion.update({ where: { id }, data, select: { id: true } }),
  markApplied: (db: Db, examQuestionIds: number[]) => db.bankMergeLog.updateMany({ where: { examQuestionId: { in: examQuestionIds } }, data: { appliedAt: new Date() } }),

  // ----- lịch sử của một đề
  attempts: (db: Db, examId: string) => db.examAttempt.findMany({ where: { examId }, select: { id: true, details: true } }),
  attemptsByIds: (db: Db, ids: string[]) => db.examAttempt.findMany({ where: { id: { in: ids } }, select: { id: true, examId: true, details: true } }),
  setAttempt: (db: Db, id: string, details: Prisma.InputJsonValue) => db.examAttempt.update({ where: { id }, data: { details }, select: { id: true } }),
  sessions: (db: Db, examId: string) => db.practiceSession.findMany({ where: { examId }, select: { id: true, answers: true, updatedAt: true } }),
  // updatedAt giữ nguyên: danh sách "làm tiếp" xếp theo cột này
  setSession: (db: Db, id: string, answers: Prisma.InputJsonValue, updatedAt: Date) => db.practiceSession.update({ where: { id }, data: { answers, updatedAt }, select: { id: true } }),
  votes: (db: Db, examId: string, numbers: number[]) => db.examQuestionVote.findMany({ where: inQuestions(examId, numbers) }),
  setVote: (db: Db, { examId, questionNumber, userId, updatedAt }: { examId: string; questionNumber: number; userId: string; updatedAt: Date }, answers: string) =>
    db.examQuestionVote.update({ where: { examId_questionNumber_userId: { examId, questionNumber, userId } }, data: { answers, updatedAt }, select: { userId: true } }),
  autoVoteComments: (db: Db, examId: string, numbers: number[]) => db.examComment.findMany({ where: { ...inQuestions(examId, numbers), autoVote: true }, select: { id: true, questionNumber: true, body: true } }),
  setComment: (db: Db, id: string, body: string) => db.examComment.update({ where: { id }, data: { body }, select: { id: true } }),
  pendingReports: (db: Db, examId: string, numbers: number[]) => db.answerReport.findMany({ where: { ...inQuestions(examId, numbers), status: "PENDING" }, select: { id: true, questionNumber: true, currentAnswer: true, proposedAnswer: true } }),
  setReport: (db: Db, id: string, data: { currentAnswer: string; proposedAnswer: string }) => db.answerReport.update({ where: { id }, data, select: { id: true } }),
  /** Phương án (theo thứ tự ảnh kho) của các câu đã nối trong những đề này. */
  optionRows: (db: Db, examIds: string[]) => db.examQuestion.findMany({ where: { examId: { in: examIds }, bankQuestionId: { not: null } }, select: { examId: true, number: true, bankQuestion: { select: { options: true } } } }),
  countExplanations: (db: Db, rows: { examId: string; number: number }[]) => (rows.length ? db.questionExplanation.count({ where: { OR: rows.map((r) => ({ examId: r.examId, questionNumber: r.number })) } }) : Promise.resolve(0)),
};
