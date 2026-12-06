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
    const lessons = await prisma.lesson.findMany({ where: drafts ? {} : { published: true }, orderBy: { subjectCode: "asc" }, select: { subjectCode: true, _count: { select: { questions: true } } } });
    const totals = new Map<string, { lessons: number; questions: number }>();
    for (const l of lessons) {
      const t = totals.get(l.subjectCode) ?? { lessons: 0, questions: 0 };
      totals.set(l.subjectCode, { lessons: t.lessons + 1, questions: t.questions + l._count.questions });
    }
    const names = await prisma.subject.findMany({ where: { code: { in: [...totals.keys()] } }, select: { code: true, name: true } });
    return [...totals].map(([code, t]) => ({ code, name: names.find((n) => n.code === code)?.name ?? code, ...t }));
  },

  /** This user's passes still running at `now`, among these subjects. */
  runningPasses: (userId: string, subjectCodes: string[], now: Date) =>
    prisma.subjectPass.findMany({ where: { userId, subjectCode: { in: subjectCodes }, expiresAt: { gt: now } }, select: { subjectCode: true, expiresAt: true } }),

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
