import { prisma } from "../configs/prisma";
import type { Db } from "./wallet.repository";

const questionAt = (db: Db, examId: string, number: number) =>
  db.examQuestion.findUnique({ where: { examId_number: { examId, number } }, select: { imagePath: true, answer: true, bankQuestionId: true } });
const pairs = (rows: { examId: string; number: number }[]) => rows.map((r) => ({ examId: r.examId, questionNumber: r.number }));

export const explanationRepository = {
  // Lời giải thích đã lưu của một câu (dùng chung cho mọi người dùng). Câu dùng chung chưa có bản riêng thì lấy bản của đề khác
  // hiện đúng ảnh đó với đúng đáp án đó (cùng chữ cái cùng nghĩa).
  async find(examId: string, questionNumber: number) {
    const own = await prisma.questionExplanation.findUnique({ where: { examId_questionNumber: { examId, questionNumber } }, select: { content: true } });
    if (own) return own;
    const q = await questionAt(prisma, examId, questionNumber);
    if (!q?.bankQuestionId) return null;
    const same = await prisma.examQuestion.findMany({ where: { bankQuestionId: q.bankQuestionId, imagePath: q.imagePath, answer: q.answer }, select: { examId: true, number: true } });
    return prisma.questionExplanation.findFirst({ where: { OR: pairs(same) }, orderBy: { id: "desc" }, select: { content: true } });
  },

  // Hai người cùng yêu cầu một câu chưa có: chỉ một bản được lưu, bản còn lại bị bỏ qua
  save: (data: { examId: string; questionNumber: number; content: string; model: string }) =>
    prisma.questionExplanation.createMany({ data: [data], skipDuplicates: true }),

  // Đã có quyền xem câu này: mua lẻ ở đề này, hoặc (câu dùng chung) mua lẻ hay mở khóa cả đề ở bất kỳ đề nào hỏi cùng câu
  async hasPurchased(userId: string, examId: string, questionNumber: number, db: Db = prisma) {
    if (await db.explanationPurchase.findFirst({ where: { userId, examId, questionNumber }, select: { id: true } })) return true;
    const bankQuestionId = (await questionAt(db, examId, questionNumber))?.bankQuestionId;
    if (!bankQuestionId) return false;
    const shared = await db.examQuestion.findMany({ where: { bankQuestionId }, select: { examId: true, number: true } });
    if (await db.explanationPurchase.findFirst({ where: { userId, OR: pairs(shared) }, select: { id: true } })) return true;
    return !!(await db.explanationUnlock.findFirst({ where: { userId, examId: { in: shared.map((r) => r.examId) } }, select: { id: true } }));
  },

  // Các câu của một đề mà người dùng đã có quyền xem lẻ (để giao diện hiện "xem lại miễn phí" và tính giá gói trên phần còn lại)
  async purchasedNumbers(userId: string, examId: string) {
    const numbers = new Set((await prisma.explanationPurchase.findMany({ where: { userId, examId }, select: { questionNumber: true } })).map((p) => p.questionNumber));
    const mine = await prisma.examQuestion.findMany({ where: { examId, bankQuestionId: { not: null } }, select: { number: true, bankQuestionId: true } });
    if (mine.length) {
      const shared = await prisma.examQuestion.findMany({ where: { bankQuestionId: { in: mine.map((q) => q.bankQuestionId!) }, examId: { not: examId } }, select: { examId: true, number: true, bankQuestionId: true } });
      const examIds = [...new Set(shared.map((r) => r.examId))];
      const [bought, unlocked] = await Promise.all([
        prisma.explanationPurchase.findMany({ where: { userId, examId: { in: examIds } }, select: { examId: true, questionNumber: true } }),
        prisma.explanationUnlock.findMany({ where: { userId, examId: { in: examIds } }, select: { examId: true } }),
      ]);
      const boughtAt = new Set(bought.map((p) => `${p.examId}:${p.questionNumber}`));
      const openExams = new Set(unlocked.map((u) => u.examId));
      const owned = new Set(shared.filter((r) => openExams.has(r.examId) || boughtAt.has(`${r.examId}:${r.number}`)).map((r) => r.bankQuestionId));
      for (const q of mine) if (owned.has(q.bankQuestionId)) numbers.add(q.number);
    }
    return [...numbers].sort((a, b) => a - b);
  },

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
