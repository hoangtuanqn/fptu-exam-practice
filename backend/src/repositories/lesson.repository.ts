import { prisma } from "../configs/prisma";

export const lessonRepository = {
  /** Lessons of a subject in reading order, with their question count. Drafts only when asked. */
  ofSubject: (subjectCode: string, drafts: boolean) =>
    prisma.lesson.findMany({
      where: { subjectCode, ...(!drafts && { published: true }) },
      orderBy: [{ chapter: "asc" }, { position: "asc" }],
      select: { id: true, chapter: true, title: true, published: true, _count: { select: { questions: true } } },
    }),

  chapterTitles: (code: string) => prisma.subjectChapter.findMany({ where: { subject: { code } }, select: { number: true, title: true } }),

  byId: (id: number) =>
    prisma.lesson.findUnique({
      where: { id },
      include: { questions: { orderBy: { position: "asc" }, include: { bankQuestion: { select: { id: true, answer: true, status: true, imagePath: true, options: true } } } } },
    }),

  imagePathOf: (id: number) => prisma.bankQuestion.findUnique({ where: { id }, select: { imagePath: true } }),

  subjectOf: (id: number) => prisma.bankQuestion.findUnique({ where: { id }, select: { subjectCode: true } }),

  /** Newest FE exams of a subject with the bank question behind each of their questions. */
  latestExams: (subjectCode: string, take: number) =>
    prisma.exam.findMany({
      where: { subjectCode, kind: "FE", questions: { some: { bankQuestionId: { not: null } } } },
      orderBy: [{ postedAt: "desc" }, { createdAt: "desc" }],
      take,
      select: {
        id: true,
        title: true,
        questions: { where: { isReference: false }, select: { number: true, bankQuestion: { select: { id: true, topic: true, answer: true, status: true, imagePath: true } } } },
      },
    }),
};
