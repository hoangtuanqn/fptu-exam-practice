import { prisma } from "../configs/prisma";

// Câu được vào kho: câu hỏi thật (không phải tài liệu tham khảo) của đề đã có mã môn
export const BANK_ELIGIBLE = { isReference: false, exam: { AND: [{ subjectCode: { not: null } }, { subjectCode: { not: "" } }] } };

export const questionBankRepository = {
  eligibleQuestions: () =>
    prisma.examQuestion.findMany({
      where: BANK_ELIGIBLE,
      orderBy: { id: "asc" },
      select: { id: true, number: true, imagePath: true, exam: { select: { threadId: true, subjectCode: true, createdAt: true } } },
    }),
};
