import type { Prisma } from "@prisma/client";
import { prisma } from "../configs/prisma";
import { BANK_EXCLUDED_SUBJECT_PREFIXES, BANK_MIN_QUESTIONS } from "../constants/question-bank";
import type { Db } from "./wallet.repository";

// Câu được vào kho: câu hỏi thật (không phải tài liệu tham khảo) của đề đạt luật trong constants/question-bank (isBankExam viết thành truy vấn)
export const BANK_ELIGIBLE = {
  isReference: false,
  exam: {
    AND: [
      { subjectCode: { not: null } },
      { subjectCode: { not: "" } },
      { OR: [{ kind: null }, { kind: "FE" as const }] },
      { totalQuestions: { gte: BANK_MIN_QUESTIONS } },
      ...BANK_EXCLUDED_SUBJECT_PREFIXES.map((prefix) => ({ NOT: { subjectCode: { startsWith: prefix } } })),
    ],
  },
};

const ROW = { id: true, examId: true, number: true, answer: true, bankQuestionId: true } as const;

const withLinks = { questions: { orderBy: { id: "asc" as const }, select: { id: true } } };

export const questionBankRepository = {
  eligibleQuestions: () =>
    prisma.examQuestion.findMany({
      where: BANK_ELIGIBLE,
      orderBy: { id: "asc" },
      select: { id: true, number: true, imagePath: true, bankQuestionId: true, exam: { select: { threadId: true, subjectCode: true, createdAt: true } } },
    }),

  /** Câu kho của các môn, kèm những dòng đề đang dùng và ảnh cũ của chúng: để chọn một dòng đại diện khi dò câu mới. */
  banksWithRows: (subjects: string[]) =>
    prisma.bankQuestion.findMany({
      where: { subjectCode: { in: subjects } },
      orderBy: { id: "asc" },
      select: {
        subjectCode: true,
        imagePath: true,
        stem: true,
        options: true,
        chooseCount: true,
        questions: { orderBy: { id: "asc" }, select: { id: true, number: true, imagePath: true, exam: { select: { threadId: true, createdAt: true } } } },
        mergeLog: { select: { examQuestionId: true, oldImagePath: true } },
      },
    }),

  members: (db: Db, ids: number[]) =>
    db.examQuestion.findMany({
      where: { ...BANK_ELIGIBLE, id: { in: ids } },
      select: { id: true, examId: true, imagePath: true, answer: true, topic: true, imageHash: true, bankQuestionId: true, exam: { select: { subjectCode: true, answerSource: true } } },
    }),

  bySubject: (db: Db, subjectCode: string) =>
    db.bankQuestion.findMany({
      where: { subjectCode },
      orderBy: { id: "asc" },
      select: { id: true, subjectCode: true, imagePath: true, figurePath: true, stem: true, options: true, chooseCount: true, answer: true, answerSource: true, status: true },
    }),
  findById: (db: Db, id: number) => db.bankQuestion.findUnique({ where: { id }, include: withLinks }),
  findByKey: (db: Db, subjectCode: string, matchKey: string) => db.bankQuestion.findUnique({ where: { subjectCode_matchKey: { subjectCode, matchKey } }, include: withLinks }),
  logs: (db: Db, examQuestionIds: number[]) => db.bankMergeLog.findMany({ where: { examQuestionId: { in: examQuestionIds } } }),

  create: (db: Db, data: Prisma.BankQuestionCreateInput) => db.bankQuestion.create({ data, select: { id: true } }),
  update: (db: Db, id: number, data: Prisma.BankQuestionUpdateInput) => db.bankQuestion.update({ where: { id }, data, select: { id: true } }),
  link: (db: Db, examQuestionId: number, bankQuestionId: number) => db.examQuestion.update({ where: { id: examQuestionId }, data: { bankQuestionId }, select: { id: true } }),
  // Dòng nhật ký cũ của cùng câu (nối, gỡ rồi nối lại) được ghi đè
  saveLog: (db: Db, data: Omit<Prisma.BankMergeLogUncheckedCreateInput, "id" | "createdAt">) =>
    db.bankMergeLog.upsert({ where: { examQuestionId: data.examQuestionId }, create: data, update: { ...data, appliedAt: null }, select: { id: true } }),

  /** Số đề khác nhau đang dùng từng câu kho (một đề có câu đó hai lần vẫn tính là một). */
  async examCounts(ids: number[]) {
    const pairs = ids.length ? await prisma.examQuestion.groupBy({ by: ["bankQuestionId", "examId"], where: { bankQuestionId: { in: ids } } }) : [];
    const counts = new Map<number, number>();
    for (const p of pairs) counts.set(p.bankQuestionId!, (counts.get(p.bankQuestionId!) ?? 0) + 1);
    return counts;
  },

  setLogMd5: (db: Db, examQuestionId: number, imageMd5: string) => db.bankMergeLog.update({ where: { examQuestionId }, data: { imageMd5 }, select: { id: true } }),
  /** Gỡ liên kết (ảnh hoặc môn của câu đã đổi): xoá cả dòng nhật ký, lượt ghi sau nối lại như câu mới. */
  unlink: async (db: Db, ids: number[]) => {
    await db.examQuestion.updateMany({ where: { id: { in: ids } }, data: { bankQuestionId: null } });
    await db.bankMergeLog.deleteMany({ where: { examQuestionId: { in: ids } } });
  },

  // ----- ghi qua kho (question-bank-write.service)
  row: (db: Db, examId: string, number: number) => db.examQuestion.findUnique({ where: { examId_number: { examId, number } }, select: ROW }),
  rowsByNumbers: (db: Db, examId: string, numbers: number[]) => db.examQuestion.findMany({ where: { examId, number: { in: numbers } }, select: ROW }),
  bankRows: (db: Db, bankQuestionIds: number[]) => db.examQuestion.findMany({ where: { bankQuestionId: { in: bankQuestionIds } }, select: ROW, orderBy: { id: "asc" } }),
  linkedRows: (db: Db, examId: string, numbers?: number[]) => db.examQuestion.findMany({ where: { examId, bankQuestionId: { not: null }, ...(numbers && { number: { in: numbers } }) }, select: { id: true } }),
  examRows: (db: Db, examId: string) => db.examQuestion.findMany({ where: { examId }, select: ROW, orderBy: { number: "asc" } }),
  updateRows: (db: Db, ids: number[], data: { answer?: string; topic?: string }) => db.examQuestion.updateMany({ where: { id: { in: ids } }, data }),
  setBankTopic: (db: Db, ids: number[], topic: string) => db.bankQuestion.updateMany({ where: { id: { in: ids } }, data: { topic } }),
  deleteExplanations: async (db: Db, rows: { examId: string; number: number }[]) =>
    rows.length ? (await db.questionExplanation.deleteMany({ where: { OR: rows.map((r) => ({ examId: r.examId, questionNumber: r.number })) } })).count : 0,

  // ----- kiểm tra
  linkedWithSubjects: () => prisma.examQuestion.findMany({ where: { bankQuestionId: { not: null } }, select: { id: true, imagePath: true, bankQuestionId: true, exam: { select: { subjectCode: true, kind: true, totalQuestions: true } }, bankQuestion: { select: { subjectCode: true, imagePath: true } } } }),
  /** Xoá những câu kho trong danh sách không còn đề nào dùng (nhật ký nối đi theo). */
  removeUnused: (db: Db, ids: number[]) => db.bankQuestion.deleteMany({ where: { id: { in: ids }, questions: { none: {} } } }),
  countUnusedBank: () => prisma.bankQuestion.count({ where: { questions: { none: {} } } }),
  allLogs: () => prisma.bankMergeLog.findMany({ select: { examQuestionId: true, bankQuestionId: true, oldImagePath: true, imageMd5: true, appliedAt: true } }),
};
