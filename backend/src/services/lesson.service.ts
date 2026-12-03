import { env } from "../configs/env";
import { FLASHCARD_URL_TTL_MS } from "../constants/flashcard";
import { lessonRepository } from "../repositories/lesson.repository";
import { AppError } from "../rules/error";
import { signExamFile } from "../utils/exam-path";
import { answerLetters, canOpenLesson, figureKey, isAdmin, PRACTICE_EXAM_COUNT, withFigureUrls } from "../utils/lesson";
import { examsAsking } from "../utils/lesson-practice";

type Lesson = NonNullable<Awaited<ReturnType<typeof lessonRepository.byId>>>;

/** The lesson this person may read. */
async function open(id: string, user: unknown) {
  const lesson = await lessonRepository.byId(id);
  if (!lesson || (!lesson.published && !isAdmin(user))) throw AppError.notFound("Không tìm thấy bài học");
  if (!canOpenLesson(lesson, user)) throw AppError.forbidden("Phần này dành cho gói Pro. Chương 1 học miễn phí.");
  return lesson;
}

/** A question is marked only while the lesson and the bank both trust its answer. */
const gradable = (q: Lesson["questions"][number]) => q.graded && q.bankQuestion.status === "OK" && !!q.bankQuestion.answer;

async function nextId(lesson: Lesson, user: unknown) {
  const siblings = await lessonRepository.ofSubject(lesson.subjectCode, isAdmin(user));
  return siblings[siblings.findIndex((l) => l.id === lesson.id) + 1]?.id ?? null;
}

export const lessonService = {
  /** Public outline of a subject: chapters, lessons and which ones this viewer cannot open. */
  async outline(codeRaw: string, user: unknown) {
    const code = codeRaw.toUpperCase();
    const [lessons, titles] = await Promise.all([lessonRepository.ofSubject(code, isAdmin(user)), lessonRepository.chapterTitles(code)]);
    const titleOf = new Map(titles.map((t) => [t.number, t.title]));
    const numbers = [...new Set(lessons.map((l) => l.chapter))].sort((a, b) => (a || Infinity) - (b || Infinity));
    return {
      subject: code,
      chapters: numbers.map((number) => ({
        number,
        title: titleOf.get(number) ?? "Khác",
        lessons: lessons
          .filter((l) => l.chapter === number)
          .map((l) => ({ id: l.id, title: l.title, questionCount: l._count.questions, locked: !canOpenLesson(l, user), draft: !l.published })),
      })),
    };
  },

  /** The reading part of a lesson. Picture links are signed and short-lived. */
  async read(id: string, user: unknown) {
    const lesson = await open(id, user);
    const exp = Date.now() + FLASHCARD_URL_TTL_MS;
    return {
      id: lesson.id,
      subject: lesson.subjectCode,
      chapter: lesson.chapter,
      title: lesson.title,
      content: withFigureUrls(lesson.content, (file) => `${env.API_URL}/api/v1/lessons/figures/${lesson.subjectCode}/${file}?${signExamFile(figureKey(lesson.subjectCode, file), exp, env.JWT_SECRET)}`),
      questionCount: lesson.questions.length,
      nextId: await nextId(lesson, user),
    };
  },

  /** Every question of the lesson (or of its whole chapter), most repeated first, with the newest exams asking it. No answers. */
  async practice(id: string, user: unknown, wholeChapter = false) {
    const lesson = await open(id, user);
    const parts = wholeChapter
      ? await Promise.all((await lessonRepository.ofSubject(lesson.subjectCode, isAdmin(user))).filter((l) => l.chapter === lesson.chapter).map((l) => open(l.id, user)))
      : [lesson];
    const chapterTitle = wholeChapter ? (await lessonRepository.chapterTitles(lesson.subjectCode)).find((c) => c.number === lesson.chapter)?.title : undefined;
    const exams = await lessonRepository.latestExams(lesson.subjectCode, PRACTICE_EXAM_COUNT);
    const asking = examsAsking(exams);
    const exp = Date.now() + FLASHCARD_URL_TTL_MS;
    const questions = parts.flatMap((part) =>
      part.questions.map((q) => ({
        lessonId: part.id,
        number: q.position,
        imageUrl: `${env.API_URL}/api/v1/lessons/${part.id}/questions/${q.position}/image?${signExamFile(q.bankQuestion.imagePath, exp, env.JWT_SECRET)}`,
        graded: gradable(q),
        multiple: answerLetters(q.bankQuestion.answer).length > 1,
        exams: asking.get(q.bankQuestion.id) ?? [],
      })),
    );
    return {
      id: lesson.id,
      subject: lesson.subjectCode,
      title: wholeChapter ? `Chương ${lesson.chapter}: ${chapterTitle ?? "Khác"}` : lesson.title,
      examCount: exams.length,
      nextId: wholeChapter ? null : await nextId(lesson, user),
      questions: questions.sort((a, b) => b.exams.length - a.exams.length), // stable: ties keep reading order
    };
  },

  async answer(id: string, number: number, user: unknown) {
    const q = (await open(id, user)).questions.find((x) => x.position === number);
    if (!q) throw AppError.notFound("Không tìm thấy câu hỏi");
    return { answer: gradable(q) ? answerLetters(q.bankQuestion.answer) : [] };
  },

  async imagePath(id: string, number: number) {
    return (await lessonRepository.imagePathOf(id, number))?.bankQuestion.imagePath ?? null;
  },
};
