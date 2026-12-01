import type { Prisma, ReportStatus } from "@prisma/client";
import { prisma } from "../configs/prisma";
import { toSkipTake, type PaginationQuery } from "../utils/pagination";
import type { Db } from "./wallet.repository";

const adminSelect = {
  id: true,
  examId: true,
  questionNumber: true,
  currentAnswer: true,
  proposedAnswer: true,
  reason: true,
  status: true,
  reward: true,
  reviewNote: true,
  createdAt: true,
  reviewedAt: true,
  resolvedAt: true,
  resolvedById: true,
  exam: { select: { title: true, threadId: true } },
  user: { select: { id: true, email: true, fullName: true } },
} satisfies Prisma.AnswerReportSelect;

export const answerReportRepository = {
  /** Đóng không thưởng các báo cáo còn chờ trên những câu này (đáp án vừa được cập nhật). */
  closePending: (db: Db, rows: { examId: string; number: number }[], note: string) =>
    db.answerReport.updateMany({ where: { status: "PENDING", OR: rows.map((r) => ({ examId: r.examId, questionNumber: r.number })) }, data: { status: "REJECTED", reward: 0, reviewNote: note, reviewedAt: new Date() } }),

  create: (data: { examId: string; questionNumber: number; userId: string; currentAnswer: string; proposedAnswer: string; reason: string }) =>
    prisma.answerReport.create({ data, select: { id: true } }),

  countSince: (userId: string, since: Date) => prisma.answerReport.count({ where: { userId, createdAt: { gte: since } } }),

  findPending: (db: Db, id: string) =>
    db.answerReport.findFirst({
      where: { id, status: "PENDING" },
      select: { id: true, examId: true, questionNumber: true, userId: true, proposedAnswer: true, exam: { select: { title: true } } },
    }),

  // Người này còn báo cáo đáp án chờ duyệt cho một trong các câu này không (cùng câu hỏi ở nhiều đề; kể cả đã đóng: còn PENDING thì vẫn duyệt được)
  hasPending: async (db: Db, userId: string, rows: { examId: string; questionNumber: number }[]) =>
    (await db.answerReport.count({ where: { userId, status: "PENDING", OR: rows } })) > 0,

  /** Chốt báo cáo bằng UPDATE có điều kiện (chỉ khi còn PENDING): hai admin duyệt cùng lúc thì chỉ một người thắng. */
  async review(db: Db, id: string, data: { status: Exclude<ReportStatus, "PENDING">; reward: number; reviewNote?: string; reviewedById: string }) {
    const { count } = await db.answerReport.updateMany({
      where: { id, status: "PENDING" },
      data: { ...data, reviewedAt: new Date() },
    });
    return count === 1;
  },

  // Admin: danh sách (chỉ các cột cần), người báo cáo kèm theo. resolved: true = đã giải quyết, false = chưa, undefined = tất cả
  async listAdmin(query: PaginationQuery & { q?: string }, status?: ReportStatus, resolved?: boolean) {
    const { q } = query;
    const where: Prisma.AnswerReportWhereInput = {
      status,
      resolvedAt: resolved === undefined ? undefined : resolved ? { not: null } : null,
      ...(q && { OR: [{ exam: { title: { contains: q } } }, { user: { email: { contains: q } } }, { user: { fullName: { contains: q } } }] }),
    };
    const [items, total] = await Promise.all([
      prisma.answerReport.findMany({ where, select: adminSelect, orderBy: { id: "desc" }, ...toSkipTake(query) }),
      prisma.answerReport.count({ where }),
    ]);
    return { items, total };
  },

  findAdmin: (id: string) => prisma.answerReport.findUnique({ where: { id }, select: adminSelect }),

  /** Đánh dấu đã giải quyết; chỉ ghi lần đầu (giải quyết lại giữ nguyên người và thời điểm đầu tiên). Báo cáo đã duyệt/từ chối thì không đổi. */
  resolve: (id: string, adminId: string) =>
    prisma.answerReport.updateMany({ where: { id, status: "PENDING", resolvedAt: null }, data: { resolvedAt: new Date(), resolvedById: adminId } }),

  // Badge sidebar: dùng index (status, resolved_at)
  countPending: () => prisma.answerReport.count({ where: { status: "PENDING", resolvedAt: null } }),

  // Ảnh của các câu được báo cáo (một truy vấn cho cả trang, để admin xem đề khi duyệt)
  questionImages: (pairs: { examId: string; number: number }[]) =>
    pairs.length === 0
      ? Promise.resolve([])
      : prisma.examQuestion.findMany({
          where: { OR: pairs.map((p) => ({ examId: p.examId, number: p.number })) },
          select: { examId: true, number: true, imagePath: true, answer: true, bankQuestionId: true },
        }),

  // Thành viên xem báo cáo của chính mình
  async listByUser(userId: string, query: PaginationQuery) {
    const where = { userId };
    const [items, total] = await Promise.all([
      prisma.answerReport.findMany({
        where,
        select: {
          id: true,
          questionNumber: true,
          proposedAnswer: true,
          status: true,
          reward: true,
          reviewNote: true,
          createdAt: true,
          exam: { select: { title: true, threadId: true } },
        },
        orderBy: { id: "desc" },
        ...toSkipTake(query),
      }),
      prisma.answerReport.count({ where }),
    ]);
    return { items, total };
  },
};
