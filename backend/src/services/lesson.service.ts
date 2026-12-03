import { env } from "../configs/env";
import { FLASHCARD_URL_TTL_MS } from "../constants/flashcard";
import { lessonRepository } from "../repositories/lesson.repository";
import { AppError } from "../rules/error";
import { signExamFile } from "../utils/exam-path";
import { answerLetters, canOpenLesson, figureKey, isAdmin, PRACTICE_EXAM_COUNT, sameAnswer, withFigureUrls } from "../utils/lesson";
import { groupPractice } from "../utils/lesson-practice";

async function practiceOf(code: string) {
  const [exams, titles] = await Promise.all([lessonRepository.latestExams(code, PRACTICE_EXAM_COUNT), lessonRepository.chapterTitles(code)]);
  return { examCount: exams.length, chapters: groupPractice(exams, titles) };
}

const canPractise = (chapter: number, user: unknown) => canOpenLesson({ chapter, published: true }, user);

const questionImage = (id: number, imagePath: string, exp: number) => `${env.API_URL}/api/v1/lessons/images/${id}?${signExamFile(imagePath, exp, env.JWT_SECRET)}`;

/** The lesson this person may read; its questions are only those that still have a trusted answer. */
async function open(id: number, user: unknown) {
  const lesson = await lessonRepository.byId(id);
  if (!lesson || (!lesson.published && !isAdmin(user))) throw AppError.notFound("Không tìm thấy bài học");
  if (!canOpenLesson(lesson, user)) throw AppError.forbidden("Bài này dành cho gói Pro. Chương 1 học miễn phí.");
  const questions = lesson.questions.map((q) => q.bankQuestion).filter((q) => q.status === "OK" && q.answer);
  return { lesson, questions };
}

export const lessonService = {
  /** Public outline of a subject: chapters, lessons and which ones this viewer cannot open. */
  async outline(codeRaw: string, user: unknown) {
    const code = codeRaw.toUpperCase();
    const [lessons, titles] = await Promise.all([lessonRepository.ofSubject(code, isAdmin(user)), lessonRepository.chapterTitles(code)]);
    const titleOf = new Map(titles.map((t) => [t.number, t.title]));
    // Chapter practice only shows next to lessons: a subject without a visible lesson lists nothing
    const practice = lessons.length ? (await practiceOf(code)).chapters : [];
    const countOf = new Map(practice.map((c) => [c.number, c.questions.length]));
    const numbers = [...new Set([...lessons.map((l) => l.chapter), ...countOf.keys()])].sort((a, b) => (a || Infinity) - (b || Infinity));
    return {
      subject: code,
      chapters: numbers.map((number) => ({
        number,
        title: titleOf.get(number) ?? "Khác",
        practiceCount: countOf.get(number) ?? 0,
        practiceLocked: !canPractise(number, user),
        lessons: lessons
          .filter((l) => l.chapter === number)
          .map((l) => ({ id: l.id, title: l.title, questionCount: l._count.questions, locked: !canOpenLesson(l, user), draft: !l.published })),
      })),
    };
  },

  /** One lesson without any answer. Picture links are signed and short-lived. */
  async read(id: number, user: unknown) {
    const { lesson, questions } = await open(id, user);
    const siblings = await lessonRepository.ofSubject(lesson.subjectCode, isAdmin(user));
    const next = siblings[siblings.findIndex((l) => l.id === lesson.id) + 1];
    const exp = Date.now() + FLASHCARD_URL_TTL_MS;
    return {
      id: lesson.id,
      subject: lesson.subjectCode,
      chapter: lesson.chapter,
      title: lesson.title,
      content: withFigureUrls(lesson.content, (file) => `${env.API_URL}/api/v1/lessons/figures/${lesson.subjectCode}/${file}?${signExamFile(figureKey(lesson.subjectCode, file), exp, env.JWT_SECRET)}`),
      nextId: next?.id ?? null,
      questions: questions.map((q) => ({
        id: q.id,
        imageUrl: questionImage(q.id, q.imagePath, exp),
        optionCount: Array.isArray(q.options) && q.options.length > 1 ? q.options.length : 4,
        chooseCount: answerLetters(q.answer).length,
      })),
    };
  },

  async check(id: number, questionId: number, picked: string[], user: unknown) {
    const q = (await open(id, user)).questions.find((x) => x.id === questionId);
    if (!q) throw AppError.notFound("Không tìm thấy câu hỏi");
    return { correct: sameAnswer(q.answer, picked), answer: answerLetters(q.answer) };
  },

  async imagePath(questionId: number) {
    return (await lessonRepository.imagePathOf(questionId))?.imagePath ?? null;
  },

  /** Every question of one chapter in the newest exams, with the exams asking it. No answers. */
  async practice(codeRaw: string, chapter: number, user: unknown) {
    const code = codeRaw.toUpperCase();
    if (!canPractise(chapter, user)) throw AppError.forbidden("Luyện đề chương này dành cho gói Pro. Chương 1 luyện miễn phí.");
    const { examCount, chapters } = await practiceOf(code);
    const found = chapters.find((c) => c.number === chapter);
    if (!found) throw AppError.notFound("Chương này chưa có câu hỏi");
    const exp = Date.now() + FLASHCARD_URL_TTL_MS;
    return {
      subject: code,
      chapter,
      title: found.title,
      examCount,
      questions: found.questions.map(({ question: q, exams }) => ({
        id: q.id,
        imageUrl: questionImage(q.id, q.imagePath, exp),
        graded: q.status === "OK" && !!q.answer,
        multiple: answerLetters(q.answer).length > 1,
        exams,
      })),
    };
  },

  async practiceAnswer(questionId: number, user: unknown) {
    const subject = await lessonRepository.subjectOf(questionId);
    const chapters = subject ? (await practiceOf(subject.subjectCode)).chapters : [];
    for (const c of chapters) {
      const item = c.questions.find((q) => q.question.id === questionId);
      if (!item) continue;
      if (!canPractise(c.number, user)) throw AppError.forbidden("Câu này dành cho gói Pro.");
      return { answer: item.question.status === "OK" ? answerLetters(item.question.answer) : [] };
    }
    throw AppError.notFound("Không tìm thấy câu hỏi");
  },
};
