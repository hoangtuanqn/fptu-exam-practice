import { prisma } from "../configs/prisma";
import type { Db } from "./wallet.repository";

const questionAt = (db: Db, examId: string, number: number) =>
  db.examQuestion.findUnique({ where: { examId_number: { examId, number } }, select: { imagePath: true, answer: true, bankQuestionId: true } });
const pairs = (rows: { examId: string; number: number }[]) => rows.map((r) => ({ examId: r.examId, questionNumber: r.number }));

/** Các câu hỏi cùng một câu kho (`asked`) và trong đó những câu hiện đúng ảnh, đáp án nên dùng chung lời giải (`sharing`). Câu lẻ: chỉ chính nó. */
async function rowsAround(db: Db, examId: string, questionNumber: number) {
  const self = [{ examId, questionNumber }];
  const q = await questionAt(db, examId, questionNumber);
  if (!q?.bankQuestionId) return { asked: self, sharing: self };
  const all = await db.examQuestion.findMany({ where: { bankQuestionId: q.bankQuestionId }, select: { examId: true, number: true, imagePath: true, answer: true } });
  return { asked: pairs(all), sharing: pairs(all.filter((r) => r.imagePath === q.imagePath && r.answer === q.answer)) };
}

export const explanationRepository = {
  // Lời giải thích đã lưu của một câu (dùng chung cho mọi người dùng). Câu dùng chung chưa có bản riêng thì lấy bản của đề khác
  // hiện đúng ảnh đó với đúng đáp án đó (cùng chữ cái cùng nghĩa).
  async find(examId: string, questionNumber: number, db: Db = prisma) {
    const select = { content: true, model: true, createdAt: true } as const;
    const own = await db.questionExplanation.findUnique({ where: { examId_questionNumber: { examId, questionNumber } }, select });
    if (own) return own;
    const { sharing } = await rowsAround(db, examId, questionNumber);
    return db.questionExplanation.findFirst({ where: { OR: sharing }, orderBy: { id: "desc" }, select });
  },

  rowsAround,

  // Hai người cùng yêu cầu một câu chưa có: chỉ một bản được lưu, bản còn lại bị bỏ qua
  save: (data: { examId: string; questionNumber: number; content: string; model: string }) =>
    prisma.questionExplanation.createMany({ data: [data], skipDuplicates: true }),

  hasPurchased: async (userId: string, examId: string, questionNumber: number) =>
    !!(await prisma.explanationPurchase.findFirst({ where: { userId, examId, questionNumber }, select: { id: true } })),

  // Các câu của một đề mà người dùng đã mua (để giao diện hiện "xem lại miễn phí")
  purchasedNumbers: async (userId: string, examId: string) =>
    (await prisma.explanationPurchase.findMany({ where: { userId, examId }, select: { questionNumber: true } })).map((p) => p.questionNumber),

  // Số câu thật sự (không tính ảnh tài liệu tham khảo) của một đề
  countQuestions: (examId: string) => prisma.examQuestion.count({ where: { examId, isReference: false } }),

  hasUnlocked: async (userId: string, examId: string) => !!(await prisma.explanationUnlock.findFirst({ where: { userId, examId }, select: { id: true } })),

  createUnlock: (db: Db, data: { userId: string; examId: string; price: number; questions: number }) =>
    db.explanationUnlock.create({ data, select: { id: true } }),

  // Số lượt xem thử miễn phí tài khoản đã dùng (tổng mọi đề)
  trialsUsed: (userId: string) => prisma.explanationPurchase.count({ where: { userId, isTrial: true } }),

  // Số người đã mở khóa cả đề này (bằng chứng xã hội, chỉ hiện khi đủ lớn)
  countUnlockBuyers: (examId: string) => prisma.explanationUnlock.count({ where: { examId, price: { gt: 0 } } }),

  createPurchase: (db: Db, data: { userId: string; examId: string; questionNumber: number; price: number; isTrial?: boolean }) =>
    db.explanationPurchase.create({ data, select: { id: true } }),

  deletePurchase: (db: Db, userId: string, examId: string, questionNumber: number) =>
    db.explanationPurchase.deleteMany({ where: { userId, examId, questionNumber } }),
};
