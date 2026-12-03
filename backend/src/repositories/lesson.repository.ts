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

  imagePathOf: (bankQuestionId: number) =>
    prisma.lessonQuestion.findUnique({ where: { bankQuestionId }, select: { bankQuestion: { select: { imagePath: true } } } }),
};
