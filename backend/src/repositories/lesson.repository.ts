import { prisma } from "../configs/prisma";
import type { Db } from "./wallet.repository";

export const lessonRepository = {
  /** Lessons of a subject in reading order, with their question count. Drafts only when asked. */
  ofSubject: (subjectCode: string, drafts: boolean) =>
    prisma.lesson.findMany({
      where: { subjectCode, ...(!drafts && { published: true }) },
      orderBy: [{ chapter: "asc" }, { position: "asc" }],
      select: { id: true, chapter: true, title: true, published: true, _count: { select: { questions: true } } },
    }),

  /** End date of this user's pass for the subject, expired ones included. */
  passEnd: async (db: Db, userId: string, subjectCode: string) =>
    (await db.subjectPass.findUnique({ where: { userId_subjectCode: { userId, subjectCode } } }))?.expiresAt ?? null,

  savePass: (db: Db, userId: string, subjectCode: string, expiresAt: Date) =>
    db.subjectPass.upsert({ where: { userId_subjectCode: { userId, subjectCode } }, create: { userId, subjectCode, expiresAt }, update: { expiresAt } }),

  hasPublished: async (subjectCode: string) => (await prisma.lesson.count({ where: { subjectCode, published: true }, take: 1 })) > 0,

  /** Subjects that have lessons, with how many. */
  async subjects(drafts: boolean) {
    const rows = await prisma.lesson.groupBy({ by: ["subjectCode"], where: drafts ? {} : { published: true }, _count: { _all: true }, orderBy: { subjectCode: "asc" } });
    const names = await prisma.subject.findMany({ where: { code: { in: rows.map((r) => r.subjectCode) } }, select: { code: true, name: true } });
    const questions = await Promise.all(rows.map((r) => prisma.lessonQuestion.count({ where: { lesson: { subjectCode: r.subjectCode, ...(!drafts && { published: true }) } } })));
    return rows.map((r, i) => ({ code: r.subjectCode, name: names.find((n) => n.code === r.subjectCode)?.name ?? r.subjectCode, lessons: r._count._all, questions: questions[i]! }));
  },

  chapterTitles: (code: string) => prisma.subjectChapter.findMany({ where: { subject: { code } }, select: { number: true, title: true } }),

  byId: (id: string) =>
    prisma.lesson.findUnique({
      where: { id },
      include: { questions: { orderBy: { position: "asc" }, include: { bankQuestion: { select: { id: true, answer: true, status: true, imagePath: true } } } } },
    }),

  imagePathOf: (lessonId: string, position: number) =>
    prisma.lessonQuestion.findFirst({ where: { lessonId, position }, select: { bankQuestion: { select: { imagePath: true } } } }),

  /** Newest FE exams of a subject with the bank question behind each of their questions. */
  latestExams: (subjectCode: string, take: number) =>
    prisma.exam.findMany({
      where: { subjectCode, kind: "FE", questions: { some: { bankQuestionId: { not: null } } } },
      orderBy: [{ postedAt: "desc" }, { createdAt: "desc" }],
      take,
      select: { id: true, title: true, questions: { where: { isReference: false }, select: { number: true, bankQuestionId: true } } },
    }),
};
